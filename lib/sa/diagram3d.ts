// v3.10.0 (SA-22): force diagrams drawn on the members of a 3D model. Pure maths, no DOM, so
// scripts/sa-3d-results-check.ts can test it and the viewer, the calc sheet and the workbook share it.
// Each diagram is drawn in the member's own plane for that force:
//   Mz and Vy in the local x-y plane (offset along local y), My and Vz in the x-z plane (offset along local z),
//   N and T along local y (they have no plane of their own).
// Moments are drawn on the tension side: σ = −Mz·y/Iz and σ = +My·z/Iy (moment vectors, right-hand rule), so the
// tension face is −y for Mz > 0 (sagging) and +z for My > 0. Shear, axial and torsion are drawn + along y or z.
import { stationAt3, type Sa3MemberForces, type Sa3Ok, type Sa3Station } from "./frame3d";
import type { Sa3Model } from "./frame3d";

export type Q3 = "N" | "Vy" | "Vz" | "T" | "My" | "Mz";
export const Q3_LIST: { key: Q3; name: string; unit: "kN" | "kN·m"; plane: "y" | "z"; sign: 1 | -1 }[] = [
  { key: "Mz", name: "Main bending Mz", unit: "kN·m", plane: "y", sign: -1 },
  { key: "My", name: "Sideways bending My", unit: "kN·m", plane: "z", sign: 1 },
  { key: "Vy", name: "Shear Vy", unit: "kN", plane: "y", sign: 1 },
  { key: "Vz", name: "Shear Vz", unit: "kN", plane: "z", sign: 1 },
  { key: "N", name: "Axial force N", unit: "kN", plane: "y", sign: 1 },
  { key: "T", name: "Torsion T", unit: "kN·m", plane: "y", sign: 1 },
];
/** Display value in kN or kN·m from engine units (N, N·mm). */
export const shown3 = (q: Q3, v: number) => (q === "N" || q === "Vy" || q === "Vz" ? v / 1000 : v / 1e6);

/** Stations for drawing: n evenly spaced plus the points of zero shear where a moment peaks. Sorted by x. */
export function stations3(mf: Sa3MemberForces, n = 21): Sa3Station[] {
  const xs = Array.from({ length: n }, (_, i) => (mf.L * i) / (n - 1));
  for (const [k, wk] of [[1, mf.w[1]], [2, mf.w[2]]] as const) { const x = -mf.end[k] / wk; if (wk && x > 0 && x < mf.L) xs.push(x); }
  return xs.sort((a, b) => a - b).map((x) => stationAt3(mf, x));
}

export type Diagram3 = { id: string; base: number[][]; tip: number[][]; vals: number[]; peak: { i: number; v: number } };
/** Global points of one member's diagram: the member line (base) and the diagram line (tip = base + offset). `scale`
 *  is mm of offset per unit of the force (N or N·mm). The peak is the station with the largest size. */
export function diagram3(model: Sa3Model, res: Sa3Ok, id: string, q: Q3, scale: number): Diagram3 | null {
  const mf = res.members[id], b = model.members.find((m) => m.id === id);
  if (!mf || !b) return null;
  const A = model.nodes.find((n) => n.id === b.a)!, spec = Q3_LIST.find((x) => x.key === q)!;
  const dir = mf.axes[spec.plane === "y" ? 1 : 2], ex = mf.axes[0], st = stations3(mf);
  const base = st.map((s) => [A.x + ex[0] * s.x, A.y + ex[1] * s.x, A.z + ex[2] * s.x]);
  const vals = st.map((s) => s[q]);
  const tip = base.map((p, i) => p.map((c, j) => c + spec.sign * vals[i] * scale * dir[j]));
  let pk = 0; vals.forEach((v, i) => { if (Math.abs(v) > Math.abs(vals[pk])) pk = i; });
  return { id, base, tip, vals, peak: { i: pk, v: vals[pk] } };
}
/** Largest size of a force over all members (N or N·mm), for scaling. */
export const maxAbs3 = (res: Sa3Ok, q: Q3) => Math.max(0, ...Object.values(res.members).map((m) => Math.max(Math.abs(m.max[q][0]), Math.abs(m.max[q][1]))));
/** Below this a force is round-off (0.5 N or 0.5 N·m, under the 0.00 kN or kN·m shown), so nothing is drawn: a truss
 *  model's bending moments must not be blown up from noise. */
export const tiny3 = (q: Q3) => (q === "N" || q === "Vy" || q === "Vz" ? 0.5 : 500);
/** Scale so the largest diagram stands out `frac` of the model's size R (mm); 0 when the force is nowhere above round-off. */
export const scale3 = (res: Sa3Ok, q: Q3, R: number, frac = 0.15) => { const m = maxAbs3(res, q); return m > tiny3(q) ? (frac * R) / m : 0; };
