// v2.18.0 (SA-05): section and material library for the Structural Analysis page.
// Section properties are computed from nominal plate dimensions with root fillets and corner radii ignored
// (slightly lower A and I than the mill tables, the conservative side for deflection). scripts/sa-lib-check.ts compares
// them with the published AISC / catalogue values. Verify sizes against your supplier before ordering.
import { SECTIONS as TRUSS } from "@/lib/truss/sections";

export type Material = { key: string; name: string; E: number; gamma: number }; // MPa, kN/m³
/** Unit weights per NSCP 2015 Table 204-1 (steel 77.0, reinforced normal-weight concrete 23.6 kN/m³). */
export const MATERIALS: Material[] = [
  { key: "steel", name: "Structural steel", E: 200000, gamma: 77.0 },
  { key: "c21", name: "Concrete f′c 21 MPa", E: Math.round(4700 * Math.sqrt(21)), gamma: 23.6 },
  { key: "c28", name: "Concrete f′c 28 MPa", E: Math.round(4700 * Math.sqrt(28)), gamma: 23.6 },
  { key: "c35", name: "Concrete f′c 35 MPa", E: Math.round(4700 * Math.sqrt(35)), gamma: 23.6 },
];
export const materialBy = (k: string) => MATERIALS.find((m) => m.key === k) ?? MATERIALS[0];

export type LibSection = {
  key: string; name: string; group: "W shape" | "Square tube" | "Round pipe" | "RC rectangle";
  A: number; I: number; // mm², mm⁴ (in-plane, strong axis)
  mat: string; dims: string;
};

const IN = 25.4;
/** NSCP 2015 Sec. 503.1 (Design Wall Thickness for HSS, p. 5-43): ERW tubes and pipes are designed with 0.93 × the
 *  nominal wall (SAW with the nominal wall). The catalogue tubes are ERW; strength checks use this factor. */
export const HSS_TDES = 0.93;
/** Doubly symmetric I-section from d, bf, tw, tf (mm), strong axis, fillets ignored. */
export function iProps(d: number, bf: number, tw: number, tf: number) {
  const hw = d - 2 * tf;
  const A = 2 * bf * tf + hw * tw;
  const I = (bf * d ** 3 - (bf - tw) * hw ** 3) / 12;
  return { A, I };
}
// AISC W shapes common in PH steel yards: [name, d, bf, tw, tf] in inches (AISC Shapes Database v15/16 nominal dimensions).
export const W_IN: [string, number, number, number, number][] = [
  ["W6x9", 5.90, 3.94, 0.170, 0.215],
  ["W6x15", 5.99, 5.99, 0.230, 0.260],
  ["W8x10", 7.89, 3.94, 0.170, 0.205],
  ["W8x18", 8.14, 5.25, 0.230, 0.330],
  ["W8x31", 8.00, 8.00, 0.285, 0.435],
  ["W10x22", 10.2, 5.75, 0.240, 0.360],
  ["W10x33", 9.73, 7.96, 0.290, 0.435],
  ["W12x26", 12.2, 6.49, 0.230, 0.380],
  ["W12x35", 12.5, 6.56, 0.300, 0.520],
  ["W14x30", 13.8, 6.73, 0.270, 0.385],
  ["W16x31", 15.9, 5.53, 0.275, 0.440],
];
const W: LibSection[] = W_IN.map(([n, d, bf, tw, tf]) => {
  const p = iProps(d * IN, bf * IN, tw * IN, tf * IN);
  return { key: n, name: n.replace("x", "×"), group: "W shape", A: p.A, I: p.I, mat: "steel",
    dims: `d ${Math.round(d * IN)}, bf ${Math.round(bf * IN)}, tw ${(tw * IN).toFixed(1)}, tf ${(tf * IN).toFixed(1)} mm` };
});
// Tubes and pipes from the Truss Builder catalogue (same geometry), with I = A·r².
const TUBES: LibSection[] = TRUSS.filter((s) => s.family === "SHS" || s.family === "CHS").map((s) => ({
  key: s.key, name: s.name, group: s.family === "SHS" ? "Square tube" : "Round pipe", A: s.A, I: s.A * s.rmin ** 2, mat: "steel", dims: s.grade,
}));
/** Rectangular concrete section b×h (mm), gross properties. */
export function rcRect(b: number, h: number, fc: 21 | 28 | 35 = 21): LibSection {
  return { key: `RC${b}x${h}-${fc}`, name: `RC ${b}×${h}, f′c ${fc}`, group: "RC rectangle", A: b * h, I: (b * h ** 3) / 12, mat: `c${fc}`, dims: "gross section" };
}
const RC: LibSection[] = [[200, 300], [200, 400], [250, 400], [250, 500], [300, 450], [300, 600], [300, 300], [400, 400]].flatMap(([b, h]) => [rcRect(b, h, 21), rcRect(b, h, 28)]);

export const LIBRARY: LibSection[] = [...W, ...TUBES, ...RC];
export const GROUPS: LibSection["group"][] = ["W shape", "Square tube", "Round pipe", "RC rectangle"];
export const sectionBy = (k: string | undefined) => (k ? LIBRARY.find((s) => s.key === k) ?? null : null);

/** Member properties for the editor from a library section (E MPa, A mm², I ×10⁶ mm⁴, γ kN/m³). */
export function memberProps(s: LibSection) {
  const m = materialBy(s.mat);
  return { E: m.E, A: +s.A.toFixed(1), I: +(s.I / 1e6).toFixed(4), g: m.gamma, sec: s.key };
}

/** Self-weight of a member in kN/m from A (mm²) and γ (kN/m³). */
export const selfWeight = (A: number, gamma: number) => gamma * A * 1e-6;
