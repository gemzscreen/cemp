// v3.9.0 (SA-21): saving 3D models. Same places as the 2D models (lib/sa/store.ts): the account table sa_models
// (its `model` column is any JSON object, so no table change), this device and .json files. A 3D model is kept in
// the engine's units (N, mm, MPa) with format "cemp-sa3/1"; the 2D lists skip these rows and the 3D lists skip 2D rows.
import { createClient } from "@/lib/supabase/client";
import { parseSeis3Ui } from "./panels";
import { parseColBars, parseRcBars } from "./store";
import { parseWind3Ui } from "./wind3d";
import { LOAD_CASES, type LoadCase } from "./combos";
import type { Sa3Model } from "./frame3d";

export const FORMAT3 = "cemp-sa3/1";
export type Saved3 = { id: string; name: string; model: Sa3Model; updated: string; where: "device" | "account" };
const LS_LIST3 = "cemp.sa.models3", LS_DRAFT3 = "cemp.sa.draft3";
const ls = () => (typeof window !== "undefined" ? window.localStorage : null);

/** A 3D model from storage or a file, checked so a bad file can't crash the page; anything unknown is dropped. */
export function parse3(x: unknown): Sa3Model | null {
  const o = (x && typeof x === "object" && "model3" in (x as object) ? (x as { model3: unknown }).model3 : x) as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || (o as { format?: unknown }).format !== FORMAT3) return null;
  const arr = (a: unknown): a is Record<string, unknown>[] => Array.isArray(a) && a.every((e) => e && typeof e === "object");
  const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const str = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 24;
  const { nodes, members, supports, loads, memberLoads } = o as Record<string, unknown>;
  if (!arr(nodes) || !arr(members) || !arr(supports) || !arr(loads) || (memberLoads != null && !arr(memberLoads))) return null;
  if (nodes.length > 2000 || members.length > 4000) return null;
  if (!nodes.every((n) => str(n.id) && num(n.x) && num(n.y) && num(n.z))) return null;
  if (!members.every((b) => str(b.id) && str(b.a) && str(b.b) && ["E", "G", "A", "Iy", "Iz", "J"].every((k) => num(b[k]) && (b[k] as number) > 0))) return null;
  const fix = (v: unknown) => (v === true ? true : num(v) && v > 0 ? v : undefined); // true = held, a number = spring (N/mm or N·mm/rad)
  const lc = (v: unknown) => (LOAD_CASES.includes(v as LoadCase) && v !== "D" ? { lc: v as LoadCase } : {});
  const pick = (r: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.flatMap((k) => (num(r[k]) && r[k] !== 0 ? [[k, r[k]]] : [])));
  return {
    nodes: nodes.map((n) => ({ id: n.id as string, x: n.x as number, y: n.y as number, z: n.z as number })),
    members: members.map((b) => ({
      id: b.id as string, a: b.a as string, b: b.b as string, E: b.E as number, G: b.G as number, A: b.A as number, Iy: b.Iy as number, Iz: b.Iz as number, J: b.J as number,
      ...(num(b.roll) && b.roll !== 0 ? { roll: b.roll } : {}), ...(b.truss === true ? { truss: true } : {}),
      ...(typeof b.sec === "string" && b.sec.length <= 40 ? { sec: b.sec } : {}),
      ...(num(b.kx) && b.kx > 0 && b.kx <= 10 ? { kx: b.kx } : {}), ...(num(b.ly) && b.ly > 0 ? { ly: b.ly } : {}), ...(num(b.lb) && b.lb > 0 ? { lb: b.lb } : {}),
      ...(b.ra === true ? { ra: true } : {}), ...(b.rb === true ? { rb: true } : {}), ...(num(b.g) && b.g > 0 && b.g < 1000 ? { g: b.g } : {}), // v3.12.0
      ...parseRcBars(b.rc), ...parseColBars(b.col), // v3.20.0
    })),
    supports: supports.filter((s) => str(s.node)).map((s) => ({ node: s.node as string,
      ...Object.fromEntries((["ux", "uy", "uz", "rx", "ry", "rz"] as const).flatMap((k) => { const v = fix(s[k]); return v != null ? [[k, v]] : []; })) })),
    loads: loads.filter((l) => str(l.node)).map((l) => ({ node: l.node as string, ...pick(l, ["Fx", "Fy", "Fz", "Mx", "My", "Mz"]), ...lc(l.lc), ...(l.src === "eq" ? { src: "eq" as const } : l.src === "wind" ? { src: "wind" as const } : {}) })),
    memberLoads: (memberLoads ?? []).filter((l) => str(l.member)).map((l) => ({ member: l.member as string, axes: l.axes === "global" ? "global" as const : "local" as const,
      // v3.12.0: point loads (at, Px, Py, Pz) and partial or trapezoidal loads (from, to, wx2, wy2, wz2); zero end values are kept
      ...(l.kind === "point" ? { kind: "point" as const, ...(num(l.at) ? { at: l.at } : {}), ...pick(l, ["Px", "Py", "Pz"]) }
        : { ...pick(l, ["wx", "wy", "wz"]), ...Object.fromEntries((["wx2", "wy2", "wz2", "from", "to"] as const).flatMap((k) => (num(l[k]) ? [[k, l[k]]] : []))) }),
      ...lc(l.lc) })),
    ...(o.selfWeight === true ? { selfWeight: true } : {}),
    // v3.18.0: the modal and seismic panel settings, checked and kept in range
    ...(o.seis && typeof o.seis === "object" ? { seis: parseSeis3Ui(o.seis) } : {}),
    ...(o.wind && typeof o.wind === "object" ? { wind: parseWind3Ui(o.wind) } : {}), // v3.24.0
    // v3.17.0: Ev (0 to 1) and ρ (1 to 1.5) set by the seismic panel
    ...(() => { const d = o.design as Record<string, unknown> | undefined; if (!d || typeof d !== "object") return {};
      const out = { ...(num(d.ev) && d.ev >= 0 && d.ev <= 1 ? { ev: d.ev } : {}), ...(num(d.rho) && d.rho >= 1 && d.rho <= 1.5 ? { rho: d.rho } : {}) };
      return Object.keys(out).length ? { design: out } : {}; })(),
  };
}
/** The object that is stored: the model with its format mark. */
export const stored3 = (m: Sa3Model) => ({ format: FORMAT3, ...m });

// ---------- this device ----------
export function deviceList3(): Saved3[] {
  try {
    const raw = JSON.parse(ls()?.getItem(LS_LIST3) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((r) => { const model = parse3(r?.model); return model && typeof r.name === "string" ? [{ id: String(r.id), name: r.name, model, updated: String(r.updated), where: "device" as const }] : []; });
  } catch { return []; }
}
export function deviceSave3(name: string, model: Sa3Model, id?: string): Saved3 {
  const list = deviceList3().filter((m) => m.id !== id && m.name !== name);
  const rec: Saved3 = { id: id ?? `d${Date.now().toString(36)}`, name, model, updated: new Date().toISOString(), where: "device" };
  ls()?.setItem(LS_LIST3, JSON.stringify([{ ...rec, model: stored3(model) }, ...list.map((r) => ({ ...r, model: stored3(r.model) }))].slice(0, 50)));
  return rec;
}
export function deviceDelete3(id: string) {
  ls()?.setItem(LS_LIST3, JSON.stringify(deviceList3().filter((m) => m.id !== id).map((r) => ({ ...r, model: stored3(r.model) }))));
}
export function draftLoad3(): { name: string; model: Sa3Model } | null {
  try { const r = JSON.parse(ls()?.getItem(LS_DRAFT3) ?? "null"); const model = parse3(r?.model); return model ? { name: typeof r.name === "string" ? r.name : "", model } : null; } catch { return null; }
}
export function draftSave3(name: string, model: Sa3Model) {
  try { ls()?.setItem(LS_DRAFT3, JSON.stringify({ name, model: stored3(model) })); } catch { /* storage full or blocked: ignore */ }
}

// ---------- account (Supabase, same owner-only table as 2D) ----------
type R<T> = { ok: true; data: T } | { ok: false; reason: string };
const fail = (e: { code?: string; message?: string }): { ok: false; reason: string } =>
  ({ ok: false, reason: typeof navigator !== "undefined" && !navigator.onLine ? "You're offline. Saved on this device instead." : e.message ?? "Couldn't reach the server." });
export async function cloudList3(): Promise<R<Saved3[]>> {
  try {
    const { data, error } = await createClient().from("sa_models").select("id,name,model,updated_at").eq("model->>format", FORMAT3).order("updated_at", { ascending: false }).limit(100);
    if (error) return fail(error);
    return { ok: true, data: (data ?? []).flatMap((r) => { const model = parse3(r.model); return model ? [{ id: r.id as string, name: r.name as string, model, updated: r.updated_at as string, where: "account" as const }] : []; }) };
  } catch (e) { return fail({ message: (e as Error).message }); }
}
export async function cloudSave3(name: string, model: Sa3Model, id?: string): Promise<R<Saved3>> {
  try {
    const sb = createClient(), row = { name, model: stored3(model) };
    const q = id ? sb.from("sa_models").update(row).eq("id", id) : sb.from("sa_models").insert(row);
    const { data, error } = await q.select("id,updated_at").single();
    if (error) return fail(error);
    return { ok: true, data: { id: data.id as string, name, model, updated: data.updated_at as string, where: "account" } };
  } catch (e) { return fail({ message: (e as Error).message }); }
}
export async function cloudDelete3(id: string): Promise<R<null>> {
  try { const { error } = await createClient().from("sa_models").delete().eq("id", id); return error ? fail(error) : { ok: true, data: null }; }
  catch (e) { return fail({ message: (e as Error).message }); }
}

// ---------- file ----------
export const toFile3 = (name: string, model: Sa3Model) =>
  new Blob([JSON.stringify({ format: FORMAT3, name, saved: new Date().toISOString(), model3: stored3(model) }, null, 1)], { type: "application/json" });
export async function fromFile3(f: File): Promise<{ name: string; model: Sa3Model } | null> {
  if (f.size > 4_000_000) return null;
  try { const j = JSON.parse(await f.text()); const model = parse3(j); return model ? { name: typeof j?.name === "string" ? j.name.slice(0, 120) : f.name.replace(/\.json$/i, ""), model } : null; } catch { return null; }
}
