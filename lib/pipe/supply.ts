// Pipe Puzzle, water supply (v3.28.0): size the cold-water piping of a house from the meter to every outlet so each
// pipe carries its water supply fixture units (WSFU) at the lowest cost. Pure TS (no React), works offline.
//
// Rules (UPC numbering; the Revised National Plumbing Code of the Philippines is UPC-based: shown in the UI as "verify"):
// - WSFU per fixture, private use, Table 610.3: water closet 1.6 gpf gravity tank 2.5, lavatory 1.0, shower 2.0,
//   bathtub 4.0, kitchen sink 1.5, clothes washer 4.0, laundry sink 1.5, hose bibb 2.5 for the first and 1.0 for each
//   additional one. A pipe carrying k hose bibbs counts 2.5 + (k − 1) × 1.0 for them.
// - Pipe sizes from Table 610.4 for a ¾″ meter: the pressure range is the static pressure at the meter less the
//   elevation of the highest outlet (9.81 kPa per m); the length column is the first one not shorter than the developed
//   length from the meter to the most remote outlet. Every pipe, branch or main, is read from the same column (610.8).
//   With a ¾″ meter the 1¼″ row is the meter's limit, so 1½″ carries no more than 1¼″.
// - Building supply (meter to the house) not smaller than ¾″ (Table 610.4 note). Fixture branches ½″ minimum
//   (Table 610.3, every fixture here; flush valves are not used).
// Not modelled: hot water, water heater, pressure above 414 kPa (60 psi) or below 207 kPa (30 psi), flush valves, velocity.
import type { Pt } from "./index";

export const WSIZES = [15, 20, 25, 32, 40] as const; // nominal bore, mm
export type WSize = (typeof WSIZES)[number];
export const WINCH: Record<WSize, string> = { 15: "½″", 20: "¾″", 25: "1″", 32: "1¼″", 40: "1½″" };
export const PPR_OD: Record<WSize, number> = { 15: 20, 20: 25, 25: 32, 32: 40, 40: 50 }; // PPR pipe outside diameter, mm

export type WKind = "wc" | "lav" | "shower" | "tub" | "sink" | "washer" | "lsink" | "hb";
export const WFIX: Record<WKind, { name: string; tag: string; wsfu: number }> = {
  wc: { name: "Water closet (1.6 gpf tank)", tag: "WC", wsfu: 2.5 },
  lav: { name: "Lavatory", tag: "LAV", wsfu: 1 },
  shower: { name: "Shower", tag: "SH", wsfu: 2 },
  tub: { name: "Bathtub", tag: "BT", wsfu: 4 },
  sink: { name: "Kitchen sink", tag: "KS", wsfu: 1.5 },
  washer: { name: "Clothes washer", tag: "CW", wsfu: 4 },
  lsink: { name: "Laundry sink", tag: "LS", wsfu: 1.5 },
  hb: { name: "Hose bibb", tag: "HB", wsfu: 2.5 }, // first one; each additional 1.0 (see wsfuOf)
};
export const HB_EXTRA = 1;

/** Table 610.4 lengths, ft, and the same in metres. */
export const COL_FT = [40, 60, 80, 100, 150, 200] as const;
export const COL_M = COL_FT.map((f) => Math.round(f * 0.3048 * 100) / 100); // 12.19, 18.29, 24.38, 30.48, 45.72, 60.96
export type Range = "46-60" | "30-45";
export const RANGE_KPA: Record<Range, [number, number]> = { "46-60": [317, 414], "30-45": [207, 310] }; // 46/60 psi, 30/45 psi
/** Table 610.4, ¾″ meter and street service: max WSFU for the building supply and branches, by length column. */
export const CAP: Record<Range, Record<15 | 20 | 25 | 32, number[]>> = {
  "46-60": { 15: [7, 7, 6, 5, 4, 3], 20: [20, 20, 19, 17, 14, 11], 25: [39, 39, 36, 33, 28, 23], 32: [39, 39, 39, 39, 39, 39] },
  "30-45": { 15: [6, 5, 4, 3, 2, 1], 20: [16, 16, 14, 12, 9, 6], 25: [29, 25, 23, 21, 17, 15], 32: [36, 33, 31, 28, 24, 23] },
};
export const capOf = (r: Range, s: WSize, col: number) => CAP[r][(s >= 32 ? 32 : s) as 15 | 20 | 25 | 32][col];
export const MIN_SUPPLY: WSize = 20;
export const KPA_PER_M = 9.81;

/** PPR PN20 cold-water pipe, ₱/m. ½″ (20 mm), ¾″ (25 mm) and 1¼″ (38/40 mm) from the Pakyawan Guide material price
 *  list (3 m pipe ÷ 3); 1″ and 1½″ are indicative. Fittings are not counted. */
export const WPIPE_PM: Record<WSize, number> = { 15: 179 / 3, 20: 268 / 3, 25: 140, 32: 660 / 3, 40: 340 };
export const WPRICE_NOTE = "Prices: PPR PN20 pipe, ½″, ¾″ and 1¼″ from the Pakyawan Guide material price list (₱/3 m ÷ 3); 1″ and 1½″ are indicative. Fittings and valves are not counted. Check against a current canvass.";
export const WRULE_NOTE = "Rules follow the Uniform Plumbing Code Tables 610.3 and 610.4 (¾″ meter) and 610.8, which the Revised National Plumbing Code of the Philippines is based on. Many PH water districts install ½″ meters and supply below 207 kPa (30 psi): check the RNPCP edition, the water district and the local AHJ before using any figure on a real job. Hot water is not modelled.";

export type Outlet = { id: string; kind: WKind; len: number; from: string; pts: Pt[] }; // pts[0] = the fixture
export type WPipe = { id: string; name: string; len: number; from?: string; pts: Pt[]; at?: Pt; up?: boolean; supply?: boolean; vertical?: boolean };
export type SupplyLevel = {
  id: number; name: string; blurb: string; kind: "supply";
  kPa: number;   // static pressure at the meter
  rise: number;  // highest outlet above the meter, m
  outlets: Outlet[]; pipes: WPipe[];
  floors?: { y: number; label: string }[];
  best?: number;
};
export type SDesign = { size: Record<string, WSize> };
export type SCheck = { key: string; el: string; label: string; ref: string; ok: boolean; detail: string };

export type SEl = { id: string; name: string; len: number; from?: string; outlet?: Outlet; pipe?: WPipe };
export const selements = (lv: SupplyLevel): SEl[] => [
  ...lv.pipes.map((p) => ({ id: p.id, name: p.name, len: p.len, from: p.from, pipe: p })),
  ...lv.outlets.map((o) => ({ id: o.id, name: `${WFIX[o.kind].name} branch`, len: o.len, from: o.from, outlet: o })),
];
const children = (lv: SupplyLevel, id: string) => selements(lv).filter((e) => e.from === id);
/** Fixtures served through an element (itself if it is an outlet). */
export function served(lv: SupplyLevel, id: string): Outlet[] {
  const o = lv.outlets.find((x) => x.id === id);
  return o ? [o] : children(lv, id).flatMap((c) => served(lv, c.id));
}
/** WSFU carried by an element; hose bibbs count 2.5 for the first and 1.0 for each additional one. */
export function wsfuOf(lv: SupplyLevel, id: string) {
  const fx = served(lv, id), hb = fx.filter((o) => o.kind === "hb").length;
  const other = fx.filter((o) => o.kind !== "hb").reduce((s, o) => s + WFIX[o.kind].wsfu, 0);
  return Math.round((other + (hb ? WFIX.hb.wsfu + (hb - 1) * HB_EXTRA : 0)) * 10) / 10;
}
/** Developed length from the meter to the far end of an element. */
export function reachOf(lv: SupplyLevel, id: string): number {
  const e = selements(lv).find((x) => x.id === id)!;
  return Math.round(((e.from ? reachOf(lv, e.from) : 0) + e.len) * 100) / 100;
}
export function runOf(lv: SupplyLevel) {
  const far = lv.outlets.map((o) => ({ o, d: reachOf(lv, o.id) })).sort((a, b) => b.d - a.d)[0];
  return { len: far.d, to: far.o };
}
export function pressureOf(lv: SupplyLevel): { kPa: number; range: Range | null } {
  const kPa = Math.round((lv.kPa - KPA_PER_M * lv.rise) * 10) / 10;
  const range = kPa >= RANGE_KPA["46-60"][0] && kPa <= RANGE_KPA["46-60"][1] ? "46-60" : kPa >= RANGE_KPA["30-45"][0] && kPa < RANGE_KPA["46-60"][0] ? "30-45" : null;
  return { kPa, range };
}
export function columnOf(lv: SupplyLevel) {
  const L = runOf(lv).len, i = COL_M.findIndex((m) => m >= L - 1e-9);
  return { i, ft: COL_FT[i], m: COL_M[i] };
}

export function scostOf(lv: SupplyLevel, x: SDesign) {
  let total = 0, m = 0;
  for (const e of selements(lv)) { total += e.len * WPIPE_PM[x.size[e.id] ?? 15]; m += e.len; }
  return { total: Math.round(total * 100) / 100, metres: Math.round(m * 100) / 100 };
}

export function sevaluate(lv: SupplyLevel, x: SDesign) {
  const checks: SCheck[] = [];
  const p = pressureOf(lv), col = columnOf(lv), run = runOf(lv);
  if (!p.range || col.i < 0) throw new Error(`level ${lv.id}: pressure or length outside the table`);
  const colTxt = `${col.ft} ft (${col.m.toFixed(1)} m) column, ${p.range} psi`;
  for (const e of selements(lv)) {
    const s = x.size[e.id] ?? 15, w = wsfuOf(lv, e.id), cap = capOf(p.range, s, col.i);
    checks.push({ key: `${e.id}-wsfu`, el: e.id, label: `${e.name}: fixture units`, ref: "UPC Tables 610.3, 610.4", ok: w <= cap + 1e-9,
      detail: `Carries ${w} WSFU; a ${WINCH[s]} pipe on a ¾″ meter takes at most ${cap} WSFU in the ${colTxt}${s === 40 ? " (the meter limits 1½″ to the 1¼″ value)" : ""}.` });
    if (e.pipe?.supply) checks.push({ key: `${e.id}-min`, el: e.id, label: `${e.name}: ¾″ minimum`, ref: "UPC Table 610.4 note", ok: s >= MIN_SUPPLY,
      detail: s >= MIN_SUPPLY ? `${WINCH[s]}: not smaller than ¾″.` : `The building supply may not be smaller than ¾″ (20 mm nominal), whatever the load; ${WINCH[s]} chosen.` });
  }
  const tot = wsfuOf(lv, lv.pipes.find((q) => !q.from)!.id), meterCap = capOf(p.range, 32, col.i);
  checks.push({ key: "meter", el: lv.pipes.find((q) => !q.from)!.id, label: "¾″ meter", ref: "UPC Table 610.4", ok: tot <= meterCap,
    detail: `The house draws ${tot} WSFU; a ¾″ meter serves at most ${meterCap} WSFU in the ${colTxt}. Longest run ${run.len.toFixed(1)} m to the ${WFIX[run.to.kind].name.toLowerCase()}.` });
  const cost = scostOf(lv, x);
  return { pass: checks.every((c) => c.ok), checks, cost };
}
export type SResult = ReturnType<typeof sevaluate>;

/** Every rule is a lower bound on one pipe's own size, so the smallest passing size of each pipe is the optimum
 *  (cross-checked by brute force in scripts/pipe-supply-check.py). */
export function soptimum(lv: SupplyLevel): { cost: number; design: SDesign } | null {
  const x: SDesign = { size: {} };
  for (const e of selements(lv)) {
    const s = WSIZES.find((z) => { x.size[e.id] = z; return sevaluate(lv, x).checks.filter((c) => c.el === e.id && c.key !== "meter").every((c) => c.ok); });
    if (!s) return null;
    x.size[e.id] = s;
  }
  const r = sevaluate(lv, x);
  return r.pass ? { cost: r.cost.total, design: x } : null;
}
export const sbudgetOf = (lv: SupplyLevel) => (lv.best ? Math.ceil((lv.best * 1.1) / 10) * 10 : Infinity);
export const sstarsOf = (lv: SupplyLevel, r: SResult) => (!r.pass ? 0 : lv.best && r.cost.total <= lv.best * 1.02 ? 3 : r.cost.total <= sbudgetOf(lv) ? 2 : 1);
/** Opening design: every pipe ½″ (fails somewhere). */
export const sstartOf = (lv: SupplyLevel): SDesign => ({ size: Object.fromEntries(selements(lv).map((e) => [e.id, 15 as WSize])) });

import { RAW_SUPPLY } from "./supply-levels";
export const SUPPLY_LEVELS: SupplyLevel[] = RAW_SUPPLY.map((l) => ({ ...l, best: soptimum(l)?.cost }));
export const supplyLevelById = (id: number) => SUPPLY_LEVELS.find((l) => l.id === id);
