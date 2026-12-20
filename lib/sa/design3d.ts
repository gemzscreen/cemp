// v3.2.0 (SA-17): load cases, NSCP 2015 combinations, envelopes and steel design checks for 3D frames.
// The 2D path (combos.ts, design.ts) stays as it is; this file reuses its combination table and its steel capacities
// (steel.ts) and adds the weak axis: NSCP 2015 506.6 bending, 507.7 shear and the biaxial 508.1 interaction (v3.4.0: NSCP
// numbers; NSCP Chapter 5 follows AISC 360-05). The 3D forces are first order: B1 covers the member bulge, the sway
// (P-Δ) effect is not in them (the 2D page checks steel with the Direct Analysis Method).
// from2d() builds a 2D model in 3D, so scripts/sa-3d-design-check.ts can show that both paths give the same answers.
import { combosForCases, DEFAULT_DESIGN, type Combo, type DesignOpts, type Factors, type LoadCase } from "./combos";
import { analyse3, FORCE3, stationAt3, withSelfWeight3, type Sa3Load, type Sa3Member, type Sa3MemberForces, type Sa3MemberLoad, type Sa3Model, type Sa3Node, type Sa3Result, type Sa3Support } from "./frame3d";
import { checkSteel, freeEnds, steelProps, type DamOpt, type Demand, type Lengths, type SteelGrade, type SteelProps } from "./steel";
import { DEFAULT_GAMMA, type UModel } from "./ui";

// ---------------------------------------------------------------- load cases and combinations

/** Load cases that carry load in the model (a load without `lc` is dead load). */
export function cases3(m: Sa3Model): Set<LoadCase> {
  const s = new Set<LoadCase>();
  for (const l of m.loads) if (l.Fx || l.Fy || l.Fz || l.Mx || l.My || l.Mz) s.add(l.lc ?? "D");
  for (const l of m.memberLoads ?? []) if (l.wx || l.wy || l.wz || l.wx2 || l.wy2 || l.wz2 || l.Px || l.Py || l.Pz) s.add(l.lc ?? "D");
  if (m.selfWeight && m.members.length) s.add("D"); // v3.12.0
  return s;
}
/** v3.17.0: Ev and ρ come from the model when the seismic panel set them. */
export const combos3 = (m: Sa3Model, o: DesignOpts = { ...DEFAULT_DESIGN, ...(m.design ?? {}) }): Combo[] => combosForCases(cases3(m), o);

/** The model with every load multiplied by its case's factor; loads whose factor is 0 or missing are left out. */
export function factor3(m0: Sa3Model, f: Factors): Sa3Model {
  const m = withSelfWeight3(m0); // v3.12.0: self-weight is dead load, factored with D
  const k = (lc?: LoadCase) => f[lc ?? "D"] ?? 0;
  const scale = <T extends object>(o: T, keys: readonly string[], c: number): T => {
    const r = { ...o } as Record<string, unknown>;
    for (const q of keys) if (typeof r[q] === "number") r[q] = c * (r[q] as number);
    return r as T;
  };
  return {
    ...m,
    loads: m.loads.filter((l) => k(l.lc)).map((l) => scale(l, FORCE3, k(l.lc))),
    memberLoads: (m.memberLoads ?? []).filter((l) => k(l.lc)).map((l) => scale(l, ["wx", "wy", "wz", "wx2", "wy2", "wz2", "Px", "Py", "Pz"], k(l.lc))),
  };
}

export type Run3 = { combo: Combo; res: Sa3Result };
export const solveCombos3 = (m: Sa3Model, combos: Combo[]): Run3[] => combos.map((combo) => ({ combo, res: analyse3(factor3(m, combo.f)) }));

type Ext = { v: number; by: string };
type Span = { min: Ext; max: Ext };
const KEYS = ["N", "Vy", "Vz", "T", "My", "Mz"] as const;
export type Env3 = {
  n: number;
  members: Record<string, Record<(typeof KEYS)[number], Span>>;
  reactions: Record<string, Record<(typeof FORCE3)[number], Span>>;
  disp: Record<string, Record<"ux" | "uy" | "uz", Ext>>;
};
const span = (): Span => ({ min: { v: Infinity, by: "" }, max: { v: -Infinity, by: "" } });
const put = (s: Span, lo: number, hi: number, by: string) => { if (lo < s.min.v) s.min = { v: lo, by }; if (hi > s.max.v) s.max = { v: hi, by }; };

/** Smallest and largest of every member force, reaction and movement over the runs that solved, with the combination
 *  that gives each one. null when none solved. */
export function envelope3(runs: Run3[]): Env3 | null {
  const ok = runs.filter((r) => r.res.ok);
  if (!ok.length) return null;
  const env: Env3 = { n: ok.length, members: {}, reactions: {}, disp: {} };
  for (const { combo, res } of ok) {
    if (!res.ok) continue;
    for (const [id, mf] of Object.entries(res.members)) {
      const e = (env.members[id] ??= Object.fromEntries(KEYS.map((k) => [k, span()])) as Env3["members"][string]);
      for (const k of KEYS) put(e[k], mf.max[k][0], mf.max[k][1], combo.name);
    }
    for (const [nd, r] of Object.entries(res.reactions)) {
      const e = (env.reactions[nd] ??= Object.fromEntries(FORCE3.map((k) => [k, span()])) as Env3["reactions"][string]);
      for (const k of FORCE3) put(e[k], r[k], r[k], combo.name);
    }
    for (const [nd, d] of Object.entries(res.disp)) {
      const e = (env.disp[nd] ??= { ux: { v: 0, by: "" }, uy: { v: 0, by: "" }, uz: { v: 0, by: "" } });
      for (const k of ["ux", "uy", "uz"] as const) if (Math.abs(d[k]) > Math.abs(e[k].v)) e[k] = { v: d[k], by: combo.name };
    }
  }
  return env;
}

// ---------------------------------------------------------------- steel design, both axes

/** Demand for one member and one combination: the 2D Demand for the strong axis (Mz, Vy) plus the weak axis
 *  (My, Vz) and torsion. Moments are in the member's own axes; Mz is sagging positive as in 2D. */
export type Demand3 = Demand & { My: number; Vz: number; Mya: number; Myb: number; T: number; transverseZ: boolean };
const absMax = (p: [number, number]) => Math.max(Math.abs(p[0]), Math.abs(p[1]));
export function demandOf3(combo: string, mf: Sa3MemberForces): Demand3 {
  const L = mf.L, at = (x: number) => stationAt3(mf, x);
  return {
    combo,
    Nt: Math.max(0, mf.max.N[1]), Nc: Math.max(0, -mf.max.N[0]),
    M: absMax(mf.max.Mz), V: absMax(mf.max.Vy), Ma: at(0).Mz, Mb: at(L).Mz,
    Mq: [Math.abs(at(L / 4).Mz), Math.abs(at(L / 2).Mz), Math.abs(at((3 * L) / 4).Mz)],
    transverse: Math.abs(mf.w[1]) > 1e-12,
    My: absMax(mf.max.My), Vz: absMax(mf.max.Vz), Mya: at(0).My, Myb: at(L).My, T: absMax(mf.max.T),
    transverseZ: Math.abs(mf.w[2]) > 1e-12,
  };
}

export type Part3 = { key: string; label: string; clause: string; demand: number; cap: number; unit: "kN" | "kN·m" | ""; ratio: number };
export type Steel3Check = { ratio: number; governs: string; combo: string; parts: Part3[]; steps: string[]; warn: string[]; phiMny: number; phiVnz: number; B1y: number };

const fx = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : "∞");
const kN = (v: number) => v / 1000, kNm = (v: number) => v / 1e6;

/** Weak-axis bending (506.6 for W shapes; square and round tubes are the same about both axes) and shear (507.7). */
function weakAxis(p: SteelProps, strongMn: number, strongVn: number): { phiMn: number; phiVn: number; steps: string[] } {
  if (p.kind !== "W") return { phiMn: strongMn, phiVn: strongVn, steps: [`Weak axis: the ${p.kind === "SHS" ? "square tube" : "round tube"} is the same about both axes, so φMny = ${fx(kNm(strongMn), 2)} kN·m and φVnz = ${fx(kN(strongVn))} kN`] };
  const { E, Fy } = p, bf = p.bf!, tf = p.tf!, tw = p.tw!, h = p.h!;
  const Zy = (tf * bf * bf) / 2 + (h * tw * tw) / 4, Sy = (2 * p.Iy) / bf;
  const lam = bf / (2 * tf), lp = 0.38 * Math.sqrt(E / Fy), lr = Math.sqrt(E / Fy), Mp = Math.min(Fy * Zy, 1.6 * Fy * Sy);
  let Mn = Mp, how = "compact flanges, Mn = Mp";
  if (lam > lr) { Mn = ((0.69 * E) / (lam * lam)) * Sy; how = "slender flanges, Mn = FcrSy"; }
  else if (lam > lp) { Mn = Mp - (Mp - 0.7 * Fy * Sy) * ((lam - lp) / (lr - lp)); how = "noncompact flanges (506.6.2b)"; }
  const kv = 1.2, bt = lam, lim = 1.1 * Math.sqrt((kv * E) / Fy);
  const Cv2 = bt <= lim ? 1 : bt <= 1.37 * Math.sqrt((kv * E) / Fy) ? lim / bt : (1.51 * kv * E) / (bt * bt * Fy);
  const Vn = 2 * 0.6 * Fy * bf * tf * Cv2;
  return {
    phiMn: 0.9 * Mn, phiVn: 0.9 * Vn,
    steps: [
      `Weak-axis bending (506.6): Zy = ${fx(Zy / 1e3)}×10³ mm³, Sy = ${fx(Sy / 1e3)}×10³ mm³; bf/2tf = ${fx(lam, 2)} (λp = ${fx(lp, 2)}, λr = ${fx(lr, 2)}), ${how}; Mp = min(FyZy, 1.6FySy) = ${fx(kNm(Mp), 2)} kN·m; φbMny = 0.90 × ${fx(kNm(Mn), 2)} = ${fx(kNm(0.9 * Mn), 2)} kN·m`,
      `Weak-axis shear (507.7, kv = 1.2): Aw = 2bftf = ${fx(2 * bf * tf, 0)} mm², Cv2 = ${fx(Cv2, 3)}; φvVnz = 0.90 × 0.6Fy·Aw·Cv2 = ${fx(kN(0.9 * Vn))} kN`,
    ],
  };
}

/** One member, one combination: the 2D checks about the strong axis, the weak axis, and H1-1 with both moments.
 *  With My = 0 it gives exactly the 2D ratio. Torsion is reported, not checked. */
export function checkSteel3(p: SteelProps, len: Lengths, d: Demand3, dam?: DamOpt): Steel3Check {
  const c = checkSteel(p, len, d, dam); // v3.22.0 (SA-33): with dam, K = 1 and Pe1 from 0.8τbEI (A-7.1, A-7.3)
  const steps = c.steps.slice(0, -1), warn = [...c.warn];
  const wk = weakAxis(p, c.phiMn, c.phiVn);
  steps.push(`Combination ${d.combo}, weak axis: |My| max = ${fx(kNm(d.My), 2)} kN·m, |Vz| max = ${fx(kN(d.Vz))} kN`, ...wk.steps);
  let interC = 0, interT = 0, B1y = 1;
  const H = (pr: number, mx: number, my: number) => (pr >= 0.2 ? pr + (8 / 9) * (mx + my) : pr / 2 + mx + my);
  if (d.Nc > 0) {
    const Pe1y = (Math.PI ** 2 * (dam ? 0.8 * dam.tau : 1) * p.E * p.Iy) / len.Ly ** 2;
    const [M1, M2] = Math.abs(d.Mya) <= Math.abs(d.Myb) ? [d.Mya, d.Myb] : [d.Myb, d.Mya];
    const Cm = d.transverseZ || Math.abs(M2) < 1e-9 ? 1 : 0.6 - 0.4 * (M1 * M2 < 0 ? 1 : -1) * Math.abs(M1 / M2);
    B1y = d.Nc >= Pe1y ? Infinity : Math.max(1, Cm / (1 - d.Nc / Pe1y));
    const pr = d.Nc / c.phiPc, mx = (c.B1 * d.M) / c.phiMn, my = d.My > 0 ? (B1y * d.My) / wk.phiMn : 0; // v3.22.0: no My, no B1y term (B1y can be ∞ when Pr > Pe1y)
    interC = H(pr, mx, my);
    steps.push(`B1y: Pe1y = π²${dam ? `(0.8τbEIy), τb = ${fx(dam.tau, 3)},` : "EIy"}/Ly² = ${fx(kN(Pe1y))} kN; Cm = ${fx(Cm, 3)}; B1y = ${fx(B1y, 3)}`,
      `Compression and biaxial bending (508.1.1, eq. 508.1-1${pr >= 0.2 ? "a" : "b"}): Pr/Pc = ${fx(pr, 3)}; Mrx/Mcx = B1·Mz/φMnx = ${fx(mx, 3)}; Mry/Mcy = B1y·My/φMny = ${fx(my, 3)}; ${pr >= 0.2 ? "Pr/Pc + 8/9(Mrx/Mcx + Mry/Mcy)" : "Pr/2Pc + Mrx/Mcx + Mry/Mcy"} = ${fx(interC, 3)}`);
  }
  if (d.Nt > 0 || d.Nc === 0) {
    const pr = d.Nt / c.phiPt, mx = d.M / c.phiMn, my = d.My / wk.phiMn;
    interT = H(pr, mx, my);
    steps.push(`Tension and biaxial bending (508.1.2, eq. 508.1-1${pr >= 0.2 ? "a" : "b"}): Pr/Pc = ${fx(pr, 3)}; Mz/φMnx = ${fx(mx, 3)}; My/φMny = ${fx(my, 3)}; total ${fx(interT, 3)}`);
  }
  const parts: Part3[] = c.parts.filter((q) => q.key !== "combined").map((q) => ({
    ...q, key: q.key === "flexure" ? "flexure-z" : q.key === "shear" ? "shear-y" : q.key,
    label: q.key === "flexure" ? "Bending, strong axis (Mz)" : q.key === "shear" ? "Shear Vy" : q.label,
  }));
  parts.splice(3, 0, { key: "flexure-y", label: "Bending, weak axis (My)", clause: p.kind === "W" ? "506.6" : p.kind === "SHS" ? "506.7" : "506.8", demand: kNm(d.My), cap: kNm(wk.phiMn), unit: "kN·m", ratio: d.My / wk.phiMn });
  parts.push({ key: "shear-z", label: "Shear Vz", clause: p.kind === "W" ? "507.7" : p.kind === "SHS" ? "507.5" : "507.6", demand: kN(d.Vz), cap: kN(wk.phiVn), unit: "kN", ratio: d.Vz / wk.phiVn },
    { key: "combined", label: "Axial and bending, both axes", clause: "508.1", demand: 0, cap: 0, unit: "", ratio: Math.max(interC, interT) });
  if (d.T > 5e4) warn.push(`Torsion of ${fx(kNm(d.T), 2)} kN·m is not checked here; check it by hand or keep members out of torsion`);
  const top = parts.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  steps.push(`Ratio = ${fx(top.ratio, 3)} (${top.label.toLowerCase()}, ${top.clause}) ${top.ratio <= 1 ? "≤ 1.00: OK" : "> 1.00: NOT OK"}`);
  return { ratio: top.ratio, governs: top.key, combo: d.combo, parts, steps, warn, phiMny: wk.phiMn, phiVnz: wk.phiVn, B1y };
}

/** Design lengths in mm (missing = the member length; Lb defaults to Ly, as in the 2D editor). */
export function lengths3(b: Sa3Member, L: number, cantilever = false): Lengths {
  const Ly = b.ly ?? L;
  return { L, kx: b.kx ?? 1, Ly, Lb: b.lb ?? Ly, cantilever };
}

export type MemberDesign3 = { id: string; secKey?: string; props: SteelProps | null; len?: Lengths; best?: Steel3Check; all: Steel3Check[] };

/** Steel checks over the LRFD runs; null when any LRFD combination failed to solve. Members without a steel
 *  library section get no checks. */
export function steelChecks3(m: Sa3Model, runs: Run3[], grade: SteelGrade = "A36"): MemberDesign3[] | null {
  const lr = runs.filter((r) => r.combo.method === "LRFD"), ok = lr.filter((r) => r.res.ok);
  if (!ok.length || ok.length !== lr.length) return null;
  const free = freeEnds(m);
  return m.members.map((b) => {
    const props = steelProps(b.sec, grade);
    const first = ok[0].res.ok ? ok[0].res.members[b.id] : undefined;
    if (!props || !first) return { id: b.id, secKey: b.sec, props, all: [] };
    const len = lengths3(b, first.L, free.has(b.id));
    const all = ok.map((r) => checkSteel3(props, len, demandOf3(r.combo.name, (r.res as Extract<Sa3Result, { ok: true }>).members[b.id])));
    return { id: b.id, secKey: b.sec, props, len, all, best: all.reduce((a, q) => (q.ratio > a.ratio ? q : a)) };
  });
}

// ---------------------------------------------------------------- 2D models in 3D

/** Sa3Member section values from a steel library key (Ix about the strong axis becomes Iz). */
export function member3Props(key: string, grade: SteelGrade = "A36"): Pick<Sa3Member, "E" | "G" | "A" | "Iy" | "Iz" | "J" | "sec"> | null {
  const p = steelProps(key, grade);
  if (!p) return null;
  const J = p.J ?? (p.kind === "CHS" ? 2 * p.Ix : 2 * p.Ix); // closed tubes: J ≈ 2I (thin wall)
  return { E: p.E, G: p.E / 2.6, A: p.A, Iy: p.Iy, Iz: p.Ix, J, sec: key };
}

const SUP2: Record<string, Omit<Sa3Support, "node">> = {
  fixed: { ux: true, uy: true, rz: true }, pin: { ux: true, uy: true }, rollerY: { uy: true }, rollerX: { ux: true },
};

/** A 2D editor model as a 3D model in the plane Z = 0, with the out-of-plane movements (uz, rx, ry) held at every node.
 *  v3.12.0 (SA-24): everything carries over: end hinges (pins), point loads, partial and trapezoidal loads and
 *  self-weight, so the 3D answers match the 2D ones. `unsupported` stays for anything that can't (now nothing). */
export function from2d(m: UModel): { model: Sa3Model; unsupported: string[] } {
  const unsupported: string[] = [], P = new Map(m.nodes.map((n) => [n.id, n]));
  const members: Sa3Member[] = m.members.map((b) => {
    const A = P.get(b.a)!, B = P.get(b.b)!, cx = B.x - A.x;
    const st = b.sec ? steelProps(b.sec, m.design?.wGrade) : null, I = b.I * 1e6;
    return {
      id: b.id, a: b.a, b: b.b, E: b.E, G: b.E / 2.6, A: b.A, Iz: I, Iy: st?.Iy ?? I, J: st?.J ?? 2 * I,
      // 2D local y is local x turned 90° anticlockwise; the 3D rule points y up, so members drawn leftwards turn 180°
      ...(cx < -1e-9 ? { roll: 180 } : {}), ...(b.ra ? { ra: true } : {}), ...(b.rb ? { rb: true } : {}), g: b.g ?? DEFAULT_GAMMA,
      ...(b.sec ? { sec: b.sec } : {}), ...(b.rc ? { rc: b.rc } : {}), ...(b.col ? { col: b.col } : {}), ...(b.kx != null ? { kx: b.kx } : {}), ...(b.ly ? { ly: b.ly * 1000 } : {}), ...(b.lb ? { lb: b.lb * 1000 } : {}),
    };
  });
  const sup = new Map(m.supports.map((s) => [s.node, SUP2[s.kind]]));
  const supports: Sa3Support[] = m.nodes.map((n) => ({ node: n.id, ...(sup.get(n.id) ?? {}), uz: true, rx: true, ry: true }));
  const memberLoads: Sa3MemberLoad[] = [];
  for (const l of m.mloads) {
    const b = m.members.find((x) => x.id === l.member);
    if (!b) continue;
    const axes = l.dir === "gX" || l.dir === "gY" ? "global" as const : "local" as const, isX = l.dir === "gX" || l.dir === "lx";
    if (l.kind === "point") { memberLoads.push({ member: l.member, axes, kind: "point", at: l.at * 1000, ...(isX ? { Px: l.P * 1000 } : { Py: l.P * 1000 }), lc: l.lc ?? "D" }); continue; }
    memberLoads.push({ member: l.member, axes, from: l.from * 1000, ...(l.to == null ? {} : { to: l.to * 1000 }),
      ...(isX ? { wx: l.w1, wx2: l.w2 } : { wy: l.w1, wy2: l.w2 }), lc: l.lc ?? "D" });
  }
  return {
    model: {
      nodes: m.nodes.map((n) => ({ id: n.id, x: n.x * 1000, y: n.y * 1000, z: 0 })),
      members, supports,
      loads: m.loads.map((l) => ({ node: l.node, Fx: l.Fx * 1000, Fy: l.Fy * 1000, Mz: l.Mz * 1e6, lc: l.lc ?? "D" })),
      memberLoads, ...(m.selfWeight ? { selfWeight: true } : {}),
    },
    unsupported,
  };
}

/** v3.3.0 (SE audit item 84): accidental torsion, NSCP 2015 Sec. 208.5.1.3 and 208.5.1.4 (p. 2-212 to 2-213). At each
 *  level (nodes at one Y) the E forces Fx and Fz are summed; the mass is taken as displaced by frac (5 %) of the plan
 *  dimension B at that level perpendicular to the force, giving a torque Mt = frac·B·F about Y. Mt is added as extra
 *  E forces in the same direction at that level's nodes, in proportion to their distance d from the level's centre
 *  (ΔF = Mt·d/Σd²), so the added forces sum to zero and their moment about the centre is Mt. Sign ±1 picks the side.
 *  v3.23.0 (SA-34): `ax` multiplies the torque at a level and direction (key `${level y}|X` or `|Z`), for the
 *  torsional amplification Ax of eq. 208-7; see accTorsionAx3. */
export function accTorsion3(m: Sa3Model, sign: 1 | -1, frac = 0.05, ax: Record<string, number> = {}): Sa3Model {
  const byY = new Map<number, Sa3Node[]>();
  for (const n of m.nodes) { const k = Math.round(n.y * 1000) / 1000; byY.set(k, [...(byY.get(k) ?? []), n]); }
  const extra: Sa3Load[] = [];
  for (const [y, nodes] of byY) {
    const ids = new Set(nodes.map((n) => n.id)), el = m.loads.filter((l) => (l.lc ?? "D") === "E" && ids.has(l.node));
    for (const [dir, coord] of [["Fx", "z"], ["Fz", "x"]] as const) {
      const F = el.reduce((a, l) => a + (l[dir] ?? 0), 0);
      if (!F) continue;
      const cs = nodes.map((n) => n[coord]), c0 = cs.reduce((a, v) => a + v, 0) / cs.length, B = Math.max(...cs) - Math.min(...cs);
      const s2 = cs.reduce((a, v) => a + (v - c0) ** 2, 0);
      if (!(B > 0) || !(s2 > 0)) continue;
      const Mt = sign * frac * B * F * (ax[`${y}|${dir === "Fx" ? "X" : "Z"}`] ?? 1);
      nodes.forEach((n, i) => { const d = cs[i] - c0, v = (Mt * d) / s2; if (v) extra.push({ node: n.id, [dir]: v, lc: "E" }); });
    }
  }
  return { ...m, loads: [...m.loads, ...extra] };
}

// ---------------------------------------------------------------- v3.23.0 (SA-34): torsional amplification

/** Ax from the storey drifts at the two ends, signed along the force: δmax the larger size, δavg the size of their
 *  average (ends moving opposite ways, as in a mostly twisting storey, give a small average and a large Ax). */
export function axOf(dA: number, dB: number) {
  const dmax = Math.max(Math.abs(dA), Math.abs(dB)), davg = Math.abs(dA + dB) / 2;
  const irregular = dmax > 1.2 * davg && dmax > 1e-9;
  return { dmax, davg, irregular, Ax: irregular ? (davg > 1e-12 ? Math.min(3, Math.max(1, (dmax / (1.2 * davg)) ** 2)) : 3) : 1 };
}
export type AxLevel = { y: number; dir: "X" | "Z"; dA: number; dB: number; dmax: number; davg: number; irregular: boolean; Ax: number };
/** Accidental torsion with the amplification Ax of NSCP 2015 eq. 208-7 (UBC 97 eq. 30-16), Sec. 208.5.1.4:
 *  where a level is torsionally irregular (Table 208-10 type 1: the largest storey movement at an end is more than
 *  1.2 times the average of the two ends), its accidental torque is multiplied by Ax = (δmax / 1.2δavg)², 1 to 3.0.
 *  The movements are from load case E alone with the ±5 % torsion applied (first pass); δA and δB are the largest
 *  movements along the force of the nodes at the two ends of the level across the force (least and greatest z for a
 *  force along X). Storey drifts (the movement relative to the level below) are used, as Table 208-10 asks. */
export function accTorsionAx3(m: Sa3Model, sign: 1 | -1, frac = 0.05): { model: Sa3Model; levels: AxLevel[] } {
  const once = accTorsion3(m, sign, frac), r = analyse3(factor3(once, { E: 1 }));
  if (!r.ok) return { model: once, levels: [] };
  const byY = new Map<number, Sa3Node[]>();
  for (const n of m.nodes) { const k = Math.round(n.y * 1000) / 1000; byY.set(k, [...(byY.get(k) ?? []), n]); }
  const ys = [...byY.keys()].sort((a, b) => a - b), levels: AxLevel[] = [], ax: Record<string, number> = {};
  const below = (y: number) => { const i = ys.indexOf(y); return i > 0 ? byY.get(ys[i - 1])! : null; };
  for (const y of ys) {
    const nodes = byY.get(y)!, ids = new Set(nodes.map((n) => n.id));
    const el = m.loads.filter((l) => (l.lc ?? "D") === "E" && ids.has(l.node));
    for (const [dir, comp, across] of [["X", "ux", "z"], ["Z", "uz", "x"]] as const) {
      if (!el.some((l) => (dir === "X" ? l.Fx : l.Fz))) continue;
      const cs = nodes.map((n) => n[across]), lo = Math.min(...cs), hi = Math.max(...cs);
      if (!(hi - lo > 1e-6)) continue;
      const prev = below(y);
      // storey drift at a node: its movement minus the movement of the level below at the same end (average there)
      const end = (c: number) => {
        const here = nodes.filter((n) => Math.abs(n[across] - c) < 1e-6).map((n) => r.disp[n.id][comp]);
        const under = prev?.filter((n) => Math.abs(n[across] - c) < 1e-6).map((n) => r.disp[n.id][comp]) ?? [];
        const u0 = under.length ? under.reduce((a, v) => a + v, 0) / under.length : 0;
        return here.map((v) => v - u0).reduce((a, v) => (Math.abs(v) > Math.abs(a) ? v : a), 0); // signed, largest size
      };
      const dA = end(lo), dB = end(hi), { dmax, davg, irregular, Ax } = axOf(dA, dB);
      levels.push({ y, dir, dA, dB, dmax, davg, irregular, Ax });
      if (Ax > 1) ax[`${y}|${dir}`] = Ax;
    }
  }
  return { model: Object.keys(ax).length ? accTorsion3(m, sign, frac, ax) : once, levels };
}
