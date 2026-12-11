// Pipe Puzzle engine (v2.13.0): size a house drainage (DWV) layout so it passes the plumbing-code sizing rules at the
// lowest material cost. Pure TS (no React), works offline and can be reused by the API and scripts.
//
// Rules (UPC numbering; the Revised National Plumbing Code of the Philippines is UPC-based: shown in the UI as "verify"):
// - Trap and trap arm not smaller than the fixture minimum (Table 702.1). Fixture units (DFU) per Table 702.1, private use.
// - Trap arm developed length within Table 1002.2 for its size; water closet ≤ 1.83 m (6 ft) flange to vent.
// - Horizontal and vertical drains carry at most the DFU of Table 703.2 (trap arms excluded). Horizontal values are
//   for 2% (¼″/ft); at 1% (⅛″/ft) the horizontal capacity is taken as 0.8 × the table value.
// - No water closet on 50 mm or smaller; 75 mm carries at most 3 water closets horizontal, 4 vertical (703.2 notes).
// - Drainage never gets smaller in the direction of flow (703).
// - Slope 2% minimum; 1% only for 100 mm and larger (708.1, AHJ approval). The level may limit the fall available.
// - Fittings: horizontal into a stack (H→V) sanitary tee or wye; horizontal into horizontal (H→H) and stack into
//   horizontal (V→H) only a wye / combination wye and ⅛ bend (706.2–706.4).
// Not modelled: vents, cleanouts, building sewer beyond the drain shown, water supply.

export const SIZES = [32, 40, 50, 75, 100, 150] as const;
export type Size = (typeof SIZES)[number];
export const INCH: Record<Size, string> = { 32: "1¼″", 40: "1½″", 50: "2″", 75: "3″", 100: "4″", 150: "6″" };

export type FixKind = "wc" | "lav" | "shower" | "tub" | "sink" | "washer" | "fd" | "ltub";
export const FIXTURES: Record<FixKind, { name: string; tag: string; dfu: number; trap: Size }> = {
  wc: { name: "Water closet (1.6 gpf tank)", tag: "WC", dfu: 3, trap: 75 },
  lav: { name: "Lavatory", tag: "LAV", dfu: 1, trap: 32 },
  shower: { name: "Shower", tag: "SH", dfu: 2, trap: 50 },
  tub: { name: "Bathtub", tag: "BT", dfu: 2, trap: 40 },
  sink: { name: "Kitchen sink", tag: "KS", dfu: 2, trap: 40 },
  washer: { name: "Clothes washer standpipe", tag: "CW", dfu: 3, trap: 50 },
  fd: { name: "Floor drain", tag: "FD", dfu: 2, trap: 50 },
  ltub: { name: "Laundry tub", tag: "LT", dfu: 2, trap: 40 },
};
/** Table 703.2 maximum DFU (trap arms excluded). Horizontal at 2% slope. */
export const HCAP: Record<Size, number> = { 32: 1, 40: 1, 50: 8, 75: 35, 100: 216, 150: 720 };
export const VCAP: Record<Size, number> = { 32: 1, 40: 2, 50: 16, 75: 48, 100: 256, 150: 1380 };
/** Table 1002.2 trap arm maximum developed length, m (30″, 42″, 60″, 72″, 120″, 120″). */
export const ARM_MAX: Record<Size, number> = { 32: 0.76, 40: 1.07, 50: 1.52, 75: 1.83, 100: 3.05, 150: 3.05 };
export const WC_ARM_MAX = 1.83;
export const SLOPE_FACTOR_1PCT = 0.8;

export type Fit = "tee" | "wye";
export const FIT_NAME: Record<Fit, string> = { tee: "Sanitary tee", wye: "Wye + ⅛ bend" };
export type Join = "hh" | "hv" | "vh";
export const JOIN_NAME: Record<Join, string> = { hh: "horizontal into horizontal", hv: "horizontal into stack", vh: "stack into horizontal" };
export const allowed = (j: Join, f: Fit) => f === "wye" || j === "hv";

/** uPVC S-1000 prices, ₱. 50–150 mm from the Pakyawan Guide material price list (3 m pipe ÷ 3);
 *  32/40 mm and the 50 mm wye are indicative. Junction fitting priced at the size of the pipe it joins into. */
export const PIPE_PM: Record<Size, number> = { 32: 40, 40: 50, 50: 70, 75: 140, 100: 560 / 3, 150: 400 };
export const FIT_PRICE: Record<Fit, Record<Size, number>> = {
  tee: { 32: 20, 40: 25, 50: 36, 75: 70, 100: 138, 150: 592 },
  wye: { 32: 30, 40: 40, 50: 55, 75: 81, 100: 165, 150: 637 },
};
export const PRICE_NOTE = "Prices: uPVC S-1000 sanitary pipe and fittings, 50–150 mm from the Pakyawan Guide material price list (pipe ₱/3 m ÷ 3); 32/40 mm and the 50 mm wye are indicative. Check against a current canvass.";
export const RULE_NOTE = "Rules follow the Uniform Plumbing Code (Tables 702.1, 703.2, 1002.2; 706, 708.1), which the Revised National Plumbing Code of the Philippines is based on. Check the RNPCP edition and the local AHJ before using any figure on a real job. Vents and cleanouts are not modelled.";

export type Pt = [number, number];
export type Fixture = { id: string; kind: FixKind; arm: number; into: string; pts: Pt[] };
export type Seg = { id: string; name: string; dir: "h" | "v"; len: number; into?: string; pts: Pt[]; out?: string; at?: Pt /* label anchor */ };
export type PipeLevel = {
  id: number; name: string; blurb: string;
  fixtures: Fixture[]; segs: Seg[];
  fall?: { segs: string[]; max: number; note: string };
  floors?: { y: number; label: string }[];
  best?: number; // cheapest passing cost, filled by optimum() at load (see levels.ts)
};
export type Design = { size: Record<string, Size>; slope: Record<string, 1 | 2>; fit: Record<string, Fit> };
export type Check = { key: string; el: string; label: string; ref: string; ok: boolean; detail: string };

type El = { id: string; name: string; dir: "h" | "v"; len: number; into?: string; fixture?: Fixture; seg?: Seg };
export const elements = (lv: PipeLevel): El[] => [
  ...lv.fixtures.map((f) => ({ id: f.id, name: `${FIXTURES[f.kind].name} trap arm`, dir: "h" as const, len: f.arm, into: f.into, fixture: f })),
  ...lv.segs.map((s) => ({ id: s.id, name: s.name, dir: s.dir, len: s.len, into: s.into, seg: s })),
];
export function joinOf(lv: PipeLevel, id: string): Join | null {
  const e = elements(lv).find((x) => x.id === id);
  const d = e?.into ? lv.segs.find((s) => s.id === e.into) : undefined;
  if (!e || !d) return null;
  if (e.dir === "h") return d.dir === "h" ? "hh" : "hv";
  return d.dir === "h" ? "vh" : null; // stack into stack = same pipe, no fitting
}
/** Elements feeding a segment directly. */
const feeders = (lv: PipeLevel, id: string) => elements(lv).filter((e) => e.into === id);
/** DFU and water closets carried by a segment (everything upstream of its outlet). */
export function load(lv: PipeLevel, id: string): { dfu: number; wc: number } {
  const f = lv.fixtures.find((x) => x.id === id);
  if (f) return { dfu: FIXTURES[f.kind].dfu, wc: f.kind === "wc" ? 1 : 0 };
  return feeders(lv, id).reduce((a, e) => { const l = load(lv, e.id); return { dfu: a.dfu + l.dfu, wc: a.wc + l.wc }; }, { dfu: 0, wc: 0 });
}
/** Segments in flow order (every feeder before the segment it feeds). */
export function flowOrder(lv: PipeLevel): string[] {
  const out: string[] = [], seen = new Set<string>();
  const visit = (id: string) => { if (seen.has(id)) return; seen.add(id); feeders(lv, id).forEach((e) => visit(e.id)); out.push(id); };
  elements(lv).forEach((e) => visit(e.id));
  return out;
}

export function costOf(lv: PipeLevel, x: Design) {
  let pipe = 0, fits = 0, m = 0;
  const lines: { id: string; size: Size; len: number; pipe: number; fit?: Fit; fitCost: number }[] = [];
  for (const e of elements(lv)) {
    const s = x.size[e.id] ?? 50, p = e.len * PIPE_PM[s];
    const j = joinOf(lv, e.id), f = j ? x.fit[e.id] ?? "tee" : undefined;
    const fc = f ? FIT_PRICE[f][x.size[e.into!] ?? 50] : 0;
    pipe += p; fits += fc; m += e.len;
    lines.push({ id: e.id, size: s, len: e.len, pipe: p, fit: f, fitCost: fc });
  }
  const r = (v: number) => Math.round(v * 100) / 100;
  return { pipe: r(pipe), fits: r(fits), total: r(pipe + fits), metres: r(m), lines };
}

export const fallOf = (lv: PipeLevel, x: Design) => (lv.fall ? lv.fall.segs.reduce((a, id) => a + (lv.segs.find((s) => s.id === id)!.len * (x.slope[id] ?? 2)) / 100, 0) : 0);

export function evaluate(lv: PipeLevel, x: Design) {
  const checks: Check[] = [];
  const add = (c: Check) => checks.push(c);
  for (const f of lv.fixtures) {
    const fx = FIXTURES[f.kind], s = x.size[f.id] ?? 50, lim = f.kind === "wc" ? WC_ARM_MAX : ARM_MAX[s];
    add({ key: `${f.id}-trap`, el: f.id, label: `${fx.name}: trap arm size`, ref: "UPC Table 702.1", ok: s >= fx.trap,
      detail: `${s} mm chosen; minimum trap and trap arm for a ${fx.name.toLowerCase()} is ${fx.trap} mm (${INCH[fx.trap]}).` });
    add({ key: `${f.id}-arm`, el: f.id, label: `${fx.name}: trap arm length`, ref: f.kind === "wc" ? "UPC 1002.2 (water closet 1.83 m)" : "UPC Table 1002.2", ok: f.arm <= lim + 1e-9,
      detail: `${f.arm.toFixed(2)} m trap to vent; limit ${lim.toFixed(2)} m for ${f.kind === "wc" ? "a water closet" : `a ${s} mm arm`}.` });
  }
  for (const sg of lv.segs) {
    const s = x.size[sg.id] ?? 50, sl = sg.dir === "h" ? x.slope[sg.id] ?? 2 : 0, { dfu, wc } = load(lv, sg.id);
    const cap = sg.dir === "v" ? VCAP[s] : sl === 1 ? Math.floor(HCAP[s] * SLOPE_FACTOR_1PCT) : HCAP[s];
    add({ key: `${sg.id}-dfu`, el: sg.id, label: `${sg.name}: fixture units`, ref: "UPC Table 703.2", ok: dfu <= cap,
      detail: `Carries ${dfu} DFU; a ${s} mm ${sg.dir === "v" ? "vertical pipe" : `horizontal drain at ${sl}%`} takes at most ${cap} DFU${sl === 1 ? ` (0.8 × ${HCAP[s]})` : ""}.` });
    if (wc) {
      const wmax = s <= 50 ? 0 : s === 75 ? (sg.dir === "v" ? 4 : 3) : Infinity;
      add({ key: `${sg.id}-wc`, el: sg.id, label: `${sg.name}: water closets`, ref: "UPC Table 703.2 notes", ok: wc <= wmax,
        detail: `${wc} water closet(s) drain through it. ${s <= 50 ? "No water closet may discharge into 50 mm or smaller." : s === 75 ? `A 75 mm ${sg.dir === "v" ? "stack takes up to 4" : "horizontal drain takes up to 3"}.` : "No limit at 100 mm and up."}` });
    }
    if (sg.dir === "h") add({ key: `${sg.id}-slope`, el: sg.id, label: `${sg.name}: slope`, ref: "UPC 708.1", ok: sl === 2 || s >= 100,
      detail: sl === 2 ? "2% (¼″ per foot): the standard minimum." : `1% (⅛″ per foot) is allowed only for 100 mm and larger, with AHJ approval; this pipe is ${s} mm.` });
    const up = feeders(lv, sg.id).map((e) => ({ e, s: x.size[e.id] ?? 50 })).filter((u) => u.s > s);
    add({ key: `${sg.id}-dir`, el: sg.id, label: `${sg.name}: no reduction in the direction of flow`, ref: "UPC 703", ok: !up.length,
      detail: up.length ? `${s} mm is smaller than ${up.map((u) => `${u.e.name} (${u.s} mm)`).join(", ")} feeding it.` : `${s} mm, not smaller than anything feeding it.` });
  }
  for (const e of elements(lv)) {
    const j = joinOf(lv, e.id); if (!j) continue;
    const f = x.fit[e.id] ?? "tee", d = lv.segs.find((s) => s.id === e.into)!;
    add({ key: `${e.id}-fit`, el: e.id, label: `${e.name} → ${d.name}: fitting`, ref: j === "hv" ? "UPC 706.2" : j === "hh" ? "UPC 706.3" : "UPC 706.4", ok: allowed(j, f),
      detail: `${FIT_NAME[f]} for ${JOIN_NAME[j]}. ${j === "hv" ? "A sanitary tee or a wye is allowed." : "Only a wye or combination wye and ⅛ bend; a sanitary tee is not allowed here."}` });
  }
  if (lv.fall) {
    const fall = fallOf(lv, x);
    add({ key: "fall", el: lv.fall.segs[0], label: "Fall available to the sewer", ref: "Site levels", ok: fall <= lv.fall.max + 1e-9,
      detail: `${lv.fall.note} Drop used ${fall.toFixed(2)} m of ${lv.fall.max.toFixed(2)} m available.` });
  }
  const cost = costOf(lv, x);
  return { pass: checks.every((c) => c.ok), checks, cost };
}
export type Result = ReturnType<typeof evaluate>;

/** Cheapest passing design. Every rule only sets a lower bound on a size, and the bounds rise with the sizes upstream,
 *  so the smallest size that passes, chosen in flow order, is optimal for a given set of slopes; slopes on the
 *  fall-limited segments are tried in every combination. Fittings: the cheapest allowed one. Cross-checked by brute
 *  force in scripts/pipe-check.py. */
export function optimum(lv: PipeLevel): { cost: number; design: Design } | null {
  const fallSegs = lv.fall?.segs ?? [];
  let best: { cost: number; design: Design } | null = null;
  for (let mask = 0; mask < 1 << fallSegs.length; mask++) {
    const x: Design = { size: {}, slope: {}, fit: {} };
    lv.segs.forEach((s) => { if (s.dir === "h") x.slope[s.id] = 2; });
    fallSegs.forEach((id, k) => { x.slope[id] = mask & (1 << k) ? 1 : 2; });
    let ok = true;
    for (const id of flowOrder(lv)) {
      const pick = SIZES.find((s) => { x.size[id] = s; return evaluate(lv, { ...x }).checks.filter((c) => c.el === id && !c.key.endsWith("-fit")).every((c) => c.ok); });
      if (!pick) { ok = false; break; }
      x.size[id] = pick;
    }
    if (!ok) continue;
    for (const e of elements(lv)) { const j = joinOf(lv, e.id); if (j) x.fit[e.id] = allowed(j, "tee") ? "tee" : "wye"; }
    const r = evaluate(lv, x);
    if (r.pass && (!best || r.cost.total < best.cost)) best = { cost: r.cost.total, design: JSON.parse(JSON.stringify(x)) };
  }
  return best;
}
export const budgetOf = (lv: PipeLevel) => (lv.best ? Math.ceil((lv.best * 1.1) / 10) * 10 : Infinity);
export const starsOf = (lv: PipeLevel, r: Result) => (!r.pass ? 0 : lv.best && r.cost.total <= lv.best * 1.02 ? 3 : r.cost.total <= budgetOf(lv) ? 2 : 1);

/** Opening design: every pipe 50 mm at 2% with sanitary tees (usually fails somewhere). */
export function startOf(lv: PipeLevel): Design {
  const x: Design = { size: {}, slope: {}, fit: {} };
  for (const e of elements(lv)) { x.size[e.id] = 50; if (joinOf(lv, e.id)) x.fit[e.id] = "tee"; }
  lv.segs.forEach((s) => { if (s.dir === "h") x.slope[s.id] = 2; });
  return x;
}

import { RAW_LEVELS } from "./levels";
/** Levels with the cheapest passing cost filled in (computed once, offline-safe). */
export const PIPE_LEVELS: PipeLevel[] = RAW_LEVELS.map((l) => ({ ...l, best: optimum(l)?.cost }));
export const pipeLevelById = (id: number) => PIPE_LEVELS.find((l) => l.id === id) ?? PIPE_LEVELS[0];
