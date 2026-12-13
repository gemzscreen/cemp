// v2.19.0 (SA-06): load cases, NSCP 2015 load combinations and envelopes.
// Each combination is solved as its own model with factored loads (exact, and diagrams stay exact); the check script
// confirms that this equals the factored sum of the separate load-case results (superposition, linear analysis).
// Only D, L, Lr, W and E are modelled; F, H, T and R terms of the NSCP combinations are taken as zero.
// v3.3.0 (SE audit): E = rho Eh + Ev in the combinations (208.6.1), 0.75Lr added to ASD 203-13 with E, alternate ASD
// combinations 203-16 to 203-18 on request.
import { analyse, stationAt, type SaOk, type SaResult } from "@/lib/sa";
import { toEngine, type UModel } from "./ui";
import { crackedRC, hasRC } from "./cracked";

export type LoadCase = "D" | "L" | "Lr" | "W" | "E";
export const LOAD_CASES: LoadCase[] = ["D", "L", "Lr", "W", "E"];
export const CASE_LABEL: Record<LoadCase, string> = {
  D: "D, dead", L: "L, live", Lr: "Lr, roof live", W: "W, wind", E: "E, earthquake",
};
export type Factors = Partial<Record<LoadCase, number>>;
export type Combo = { id: string; name: string; method: "LRFD" | "ASD"; f: Factors };
/** ev: the Ev factor 0.5 Ca I added to D in strength design; rho: the redundancy factor on Eh (NSCP 208.6.1). */
export type DesignOpts = { f1: 0.5 | 1; reverse: boolean; wGrade?: "A36" | "A572-50"; ev?: number; rho?: number; alt?: boolean;
  /** v3.3.0: RC members cracked (0.70Ig columns, 0.35Ig beams) in combinations with E (208.6.2); on unless false. */
  crackedE?: boolean };
export const DEFAULT_DESIGN: DesignOpts = { f1: 0.5, reverse: true };
/** v3.3.0: when no seismic site is set, Ev = 0.5 Ca I with zone 4, soil SD, Na = 1 (Ca = 0.44) and I = 1, and
 *  rho = 1.5, the upper bound of eq. 208-20 (NSCP 2015 Sec. 208.6.1, p. 2-219). Both are conservative defaults. */
export const EV_DEFAULT = 0.22, RHO_DEFAULT = 1.5;
export const evOf = (o: DesignOpts) => o.ev ?? EV_DEFAULT;
export const rhoOf = (o: DesignOpts) => Math.min(1.5, Math.max(1, o.rho ?? RHO_DEFAULT));

/** Cases that carry any load in the model (self-weight counts as D). */
export function presentCases(m: UModel): Set<LoadCase> {
  const s = new Set<LoadCase>();
  if (m.selfWeight && m.members.length) s.add("D");
  for (const l of m.loads) if (l.Fx || l.Fy || l.Mz) s.add(l.lc ?? "D");
  for (const l of m.mloads) if (l.kind === "point" ? l.P : l.w1 || l.w2) s.add(l.lc ?? "D");
  return s;
}

const E14 = 1 / 1.4;
/** NSCP 2015 Sec. 203.3.1 (strength design / LRFD) and Sec. 203.4.1 (allowable stress design), basic combinations.
 *  v3.3.0: E = rho Eh + Ev (Sec. 208.6.1, eq. 208-18, p. 2-219). Ev = 0.5 Ca I D is added to the dead load effect in
 *  strength design, so 203-5 is (1.2 + ev)D + rho E + f1 L and 203-7 is (0.9 − ev)D + rho E (Ev taken against the dead
 *  load in the uplift case). Ev may be taken as zero in allowable stress design, so ASD uses rho Eh only. */
export function nscpTable(f1: number, ev = 0, rho = 1): Combo[] {
  const L = (n: string, f: Factors): Combo => ({ id: `U${n}`, name: `LRFD ${n}`, method: "LRFD", f });
  const A = (n: string, f: Factors): Combo => ({ id: `S${n}`, name: `ASD ${n}`, method: "ASD", f });
  return [
    L("1", { D: 1.4 }),
    L("2", { D: 1.2, L: 1.6, Lr: 0.5 }),
    L("3a", { D: 1.2, Lr: 1.6, L: f1 }),
    L("3b", { D: 1.2, Lr: 1.6, W: 0.5 }),
    L("4", { D: 1.2, W: 1.0, L: f1, Lr: 0.5 }),
    L("5", { D: 1.2 + ev, E: rho, L: f1 }),
    L("6", { D: 0.9, W: 1.0 }),
    L("7", { D: 0.9 - ev, E: rho }),
    A("1", { D: 1 }),
    A("2", { D: 1, L: 1 }),
    A("3", { D: 1, Lr: 1 }),
    A("4", { D: 1, L: 0.75, Lr: 0.75 }),
    A("5a", { D: 1, W: 0.6 }),
    A("5b", { D: 1, E: rho * E14 }),
    A("6a", { D: 1, W: 0.45, L: 0.75, Lr: 0.75 }),
    A("6b", { D: 1, E: 0.75 * rho * E14, L: 0.75, Lr: 0.75 }),
    A("7", { D: 0.6, W: 0.6 }),
    A("8", { D: 0.6, E: rho * E14 }),
  ];
}
/** NSCP 2015 Sec. 203.4.2 alternate basic ASD combinations 203-16 to 203-18 (p. 2-11); 203-13 to 203-15 are the same
 *  as basic ones above. A one-third increase in allowable stress is permitted with these (it is not applied here). */
export function nscpAlt(rho = 1): Combo[] {
  const A = (n: string, f: Factors): Combo => ({ id: `S${n}`, name: `ASD alt ${n}`, method: "ASD", f });
  return [A("16", { D: 1, L: 1, Lr: 1 }), A("17", { D: 1, L: 1, W: 0.6 }), A("18", { D: 1, L: 1, E: rho * E14 })];
}

/** The combinations that matter for this model: lateral cases also reversed when asked, and duplicates dropped
 *  (two combinations with the same factors on every case that has load are the same check). */
export function combosFor(m: UModel, o: DesignOpts = DEFAULT_DESIGN): Combo[] {
  return combosForCases(presentCases(m), o);
}
/** The combinations for a set of load cases that carry load (v3.2.0: shared by the 2D and 3D paths). */
export function combosForCases(has: Set<LoadCase>, o: DesignOpts = DEFAULT_DESIGN): Combo[] {
  const out: Combo[] = [];
  const ev = has.has("E") ? evOf(o) : 0, rho = rhoOf(o);
  for (const c of [...nscpTable(o.f1, ev, rho), ...(o.alt ? nscpAlt(rho) : [])]) {
    out.push(c);
    if (o.reverse) for (const k of ["W", "E"] as const) if (c.f[k] && has.has(k)) out.push({ ...c, id: `${c.id}-${k}`, name: `${c.name} (−${k})`, f: { ...c.f, [k]: -(c.f[k] as number) } });
  }
  const seen = new Set<string>();
  return out.filter((c) => {
    if (![...has].some((k) => c.f[k])) return false;
    const sig = c.method + LOAD_CASES.map((k) => (has.has(k) ? (c.f[k] ?? 0).toFixed(6) : "0")).join("|");
    if (seen.has(sig)) return false;
    seen.add(sig); return true;
  });
}

/** "1.2D + 1.6L + 0.5Lr"; with `has`, only the cases that carry load in the model are written. */
export const comboText = (c: Combo, has?: Set<LoadCase>) => LOAD_CASES.filter((k) => c.f[k] && (!has || has.has(k))).map((k, i) => {
  const v = c.f[k] as number, a = Math.abs(v), s = v < 0 ? "− " : i ? "+ " : "";
  const n = Math.abs(a - E14) < 1e-9 ? `${k}/1.4` : Math.abs(a - 0.75 * E14) < 1e-9 ? `0.75(${k}/1.4)` : `${a === 1 ? "" : +a.toFixed(3)}${k}`;
  return s + n;
}).join(" ");

export type Run = { combo: Combo; res: SaResult };
/** v3.3.0: combinations with E are solved with cracked RC stiffness (NSCP 208.6.2) unless design.crackedE is false. */
export const crackedFor = (m: UModel) => ((m.design ?? DEFAULT_DESIGN).crackedE !== false && hasRC(m) ? crackedRC(m) : null);
export function solveCombos(m: UModel, combos: Combo[]): Run[] {
  const cr = crackedFor(m);
  return combos.map((combo) => ({ combo, res: analyse(toEngine(cr && combo.f.E ? cr : m, combo.f)) }));
}

type Ext = { v: number; by: string };
export type MemberEnv = {
  x: number[]; Nmax: number[]; Nmin: number[]; Vmax: number[]; Vmin: number[]; Mmax: number[]; Mmin: number[];
  ext: { Nmax: Ext; Nmin: Ext; Vabs: Ext; Mmax: Ext & { at: number }; Mmin: Ext & { at: number }; vabs: Ext };
};
export type Env = {
  n: number;
  members: Record<string, MemberEnv>;
  reactions: Record<string, { Rx: [Ext, Ext]; Ry: [Ext, Ext]; Mz: [Ext, Ext] }>;
  disp: Record<string, { ux: Ext; uy: Ext }>;
};

/** Max and min over every run, at common stations along each member, with the combination that gives each extreme. */
export function envelope(runs: Run[]): Env | null {
  const ok = runs.filter((r): r is { combo: Combo; res: SaOk } => r.res.ok);
  if (!ok.length) return null;
  const first = ok[0].res;
  const env: Env = { n: ok.length, members: {}, reactions: {}, disp: {} };
  for (const id of Object.keys(first.members)) {
    const L = first.members[id].L, n = 96;
    const pts: { x: number; incl: boolean }[] = [];
    for (let i = 0; i <= n; i++) pts.push({ x: (L * i) / n, incl: true });
    for (const r of ok) {
      const mf = r.res.members[id];
      for (const ld of mf.loads) {
        if (ld.point) pts.push({ x: ld.s, incl: false }, { x: ld.s, incl: true }); else pts.push({ x: ld.s, incl: true }, { x: ld.e, incl: true });
      }
      pts.push({ x: mf.diagram.at.Mmax, incl: true }, { x: mf.diagram.at.Mmin, incl: true });
    }
    pts.sort((p, q) => p.x - q.x || Number(p.incl) - Number(q.incl));
    const st = pts.filter((p, i) => i === 0 || p.x !== pts[i - 1].x || p.incl !== pts[i - 1].incl);
    const e: MemberEnv = {
      x: st.map((p) => p.x), Nmax: [], Nmin: [], Vmax: [], Vmin: [], Mmax: [], Mmin: [],
      ext: { Nmax: { v: -Infinity, by: "" }, Nmin: { v: Infinity, by: "" }, Vabs: { v: 0, by: "" }, Mmax: { v: -Infinity, by: "", at: 0 }, Mmin: { v: Infinity, by: "", at: 0 }, vabs: { v: 0, by: "" } },
    };
    st.forEach((p, i) => {
      for (const r of ok) {
        const mf = r.res.members[id], s = stationAt(mf.end, mf.loads, p.x, p.incl), nm = r.combo.name;
        if (i === e.Mmax.length) { e.Nmax.push(s.N); e.Nmin.push(s.N); e.Vmax.push(s.V); e.Vmin.push(s.V); e.Mmax.push(s.M); e.Mmin.push(s.M); }
        else {
          e.Nmax[i] = Math.max(e.Nmax[i], s.N); e.Nmin[i] = Math.min(e.Nmin[i], s.N);
          e.Vmax[i] = Math.max(e.Vmax[i], s.V); e.Vmin[i] = Math.min(e.Vmin[i], s.V);
          e.Mmax[i] = Math.max(e.Mmax[i], s.M); e.Mmin[i] = Math.min(e.Mmin[i], s.M);
        }
        if (s.N > e.ext.Nmax.v) e.ext.Nmax = { v: s.N, by: nm };
        if (s.N < e.ext.Nmin.v) e.ext.Nmin = { v: s.N, by: nm };
        if (Math.abs(s.V) > Math.abs(e.ext.Vabs.v)) e.ext.Vabs = { v: s.V, by: nm };
        if (s.M > e.ext.Mmax.v) e.ext.Mmax = { v: s.M, by: nm, at: p.x };
        if (s.M < e.ext.Mmin.v) e.ext.Mmin = { v: s.M, by: nm, at: p.x };
      }
    });
    for (const r of ok) {
      const d = r.res.members[id].diagram.max.v, v = Math.abs(d[0]) > Math.abs(d[1]) ? d[0] : d[1];
      if (Math.abs(v) > Math.abs(e.ext.vabs.v)) e.ext.vabs = { v, by: r.combo.name };
    }
    env.members[id] = e;
  }
  const pair = (): [Ext, Ext] => [{ v: Infinity, by: "" }, { v: -Infinity, by: "" }];
  const push = (p: [Ext, Ext], v: number, by: string) => { if (v < p[0].v) p[0] = { v, by }; if (v > p[1].v) p[1] = { v, by }; };
  for (const r of ok) {
    for (const [nd, R] of Object.entries(r.res.reactions)) {
      const e = (env.reactions[nd] ??= { Rx: pair(), Ry: pair(), Mz: pair() });
      push(e.Rx, R.Rx, r.combo.name); push(e.Ry, R.Ry, r.combo.name); push(e.Mz, R.Mz, r.combo.name);
    }
    for (const [nd, d] of Object.entries(r.res.disp)) {
      const e = (env.disp[nd] ??= { ux: { v: 0, by: "" }, uy: { v: 0, by: "" } });
      if (Math.abs(d.ux) > Math.abs(e.ux.v)) e.ux = { v: d.ux, by: r.combo.name };
      if (Math.abs(d.uy) > Math.abs(e.uy.v)) e.uy = { v: d.uy, by: r.combo.name };
    }
  }
  return env;
}
