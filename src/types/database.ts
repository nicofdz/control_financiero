export interface Cycle {
  id: string;
  user_id: string;
  start_date: string; // ISO YYYY-MM-DD (día 19)
  end_date: string; // ISO YYYY-MM-DD (día 18 del mes siguiente)
  income_clp: number;
  savings_goal_clp: number;
  savings_transferred: boolean;
  ant_threshold_clp: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface FixedExpense {
  id: string;
  user_id: string;
  cycle_id: string;
  name: string;
  amount_clp: number;
  is_paid: boolean;
  is_recurring: boolean;
  due_day: number | null;
  created_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  slug: string;
  icon: string;
  color: string;
  is_ant_prone: boolean;
  sort_order: number;
  created_at: string;
}

export interface Expense {
  id: string;
  user_id: string;
  cycle_id: string;
  category_id: string | null;
  amount_clp: number;
  note: string | null;
  spent_at: string; // ISO timestamptz
  created_at: string;
}

export interface ExpenseWithCategory extends Expense {
  category: Category | null;
}

export const DEFAULT_CATEGORIES_SEED = [
  {
    name: "Delivery / Comida",
    slug: "delivery",
    icon: "utensils",
    color: "#f97316",
    is_ant_prone: true,
    sort_order: 1,
  },
  {
    name: "Antojos / Hormiga",
    slug: "antojos",
    icon: "coffee",
    color: "#ec4899",
    is_ant_prone: true,
    sort_order: 2,
  },
  {
    name: "Supermercado",
    slug: "supermercado",
    icon: "shopping-cart",
    color: "#10b981",
    is_ant_prone: false,
    sort_order: 3,
  },
  {
    name: "Transporte",
    slug: "transporte",
    icon: "car",
    color: "#3b82f6",
    is_ant_prone: false,
    sort_order: 4,
  },
  {
    name: "Salidas / Panorama",
    slug: "salidas",
    icon: "beer",
    color: "#a855f7",
    is_ant_prone: true,
    sort_order: 5,
  },
  {
    name: "Salud / Farmacia",
    slug: "salud",
    icon: "heart-pulse",
    color: "#ef4444",
    is_ant_prone: false,
    sort_order: 6,
  },
  {
    name: "Hogar / Compras",
    slug: "hogar",
    icon: "home",
    color: "#06b6d4",
    is_ant_prone: false,
    sort_order: 7,
  },
  {
    name: "Otros",
    slug: "otros",
    icon: "tag",
    color: "#64748b",
    is_ant_prone: false,
    sort_order: 8,
  },
] as const;
