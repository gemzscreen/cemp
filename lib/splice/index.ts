// Splice Zone engine (v3.27.0): place lap splices where the code and good practice allow them, with as little lap steel as possible.
// Pure TS (no React), works offline and in scripts. Distances in mm along the member from its left (or bottom) end.
//
// Code rules (NSCP 2015, numbered as ACI 318-14 + 400):
// - Lap length at least Class B = 1.3 ld (425.5.2.1); ld from the general equation (425.4.2.3) in lib/calc, so the game and the tool always agree.
// - Special moment frame beams: no lap inside a joint or within 2h of the column face, and hoops along the lap at no more than d/4 or 100 mm (418.6.3.3).
// - Special moment frame columns: the whole lap inside the center half of the clear height (418.7.4), with the closer hoops along it. The game asks for
//   the smaller of a quarter of the least side, 6 db and 100 mm (418.7.5.3 allows up to 150 mm with close tie legs).
// Practice rule (not a code clause, the UI says so): lap a beam or slab bar only where gravity load uses it at 50% or less.
//   The bending shapes use the ACI/NSCP moment coefficients (406.5): the bar is taken as fully used at its largest moment.
// Drawing rules: no piece longer than the stock bar; where a level has two groups of bars, their laps may not share the same stretch.
import { CALCS, defaults } from "../calc";
import { LEVELS } from "./levels";

export type Joint = [number, number]; // from, to
export type Span = { a: number; b: number; neg: [number, number]; pos: [number, number] }; // support centers + end-moment coefficients (× wL²)
export type Run = { id: string; name: string; face: "top" | "bottom" | "column"; db: number; count: number; cb: number; group?: string };
export type SpliceLevel = {
  id: number; name: string; blurb: string; tip: string;
  kind: "beam" | "slab" | "column"; seismic: boolean;
  length: number; h: number; b: number; fc: number; fy: number; stock: number;
  joints: Joint[]; spans: Span[]; runs: Run[];
  best?: number;
};
export type Lap = { at: number; len: number; hoop: number }; // center, length, hoop spacing along the lap
export type Design = Record<string, Lap[]>;
export type Check = { key: string; run: string; lap: number | null; ok: boolean; label: string; detail: string; ref: string };
export type Result = { pass: boolean; checks: Check[]; cost: number; kg: number; hoops: number };

export const STEP = 50;                       // mm, positions and lengths
export const HOOPS = [75, 100, 150, 200] as const;
export const STEEL_KG = 60, HOOP_EACH = 45;   // ₱
export const MAX_LAPS = 5, MAX_USE = 0.5;
export const PRICE_NOTE = "Prices are for the game: steel ₱60/kg, one hoop in place ₱45.";
export const RULE_NOTE = "Lap length, seismic zones and hoop spacing follow NSCP 2015 Sections 425.5.2, 418.6.3 and 418.7.4 (check your own copy). The 50% rule is good practice, not a code clause. Real plans also check shear, bar cut-offs and congestion.";
export const kgm = (db: number) => (db * db) / 162.2;
const nf = (x: number) => Math.round(x).toLocaleString("en-PH");
export const m = (x: number) => (x / 1000).toFixed(2);

export { LEVELS as SPLICE_LEVELS };
export const spliceLevelById = (id: number) => LEVELS.find((l) => l.id === id) ?? LEVELS[0];

/** Class B lap from the shared calculator, mm (not rounded up). */
export function lapNeeded(lv: SpliceLevel, r: Run): number {
  const c = CALCS["dev-length-tension"];
  const out = c.compute({ ...defaults(c), db: r.db, fy: lv.fy, fc: lv.fc, cb: r.cb, top: r.face === "top" && lv.h - r.cb > 300 ? "1.3" : "1" });
  return Number(out.results.find((x) => x.label.startsWith("Class B"))!.value);
}
export const effDepth = (lv: SpliceLevel, r: Run) => lv.h - r.cb;
/** Largest hoop spacing allowed along a lap; null = nothing special to check. */
export function hoopLimit(lv: SpliceLevel, r: Run): number | null {
  if (!lv.seismic) return null;
  return lv.kind === "column" ? Math.min(Math.min(lv.b, lv.h) / 4, 6 * r.db, 100) : Math.min(effDepth(lv, r) / 4, 100);
}
/** Hoops the lap needs beyond nothing: one at each end and in between. */
export const hoopCount = (l: Lap) => Math.ceil(l.len / l.hoop) + 1;

/** Moment coefficient (× wL²) at x for one face; positive = that face is in tension. */
function moment(lv: SpliceLevel, face: Run["face"], x: number): number {
  const s = lv.spans.find((q) => x >= q.a && x <= q.b);
  if (!s) return 0;
  const L = s.b - s.a, k = (x - s.a) / L, L2 = (L / 1000) ** 2;
  const [ml, mr] = face === "top" ? s.neg : s.pos;
  const M = (k * (1 - k)) / 2 - ml * (1 - k) - mr * k; // sagging +
  return Math.max(0, face === "top" ? -M : M) * L2;
}
const peaks = new Map<string, number>();
/** Share of the bar's strength used by gravity bending at x, 0 to 1. Column bars: sway bending, largest at both ends of each storey. */
export function useAt(lv: SpliceLevel, face: Run["face"], x: number): number {
  if (lv.kind === "column") {
    const c = clear(lv).find(([a, b]) => x >= a && x <= b);
    return c ? Math.abs((2 * (x - c[0])) / (c[1] - c[0]) - 1) : 1;
  }
  const key = `${lv.id}|${face}`;
  if (!peaks.has(key)) { let p = 0; for (let q = 0; q <= lv.length; q += 10) p = Math.max(p, moment(lv, face, q)); peaks.set(key, p || 1); }
  return moment(lv, face, x) / peaks.get(key)!;
}
/** Clear stretches between joints. */
export function clear(lv: SpliceLevel): Joint[] {
  const out: Joint[] = []; let p = 0;
  for (const [a, b] of lv.joints) { if (a > p) out.push([p, a]); p = b; }
  if (p < lv.length) out.push([p, lv.length]);
  return out;
}
/** Stretches where the code bars any lap (seismic levels only). */
export function barred(lv: SpliceLevel): Joint[] {
  if (!lv.seismic) return [];
  if (lv.kind === "column") return [...clear(lv).flatMap(([a, b]): Joint[] => [[a, a + (b - a) / 4], [b - (b - a) / 4, b]]), ...lv.joints];
  return lv.joints.map(([a, b]): Joint => [Math.max(0, a - 2 * lv.h), Math.min(lv.length, b + 2 * lv.h)]);
}
const EPS = 1e-6;
const hits = (a: number, b: number, z: Joint[]) => z.some(([p, q]) => a < q - EPS && b > p + EPS);
/** Highest use anywhere along a lap (checked every 10 mm and at both ends). */
export function useOver(lv: SpliceLevel, face: Run["face"], a: number, b: number): number {
  let u = Math.max(useAt(lv, face, a), useAt(lv, face, b));
  for (let x = Math.ceil(a / 10) * 10; x < b; x += 10) u = Math.max(u, useAt(lv, face, x));
  return u;
}
export const ends = (l: Lap): Joint => [l.at - l.len / 2, l.at + l.len / 2];
/** Cut lengths of one run, in order. */
export function pieces(lv: SpliceLevel, laps: Lap[]): number[] {
  const s = [...laps].sort((a, b) => a.at - b.at), out: number[] = []; let from = 0;
  for (const l of s) { out.push(ends(l)[1] - from); from = ends(l)[0]; }
  out.push(lv.length - from);
  return out;
}

export function costOf(lv: SpliceLevel, d: Design) {
  let kg = 0, hoops = 0;
  for (const r of lv.runs) for (const l of d[r.id] ?? []) { kg += (l.len / 1000) * kgm(r.db) * r.count; if (lv.seismic) hoops += hoopCount(l); }
  return { kg, hoops, cost: kg * STEEL_KG + hoops * HOOP_EACH };
}

export function evaluate(lv: SpliceLevel, d: Design): Result {
  const checks: Check[] = [], zones = barred(lv);
  for (const r of lv.runs) {
    const laps = [...(d[r.id] ?? [])].sort((a, b) => a.at - b.at), need = lapNeeded(lv, r), lim = hoopLimit(lv, r);
    const add = (c: Omit<Check, "run">) => checks.push({ run: r.id, ...c });
    laps.forEach((l, i) => {
      const [a, b] = ends(l), who = `${r.name}, lap ${i + 1}`;
      add({ key: `${r.id}-${i}-len`, lap: i, ok: l.len >= need - EPS, label: `${who}: length`, detail: `${nf(l.len)} mm. Class B needs ${nf(need)} mm.`, ref: "NSCP 425.5.2" });
      if (a < -EPS || b > lv.length + EPS) add({ key: `${r.id}-${i}-end`, lap: i, ok: false, label: `${who}: runs off the member`, detail: "Move it so the whole lap is inside.", ref: "Drawing" });
      if (lv.seismic) add(lv.kind === "column"
        ? { key: `${r.id}-${i}-zone`, lap: i, ok: !hits(a, b, zones), label: `${who}: center half`, detail: `The lap runs from ${m(a)} to ${m(b)} m. It must stay inside the center half of one storey's clear height.`, ref: "NSCP 418.7.4" }
        : { key: `${r.id}-${i}-zone`, lap: i, ok: !hits(a, b, zones), label: `${who}: clear of the hinge zones`, detail: `The lap runs from ${m(a)} to ${m(b)} m. It may not enter a joint or come within 2h = ${nf(2 * lv.h)} mm of a column face.`, ref: "NSCP 418.6.3.3" });
      else if (hits(a, b, lv.joints)) add({ key: `${r.id}-${i}-zone`, lap: i, ok: r.face === "bottom", label: `${who}: over a support`, detail: r.face === "bottom" ? "Bottom bars may lap over the support in an ordinary frame." : "Top bars pull hardest here.", ref: "Good practice" });
      if (lv.kind !== "column") { const u = useOver(lv, r.face, a, b); add({ key: `${r.id}-${i}-use`, lap: i, ok: u <= MAX_USE + EPS, label: `${who}: bar not working hard`, detail: `Gravity load uses up to ${Math.round(u * 100)}% of the bar along this lap. The limit in this game is 50%.`, ref: "Good practice" }); }
      if (lim != null) add({ key: `${r.id}-${i}-hoop`, lap: i, ok: l.hoop <= lim + EPS, label: `${who}: hoops along the lap`, detail: `${l.hoop} mm spacing. The limit is ${nf(Math.floor(lim))} mm.`, ref: lv.kind === "column" ? "NSCP 418.7.4 · 418.7.5.3" : "NSCP 418.6.3.3" });
      if (i && a < ends(laps[i - 1])[1] - EPS) add({ key: `${r.id}-${i}-self`, lap: i, ok: false, label: `${who}: overlaps the one before it`, detail: "Two laps of the same bar cannot share a stretch.", ref: "Drawing" });
    });
    const p = pieces(lv, laps), long = Math.max(...p);
    add({ key: `${r.id}-stock`, lap: null, ok: long <= lv.stock + EPS, label: `${r.name}: pieces fit the stock bar`, detail: `Pieces: ${p.map(m).join(", ")} m. Stock is ${m(lv.stock)} m.`, ref: "Drawing" });
  }
  const g = lv.runs.filter((r) => r.group);
  for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (g[i].group === g[j].group) {
    const clash = (d[g[i].id] ?? []).some((x) => (d[g[j].id] ?? []).some((y) => hits(...ends(x), [ends(y)])));
    checks.push({ key: `${g[j].id}-stagger`, run: g[j].id, lap: null, ok: !clash, label: `${g[i].name} and ${g[j].name}: staggered`, detail: clash ? "Their laps share a stretch, so every bar is lapped at the same place." : "No more than half the bars lap at any one place.", ref: "Drawing note" });
  }
  const c = costOf(lv, d);
  return { pass: checks.every((q) => q.ok), checks, ...c };
}

const up = (x: number) => Math.ceil(x / STEP - EPS) * STEP;
/** Fewest laps, shortest lap and widest hoops that pass. Laps go as far along as the stock bar reaches (greedy), which gives the fewest. */
export function optimum(lv: SpliceLevel): { design: Design; cost: number } | null {
  const design: Design = {}, zones = barred(lv);
  for (const r of lv.runs) {
    const len = up(lapNeeded(lv, r)), lim = hoopLimit(lv, r), hoop = lim == null ? 200 : Math.max(...HOOPS.filter((h) => h <= lim)), laps: Lap[] = [];
    const taken = lv.runs.filter((q) => q !== r && q.group && q.group === r.group).flatMap((q) => (design[q.id] ?? []).map(ends));
    const fits = (at: number) => { const [a, b] = [at - len / 2, at + len / 2]; return a >= 0 && b <= lv.length && !hits(a, b, zones) && !hits(a, b, taken) && (lv.seismic || r.face === "bottom" || !hits(a, b, lv.joints)) && (lv.kind === "column" || useOver(lv, r.face, a, b) <= MAX_USE + EPS); };
    let from = 0;
    while (lv.length - from > lv.stock + EPS) {
      let at = Math.floor((from + lv.stock - len / 2) / STEP + EPS) * STEP;
      const low = (laps.at(-1)?.at ?? -Infinity) + len;
      while (at >= low && at > 0 && !fits(at)) at -= STEP;
      if (at < low || at <= 0 || laps.length >= MAX_LAPS) return null;
      laps.push({ at, len, hoop }); from = at - len / 2;
    }
    // Same cost, better looking: slide each lap to where the bar works least, as long as the pieces still fit the stock.
    for (let pass = 0; pass < 6 && lv.kind !== "column"; pass++) laps.forEach((l, i) => {
      const lo = i ? laps[i - 1].at + len : 0, hi = laps[i + 1]?.at ?? lv.length, from0 = i ? laps[i - 1].at - len / 2 : 0, next = laps[i + 1] ? laps[i + 1].at + len / 2 : lv.length;
      let best = l.at, u = useOver(lv, r.face, ...ends(l));
      for (let at = up(lo); at <= hi - (laps[i + 1] ? len : 0); at += STEP) {
        if (at + len / 2 - from0 > lv.stock + EPS || next - (at - len / 2) > lv.stock + EPS || !fits(at)) continue;
        const v = useOver(lv, r.face, at - len / 2, at + len / 2);
        if (u > 0.1 && v < u - 1e-9) { u = v; best = at; }
      }
      l.at = best;
    });
    design[r.id] = laps;
  }
  return { design, cost: costOf(lv, design).cost };
}
export const bestOf = (lv: SpliceLevel) => lv.best ?? optimum(lv)?.cost ?? 0;
export const budgetOf = (lv: SpliceLevel) => Math.ceil((bestOf(lv) * 1.25) / 10) * 10;
export const starsOf = (lv: SpliceLevel, r: Result) => (!r.pass ? 0 : r.cost <= bestOf(lv) * 1.02 + EPS ? 3 : r.cost <= budgetOf(lv) + EPS ? 2 : 1);
export const newLap = (lv: SpliceLevel, at: number): Lap => ({ at: Math.round(at / STEP) * STEP, len: 600, hoop: 150 });
/** Starting layout: no laps yet, so the first job is to see why the bar does not fit the stock length. */
export const startOf = (lv: SpliceLevel): Design => Object.fromEntries(lv.runs.map((r) => [r.id, []]));
