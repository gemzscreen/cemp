// v3.24.0 (SA-35): wind loads on a 3D building frame, NSCP 2015 Section 207 (which follows ASCE 7-10), directional
// procedure for the main wind-force resisting system of an enclosed or partially enclosed rigid building (207B,
// ASCE 7-10 Chapter 27, Part 1). Only the walls' horizontal pressures are worked out here; roof pressures (uplift)
// are not. Gemz to check every table value and equation number against his code copy:
// - V, the basic wind speed for the site and risk category, from Figure 207A.5-1 (typed in, km/h).
// - Kd = 0.85 for buildings (Table 207A.6-1). Kzt = 1.0 unless the site is on a hill or escarpment (207A.8).
// - Kz = 2.01 (z/zg)^(2/α) for 4.6 m ≤ z ≤ zg, taken at 4.6 m below that (Table 207B.3-1 and its notes);
//   α and zg by exposure: B 7.0 and 365.76 m, C 9.5 and 274.32 m, D 11.5 and 213.36 m (Table 207A.9-1).
// - qz = 0.613 Kz Kzt Kd V² (N/m², V in m/s; eq. 207B.3-1); qh is qz at the mean roof height h.
// - G = 0.85 for a rigid building (207A.9.1).
// - External pressure coefficients (Figure 207B.4-1): windward wall Cp = 0.8 with qz; leeward wall Cp = −0.5, −0.3,
//   −0.2 for L/B = 0–1, 2, ≥ 4 (straight line between) with qh. Internal pressure GCpi (±0.18 enclosed) acts on both
//   walls and cancels in the net horizontal force, so it is left out.
// - Each level takes the wall force from halfway down to halfway up the storeys next to it (the top level up to h),
//   p = G(0.8 qz) + G|Cp,lw| qh integrated over the height, times the building width B across the wind. The strip
//   below the first level goes straight into the supports. The level's force is shared equally by its nodes.
// - Minimum (207B.4.7): the wind force on the walls is not less than 0.77 kPa times the wall area B × h; when it is,
//   the forces are raised to it.
import type { Sa3Load, Sa3Model } from "./frame3d";

export type Exposure = "B" | "C" | "D";
export const EXPOSURE: Record<Exposure, { alpha: number; zg: number; label: string }> = {
  B: { alpha: 7.0, zg: 365.76, label: "B: urban and suburban areas, wooded areas" },
  C: { alpha: 9.5, zg: 274.32, label: "C: open terrain with scattered obstructions" },
  D: { alpha: 11.5, zg: 213.36, label: "D: flat, unobstructed areas and water surfaces" },
};
export type WindOpts = { V: number; exposure: Exposure; Kzt: number; Kd: number; G: number };
export const WIND_DEFAULT: WindOpts = { V: 240, exposure: "C", Kzt: 1, Kd: 0.85, G: 0.85 };
export type WindDir = "X" | "Z";

/** Velocity pressure exposure coefficient at height z (m). */
export function Kz(z: number, e: Exposure): number {
  const { alpha, zg } = EXPOSURE[e];
  return 2.01 * (Math.min(Math.max(z, 4.6), zg) / zg) ** (2 / alpha);
}
/** Velocity pressure (kPa) at height z (m) for V in km/h. */
export function qz(z: number, o: WindOpts): number {
  const v = o.V / 3.6;
  return (0.613 * Kz(z, o.exposure) * o.Kzt * o.Kd * v * v) / 1000;
}
/** Leeward wall Cp for L/B (Figure 207B.4-1). */
export function cpLeeward(LB: number): number {
  if (LB <= 1) return -0.5;
  if (LB <= 2) return -0.5 + 0.2 * (LB - 1);
  if (LB <= 4) return -0.3 + 0.05 * (LB - 2);
  return -0.2;
}

export type WindLevel = { y: number; z: number; from: number; to: number; Kz: number; qz: number; pw: number; F: number; nodes: string[] };
export type Wind3 =
  | { ok: true; dir: WindDir; o: WindOpts; h: number; B: number; L: number; LB: number; cpl: number; Kh: number; qh: number; pl: number;
    total: number; minimum: number; scale: number; base: number; levels: WindLevel[]; loads: Sa3Load[]; notes: string[] }
  | { ok: false; reason: string };

/** Wall wind forces along X or Z (to +X or +Z; the combinations take W reversed too). */
export function wind3(m: Sa3Model, o: WindOpts, dir: WindDir): Wind3 {
  if (!(o.V > 0)) return { ok: false, reason: "Type the basic wind speed V for the site, from Figure 207A.5-1." };
  const sup = m.supports.filter((s) => s.uy).map((s) => m.nodes.find((n) => n.id === s.node)).filter((n): n is NonNullable<typeof n> => !!n);
  if (!sup.length) return { ok: false, reason: "Add supports first: the ground is the level of the lowest support." };
  const base = Math.min(...sup.map((n) => n.y)), top = Math.max(...m.nodes.map((n) => n.y)), h = (top - base) / 1000;
  if (!(h > 0)) return { ok: false, reason: "Every node is at the ground level, so there is no wall for the wind to act on." };
  const xs = m.nodes.map((n) => n.x), zs = m.nodes.map((n) => n.z);
  const ext = (v: number[]) => (Math.max(...v) - Math.min(...v)) / 1000;
  const B = dir === "X" ? ext(zs) : ext(xs), L = dir === "X" ? ext(xs) : ext(zs);
  if (!(B > 0)) return { ok: false, reason: `The building has no width across the wind (along ${dir === "X" ? "Z" : "X"}), so there is no wall to load.` };
  const LB = L / B, cpl = cpLeeward(LB), Kh = Kz(h, o.exposure), qh = qz(h, o), pl = o.G * Math.abs(cpl) * qh;
  const byY = new Map<number, string[]>();
  for (const n of m.nodes) if (n.y > base + 1e-6) { const k = Math.round(n.y * 1000) / 1000; byY.set(k, [...(byY.get(k) ?? []), n.id]); }
  const ys = [...byY.keys()].sort((a, b) => a - b), zOf = (y: number) => (y - base) / 1000;
  // ∫ p dz over [a, b] (m) by Simpson's rule on 40 parts; p in kPa, so the result is kN per m of width
  const strip = (a: number, b: number) => {
    const n = 40, d = (b - a) / n; let s = 0;
    for (let i = 0; i <= n; i++) { const z = a + i * d, w = i === 0 || i === n ? 1 : i % 2 ? 4 : 2; s += w * (o.G * 0.8 * qz(z, o) + pl); }
    return (s * d) / 3;
  };
  const levels: WindLevel[] = ys.map((y, i) => {
    const z = zOf(y), from = i === 0 ? z / 2 : (zOf(ys[i - 1]) + z) / 2, to = i === ys.length - 1 ? z : (z + zOf(ys[i + 1])) / 2;
    return { y, z, from, to, Kz: Kz(z, o.exposure), qz: qz(z, o), pw: o.G * 0.8 * qz(z, o), F: strip(from, to) * B, nodes: byY.get(y)! };
  });
  const toGround = ys.length ? strip(0, levels[0].from) * B : 0;
  const total = levels.reduce((a, l) => a + l.F, 0) + toGround, minimum = 0.77 * B * h;
  const scale = total < minimum ? minimum / total : 1;
  const notes: string[] = [];
  if (scale > 1) notes.push(`The wall force ${total.toFixed(2)} kN is below the minimum 0.77 kPa × B × h = ${minimum.toFixed(2)} kN (207B.4.7), so every level's force is raised by ${scale.toFixed(3)}.`);
  if (h > 18.3 && LB > 0) notes.push("h is over 18 m: check whether the building is flexible (natural frequency below 1 Hz), where G is found by 207A.9.2 instead of 0.85.");
  const loads: Sa3Load[] = levels.flatMap((l) => l.nodes.map((node) => ({ node, [dir === "X" ? "Fx" : "Fz"]: (scale * l.F * 1000) / l.nodes.length, lc: "W" as const, src: "wind" as const })));
  for (const l of levels) l.F *= scale;
  return { ok: true, dir, o, h, B, L, LB, cpl, Kh, qh, pl, total: total * scale, minimum, scale, base: toGround * scale, levels, loads, notes };
}

/** The model with the panel's wind forces put in as load case W, replacing any it put in before. */
export const withWind3 = (m: Sa3Model, w: Pick<Extract<Wind3, { ok: true }>, "loads">): Sa3Model => ({ ...m, loads: [...m.loads.filter((l) => l.src !== "wind"), ...w.loads] });
export const withoutWind3 = (m: Sa3Model): Sa3Model => ({ ...m, loads: m.loads.filter((l) => l.src !== "wind") });

/** Saved panel settings (Sa3Model.wind). */
export type Wind3Ui = { open: boolean; o: WindOpts; dir: WindDir };
export const WIND3_DEFAULT: Wind3Ui = { open: false, o: WIND_DEFAULT, dir: "X" };
export function parseWind3Ui(v: unknown): Wind3Ui {
  if (!v || typeof v !== "object") return { ...WIND3_DEFAULT, o: { ...WIND_DEFAULT } };
  const r = v as Record<string, unknown>, s = (r.o && typeof r.o === "object" ? r.o : {}) as Record<string, unknown>;
  const n = (x: unknown, lo: number, hi: number, d: number) => (typeof x === "number" && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d);
  return {
    open: r.open === true, dir: r.dir === "Z" ? "Z" : "X",
    o: { V: n(s.V, 0, 500, WIND_DEFAULT.V), exposure: s.exposure === "B" || s.exposure === "D" ? s.exposure : "C", Kzt: n(s.Kzt, 1, 3, 1), Kd: n(s.Kd, 0.5, 1, 0.85), G: n(s.G, 0.5, 1.5, 0.85) },
  };
}
export const wind3ToSave = (u: Wind3Ui): Wind3Ui | undefined => (JSON.stringify(u) === JSON.stringify(WIND3_DEFAULT) ? undefined : u);
