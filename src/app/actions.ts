"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedAuthUser } from "@/lib/supabase/auth-fast";
import {
  buildSpentAtIso,
  formatChileDate,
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

export interface CartolaImportItemInput {
  isoDate: string;
  description: string;
  amountClp: number;
  kind: "variable" | "fixed" | "income";
  categoryId: string | null;
}

export interface CartolaImportResult extends ActionResult {
  importedExpenses?: number;
  importedFixed?: number;
  addedIncomeClp?: number;
}

async function requireUser() {
  const supabase = await createClient();
  const user = await getVerifiedAuthUser(supabase);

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
  revalidatePath("/importar");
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
  const rawStartDate = String(formData.get("startDate") ?? "").trim();
  const rawEndDate = String(formData.get("endDate") ?? "").trim();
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

  const isoRegex = /^\d{4}-\d{2}-\d{2}$/;
  const hasCustomDates = Boolean(rawStartDate || rawEndDate);
  if (hasCustomDates) {
    if (!isoRegex.test(rawStartDate) || !isoRegex.test(rawEndDate)) {
      return {
        ok: false,
        error: "Ingresa fechas válidas de inicio y término.",
      };
    }
    if (rawEndDate < rawStartDate) {
      return {
        ok: false,
        error: "La fecha de término no puede ser anterior a la fecha de inicio.",
      };
    }
  }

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
    const updatePayload: {
      income_clp: number;
      savings_goal_clp: number;
      ant_threshold_clp: number;
      savings_transferred: boolean;
      start_date?: string;
      end_date?: string;
    } = {
      income_clp: incomeClp,
      savings_goal_clp: savingsGoalClp,
      ant_threshold_clp: antThresholdClp,
      savings_transferred: savingsTransferred,
    };

    if (hasCustomDates) {
      updatePayload.start_date = rawStartDate;
      updatePayload.end_date = rawEndDate;
    }

    const { error } = await supabase
      .from("cycles")
      .update(updatePayload)
      .eq("id", cycleId)
      .eq("user_id", user.id);

    if (error) {
      if (error.code === "23505" && hasCustomDates) {
        return {
          ok: false,
          error: `Ya existe otro ciclo que parte el ${formatChileDate(rawStartDate)}. Elige otra fecha de inicio.`,
        };
      }
      return { ok: false, error: "No se pudo actualizar el ciclo." };
    }

    revalidateAll();
    return { ok: true, cycleId };
  }

  // Crear nuevo ciclo (fechas personalizadas o por defecto del 19 al 18)
  const todayIso = getTodayChileIso();
  const defaultBounds =
    targetMode === "next"
      ? getNextCycleBounds(todayIso)
      : getCycleBoundsForDate(todayIso);
  const startDate = hasCustomDates ? rawStartDate : defaultBounds.startDate;
  const endDate = hasCustomDates ? rawEndDate : defaultBounds.endDate;

  const { data: created, error } = await supabase
    .from("cycles")
    .upsert(
      {
        user_id: user.id,
        start_date: startDate,
        end_date: endDate,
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
    await cloneRecurringFixedExpensesInternal(supabase, user.id, created.id, startDate);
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

  const [cycleCheck, categoryCheck] = await Promise.all([
    supabase
      .from("cycles")
      .select("id")
      .eq("id", cycleId)
      .eq("user_id", user.id)
      .maybeSingle(),
    categoryId
      ? supabase
          .from("categories")
          .select("id")
          .eq("id", categoryId)
          .eq("user_id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: { id: null }, error: null }),
  ]);

  if (cycleCheck.error || !cycleCheck.data) {
    return { ok: false, error: "El ciclo seleccionado no es válido." };
  }

  const verifiedCategoryId =
    categoryId && !categoryCheck.error && categoryCheck.data ? categoryId : null;

  const spentAt = buildSpentAtIso(spentDate);

  const { error } = await supabase.from("expenses").insert({
    user_id: user.id,
    cycle_id: cycleId,
    category_id: verifiedCategoryId,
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

  const { data: cycleCheck, error: cycleCheckError } = await supabase
    .from("cycles")
    .select("id")
    .eq("id", cycleId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (cycleCheckError || !cycleCheck) {
    return { ok: false, error: "El ciclo seleccionado no es válido." };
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

export async function importCartolaMovementsAction(payload: {
  cycleId: string;
  items: CartolaImportItemInput[];
  overrideCycleIncomeClp?: number | null;
}): Promise<CartolaImportResult> {
  const { supabase, user } = await requireUser();

  const { cycleId, items, overrideCycleIncomeClp } = payload;

  if (!cycleId) {
    return { ok: false, error: "Ciclo no válido." };
  }

  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, error: "Selecciona al menos un movimiento para importar." };
  }

  if (items.length > 400) {
    return {
      ok: false,
      error: "Máximo 400 movimientos por importación.",
    };
  }

  const [{ data: cycle }, { data: userCategories }] = await Promise.all([
    supabase
      .from("cycles")
      .select("id, income_clp")
      .eq("id", cycleId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("categories").select("id").eq("user_id", user.id),
  ]);

  if (!cycle) {
    return { ok: false, error: "No se encontró el ciclo seleccionado." };
  }

  const validCategoryIds = new Set(
    (userCategories ?? []).map((c: { id: string }) => c.id),
  );

  const variableRows: Array<{
    user_id: string;
    cycle_id: string;
    category_id: string | null;
    amount_clp: number;
    note: string;
    spent_at: string;
  }> = [];

  const fixedRows: Array<{
    user_id: string;
    cycle_id: string;
    name: string;
    amount_clp: number;
    is_paid: boolean;
    is_recurring: boolean;
    due_day: number | null;
  }> = [];

  let addedIncomeClp = 0;
  const perDateIndex = new Map<string, number>();

  for (const raw of items) {
    const amountClp = Math.round(Number(raw.amountClp) || 0);
    if (amountClp <= 0) continue;

    const cleanNote =
      String(raw.description ?? "").trim().slice(0, 140) || "Movimiento importado";
    const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(raw.isoDate)
      ? raw.isoDate
      : getTodayChileIso();

    if (raw.kind === "income") {
      addedIncomeClp += amountClp;
    } else if (raw.kind === "fixed") {
      const dayPart = Number.parseInt(isoDate.slice(8, 10), 10);
      fixedRows.push({
        user_id: user.id,
        cycle_id: cycleId,
        name: cleanNote.slice(0, 80),
        amount_clp: amountClp,
        is_paid: true,
        is_recurring: true,
        due_day: dayPart >= 1 && dayPart <= 31 ? dayPart : null,
      });
    } else {
      const baseIso = buildSpentAtIso(isoDate);
      const seq = perDateIndex.get(isoDate) ?? 0;
      perDateIndex.set(isoDate, seq + 1);
      const spacedMs = new Date(baseIso).getTime() + seq * 5 * 60_000;
      const safeCategoryId =
        raw.categoryId && validCategoryIds.has(raw.categoryId)
          ? raw.categoryId
          : null;

      variableRows.push({
        user_id: user.id,
        cycle_id: cycleId,
        category_id: safeCategoryId,
        amount_clp: amountClp,
        note: cleanNote,
        spent_at: new Date(spacedMs).toISOString(),
      });
    }
  }

  let insertedExpenseIds: string[] = [];
  let insertedFixedIds: string[] = [];

  if (variableRows.length > 0) {
    const { data: insertedVars, error: varErr } = await supabase
      .from("expenses")
      .insert(variableRows)
      .select("id");
    if (varErr) {
      return { ok: false, error: "Error al insertar los gastos variables." };
    }
    insertedExpenseIds = (insertedVars ?? []).map((r: { id: string }) => r.id);
  }

  if (fixedRows.length > 0) {
    const { data: insertedFix, error: fixErr } = await supabase
      .from("fixed_expenses")
      .insert(fixedRows)
      .select("id");
    if (fixErr) {
      if (insertedExpenseIds.length > 0) {
        await supabase
          .from("expenses")
          .delete()
          .in("id", insertedExpenseIds)
          .eq("user_id", user.id);
      }
      return { ok: false, error: "Error al insertar los gastos fijos." };
    }
    insertedFixedIds = (insertedFix ?? []).map((r: { id: string }) => r.id);
  }

  const baseIncome =
    overrideCycleIncomeClp && overrideCycleIncomeClp > 0
      ? Math.round(overrideCycleIncomeClp)
      : cycle.income_clp;

  const newIncome = baseIncome + addedIncomeClp;
  if (newIncome !== cycle.income_clp) {
    const { error: incErr } = await supabase
      .from("cycles")
      .update({ income_clp: newIncome })
      .eq("id", cycleId)
      .eq("user_id", user.id);
    if (incErr) {
      if (insertedExpenseIds.length > 0) {
        await supabase
          .from("expenses")
          .delete()
          .in("id", insertedExpenseIds)
          .eq("user_id", user.id);
      }
      if (insertedFixedIds.length > 0) {
        await supabase
          .from("fixed_expenses")
          .delete()
          .in("id", insertedFixedIds)
          .eq("user_id", user.id);
      }
      return {
        ok: false,
        error:
          "Falló la actualización del ingreso y se revirtió la importación. Intenta nuevamente.",
      };
    }
  }

  revalidateAll();
  return {
    ok: true,
    importedExpenses: variableRows.length,
    importedFixed: fixedRows.length,
    addedIncomeClp,
  };
}
