// v2.11.0 Guess the Quantity. Each level is a real job priced by one of CEMP's estimating calculators
// (lib/calc/estimate.ts). The player guesses one BOM quantity; the answer is whatever the calculator returns for the
// level's inputs, so the game can never drift from the estimators. Pure TS: works offline and in the API.
import { CALCS, defaults, type Inputs } from "@/lib/calc";
import type { Field, Preset } from "@/lib/calc/core";
import { ESTIMATOR_META, CHB_PER_M2 } from "@/lib/calc/estimate";
import { BOARD_M2 } from "@/lib/calc/estimate2";

export type QtyLevel = {
  id: number; name: string; blurb: string;
  calc: string;                 // est-* calculator key
  inputs: Inputs;               // overrides on the calculator defaults (presets applied afterwards, as in the estimator)
  show: string[];               // field keys shown as the job facts; every other field is the hint
  target: string;               // BOM material key to guess
  ask: string;                  // what to guess, e.g. "40 kg cement bags"
  hint: string[];               // field keys revealed by the hint (factors, waste, cover…)
  tip?: string;                 // one rule of thumb shown with the hint (built from the calculators' constants)
};
const fx = (x: number, d = 2) => String(Math.round(x * 10 ** d) / 10 ** d);
const CUTS = "A cut that fits a 6 m bar is taken whole from it: ⌊6 / cut length⌋ pieces per bar, offcuts not reused.";

export const QTY_LEVELS: QtyLevel[] = [
  { id: 1, name: "Floor slab", blurb: "A small suspended slab for a kitchen extension.", calc: "est-slab",
    inputs: { L: 4, W: 3, t: 0.1 }, show: ["count", "L", "W", "t", "mix"], target: "cement-40kg", ask: "40 kg cement bags", hint: ["cf", "waste"],
    tip: "Volume first, add the waste, then multiply by the bags of cement per m³; round up to whole bags." },
  { id: 2, name: "CHB partition", blurb: "A 100 mm CHB wall with a door opening.", calc: "est-chb",
    inputs: { L: 5, H: 2.8, open: 2 }, show: ["count", "L", "H", "open", "size"], target: "chb-100", ask: "100 mm CHB (pcs)", hint: ["waste"],
    tip: `A 400 × 200 mm block face with joints: ${CHB_PER_M2} blocks per m² of net wall.` },
  { id: 3, name: "Plaster both faces", blurb: "Plaster the new partition walls on both sides.", calc: "est-plaster",
    inputs: { area: 50, faces: 2, th: 16 }, show: ["area", "faces", "th", "mclass"], target: "cement-40kg", ask: "40 kg cement bags", hint: ["pcf", "waste"],
    tip: "Mortar volume = area × faces × thickness, plus waste; then bags of cement per m³ of mortar." },
  { id: 4, name: "Isolated footings", blurb: "Six column footings for a two-storey house.", calc: "est-footing",
    inputs: { count: 6, L: 1.5, W: 1.5, t: 0.35, d: 12, s: 0.15 }, show: ["count", "L", "W", "t", "d", "s", "cover", "stock"], target: "rebar-12-6", ask: "12 mm bars, 6 m long (pcs)", hint: ["hook"],
    tip: `Bars each way = ⌊(size − 2 × cover) / spacing⌋ + 1, cut length = size − 2 × cover. ${CUTS}` },
  { id: 5, name: "Ground floor columns", blurb: "Four 300 × 300 mm columns, 3 m high.", calc: "est-column",
    inputs: { count: 4, b: 0.3, h: 0.3, H: 3 }, show: ["count", "b", "h", "H", "mix"], target: "cement-40kg", ask: "40 kg cement bags", hint: ["cf", "waste"],
    tip: "Volume first, add the waste, then multiply by the bags of cement per m³; round up to whole bags." },
  { id: 6, name: "Tie beam bars", blurb: "A 4 m tie beam with 2 top and 3 bottom 16 mm bars.", calc: "est-beam",
    inputs: { L: 4, b: 0.25, h: 0.4, ntop: 2, nbot: 3, d: 16 }, show: ["count", "L", "b", "h", "ntop", "nbot", "d", "ext", "stock"], target: "rebar-16-6", ask: "16 mm bars, 6 m long (pcs)", hint: [],
    tip: `Each main bar runs the beam length plus the extension at both ends. ${CUTS}` },
  { id: 7, name: "Floor tiles", blurb: "A living room floor in 600 × 600 tiles.", calc: "est-tiles",
    inputs: { area: 20, size: "600x600" }, show: ["area", "size"], target: "tile-600x600", ask: "600 × 600 tiles (pcs)", hint: ["waste"],
    tip: "One 600 × 600 tile covers 0.36 m²; add the cutting and breakage allowance and round up." },
  { id: 8, name: "Gypsum ceiling", blurb: "A 6 × 4 m bedroom ceiling on metal furring.", calc: "est-ceiling",
    inputs: { L: 6, W: 4 }, show: ["L", "W", "count"], target: "gypsum-board-12mm", ask: "12 mm gypsum boards (pcs)", hint: ["bwaste"],
    tip: `One 1.22 × 2.44 m board covers ${fx(BOARD_M2)} m²; add the board waste and round up.` },
  { id: 9, name: "Ground water tank", blurb: "A 2 × 1.5 × 1.5 m concrete cistern.", calc: "est-water-tank",
    inputs: { L: 2, W: 1.5, H: 1.5 }, show: ["L", "W", "H", "tw", "tf", "tr", "mix"], target: "cement-40kg", ask: "40 kg cement bags", hint: ["cf", "waste"],
    tip: "Walls = centreline perimeter × inside height × wall thickness; floor and roof slabs cover the outer plan. Add the waste, then bags per m³." },
  { id: 10, name: "Septic tank blocks", blurb: "A two-chamber septic tank in 150 mm CHB.", calc: "est-septic",
    inputs: { L: 2.4, W: 1.2, H: 1.5, ch: 2 }, show: ["L", "W", "H", "ch", "size"], target: "chb-150", ask: "150 mm CHB (pcs)", hint: ["chbwaste"],
    tip: `${CHB_PER_M2} blocks per m² of wall, plus the breakage allowance. Outer walls run on the centreline (inside size + one block thickness); the baffle wall spans the inside width.` },
];

export const qtyLevelById = (id: number) => QTY_LEVELS.find((l) => l.id === id) ?? QTY_LEVELS[0];

/** Same preset rule as the estimator form: a preset fills its mapped fields from the current "from" values. */
export function applyPresets(vals: Inputs, presets: Preset[] = []) {
  let v = { ...vals };
  for (const p of presets) { const hit = p.map[p.from.map((f) => String(v[f])).join("|")]; if (hit) v = { ...v, ...hit }; }
  return v;
}

export type Fact = { key: string; label: string; value: string };
const fieldText = (f: Field, v: number | string) => f.type === "select" ? (f.options.find((o) => o.value === String(v))?.label ?? String(v)) : `${v}${f.unit ? ` ${f.unit}` : ""}`;

export function levelData(lv: QtyLevel) {
  const calc = CALCS[lv.calc];
  if (!calc) throw new Error(`qty level ${lv.id}: unknown calc ${lv.calc}`);
  const inputs = applyPresets({ ...defaults(calc), ...lv.inputs }, calc.presets);
  const out = calc.compute(inputs);
  const mat = (out.materials ?? []).find((m) => m.key === lv.target);
  if (!mat) throw new Error(`qty level ${lv.id}: ${lv.calc} returns no ${lv.target}`);
  const fields: Field[] = calc.fields.filter((f) => f.type !== "text");
  const facts: Fact[] = lv.show.map((k) => fields.find((f) => f.key === k)).filter((f): f is Field => !!f).map((f) => ({ key: f.key, label: f.label, value: fieldText(f, inputs[f.key]) }));
  const hint: Fact[] = lv.hint.map((k) => fields.find((f) => f.key === k)).filter((f): f is Field => !!f).map((f) => ({ key: f.key, label: f.label, value: fieldText(f, inputs[f.key]) }));
  const meta = ESTIMATOR_META.find((e) => e.key === lv.calc);
  return { calc, inputs, out, answer: mat.qty, unit: mat.unit, name: mat.name, facts, hint, sketch: meta?.sketch ?? "" };
}

// Scoring: closeness of the guess. Counts (bags, pcs) also allow a whole-unit margin so small answers stay fair.
export const BANDS = [{ stars: 3, pct: 0.05, abs: 1 }, { stars: 2, pct: 0.15, abs: 2 }, { stars: 1, pct: 0.3, abs: 3 }];
export const HINT_MAX = 2; // using the hint caps the level at 2★

export function score(answer: number, guess: number, hinted = false) {
  const err = Math.abs(guess - answer), whole = Number.isInteger(answer);
  const pct = answer > 0 ? err / answer : err === 0 ? 0 : 1;
  let stars = 0;
  for (const b of BANDS) if (err <= Math.max(b.pct * answer, whole ? b.abs : 0) + 1e-9) { stars = b.stars; break; }
  if (hinted) stars = Math.min(stars, HINT_MAX);
  return { stars, pct, err, over: guess > answer };
}
