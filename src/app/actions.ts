"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  buildSpentAtIso,
  getCycleBoundsForDate,
  getNextCycleBounds,
  getTodayChileIso,
  parseClpInput,
} from "@/lib/chile-time";
import { DEFAULT_ANT_THRESHOLD_CLP } from "@/lib/finance";

export interface ActionResult {
  ok: boolean;
  error?: string;
  cycleId?: string;
}

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return { supabase, user };
}

function revalidateAll() {
  revalidatePath("/");
  revalidatePath("/ciclo");
  revalidatePath("/movimientos");
  revalidatePath("/historico");
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function saveCycleAction(formData: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser();

  const cycleId = String(formData.get("cycleId") ?? "").trim();
  const targetMode = String(formData.get("targetMode") ?? "current"); // 'current' | 'next'
  const incomeClp = parseClpInput(String(formData.get("incomeClp") ?? "0"));
  const savingsGoalClp = parseClpInput(
    String(formData.get("savingsGoalClp") ?? "0"),
  );
  const antThresholdRaw = parseClpInput(
    String(formData.get("antThresholdClp") ?? String(DEFAULT_ANT_THRESHOLD_CLP)),
  );
  const antThresholdClp = Math.max(1000, antThresholdRaw || DEFAULT_ANT_THRESHOLD_CLP);
  const savingsTransferred = formData.get("savingsTransferred") === "true";
  const clonePreviousFixed = formData.get("clonePreviousFixed") === "true";

  if (incomeClp <= 0) {
    return { ok: false, error: "Ingresa un sueldo líquido mayor a $0." };
  }

  if (savingsGoalClp > incomeClp) {
    return {
      ok: false,
      error: "La meta de ahorro no puede ser mayor a tu sueldo.",
    };
  }

  // Actualizar ciclo existente
  if (cycleId) {
    const { error } = await supabase
      .from("cycles")
      .update({
        income_clp: incomeClp,
        savings_goal_clp: savingsGoalClp,
        ant_threshold_clp: antThresholdClp,
        savings_transferred: savingsTransferred,
      })
      .eq("id", cycleId)
      .eq("user_id", user.id);

    if (error) {
      return { ok: false, error: "No se pudo actualizar el ciclo." };
    }

    revalidateAll();
    return { ok: true, cycleId };
  }

  // Crear nuevo ciclo (actual del 19 al 18, o próximo ciclo del 19)
  const todayIso = getTodayChileIso();
  const bounds =
    targetMode === "next"
      ? getNextCycleBounds(todayIso)
      : getCycleBoundsForDate(todayIso);

  const { data: created, error } = await supabase
    .from("cycles")
    .upsert(
      {
        user_id: user.id,
        start_date: bounds.startDate,
        end_date: bounds.endDate,
        income_clp: incomeClp,
        savings_goal_clp: savingsGoalClp,
        ant_threshold_clp: antThresholdClp,
        savings_transferred: savingsTransferred,
      },
      { onConflict: "user_id,start_date" },
    )
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, error: "No se pudo crear el ciclo de pago." };
  }

  if (clonePreviousFixed) {
    await cloneRecurringFixedExpensesInternal(supabase, user.id, created.id, bounds.startDate);
  }

  revalidateAll();
  return { ok: true, cycleId: created.id };
}

async function cloneRecurringFixedExpensesInternal(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  targetCycleId: string,
  targetStartDate: string,
) {
  const { data: prevCycles } = await supabase
    .from("cycles")
    .select("id")
    .eq("user_id", userId)
    .lt("start_date", targetStartDate)
    .order("start_date", { ascending: false })
    .limit(1);

  const prevCycleId = prevCycles?.[0]?.id;
  if (!prevCycleId) return 0;

  const { data: prevFixed } = await supabase
    .from("fixed_expenses")
    .select("name, amount_clp, is_recurring, due_day")
    .eq("cycle_id", prevCycleId)
    .eq("user_id", userId)
    .eq("is_recurring", true);

  if (!prevFixed || prevFixed.length === 0) return 0;

  const rows = prevFixed.map((item) => ({
    user_id: userId,
    cycle_id: targetCycleId,
    name: item.name,
    amount_clp: item.amount_clp,
    is_paid: false,
    is_recurring: true,
    due_day: item.due_day,
  }));

  await supabase.from("fixed_expenses").insert(rows);
  return rows.length;
}

export async function clonePreviousFixedExpensesAction(
  targetCycleId: string,
): Promise<ActionResult> {
  const { supabase, user } = await requireUser();

  const { data: cycle } = await supabase
    .from("cycles")
    .select("id, start_date")
    .eq("id", targetCycleId)
    .eq("user_id", user.id)
    .single();

  if (!cycle) {
    return { ok: false, error: "Ciclo no encontrado." };
  }

  const insertedCount = await cloneRecurringFixedExpensesInternal(
    supabase,
    user.id,
    cycle.id,
    cycle.start_date,
  );

  if (insertedCount === 0) {
    return {
      ok: false,
      error: "No hay gastos fijos recurrentes en el ciclo anterior.",
    };
  }

  revalidateAll();
  return { ok: true };
}

export async function toggleSavingsTransferredAction(
  cycleId: string,
  transferred: boolean,
): Promise<ActionResult> {
  const { supabase, user } = await requireUser();

  const { error } = await supabase
    .from("cycles")
    .update({ savings_transferred: transferred })
    .eq("id", cycleId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: "No se pudo actualizar el estado del ahorro." };
  }

  revalidateAll();
  return { ok: true };
}

export async function addExpenseAction(formData: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser();

  const cycleId = String(formData.get("cycleId") ?? "").trim();
  const categoryId = String(formData.get("categoryId") ?? "").trim() || null;
  const amountClp = parseClpInput(String(formData.get("amountClp") ?? "0"));
  const note = String(formData.get("note") ?? "").trim().slice(0, 140) || null;
  const spentDate = String(formData.get("spentDate") ?? "").trim() || null;

  if (!cycleId) {
    return { ok: false, error: "Primero configura tu ciclo de pago." };
  }

  if (amountClp <= 0) {
    return { ok: false, error: "Ingresa un monto mayor a $0." };
  }

  const spentAt = buildSpentAtIso(spentDate);

  const { error } = await supabase.from("expenses").insert({
    user_id: user.id,
    cycle_id: cycleId,
    category_id: categoryId,
    amount_clp: amountClp,
    note,
    spent_at: spentAt,
  });

  if (error) {
    return { ok: false, error: "No se pudo guardar el gasto." };
  }

  revalidateAll();
  return { ok: true };
}

export async function deleteExpenseAction(
  expenseId: string,
): Promise<ActionResult> {
  const { supabase, user } = await requireUser();

  const { error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", expenseId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: "No se pudo eliminar el gasto." };
  }

  revalidateAll();
  return { ok: true };
}

export async function addFixedExpenseAction(
  formData: FormData,
): Promise<ActionResult> {
  const { supabase, user } = await requireUser();

  const cycleId = String(formData.get("cycleId") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const amountClp = parseClpInput(String(formData.get("amountClp") ?? "0"));
  const isRecurring = formData.get("isRecurring") !== "false";
  const dueDayRaw = String(formData.get("dueDay") ?? "").trim();
  const dueDayNum = dueDayRaw ? Number.parseInt(dueDayRaw, 10) : null;
  const dueDay =
    dueDayNum && dueDayNum >= 1 && dueDayNum <= 31 ? dueDayNum : null;

  if (!cycleId) {
    return { ok: false, error: "Ciclo no válido." };
  }
  if (!name) {
    return { ok: false, error: "Escribe el nombre del gasto fijo." };
  }
  if (amountClp <= 0) {
    return { ok: false, error: "El monto debe ser mayor a $0." };
  }

  const { error } = await supabase.from("fixed_expenses").insert({
    user_id: user.id,
    cycle_id: cycleId,
    name,
    amount_clp: amountClp,
    is_paid: false,
    is_recurring: isRecurring,
    due_day: dueDay,
  });

  if (error) {
    return { ok: false, error: "No se pudo agregar el gasto fijo." };
  }

  revalidateAll();
  return { ok: true };
}

export async function toggleFixedExpensePaidAction(
  fixedExpenseId: string,
  isPaid: boolean,
): Promise<ActionResult> {
  const { supabase, user } = await requireUser();

  const { error } = await supabase
    .from("fixed_expenses")
    .update({ is_paid: isPaid })
    .eq("id", fixedExpenseId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: "No se pudo actualizar el estado de pago." };
  }

  revalidateAll();
  return { ok: true };
}

export async function deleteFixedExpenseAction(
  fixedExpenseId: string,
): Promise<ActionResult> {
  const { supabase, user } = await requireUser();

  const { error } = await supabase
    .from("fixed_expenses")
    .delete()
    .eq("id", fixedExpenseId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: "No se pudo eliminar el gasto fijo." };
  }

  revalidateAll();
  return { ok: true };
}
