// Shared types and helpers for the CEMP calc library.
type FieldBase = { key: string; label: string; unit?: string; help?: string; group?: string }; // group → heading in the form
export type Field =
  | (FieldBase & { type: "number"; default: number; min?: number; step?: number })
  | (FieldBase & { type: "select"; default: string; options: { value: string; label: string }[] })
  | (FieldBase & { type: "text"; default: string; rows?: number });

export type Result = { label: string; value: number | string; unit?: string; main?: boolean };
export type Check = { label: string; ok: boolean; detail: string };
export type Table = { columns: string[]; rows: (string | number)[][]; highlight?: number[] };
/** Bill-of-materials line (estimating calculators): summed by key across a project. */
export type Material = { key: string; name: string; unit: string; qty: number };
export type CalcOutput = { results: Result[]; checks: Check[]; steps: string[]; table?: Table; materials?: Material[] };
export type Inputs = Record<string, number | string>;
/** Presets: when the "from" fields change, the mapped fields are filled (still editable). Key = from-values joined by "|". */
export type Preset = { from: string[]; map: Record<string, Record<string, number>>; label?: string };
export type Calc = { key: string; title: string; clauses: string[]; fields: Field[]; compute: (i: Inputs) => CalcOutput; presets?: Preset[] };

export const n = (v: number | string) => Number(v);
export const r = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
export const ES = 200000; // MPa

export function beta1(fc: number) {
  if (fc <= 28) return 0.85;
  if (fc >= 55) return 0.65;
  return 0.85 - (0.05 * (fc - 28)) / 7;
}
export function phiFlexure(et: number, fy: number) {
  const ety = fy / ES;
  if (et >= 0.005) return 0.9;
  if (et <= ety) return 0.65;
  return 0.65 + (0.25 * (et - ety)) / (0.005 - ety);
}
export const barArea = (db: number) => (Math.PI * db * db) / 4;


/** v3.25.0: singly reinforced rectangular section. When the steel hasn't yielded (εt < fy/Es) its stress is Es·εt, not fy:
 *  0.85f'c·b·β1·c² + 600·As·c − 600·As·d = 0 (422.2, strain compatibility). Using fy there overstates Mn. Units mm, MPa, N·mm. */
export function flexure(As: number, b: number, d: number, fc: number, fy: number) {
  const b1 = beta1(fc), cy = (As * fy) / (0.85 * fc * b * b1), ey = (0.003 * (d - cy)) / cy;
  if (ey >= fy / ES) return { a: b1 * cy, c: cy, et: ey, fs: fy, yields: true, Mn: As * fy * (d - (b1 * cy) / 2) };
  const A = 0.85 * fc * b * b1, B = 0.003 * ES * As;
  const c = (-B + Math.sqrt(B * B + 4 * A * B * d)) / (2 * A), et = (0.003 * (d - c)) / c, fs = ES * et;
  return { a: b1 * c, c, et, fs, yields: false, Mn: As * fs * (d - (b1 * c) / 2) };
}

/** v3.25.0: the one way screens and saves run a calculator. An empty box used to count as 0 (Number("") is 0), which showed
 *  answers such as "Infinity mm"; negatives gave negative quantities. No calculator input is meaningful below zero. */
export function runCalc(c: Calc, vals: Inputs): { out: CalcOutput; problem: null } | { out: null; problem: string } {
  const no = (problem: string) => ({ out: null, problem });
  for (const f of c.fields) {
    if (f.type !== "number") continue;
    const raw = vals[f.key], v = Number(raw), lo = Math.max(f.min ?? 0, 0);
    if (raw == null || String(raw).trim() === "") return no(`Fill in “${f.label}”.`);
    if (!Number.isFinite(v)) return no(`“${f.label}” must be a number (no commas or units).`);
    if (v < lo) return no(`“${f.label}” must be ${lo > 0 ? `${lo} or more` : "zero or more"}.`);
  }
  try {
    const out = c.compute(vals);
    const bad = (x: unknown) => (typeof x === "number" ? !Number.isFinite(x) : /\b(NaN|Infinity)\b/.test(String(x)));
    if (out.results.some((x) => bad(x.value) || bad(x.label)) || (out.materials ?? []).some((m) => bad(m.qty) || m.qty < 0))
      return no("These inputs don't give a real answer. Check for a zero size, spacing, strength or quantity.");
    return { out, problem: null };
  } catch (e) { return no(e instanceof Error && e.message ? `Can't work this out: ${e.message}` : "Can't work this out with these inputs."); }
}
