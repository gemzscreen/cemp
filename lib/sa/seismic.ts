// v2.26.0 (SA-13): NSCP 2015 Section 208 static lateral force procedure for a 2D frame: seismic coefficients,
// period (Method A, or Method B from the modal analysis with the 208 cap), design base shear with its upper and
// lower limits, the top force Ft and the vertical distribution Fx, turned into joint loads in load case E.
// Seismic weight comes from the same mass source as the modal analysis (self-weight, D, a share of L), lumped to
// the nodes. The tables follow NSCP 2015; v3.3.0 checked them against the NSCP 2015 PDF (pages cited at each table).
import { G_MM, massOf, modalOf, type MassOpts } from "./modal";
import { analyse } from "./frame";
import { crackedRC } from "./cracked";
import { toEngine } from "./ui";
import type { UModel, ULoad } from "./ui";

export type Zone = 2 | 4;
export type Soil = "SA" | "SB" | "SC" | "SD" | "SE";
export type Source = "A" | "B" | "C";
export const SOILS: Soil[] = ["SA", "SB", "SC", "SD", "SE"];
export const SOIL_LABEL: Record<Soil, string> = {
  SA: "SA, hard rock", SB: "SB, rock", SC: "SC, very dense soil and soft rock", SD: "SD, stiff soil", SE: "SE, soft soil",
};
export const IMPORTANCE: { key: string; name: string; I: number }[] = [
  { key: "essential", name: "Essential facilities", I: 1.5 },
  { key: "hazardous", name: "Hazardous facilities", I: 1.25 },
  { key: "special", name: "Special occupancy", I: 1.0 },
  { key: "standard", name: "Standard occupancy", I: 1.0 },
  { key: "misc", name: "Miscellaneous", I: 1.0 },
];
/** Moment-resisting frame systems (R, and Ct for Method A with hn in metres).
 *  v3.3.0 (SE audit): R from NSCP 2015 Table 208-11A (concrete, p. 2-223) and Table 208-11B (steel, p. 2-224):
 *  steel SMRF 8.0, steel IMF 4.5, steel OMF 3.5. np4: "NP" (not permitted) in seismic zone 4 in those tables.
 *  rhoMax: eq. 208-20 caps rho at 1.25 for special moment-resisting frames and 1.5 otherwise (Sec. 208.6.1, p. 2-219). */
export const SYSTEMS: { key: string; name: string; R: number; Ct: number; np4?: boolean; rhoMax: number }[] = [
  { key: "rc-smrf", name: "RC special moment frame (SMRF)", R: 8.5, Ct: 0.0731, rhoMax: 1.25 },
  { key: "rc-imrf", name: "RC intermediate moment frame (IMRF)", R: 5.5, Ct: 0.0731, np4: true, rhoMax: 1.5 },
  { key: "rc-omrf", name: "RC ordinary moment frame (OMRF)", R: 3.5, Ct: 0.0731, np4: true, rhoMax: 1.5 },
  { key: "st-smrf", name: "Steel special moment frame (SMRF)", R: 8.0, Ct: 0.0853, rhoMax: 1.25 },
  { key: "st-imf", name: "Steel intermediate moment frame (IMF)", R: 4.5, Ct: 0.0853, np4: true, rhoMax: 1.5 },
  { key: "st-omrf", name: "Steel ordinary moment frame (OMF)", R: 3.5, Ct: 0.0853, np4: true, rhoMax: 1.5 },
];

// Tables 208-7 (Ca) and 208-8 (Cv), NSCP 2015 p. 2-207: zone 2 values, and zone 4 values as multiples of Na or Nv.
// v3.3.0 (SE audit): Ca for soil SE in zone 4 is 0.44Na in NSCP 2015 Table 208-7 (UBC 1997 has 0.36Na).
const CA2: Record<Soil, number> = { SA: 0.16, SB: 0.20, SC: 0.24, SD: 0.28, SE: 0.34 };
const CV2: Record<Soil, number> = { SA: 0.16, SB: 0.20, SC: 0.32, SD: 0.40, SE: 0.64 };
const CA4: Record<Soil, number> = { SA: 0.32, SB: 0.40, SC: 0.40, SD: 0.44, SE: 0.44 };
const CV4: Record<Soil, number> = { SA: 0.32, SB: 0.40, SC: 0.56, SD: 0.64, SE: 0.96 };
// Tables 208-5 (Na) and 208-6 (Nv), NSCP 2015 p. 2-206: [distance km, factor], linear between (note 1).
const NA: Record<Source, [number, number][]> = { A: [[2, 1.5], [5, 1.2], [10, 1.0]], B: [[2, 1.3], [5, 1.0], [10, 1.0]], C: [[2, 1.0], [5, 1.0], [10, 1.0]] };
const NV: Record<Source, [number, number][]> = { A: [[2, 2.0], [5, 1.6], [10, 1.2], [15, 1.0]], B: [[2, 1.6], [5, 1.2], [10, 1.0], [15, 1.0]], C: [[2, 1.0], [5, 1.0], [10, 1.0], [15, 1.0]] };
const interp = (t: [number, number][], d: number) => {
  if (d <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (d <= t[i][0]) { const [x0, y0] = t[i - 1], [x1, y1] = t[i]; return y0 + ((y1 - y0) * (d - x0)) / (x1 - x0); }
  return t[t.length - 1][1];
};
export const nearSource = (s: Source, km: number) => ({ Na: interp(NA[s], km), Nv: interp(NV[s], km) });

export type SeisOpts = {
  zone: Zone; soil: Soil; source: Source; km: number; imp: string; sys: string; R?: number; Ct?: number;
  method: "A" | "B"; mass: MassOpts;
  /** rho from eq. 208-20 when worked out; left empty, the cap for the system is used (conservative). */
  rho?: number;
};
export const defaultSeis = (mass: MassOpts): SeisOpts => ({ zone: 4, soil: "SD", source: "A", km: 10, imp: "standard", sys: "rc-smrf", method: "A", mass });

/** Coefficients for the chosen site (Ca, Cv include Na, Nv in zone 4). */
export function coefficients(o: Pick<SeisOpts, "zone" | "soil" | "source" | "km">) {
  const Z = o.zone === 4 ? 0.4 : 0.2;
  const { Na, Nv } = o.zone === 4 ? nearSource(o.source, o.km) : { Na: 1, Nv: 1 };
  const Ca = o.zone === 4 ? CA4[o.soil] * Na : CA2[o.soil], Cv = o.zone === 4 ? CV4[o.soil] * Nv : CV2[o.soil];
  return { Z, Na, Nv, Ca, Cv };
}

/** Eq. 208-20: rho = 2 − 6.1 / (rmax √AB), AB the ground floor area in m² (NSCP 2015 p. 2-219). */
export const rho20820 = (rmax: number, AB: number) => 2 - 6.1 / (rmax * Math.sqrt(AB));
/** The rho used: 1.0 in zone 2; otherwise the entered value, kept between 1.0 and the cap for the system. */
export function rhoFor(o: Pick<SeisOpts, "zone" | "sys" | "rho">): number {
  if (o.zone === 2) return 1;
  const cap = SYSTEMS.find((s) => s.key === o.sys)?.rhoMax ?? 1.5;
  return Math.min(cap, Math.max(1, o.rho ?? cap));
}
/** Zone 4 limits on the system, Tables 208-11A/B, and Sec. 208.7.2.5 (concrete frames in zone 4 are SMRF). */
export function systemNote(o: Pick<SeisOpts, "zone" | "sys">): string | null {
  const s = SYSTEMS.find((x) => x.key === o.sys);
  if (o.zone === 4 && s?.np4) return `${s.name} is not permitted (NP) in seismic zone 4 by NSCP 2015 ${s.key.startsWith("rc") ? "Table 208-11A and Sec. 208.7.2.5" : "Table 208-11B"}. Use a special moment frame.`;
  return null;
}

export type Level = { h: number; w: number; F: number; nodes: { id: string; w: number; F: number }[] };
export type Seis =
  | {
    ok: true; Z: number; Na: number; Nv: number; Ca: number; Cv: number; I: number; R: number; Ct: number;
    Ev: number; rho: number; // Ev as a factor on D (0.5 Ca I), and the redundancy factor (208.6.1)
    hn: number; TA: number; TB: number | null; Tcap: number; T: number; W: number; // m, s, kN
    V1: number; Vmax: number; Vmin: number; V4: number | null; V: number; governs: "208-8" | "208-9" | "208-10" | "208-11";
    Ft: number; levels: Level[]; loads: ULoad[]; base: number; skipped: number;
    notes: string[]; // v3.3.0: limits on the static procedure (208.4.8.2)
  }
  | { ok: false; reason: string };

/** Nodal seismic weights (kN): each member's mass lumped to its two end nodes by statics, plus node masses. */
export function nodeWeights(m: UModel, mass: MassOpts): Record<string, number> {
  const mi = massOf(m, mass), out: Record<string, number> = {};
  const add = (id: string, t: number) => { out[id] = (out[id] ?? 0) + (t * G_MM) / 1000; };
  for (const l of mi.line) {
    const b = m.members.find((x) => x.id === l.member), A = b && m.nodes.find((n) => n.id === b.a), B = b && m.nodes.find((n) => n.id === b.b);
    if (!b || !A || !B) continue;
    const L = Math.hypot(B.x - A.x, B.y - A.y) * 1000;
    let tot: number, xc: number;
    if (l.point) { tot = l.m1; xc = l.s; } else {
      const s = Math.max(0, l.s), e = Math.min(L, l.e);
      if (e <= s) continue;
      tot = ((l.m1 + l.m2) / 2) * (e - s); xc = tot ? s + ((e - s) * (l.m1 + 2 * l.m2)) / (3 * (l.m1 + l.m2)) : s;
    }
    const r = Math.min(Math.max(xc / L, 0), 1);
    add(b.a, tot * (1 - r)); add(b.b, tot * r);
  }
  for (const [id, t] of Object.entries(mi.node)) add(id, t);
  return out;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function seismic(m: UModel, o: SeisOpts): Seis {
  const sup = m.supports.map((s) => m.nodes.find((n) => n.id === s.node)).filter((n): n is NonNullable<typeof n> => !!n);
  if (!sup.length) return { ok: false, reason: "Add supports first: the base is the level of the lowest support." };
  const base = Math.min(...sup.map((n) => n.y)), hn = Math.max(...m.nodes.map((n) => n.y)) - base;
  if (hn <= 0) return { ok: false, reason: "Every node is at the base level, so there is no height for lateral forces." };
  const np = systemNote(o);
  if (np) return { ok: false, reason: np };
  const c = coefficients(o), sys = SYSTEMS.find((s) => s.key === o.sys);
  const R = sys ? sys.R : o.R ?? 0, Ct = sys ? sys.Ct : o.Ct ?? 0, I = IMPORTANCE.find((x) => x.key === o.imp)?.I ?? 1;
  if (!(R > 0) || !(Ct > 0)) return { ok: false, reason: "Give R and Ct for a custom system." };
  const wN = nodeWeights(m, o.mass);
  const above = m.nodes.filter((n) => n.y - base > 1e-6 && (wN[n.id] ?? 0) > 0);
  const W = above.reduce((a, n) => a + wN[n.id], 0);
  const skipped = Object.entries(wN).reduce((a, [id, w]) => a + (above.some((n) => n.id === id) ? 0 : w), 0);
  if (!(W > 0)) return { ok: false, reason: "Nothing above the base has weight. Turn on self-weight or add dead loads." };
  const TA = Ct * hn ** 0.75, Tcap = (o.zone === 4 ? 1.3 : 1.4) * TA;
  let TB: number | null = null;
  if (o.method === "B") {
    const md = modalOf(crackedRC(m), o.mass, 12); // cracked RC stiffness, 208.6.2 (v3.3.0)
    if (!md.ok) return { ok: false, reason: `Method B needs the modal analysis: ${md.reason}` };
    const top = md.modes.reduce((a, x) => (x.mx > a.mx ? x : a), md.modes[0]);
    TB = top.T;
  }
  const T = TB == null ? TA : Math.min(TB, Tcap);
  const V1 = (c.Cv * I * W) / (R * T), Vmax = (2.5 * c.Ca * I * W) / R, Vmin = 0.11 * c.Ca * I * W;
  const V4 = o.zone === 4 ? (0.8 * c.Z * c.Nv * I * W) / R : null;
  let V = Math.min(V1, Vmax), governs: "208-8" | "208-9" | "208-10" | "208-11" = V1 <= Vmax ? "208-8" : "208-9";
  if (Vmin > V) { V = Vmin; governs = "208-10"; }
  if (V4 != null && V4 > V) { V = V4; governs = "208-11"; }
  const Ft = T > 0.7 ? Math.min(0.07 * T * V, 0.25 * V) : 0;
  const byLevel = new Map<number, { id: string; w: number }[]>();
  for (const n of above) { const h = r3(n.y - base); byLevel.set(h, [...(byLevel.get(h) ?? []), { id: n.id, w: wN[n.id] }]); }
  const hs = [...byLevel.keys()].sort((a, b) => a - b), top = hs[hs.length - 1];
  const sumWH = hs.reduce((a, h) => a + h * byLevel.get(h)!.reduce((s, x) => s + x.w, 0), 0);
  const levels: Level[] = hs.map((h) => {
    const nd = byLevel.get(h)!, w = nd.reduce((a, x) => a + x.w, 0), F = ((V - Ft) * w * h) / sumWH + (h === top ? Ft : 0);
    return { h, w, F, nodes: nd.map((x) => ({ id: x.id, w: x.w, F: (F * x.w) / w })) };
  }).reverse();
  const loads: ULoad[] = levels.flatMap((l) => l.nodes.map((x) => ({ key: `eq-${x.id}`, node: x.id, Fx: x.F, Fy: 0, Mz: 0, lc: "E" as const })));
  const notes: string[] = [];
  if (hn >= 75) notes.push(`hn = ${hn.toFixed(1)} m is 75 m or more: the static procedure is not allowed, so use the dynamic procedure of Sec. 208.5.3 (208.4.8.2).`);
  else if (hs.length > 5 || hn > 20) notes.push(`The static procedure applies only if the structure is regular (208.4.8.2 item 2): irregular structures may use it up to five storeys or 20 m (item 3)${o.zone === 2 ? ", or in zone 2 for occupancy categories IV and V (item 1)" : ""}.`);
  return { ok: true, ...c, I, R, Ct, Ev: 0.5 * c.Ca * I, rho: rhoFor(o), notes, hn, TA, TB, Tcap, T, W, V1, Vmax, Vmin, V4, V, governs, Ft, levels, loads, base, skipped };
}

export type DriftRow = { h: number; hs: number; ds: number; dm: number; lim: number; ok: boolean }; // m, m, mm, mm, mm
/** v3.3.0 (SE audit): storey drift by NSCP 2015 Sec. 208.6.4 and 208.6.5 (p. 2-220). Δs from a static elastic analysis
 *  with the design seismic forces (cracked RC stiffness, 208.6.2; rho = 1 for drift, 208.6.1); ΔM = 0.7 R Δs (eq. 208-21);
 *  storey drift from ΔM not more than 0.025 hs when T < 0.7 s, otherwise 0.020 hs (208.6.5.1). The storey drift is the
 *  largest lateral movement at a level less the largest at the level below. P-Δ is not added here. */
export function driftOf(m: UModel, s: Extract<Seis, { ok: true }>): { ok: true; rows: DriftRow[] } | { ok: false; reason: string } {
  const r = analyse(toEngine(withSeismic(crackedRC(m), s), { E: 1 }));
  if (!r.ok) return { ok: false, reason: r.reason };
  const lim = s.T < 0.7 ? 0.025 : 0.02, lv = [...s.levels].reverse(); // bottom up
  let prevH = 0, prevU = 0;
  const rows = lv.map((l) => {
    const u = Math.max(...l.nodes.map((n) => r.disp[n.id]?.ux ?? 0)), hs = l.h - prevH, ds = u - prevU;
    prevH = l.h; prevU = u;
    const dm = 0.7 * s.R * ds;
    return { h: l.h, hs, ds, dm, lim: lim * hs * 1000, ok: Math.abs(dm) <= lim * hs * 1000 };
  });
  return { ok: true, rows: rows.reverse() };
}

/** The model with the seismic joint loads in load case E (earlier seismic loads, keys "eq-…", are replaced). */
export function withSeismic(m: UModel, s: Extract<Seis, { ok: true }>): UModel {
  return { ...m, loads: [...m.loads.filter((l) => !l.key.startsWith("eq-")), ...s.loads] };
}
