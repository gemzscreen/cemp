// v2.17.0 (SA-04): saving Structural Analysis models.
// - This device: localStorage (works offline; the last model is kept as a draft so a reload never loses work).
// - Account: table public.sa_models (migration 20261213120000_v2_17_0_sa_models.sql). Until that migration is applied,
//   cloud calls report "not set up" and the page keeps working with device saves only.
// - File: .json download/upload, the portable copy.
import { createClient } from "@/lib/supabase/client";
import { panelsToSave, parsePanels } from "./panels";
import type { UModel } from "./ui";
import { LOAD_CASES, type LoadCase } from "./combos";
import { BAR_SIZES, N_MAX, STIRRUP_SIZES, type RcBars } from "./rc";
import { COL_BAR_SIZES, LAYOUTS, type ColBars } from "./rccol";

export const FORMAT = "cemp-sa/1";
export type SavedModel = { id: string; name: string; model: UModel; updated: string; where: "device" | "account" };
const LS_LIST = "cemp.sa.models", LS_DRAFT = "cemp.sa.draft";

const ls = () => (typeof window !== "undefined" ? window.localStorage : null);

/** A model read from storage or a file: check the shape so a bad file can't crash the page. */
/** v3.20.0: shared with the 3D model (store3d.ts). Bars set on an RC beam, kept only when valid. */
export const parseRcBars = (v: unknown): { rc?: RcBars } => {
  if (!v || typeof v !== "object") return {};
  const o = v as Record<string, unknown>, rc: RcBars = {};
  const int = (x: unknown, ok: readonly number[]) => (typeof x === "number" && ok.includes(x) ? x : undefined);
  const n = (x: unknown) => (typeof x === "number" && Number.isInteger(x) && x >= 2 && x <= N_MAX ? x : undefined);
  const sp = typeof o.s === "number" && Number.isFinite(o.s) && o.s >= 50 && o.s <= 600 ? o.s : undefined;
  const set = { nb: n(o.nb), db: int(o.db, BAR_SIZES), nt: n(o.nt), dt: int(o.dt, BAR_SIZES), ds: int(o.ds, STIRRUP_SIZES), s: sp };
  for (const [k, x] of Object.entries(set)) if (x != null) (rc as Record<string, number>)[k] = x;
  return Object.keys(rc).length ? { rc } : {};
};
/** Column bars set on an RC column, kept only when valid. */
export const parseColBars = (v: unknown): { col?: ColBars } => {
  if (!v || typeof v !== "object") return {};
  const o = v as Record<string, unknown>, c: ColBars = {};
  const lay = LAYOUTS.some(([nf]) => nf === o.nf) ? (o.nf as number) : undefined, side = LAYOUTS.some(([, ns]) => ns === o.ns) ? (o.ns as number) : undefined;
  const set = { nf: lay, ns: side, db: typeof o.db === "number" && (COL_BAR_SIZES as readonly number[]).includes(o.db) ? o.db : undefined,
    ds: typeof o.ds === "number" && (STIRRUP_SIZES as readonly number[]).includes(o.ds) ? o.ds : undefined,
    s: typeof o.s === "number" && Number.isFinite(o.s) && o.s >= 50 && o.s <= 600 ? o.s : undefined };
  for (const [k, x] of Object.entries(set)) if (x != null) (c as Record<string, number>)[k] = x;
  return Object.keys(c).length ? { col: c } : {};
};

export function parseModel(x: unknown): UModel | null {
  const m = (x && typeof x === "object" && "format" in (x as object) ? (x as { model: unknown }).model : x) as UModel;
  if (!m || typeof m !== "object") return null;
  const arr = (a: unknown) => Array.isArray(a);
  if (!arr(m.nodes) || !arr(m.members) || !arr(m.supports) || !arr(m.loads) || !arr(m.mloads)) return null;
  const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  const str = (v: unknown) => typeof v === "string" && v.length > 0 && v.length <= 24;
  if (!m.nodes.every((n) => str(n.id) && num(n.x) && num(n.y))) return null;
  if (!m.members.every((b) => str(b.id) && str(b.a) && str(b.b) && num(b.E) && num(b.A) && num(b.I))) return null;
  if (!m.supports.every((s) => str(s.node) && ["fixed", "pin", "rollerY", "rollerX"].includes(s.kind))) return null;
  if (!m.loads.every((l) => str(l.node) && num(l.Fx) && num(l.Fy) && num(l.Mz))) return null;
  if (!m.mloads.every((l) => str(l.member) && (l.kind === "dist" ? num(l.w1) && num(l.w2) && num(l.from) : l.kind === "point" && num(l.P) && num(l.at)))) return null;
  if (m.nodes.length > 400 || m.members.length > 800) return null;
  const lc = (v: unknown) => (LOAD_CASES.includes(v as LoadCase) && v !== "D" ? { lc: v as LoadCase } : {});
  const d = m.design as { f1?: unknown; reverse?: unknown; wGrade?: unknown; ev?: unknown; rho?: unknown; alt?: unknown; crackedE?: unknown } | undefined;
  // v3.5.1: keep the seismic and ASD settings added in v3.3.0 (Ev, ρ, alternate ASD, cracked RC under E); they were dropped on save and reload.
  const designOf = (o: NonNullable<typeof d>) => ({ f1: o.f1 === 1 ? (1 as const) : (0.5 as const), reverse: o.reverse !== false,
    ...(o.wGrade === "A572-50" ? { wGrade: "A572-50" as const } : {}),
    ...(num(o.ev) && (o.ev as number) >= 0 && (o.ev as number) <= 1 ? { ev: o.ev as number } : {}),
    ...(num(o.rho) && (o.rho as number) >= 1 && (o.rho as number) <= 1.5 ? { rho: o.rho as number } : {}),
    ...(o.alt === true ? { alt: true } : {}), ...(o.crackedE === false ? { crackedE: false } : {}) });
  const rcBars = parseRcBars, colBars = parseColBars;
  const pos = (v: unknown, max: number) => typeof v === "number" && Number.isFinite(v) && v > 0 && v <= max;
  return {
    ...(m.selfWeight === true ? { selfWeight: true } : {}),
    ...(d && typeof d === "object" ? { design: designOf(d) } : {}),
    // v3.15.0: panel settings, checked and kept in range
    ...(m.panels && typeof m.panels === "object" ? (() => { const p = panelsToSave(parsePanels(m.panels)); return p ? { panels: p } : {}; })() : {}),
    nodes: m.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y })),
    members: m.members.map((b) => ({ id: b.id, a: b.a, b: b.b, E: b.E, A: b.A, I: b.I, ra: !!b.ra, rb: !!b.rb,
      ...(num(b.g) && (b.g as number) >= 0 ? { g: b.g } : {}), ...(typeof b.sec === "string" && b.sec.length <= 40 ? { sec: b.sec } : {}),
      ...(pos(b.kx, 10) ? { kx: b.kx } : {}), ...(pos(b.ly, 1000) ? { ly: b.ly } : {}), ...(pos(b.lb, 1000) ? { lb: b.lb } : {}), ...rcBars(b.rc), ...(b.rcRole === "beam" || b.rcRole === "column" ? { rcRole: b.rcRole } : {}), ...colBars(b.col) })),
    supports: m.supports.map((s) => ({ node: s.node, kind: s.kind })),
    loads: m.loads.map((l, i) => ({ key: typeof l.key === "string" ? l.key : `L${i + 1}`, node: l.node, Fx: l.Fx, Fy: l.Fy, Mz: l.Mz, ...lc(l.lc) })),
    mloads: m.mloads.map((l, i) => {
      const key = typeof l.key === "string" ? l.key : `W${i + 1}`;
      const dir = ["gY", "gX", "ly", "lx"].includes(l.dir) ? l.dir : "gY";
      return l.kind === "dist"
        ? { key, member: l.member, kind: "dist" as const, dir, w1: l.w1, w2: l.w2, from: l.from, to: typeof l.to === "number" ? l.to : null, ...lc(l.lc) }
        : { key, member: l.member, kind: "point" as const, dir, P: l.P, at: l.at, ...lc(l.lc) };
    }),
  };
}

// ---------- this device ----------
export function deviceList(): SavedModel[] {
  try {
    const raw = JSON.parse(ls()?.getItem(LS_LIST) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((r) => {
      const model = parseModel(r?.model);
      return model && typeof r.name === "string" ? [{ id: String(r.id), name: r.name, model, updated: String(r.updated), where: "device" as const }] : [];
    });
  } catch { return []; }
}
export function deviceSave(name: string, model: UModel, id?: string): SavedModel {
  const list = deviceList().filter((m) => m.id !== id && m.name !== name);
  const rec: SavedModel = { id: id ?? `d${Date.now().toString(36)}`, name, model, updated: new Date().toISOString(), where: "device" };
  ls()?.setItem(LS_LIST, JSON.stringify([rec, ...list].slice(0, 50)));
  return rec;
}
export function deviceDelete(id: string) {
  ls()?.setItem(LS_LIST, JSON.stringify(deviceList().filter((m) => m.id !== id)));
}
export function draftLoad(): { name: string; model: UModel } | null {
  try {
    const r = JSON.parse(ls()?.getItem(LS_DRAFT) ?? "null");
    const model = parseModel(r?.model);
    return model ? { name: typeof r.name === "string" ? r.name : "", model } : null;
  } catch { return null; }
}
export function draftSave(name: string, model: UModel) {
  try { ls()?.setItem(LS_DRAFT, JSON.stringify({ name, model })); } catch { /* storage full or blocked: ignore */ }
}

// ---------- account (Supabase) ----------
export type CloudResult<T> = { ok: true; data: T } | { ok: false; reason: string; notSetUp?: boolean };
const notSetUp = (e: { code?: string; message?: string }) =>
  e.code === "42P01" || e.code === "PGRST205" || /sa_models/.test(e.message ?? "") && /(does not exist|schema cache)/.test(e.message ?? "");
const fail = (e: { code?: string; message?: string }): { ok: false; reason: string; notSetUp?: boolean } =>
  notSetUp(e) ? { ok: false, notSetUp: true, reason: "Saving to your account isn't set up yet. Models are saved on this device." }
    : { ok: false, reason: typeof navigator !== "undefined" && !navigator.onLine ? "You're offline. Saved on this device instead." : e.message ?? "Couldn't reach the server." };

export async function cloudList(): Promise<CloudResult<SavedModel[]>> {
  try {
    const { data, error } = await createClient().from("sa_models").select("id,name,model,updated_at").order("updated_at", { ascending: false }).limit(100);
    if (error) return fail(error);
    return { ok: true, data: (data ?? []).flatMap((r) => { const model = parseModel(r.model); return model ? [{ id: r.id as string, name: r.name as string, model, updated: r.updated_at as string, where: "account" as const }] : []; }) };
  } catch (e) { return fail({ message: (e as Error).message }); }
}
export async function cloudSave(name: string, model: UModel, id?: string): Promise<CloudResult<SavedModel>> {
  try {
    const sb = createClient();
    const q = id ? sb.from("sa_models").update({ name, model }).eq("id", id) : sb.from("sa_models").insert({ name, model });
    const { data, error } = await q.select("id,updated_at").single();
    if (error) return fail(error);
    return { ok: true, data: { id: data.id as string, name, model, updated: data.updated_at as string, where: "account" } };
  } catch (e) { return fail({ message: (e as Error).message }); }
}
export async function cloudDelete(id: string): Promise<CloudResult<null>> {
  try {
    const { error } = await createClient().from("sa_models").delete().eq("id", id);
    return error ? fail(error) : { ok: true, data: null };
  } catch (e) { return fail({ message: (e as Error).message }); }
}

// ---------- file ----------
export function toFile(name: string, model: UModel): Blob {
  return new Blob([JSON.stringify({ format: FORMAT, name, saved: new Date().toISOString(), model }, null, 1)], { type: "application/json" });
}
export async function fromFile(f: File): Promise<{ name: string; model: UModel } | null> {
  if (f.size > 2_000_000) return null;
  try {
    const j = JSON.parse(await f.text());
    const model = parseModel(j);
    return model ? { name: typeof j?.name === "string" ? j.name.slice(0, 120) : f.name.replace(/\.json$/i, ""), model } : null;
  } catch { return null; }
}
