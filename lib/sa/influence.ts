// v2.27.0 (SA-14): influence lines. A 1 kN downward load is moved along the chosen members and the frame is solved
// for each position; the chosen response (a support reaction, a member's N, V or M at a section, or a node's
// movement) is recorded. Each member is sampled at the ends and midpoints of 12 equal intervals (plus the section
// itself), so areas by Simpson's rule are exact for the cubic shape between samples. Units: kN, kN·m, mm, m.
import { analyse, stationAt, type SaModel, type SaOk } from "@/lib/sa";

export type ILTarget =
  | { kind: "reaction"; node: string; comp: "Rx" | "Ry" | "Mz" }
  | { kind: "section"; member: string; x: number; comp: "N" | "V" | "M" } // x in mm from end a
  | { kind: "disp"; node: string; comp: "ux" | "uy" };
export type ILPoint = { s: number; x: number; y: number; v: number };   // s mm along the member, x, y global mm
export type IL =
  | { ok: true; members: { id: string; pts: ILPoint[] }[]; max: { v: number; member: string; s: number }; min: { v: number; member: string; s: number }; pos: number; neg: number; total: number }
  | { ok: false; reason: string };

const P = 1000; // N

function respond(r: SaOk, t: ILTarget, loadAt: { member: string; s: number } | null): number {
  if (t.kind === "reaction") { const q = r.reactions[t.node]; return q ? (t.comp === "Mz" ? q.Mz / 1e6 : q[t.comp] / 1000) : 0; }
  if (t.kind === "disp") return r.disp[t.node]?.[t.comp] ?? 0;
  const mf = r.members[t.member];
  // A load exactly at the section counts as just to the left of it (the jump in V shows between the two samples).
  const st = stationAt(mf.end, mf.loads, t.x, !(loadAt && loadAt.member === t.member && Math.abs(loadAt.s - t.x) < 1e-9));
  return t.comp === "N" ? st.N / 1000 : t.comp === "V" ? st.V / 1000 : st.M / 1e6;
}

export function influence(model: SaModel, path: string[], t: ILTarget, nInt = 12): IL {
  const base: SaModel = { ...model, loads: [], memberLoads: [] };
  const empty = analyse(base);
  if (!empty.ok) return { ok: false, reason: empty.reason };
  if (t.kind === "reaction" && !empty.reactions[t.node]) return { ok: false, reason: `Node ${t.node} has no support.` };
  if (t.kind === "section" && !empty.members[t.member]) return { ok: false, reason: `Member ${t.member} does not exist.` };
  const nodes = new Map(model.nodes.map((n) => [n.id, n]));
  const out: { id: string; pts: ILPoint[] }[] = [];
  let pos = 0, neg = 0;
  const part = (a: number, b: number, fa: number, fm: number, fb: number) => { // Simpson on [a, b], split at a sign change
    const area = ((b - a) / 6) * (fa + 4 * fm + fb) / 1000; // m
    if ((fa >= 0 && fm >= 0 && fb >= 0)) pos += area; else if (fa <= 0 && fm <= 0 && fb <= 0) neg += area;
    else { const tot = (Math.abs(fa) + 4 * Math.abs(fm) + Math.abs(fb)) * ((b - a) / 6) / 1000; pos += (tot + area) / 2; neg += (area - tot) / 2; }
  };
  for (const id of path) {
    const m = model.members.find((x) => x.id === id);
    if (!m) return { ok: false, reason: `Member ${id} does not exist.` };
    const A = nodes.get(m.a)!, B = nodes.get(m.b)!, L = Math.hypot(B.x - A.x, B.y - A.y);
    const cuts = Array.from({ length: nInt + 1 }, (_, i) => (L * i) / nInt);
    const sec = t.kind === "section" && t.member === id && t.x > 1e-9 && t.x < L - 1e-9 ? t.x : null;
    if (sec != null && !cuts.some((c) => Math.abs(c - sec) < 1e-9)) { cuts.push(sec); cuts.sort((a, b) => a - b); }
    const val = (s: number, right = false) => {
      const r = analyse({ ...base, memberLoads: [{ member: id, kind: "point", axes: "global", Py: -P, at: s }] });
      if (!r.ok) return NaN;
      if (right && t.kind === "section") { const mf = r.members[t.member], st = stationAt(mf.end, mf.loads, t.x, true); return t.comp === "N" ? st.N / 1000 : t.comp === "V" ? st.V / 1000 : st.M / 1e6; }
      return respond(r, t, { member: id, s });
    };
    const pts: ILPoint[] = [];
    const at = (s: number, v: number) => pts.push({ s, x: A.x + ((B.x - A.x) * s) / L, y: A.y + ((B.y - A.y) * s) / L, v });
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1], mid = (a + b) / 2;
      const fa = i === 0 || pts.length === 0 ? val(a, sec != null && Math.abs(a - sec) < 1e-9) : pts[pts.length - 1].v, fm = val(mid), fb = val(b);
      if (i === 0) at(a, fa);
      at(mid, fm); at(b, fb);
      part(a, b, fa, fm, fb);
      if (sec != null && Math.abs(b - sec) < 1e-9) at(b, val(b, true)); // the value just past the section
    }
    if (pts.some((p) => !Number.isFinite(p.v))) return { ok: false, reason: "The frame does not solve for a load on this member." };
    out.push({ id, pts });
  }
  let max = { v: -Infinity, member: "", s: 0 }, min = { v: Infinity, member: "", s: 0 };
  for (const m of out) for (const p of m.pts) { if (p.v > max.v) max = { v: p.v, member: m.id, s: p.s }; if (p.v < min.v) min = { v: p.v, member: m.id, s: p.s }; }
  return { ok: true, members: out, max, min, pos, neg, total: pos + neg };
}

/** Members that look like a deck (closer to horizontal than vertical), the default path. */
export const deckOf = (m: SaModel) => m.members.filter((b) => {
  const A = m.nodes.find((n) => n.id === b.a)!, B = m.nodes.find((n) => n.id === b.b)!;
  return Math.abs(B.x - A.x) >= Math.abs(B.y - A.y);
}).map((b) => b.id);

// ---- v3.19.0 (SA-36): the panel's settings, saved with the model, and the effect of the user's own live load ----
export type ILKind = ILTarget["kind"];
export const IL_COMPS: Record<ILKind, string[]> = { reaction: ["Ry", "Rx", "Mz"], section: ["M", "V", "N"], disp: ["uy", "ux"] };
export const IL_UNIT: Record<string, string> = { Ry: "kN", Rx: "kN", Mz: "kN·m", M: "kN·m", V: "kN", N: "kN", uy: "mm", ux: "mm" };
export const IL_AREA: Record<string, string> = { Ry: "kN", Rx: "kN", Mz: "kN·m", M: "kN·m", V: "kN", N: "kN", uy: "mm·m", ux: "mm·m" };
/** What the influence line panel shows. node and member may be "" (the first that fits); path null means the deck. */
export type ILUi = { open: boolean; kind: ILKind; comp: string; node: string; member: string; at: number; path: string[] | null; P: number; w: number };
export const IL_DEFAULT: ILUi = { open: false, kind: "reaction", comp: "Ry", node: "", member: "", at: 0.5, path: null, P: 0, w: 0 };

const memLen = (m: SaModel, id: string) => {
  const b = m.members.find((x) => x.id === id); if (!b) return 0;
  const A = m.nodes.find((n) => n.id === b.a), B = m.nodes.find((n) => n.id === b.b);
  return A && B ? Math.hypot(B.x - A.x, B.y - A.y) : 0;
};
/** The response and load path the settings point at, falling back to the first support, node or member that exists. */
export function ilResolve(model: SaModel, ui: ILUi): { target: ILTarget | null; path: string[]; label: string } {
  const supported = model.supports.map((s) => s.node);
  const path = (ui.path ?? deckOf(model)).filter((id) => model.members.some((m) => m.id === id));
  const comp = IL_COMPS[ui.kind].includes(ui.comp) ? ui.comp : IL_COMPS[ui.kind][0];
  let target: ILTarget | null = null;
  if (ui.kind === "section") {
    const mem = model.members.find((m) => m.id === ui.member) ?? model.members[0];
    if (mem) target = { kind: "section", member: mem.id, x: ui.at * memLen(model, mem.id), comp: comp as "N" | "V" | "M" };
  } else {
    const pool = ui.kind === "reaction" ? supported : model.nodes.map((n) => n.id);
    const node = pool.includes(ui.node) ? ui.node : pool[0] ?? "";
    if (node) target = ui.kind === "reaction" ? { kind: "reaction", node, comp: comp as "Rx" | "Ry" | "Mz" } : { kind: "disp", node, comp: comp as "ux" | "uy" };
  }
  const label = !target ? "" : target.kind === "section" ? `${target.comp} in ${target.member} at ${(target.x / 1000).toFixed(3)} m` : `${target.comp} at ${target.node}`;
  return { target, path, label };
}
/** The line for the settings, or null when the panel is shut or nothing can be drawn. */
export function ilOf(model: SaModel, ui: ILUi): { il: IL; label: string; comp: string; path: string[] } | null {
  if (!ui.open) return null;
  const r = ilResolve(model, ui);
  if (!r.target || !r.path.length) return null;
  return { il: influence(model, r.path, r.target), label: r.label, comp: r.target.comp, path: r.path };
}

/** Largest and smallest effect of one moving point load P (kN) and a uniform load w (kN/m) that can be put on any
 *  part of the path or left off: the point load sits at the largest (or smallest) ordinate, and w covers only the
 *  parts where the line has the sign wanted. Each is zero when no position helps. */
export function ilEffect(il: Extract<IL, { ok: true }>, P: number, w: number) {
  const max = P * Math.max(il.max.v, 0) + w * Math.max(il.pos, 0), min = P * Math.min(il.min.v, 0) + w * Math.min(il.neg, 0);
  return { max, min, pMax: P * Math.max(il.max.v, 0), pMin: P * Math.min(il.min.v, 0), wMax: w * Math.max(il.pos, 0), wMin: w * Math.min(il.neg, 0) };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const fin = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
/** Reads saved settings back, keeping everything in range. Ids that no longer exist fall back when the line is drawn. */
export function parseILUi(v: unknown): ILUi {
  if (!isObj(v)) return { ...IL_DEFAULT };
  const d = IL_DEFAULT;
  const kind: ILKind = v.kind === "section" || v.kind === "disp" ? v.kind : "reaction";
  const comp = typeof v.comp === "string" && IL_COMPS[kind].includes(v.comp) ? v.comp : IL_COMPS[kind][0];
  const str = (x: unknown) => (typeof x === "string" ? x.slice(0, 40) : "");
  const path = Array.isArray(v.path) ? v.path.filter((x): x is string => typeof x === "string").slice(0, 500).map((x) => x.slice(0, 40)) : null;
  return { open: typeof v.open === "boolean" ? v.open : d.open, kind, comp, node: str(v.node), member: str(v.member), at: fin(v.at, 0, 1, d.at), path, P: fin(v.P, 0, 1e6, 0), w: fin(v.w, 0, 1e6, 0) };
}
