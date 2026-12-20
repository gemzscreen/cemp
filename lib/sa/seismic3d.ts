// v3.17.0 (SA-29): NSCP 2015 Section 208 static lateral force procedure for a 3D frame, in X or in Z. The same
// coefficients, limits and steps as the 2D panel (lib/sa/seismic.ts): V = Cv I W / (R T) (208-8) between
// 2.5 Ca I W / R (208-9) and 0.11 Ca I W (208-10), and 0.8 Z Nv I W / R in zone 4 (208-11); Ft = 0.07 T V when
// T > 0.7 s (not more than 0.25 V); Fx = (V − Ft) wx hx / Σ wi hi (208-15), shared among the nodes of each level by
// their weight. The weight is the modal mass (lib/sa/modal3d.ts). Method B takes T from the mode with the most
// effective mass in that direction, capped at 1.3 TA (zone 4) or 1.4 TA (zone 2) (208.5.2.2). RC members are cracked
// (0.70 Ig columns, 0.35 Ig beams, 208.6.2) for Method B and for drift. Accidental torsion is the 3D results' own
// ±5 % option (lib/sa/design3d.ts accTorsion3, 208.5.1.3). Units: model N and mm; results kN, m, s.
import { analyse3, type Sa3Load, type Sa3Model } from "./frame3d";
import { factor3 } from "./design3d";
import { modal3, nodeWeights3 } from "./modal3d";
import { rcOf } from "./rc";
import { IMPORTANCE, SYSTEMS, coefficients, rhoFor, systemNote, type DriftRow, type Level, type SeisOpts } from "./seismic";

export type SeisDir = "X" | "Z";
export type Seis3 =
  | {
    ok: true; dir: SeisDir; Z: number; Na: number; Nv: number; Ca: number; Cv: number; I: number; R: number; Ct: number;
    Ev: number; rho: number; hn: number; TA: number; TB: number | null; Tcap: number; T: number; W: number;
    V1: number; Vmax: number; Vmin: number; V4: number | null; V: number; governs: "208-8" | "208-9" | "208-10" | "208-11";
    Ft: number; levels: Level[]; loads: Sa3Load[]; base: number; skipped: number; notes: string[];
  }
  | { ok: false; reason: string };

/** RC members cracked for seismic work (208.6.2): vertical members (columns) 0.70 Ig, others (beams) 0.35 Ig. */
export function cracked3(m: Sa3Model): Sa3Model {
  const P = new Map(m.nodes.map((n) => [n.id, n]));
  return { ...m, members: m.members.map((b) => {
    if (!rcOf(b.sec)) return b;
    const A = P.get(b.a), B = P.get(b.b), vert = !!A && !!B && Math.hypot(B.x - A.x, B.z - A.z) < 1e-6 * Math.max(1, Math.abs(B.y - A.y)), k = vert ? 0.7 : 0.35;
    return { ...b, Iy: b.Iy * k, Iz: b.Iz * k };
  }) };
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function seismic3(m: Sa3Model, o: SeisOpts, dir: SeisDir): Seis3 {
  const sup = m.supports.map((s) => m.nodes.find((n) => n.id === s.node)).filter((n): n is NonNullable<typeof n> => !!n);
  if (!sup.length) return { ok: false, reason: "Add supports first: the base is the level of the lowest support." };
  const base = Math.min(...sup.map((n) => n.y)), hn = (Math.max(...m.nodes.map((n) => n.y)) - base) / 1000;
  if (hn <= 0) return { ok: false, reason: "Every node is at the base level, so there is no height for lateral forces." };
  const np = systemNote(o);
  if (np) return { ok: false, reason: np };
  const c = coefficients(o), sys = SYSTEMS.find((s) => s.key === o.sys);
  const R = sys ? sys.R : o.R ?? 0, Ct = sys ? sys.Ct : o.Ct ?? 0, I = IMPORTANCE.find((x) => x.key === o.imp)?.I ?? 1;
  if (!(R > 0) || !(Ct > 0)) return { ok: false, reason: "Give R and Ct for an Other system." };
  const wN = Object.fromEntries(Object.entries(nodeWeights3(m, o.mass)).map(([id, w]) => [id, w / 1000])); // kN
  const above = m.nodes.filter((n) => n.y - base > 1e-3 && (wN[n.id] ?? 0) > 0);
  const W = above.reduce((a, n) => a + wN[n.id], 0);
  const skipped = Object.entries(wN).reduce((a, [id, w]) => a + (above.some((n) => n.id === id) ? 0 : w), 0);
  if (!(W > 0)) return { ok: false, reason: "Nothing above the base has weight. Turn on self-weight or add dead loads." };
  const TA = Ct * hn ** 0.75, Tcap = (o.zone === 4 ? 1.3 : 1.4) * TA;
  let TB: number | null = null;
  if (o.method === "B") {
    const md = modal3(cracked3(m), o.mass, 12);
    if (!md.ok) return { ok: false, reason: `Method B needs the modal analysis: ${md.reason}` };
    const key = dir === "X" ? "mx" : "mz", top = md.modes.reduce((a, x) => (x[key] > a[key] ? x : a), md.modes[0]);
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
  for (const n of above) { const h = r3((n.y - base) / 1000); byLevel.set(h, [...(byLevel.get(h) ?? []), { id: n.id, w: wN[n.id] }]); }
  const hs = [...byLevel.keys()].sort((a, b) => a - b), top = hs[hs.length - 1];
  const sumWH = hs.reduce((a, h) => a + h * byLevel.get(h)!.reduce((s, x) => s + x.w, 0), 0);
  const levels: Level[] = hs.map((h) => {
    const nd = byLevel.get(h)!, w = nd.reduce((a, x) => a + x.w, 0), F = ((V - Ft) * w * h) / sumWH + (h === top ? Ft : 0);
    return { h, w, F, nodes: nd.map((x) => ({ id: x.id, w: x.w, F: (F * x.w) / w })) };
  }).reverse();
  const key = dir === "X" ? "Fx" : "Fz";
  const loads: Sa3Load[] = levels.flatMap((l) => l.nodes.map((x) => ({ node: x.id, [key]: x.F * 1000, lc: "E" as const, src: "eq" as const })));
  const notes: string[] = [];
  if (hn >= 75) notes.push(`hn = ${hn.toFixed(1)} m is 75 m or more: the static procedure is not allowed, so use the dynamic procedure of Sec. 208.5.3 (208.4.8.2).`);
  else if (hs.length > 5 || hn > 20) notes.push(`The static procedure applies only if the structure is regular (208.4.8.2 item 2): irregular structures may use it up to five storeys or 20 m (item 3)${o.zone === 2 ? ", or in zone 2 for occupancy categories IV and V (item 1)" : ""}.`);
  return { ok: true, dir, ...c, I, R, Ct, Ev: 0.5 * c.Ca * I, rho: rhoFor(o), notes, hn, TA, TB, Tcap, T, W, V1, Vmax, Vmin, V4, V, governs, Ft, levels, loads, base: base / 1000, skipped };
}

/** The model with the seismic forces in load case E (earlier ones from the panel replaced) and Ev, ρ for the
 *  earthquake combinations (208.6.1). */
export function withSeismic3(m: Sa3Model, s: Pick<Extract<Seis3, { ok: true }>, "loads" | "Ev" | "rho">): Sa3Model {
  return { ...m, loads: [...m.loads.filter((l) => l.src !== "eq"), ...s.loads], design: { ...(m.design ?? {}), ev: s.Ev, rho: s.rho } };
}
/** The model without the panel's seismic forces. */
export const withoutSeismic3 = (m: Sa3Model): Sa3Model => ({ ...m, loads: m.loads.filter((l) => l.src !== "eq") });

/** Storey drift by NSCP 2015 208.6.4 and 208.6.5: Δs from the design seismic forces alone with cracked RC (208.6.2)
 *  and ρ = 1, ΔM = 0.7 R Δs (208-21), not more than 0.025 hs when T < 0.7 s, otherwise 0.020 hs (208.6.5.1). The
 *  storey drift is the largest movement along the force at a level less the largest at the level below. */
export function drift3(m: Sa3Model, s: Pick<Extract<Seis3, { ok: true }>, "loads" | "Ev" | "rho" | "dir" | "T" | "R" | "levels">): { ok: true; rows: DriftRow[] } | { ok: false; reason: string } {
  const mm = { ...cracked3(withSeismic3(m, s)) }, r = analyse3(factor3({ ...mm, loads: mm.loads.filter((l) => l.src === "eq") }, { E: 1 }));
  if (!r.ok) return { ok: false, reason: r.reason };
  const k = s.dir === "X" ? "ux" : "uz", lim = s.T < 0.7 ? 0.025 : 0.02, lv = [...s.levels].reverse();
  let prevH = 0, prevU = 0;
  const rows = lv.map((l) => {
    const u = Math.max(...l.nodes.map((n) => r.disp[n.id]?.[k] ?? 0)), hs = l.h - prevH, ds = u - prevU;
    prevH = l.h; prevU = u;
    const dm = 0.7 * s.R * ds;
    return { h: l.h, hs, ds, dm, lim: lim * hs * 1000, ok: Math.abs(dm) <= lim * hs * 1000 };
  });
  return { ok: true, rows: rows.reverse() };
}

// ---- v3.18.0 (SA-30): response spectrum analysis (dynamic lateral force procedure, Sec. 208.5.3) ----

/** NSCP 2015 Figure 208-3 design response spectrum, in g: rising from Ca at T = 0 to 2.5 Ca at T0 = 0.2 Ts, flat at
 *  2.5 Ca to Ts = Cv / (2.5 Ca), then Cv / T. */
export function spectrum(Ca: number, Cv: number, T: number): number {
  const Ts = Cv / (2.5 * Ca), T0 = 0.2 * Ts;
  if (T <= T0) return Ca + (1.5 * Ca * T) / T0;
  if (T <= Ts) return 2.5 * Ca;
  return Cv / T;
}
/** CQC correlation of two modes with circular frequencies wi, wj and damping ratio z (Der Kiureghian). */
export function cqcRho(wi: number, wj: number, z = 0.05): number {
  const r = wj / wi;
  return (8 * z * z * (1 + r) * r ** 1.5) / ((1 - r * r) ** 2 + 4 * z * z * r * (1 + r) ** 2);
}
/** Combines modal values by CQC: √(Σi Σj ρij ri rj). */
export function cqc(r: number[], w: number[], z = 0.05): number {
  let s = 0;
  for (let i = 0; i < r.length; i++) for (let j = 0; j < r.length; j++) s += cqcRho(w[i], w[j], z) * r[i] * r[j];
  return Math.sqrt(Math.max(0, s));
}

export type RsaMode = { n: number; T: number; Sa: number; gamma: number; share: number; V: number };
export type Rsa3 =
  | {
    ok: true; dir: SeisDir; Ca: number; Cv: number; I: number; R: number; Ev: number; rho: number; T: number;
    modes: RsaMode[]; share: number; Vdyn: number; Vstatic: number; target: number; scale: number; V: number;
    levels: Level[]; loads: Sa3Load[]; notes: string[];
  }
  | { ok: false; reason: string };

/** Response spectrum analysis along X or Z: the modes of the cracked structure (208.6.2), each mode's peak storey
 *  shears from the Figure 208-3 spectrum times I/R, combined by CQC with 5 % damping. The base shear is scaled up,
 *  if needed, to `frac` of the static base shear (208.5.3.5: 90 % for regular structures, 100 % for irregular ones).
 *  The combined storey shears give one equivalent force per level (the difference between storey shears), shared by
 *  the nodes' weights, to put in as load case E like the static forces. */
export function rsa3(m: Sa3Model, o: SeisOpts, dir: SeisDir, frac = 0.9, nModes = 30): Rsa3 {
  const st = seismic3(m, o, dir);
  if (!st.ok) return st;
  const md = modal3(cracked3(m), o.mass, nModes);
  if (!md.ok) return { ok: false, reason: `The response spectrum needs the modal analysis: ${md.reason}` };
  const k = dir === "X" ? 0 : 2, mass = Object.fromEntries(Object.entries(md.weights).map(([id, w]) => [id, w / 9806.65])); // t
  const baseY = st.base * 1000, levelOf = (y: number) => r3((y - baseY) / 1000);
  const hs = st.levels.map((l) => l.h).sort((a, b) => a - b);
  const modes: RsaMode[] = [], storey: number[][] = [], w: number[] = [];
  for (const q of md.modes) {
    // participation along the direction: Γ = Σ m φd / Σ m |φ|² (translations; rotations carry no mass)
    let num = 0, den = 0;
    for (const [id, ph] of Object.entries(q.shape)) { const mi = mass[id] ?? 0; num += mi * ph[k]; den += mi * (ph[0] ** 2 + ph[1] ** 2 + ph[2] ** 2); }
    if (!(den > 0)) continue;
    const gamma = num / den, Sa = spectrum(st.Ca, st.Cv, q.T), acc = (Sa * st.I) / st.R * 9806.65; // mm/s²
    // modal force at each node along the direction (N), and storey shears (kN) at each level above the base
    const F: Record<string, number> = {};
    for (const [id, ph] of Object.entries(q.shape)) F[id] = (mass[id] ?? 0) * ph[k] * gamma * acc;
    const nodeY = new Map(m.nodes.map((n) => [n.id, n.y]));
    storey.push(hs.map((h) => Object.entries(F).reduce((a, [id, f]) => a + (levelOf(nodeY.get(id) ?? baseY) >= h - 1e-9 ? f : 0), 0) / 1000));
    w.push(q.omega);
    modes.push({ n: q.n, T: q.T, Sa, gamma, share: k === 0 ? q.mx : q.mz, V: Object.values(F).reduce((a, f) => a + f, 0) / 1000 });
  }
  if (!modes.length) return { ok: false, reason: "No mode moves along this direction." };
  const share = modes.reduce((a, q) => a + q.share, 0);
  const Vlev = hs.map((_, i) => cqc(storey.map((s) => s[i]), w)), Vdyn = Vlev[0];
  const target = frac * st.V, scale = Vdyn > 0 && Vdyn < target ? target / Vdyn : 1, V = Vdyn * scale;
  const levels: Level[] = hs.map((h, i) => {
    const F = (Vlev[i] - (i + 1 < hs.length ? Vlev[i + 1] : 0)) * scale, lv = st.levels.find((l) => l.h === h)!;
    return { h, w: lv.w, F, nodes: lv.nodes.map((x) => ({ id: x.id, w: x.w, F: (F * x.w) / lv.w })) };
  }).reverse();
  const key = dir === "X" ? "Fx" : "Fz";
  const loads: Sa3Load[] = levels.flatMap((l) => l.nodes.map((x) => ({ node: x.id, [key]: x.F * 1000, lc: "E" as const, src: "eq" as const })));
  const notes: string[] = [];
  if (share < 0.9) notes.push(`The ${modes.length} modes found carry ${(share * 100).toFixed(1)} % of the mass along ${dir}; 208.5.3 asks for at least 90 %. Add modes or check the model.`);
  if (levels.some((l) => l.F < 0)) notes.push("A storey force came out negative (the combined storey shear grows going up); check the model's mass and stiffness.");
  const T1 = modes.reduce((a, q) => (q.share > a.share ? q : a), modes[0]).T;
  return { ok: true, dir, Ca: st.Ca, Cv: st.Cv, I: st.I, R: st.R, Ev: st.Ev, rho: st.rho, T: T1, modes, share, Vdyn, Vstatic: st.V, target, scale, V, levels, loads, notes };
}

/** v3.21.0 (SA-32): what the 3D seismic panel shows for its saved settings, for the calc sheet and the workbook:
 *  the static result, the response spectrum result when that procedure is picked, the one in use and its drift.
 *  The panel's own forces are left out while working it out, as in the panel. null when the panel is shut. */
export function seis3Of(m: Sa3Model, ui: import("./panels").Seis3Ui) {
  if (!ui.open) return null;
  const clean = withoutSeismic3(m), stat = seismic3(clean, ui.o, ui.dir), dyn = ui.proc === "rsa" ? rsa3(clean, ui.o, ui.dir, ui.frac) : null;
  const res = ui.proc === "rsa" ? dyn! : stat;
  const d = res.ok ? drift3(clean, res) : null;
  const orth = res.ok && ui.orth ? orthogonal3(clean, ui, res) : null;
  return { ui, stat, dyn, res, drift: d && d.ok ? d.rows : null, orth };
}

/** v3.23.0 (SA-34): orthogonal effects, NSCP 2015 208.7.1 (UBC 97 1633.1): 100 % of the design forces along one
 *  direction plus 30 % of those along the other, worked out the same way (same procedure and settings), with the
 *  other direction's forces the same way (sign 1) or reversed (−1). The loads to put in as E are both sets; ρ is the
 *  larger of the two directions'. Run it from each direction, with both signs, to cover the four cases (the
 *  combinations already reverse E as a whole). */
export function orthogonal3(m: Sa3Model, ui: import("./panels").Seis3Ui, main: Pick<Extract<Seis3, { ok: true }>, "loads" | "Ev" | "rho" | "V">) {
  const other: SeisDir = ui.dir === "X" ? "Z" : "X", sign = ui.orth ?? 1;
  const o = ui.proc === "rsa" ? rsa3(m, ui.o, other, ui.frac) : seismic3(m, ui.o, other);
  if (!o.ok) return { ok: false as const, reason: `Along ${other}: ${o.reason}` };
  const extra = o.loads.map((l) => ({ ...l, ...(l.Fx ? { Fx: 0.3 * sign * l.Fx } : {}), ...(l.Fz ? { Fz: 0.3 * sign * l.Fz } : {}), src: "eq" as const }));
  return { ok: true as const, other, sign, Vother: o.V, loads: [...main.loads, ...extra], Ev: main.Ev, rho: Math.max(main.rho, o.rho) };
}
