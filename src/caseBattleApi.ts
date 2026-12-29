import { supabase } from "./supabase";

/* ---------- types ---------- */

export type CbMode = "1v1" | "2v2" | "1v1v1" | "1v1v1v1";
export type CbVariant = "normal" | "crazy";

export interface CbItem {
  id?: number;
  name: string;
  image: string;
  /** coins you get when this is pulled */
  value: number;
  /** percent chance (the page normalises it if your chances do not add up to 100) */
  chance: number;
  /** background colour picked in Manage cases, e.g. "#a78bfa" */
  color?: string | null;
}

/** used when a reward has no colour yet */
export const DEFAULT_ITEM_COLOR = "#8b93a7";

/** the colours offered in Manage cases */
export const ITEM_COLORS = [
  { name: "Grey", value: DEFAULT_ITEM_COLOR },
  { name: "White", value: "#e8ebf2" },
  { name: "Red", value: "#ff4d5e" },
  { name: "Orange", value: "#ff9a3d" },
  { name: "Gold", value: "#ffd54a" },
  { name: "Green", value: "#35d07f" },
  { name: "Cyan", value: "#35d6e8" },
  { name: "Blue", value: "#4c8dff" },
  { name: "Purple", value: "#a76bfa" },
  { name: "Pink", value: "#ff6fc4" },
];

export interface CbCase {
  id: number;
  name: string;
  price: number;
  image: string;
  active: boolean;
  sort: number;
  items: CbItem[];
}

export interface CbPlayer {
  slot: number;
  team: number;
  user_id: string | null;
  name: string;
  is_bot: boolean;
  total: number | null;
  payout: number | null;
}

export interface CbBattleCase {
  round: number;
  case_id: number | null;
  name: string;
  image: string;
  price: number;
}

export interface CbPull {
  round: number;
  slot: number;
  name: string;
  image: string;
  value: number;
}

export interface CbBattle {
  id: number;
  created_at: number;
  started_at: number | null;
  creator_id: string;
  mode: CbMode;
  variant: CbVariant;
  status: "waiting" | "done" | "cancelled";
  cost: number;
  pot: number;
  winners: number[];
  slots: number;
  cases: CbBattleCase[];
  players: CbPlayer[];
  pulls: CbPull[];
}

export interface CbLobby {
  now: number;
  open: CbBattle[];
  recent: CbBattle[];
}

/* ---------- calls ---------- */

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

/** Active cases. Admins can pass `all` to also get the hidden ones. */
export const cbListCases = (all = false) => rpc<CbCase[]>("cb_list_cases", { p_all: all });

export const cbLobby = () => rpc<CbLobby>("cb_lobby");

export const cbGet = (id: number) => rpc<{ now: number; battle: CbBattle | null }>("cb_get", { p_id: id });

export const cbCreate = (mode: CbMode, variant: CbVariant, caseIds: number[]) =>
  rpc<number>("cb_create", { p_mode: mode, p_variant: variant, p_case_ids: caseIds });

export const cbJoin = (id: number, slot: number) => rpc<number>("cb_join", { p_battle: id, p_slot: slot });

/** Add one bot to the given empty seat. */
export const cbCallBots = (id: number, slot: number) => rpc<number>("cb_call_bots", { p_battle: id, p_slot: slot });

export const cbCancel = (id: number) => rpc<void>("cb_cancel", { p_battle: id });

export const cbAdminSaveCase = (c: {
  id: number | null;
  name: string;
  price: number;
  image: string;
  active: boolean;
  sort: number;
  items: CbItem[];
}) =>
  rpc<number>("cb_admin_save_case", {
    p_id: c.id,
    p_name: c.name,
    p_price: c.price,
    p_image: c.image,
    p_active: c.active,
    p_sort: c.sort,
    p_items: c.items.map((i) => ({ name: i.name, image: i.image, value: i.value, chance: i.chance, color: i.color })),
  });

export const cbAdminDeleteCase = (id: number) => rpc<void>("cb_admin_delete_case", { p_id: id });

/* ---------- small helpers ---------- */

/** A picture can be a file name in /public ("starter.png"), a full link, or a path starting with "/". */
export function picSrc(file: string | null | undefined): string {
  if (!file) return "";
  if (/^(https?:|data:|blob:|\/)/i.test(file)) return file;
  return `/${file}`;
}

export const MODES: { id: CbMode; label: string; seats: number; blurb: string }[] = [
  { id: "1v1", label: "1v1", seats: 2, blurb: "Two players" },
  { id: "2v2", label: "2v2", seats: 4, blurb: "Two teams of two" },
  { id: "1v1v1", label: "1v1v1", seats: 3, blurb: "Three players" },
  { id: "1v1v1v1", label: "1v1v1v1", seats: 4, blurb: "Four players" },
];

/** Rarity tier from the chance of a reward (rarer = hotter colour). */
export function tierOfChance(chance: number | undefined, totalChance: number): number {
  if (chance == null || totalChance <= 0) return 0;
  const p = (chance / totalChance) * 100;
  if (p >= 30) return 1;
  if (p >= 10) return 2;
  if (p >= 3) return 3;
  if (p >= 1) return 4;
  return 5;
}
