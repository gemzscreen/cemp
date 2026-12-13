// v2.25.0 (SA-12): free-vibration (modal) analysis of a 2D frame: natural periods, frequencies, mode shapes and the
// effective modal mass in X and Y, for NSCP 208 seismic work (SA-13).
// K φ = ω² M φ is solved as (L⁻¹ M L⁻ᵀ) y = (1/ω²) y with K = L Lᵀ (Cholesky), so massless rotations need no
// condensation. Each member is split into SEG elements (as for buckling). Member self-weight is a consistent mass
// (axial and bending); any other mass (from loads) is lumped by statics to the two ends of the element it sits on.
// Units: N, mm, s, so mass is in tonnes (N·s²/mm) and g = 9806.65 mm/s².
import { localK, transform } from "./frame";
import { cholesky, generalized } from "./eigen";
import type { Fix, Mat, SaModel } from "./types";
import { DEFAULT_GAMMA, toEngine, type UModel } from "./ui";
import type { LoadCase } from "./combos";
import type { ModeShape } from "./second";

export const G_MM = 9806.65; // mm/s²
export const MODAL_SEG = 4;

/** Mass on a member: linear from m1 at s to m2 at e (t/mm, mm from end a), or a point mass `m` (t) at s = e. */
export type LineMass = { member: string; s: number; e: number; m1: number; m2: number; point?: boolean };
export type MassInput = { line: LineMass[]; node: Record<string, number> };

export type Mode = {
  n: number; omega: number; f: number; T: number;   // rad/s, Hz, s
  gx: number; gy: number;                            // participation factors Γ = φᵀMr / φᵀMφ
  mx: number; my: number;                            // effective modal mass as a share of the mass free to move in X, Y
  shape: ModeShape;                                  // factor = period T
};
export type Modal =
  | { ok: true; modes: Mode[]; massX: number; massY: number; total: number; seg: number; dof: number }
  | { ok: false; reason: string };

/** Consistent mass of a uniform beam element in local axes (mbar t/mm, length L mm). */
export function consistentM(mbar: number, L: number): Mat {
  const a = (mbar * L) / 6, t = (mbar * L) / 420, L2 = L * L;
  return [
    [2 * a, 0, 0, a, 0, 0],
    [0, 156 * t, 22 * L * t, 0, 54 * t, -13 * L * t],
    [0, 22 * L * t, 4 * L2 * t, 0, 13 * L * t, -3 * L2 * t],
    [a, 0, 0, 2 * a, 0, 0],
    [0, 54 * t, 13 * L * t, 0, 156 * t, -22 * L * t],
    [0, -13 * L * t, -3 * L2 * t, 0, -22 * L * t, 4 * L2 * t],
  ];
}

export function modal(model: SaModel, mass: MassInput, nModes = 6, seg = MODAL_SEG): Modal {
  const idx = new Map(model.nodes.map((n, i) => [n.id, i]));
  if (!model.nodes.length || !model.members.length) return { ok: false, reason: "Add nodes and members first." };
  let ndof = 3 * model.nodes.length;
  type El = { dofs: number[]; k: Mat; m: Mat };
  const els: El[] = [];
  const pts: Record<string, { x: number; y: number; dofs: number[] }[]> = {};
  const lump: [number, number][] = []; // [translational dof base (ux), tonnes]
  const toG = (T: Mat, k: Mat): Mat => {
    const kT = k.map((row) => T[0].map((_, j) => row.reduce((acc, v, r) => acc + v * T[r][j], 0)));
    return T[0].map((_, i) => T[0].map((_, j) => T.reduce((acc, row, r) => acc + row[i] * kT[r][j], 0)));
  };
  for (const m of model.members) {
    const A = model.nodes[idx.get(m.a)!], B = model.nodes[idx.get(m.b)!];
    if (!A || !B) return { ok: false, reason: `Member ${m.id} joins a node that does not exist.` };
    const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy), Ls = L / seg, T = transform(dx / L, dy / L);
    const kg = toG(T, localK(m.E, m.A, m.I, Ls));
    const ia = 3 * idx.get(m.a)!, ib = 3 * idx.get(m.b)!;
    const nd: number[][] = [[ia, ia + 1, ia + 2]];
    for (let j = 1; j < seg; j++) { nd.push([ndof, ndof + 1, ndof + 2]); ndof += 3; }
    nd.push([ib, ib + 1, ib + 2]);
    pts[m.id] = nd.map((d, j) => ({ x: A.x + (dx * j) / seg, y: A.y + (dy * j) / seg, dofs: d }));
    const lines = mass.line.filter((l) => l.member === m.id);
    for (let j = 0; j < seg; j++) {
      const p = [...nd[j]], q = [...nd[j + 1]];
      if (j === 0 && m.releaseA) p[2] = ndof++;
      if (j === seg - 1 && m.releaseB) q[2] = ndof++;
      const x0 = j * Ls, x1 = (j + 1) * Ls;
      let uni = 0; // uniform mass over the whole element → consistent matrix
      for (const l of lines) {
        if (l.point) {
          const at = Math.min(Math.max(l.s, 0), L), k = Math.min(Math.floor(at / Ls), seg - 1);
          if (k !== j || !l.m1) continue;
          const r = (at - x0) / Ls;
          lump.push([nd[j][0], l.m1 * (1 - r)], [nd[j + 1][0], l.m1 * r]);
          continue;
        }
        const lo = Math.max(l.s, x0), hi = Math.min(l.e, x1);
        if (hi - lo <= 1e-9 * L) continue;
        const w = (x: number) => (l.e > l.s ? l.m1 + ((l.m2 - l.m1) * (x - l.s)) / (l.e - l.s) : l.m1);
        const wa = w(lo), wb = w(hi);
        if (lo <= x0 + 1e-9 * L && hi >= x1 - 1e-9 * L && Math.abs(wa - wb) <= 1e-12 * Math.max(Math.abs(wa), 1e-300)) { uni += wa; continue; }
        const tot = ((wa + wb) / 2) * (hi - lo), xc = tot ? lo + ((hi - lo) * (wa + 2 * wb)) / (3 * (wa + wb)) : lo, r = (xc - x0) / Ls;
        lump.push([nd[j][0], tot * (1 - r)], [nd[j + 1][0], tot * r]);
      }
      els.push({ dofs: [...p, ...q], k: kg, m: uni ? toG(T, consistentM(uni, Ls)) : [] });
    }
  }
  for (const [id, v] of Object.entries(mass.node)) {
    const i = idx.get(id);
    if (i != null && v) lump.push([3 * i, v]);
  }
  const K = Array.from({ length: ndof }, () => new Float64Array(ndof)), M = Array.from({ length: ndof }, () => new Float64Array(ndof));
  for (const e of els) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    K[e.dofs[i]][e.dofs[j]] += e.k[i][j];
    if (e.m.length) M[e.dofs[i]][e.dofs[j]] += e.m[i][j];
  }
  for (const [d, v] of lump) { M[d][d] += v; M[d + 1][d + 1] += v; }
  let total = 0;
  // Total translational mass (X), counting supports: rᵀ M r with r = 1 on every ux dof.
  const ux: number[] = [], uy: number[] = [];
  for (const list of Object.values(pts)) for (const p of list) { ux.push(p.dofs[0]); uy.push(p.dofs[1]); }
  const uxs = [...new Set(ux)], uys = [...new Set(uy)];
  for (const a of uxs) for (const b of uxs) total += M[a][b];
  const fixed = new Set<number>();
  for (const sp of model.supports) {
    const base = 3 * idx.get(sp.node)!;
    ([sp.ux, sp.uy, sp.rz] as (Fix | undefined)[]).forEach((f, j) => {
      if (f === true) fixed.add(base + j);
      else if (typeof f === "number" && f > 0) K[base + j][base + j] += f;
    });
  }
  let maxDiag = 0;
  for (let d = 0; d < ndof; d++) maxDiag = Math.max(maxDiag, Math.abs(K[d][d]));
  for (let d = 0; d < ndof; d++) if (Math.abs(K[d][d]) <= 1e-12 * maxDiag) fixed.add(d);
  const free = [...Array(ndof).keys()].filter((d) => !fixed.has(d));
  const pos = new Map(free.map((d, i) => [d, i]));
  const Kff = free.map((r) => Float64Array.from(free.map((c) => K[r][c]))), Mff = free.map((r) => Float64Array.from(free.map((c) => M[r][c])));
  const ch = cholesky(Kff);
  if (!ch.ok) return { ok: false, reason: "The frame is a mechanism (it can move without bending anything). Fix the supports or members first." };
  const rx = new Float64Array(free.length), ry = new Float64Array(free.length);
  for (const d of uxs) if (pos.has(d)) rx[pos.get(d)!] = 1;
  for (const d of uys) if (pos.has(d)) ry[pos.get(d)!] = 1;
  const Mr = (r: Float64Array) => Mff.map((row) => row.reduce((acc, v, j) => acc + v * r[j], 0));
  const Mrx = Mr(rx), Mry = Mr(ry);
  const massX = Mrx.reduce((a, v, i) => a + v * rx[i], 0), massY = Mry.reduce((a, v, i) => a + v * ry[i], 0);
  if (massX + massY <= 0) return { ok: false, reason: "Nothing that can move has mass. Turn on member self-weight or add dead loads." };
  const eig = generalized(ch.L, Mff, Math.min(nModes, free.length)), top = eig[0]?.mu ?? 0;
  const modes: Mode[] = eig.filter((e) => e.mu > 1e-12 * top).map((e, n) => {
    const phi = e.phi, mm = e.mu; // φᵀKφ = 1, so φᵀMφ = μ
    const lx = phi.reduce((a, v, i) => a + v * Mrx[i], 0), ly = phi.reduce((a, v, i) => a + v * Mry[i], 0);
    const omega = Math.sqrt(1 / mm), u = new Float64Array(ndof);
    free.forEach((d, i) => (u[d] = phi[i]));
    let big = 0, sgn = 1;
    for (const list of Object.values(pts)) for (const p of list) {
      for (const v of [u[p.dofs[0]], u[p.dofs[1]]]) if (Math.abs(v) > big) { big = Math.abs(v); sgn = Math.sign(v) || 1; }
    }
    const sc = big > 0 ? sgn / big : 1;
    return {
      n: n + 1, omega, f: omega / (2 * Math.PI), T: (2 * Math.PI) / omega,
      gx: (lx / mm) * sgn, gy: (ly / mm) * sgn,
      mx: massX ? (lx * lx) / mm / massX : 0, my: massY ? (ly * ly) / mm / massY : 0,
      shape: { factor: (2 * Math.PI) / omega, members: Object.fromEntries(Object.entries(pts).map(([id, list]) => [id, list.map((p) => ({ x: p.x, y: p.y, ux: u[p.dofs[0]] * sc, uy: u[p.dofs[1]] * sc }))])) },
    };
  });
  return { ok: true, modes, massX, massY, total, seg, dof: free.length };
}

// ---- Mass from the editor model ----

export type MassOpts = { selfWeight: boolean; factors: Partial<Record<LoadCase, number>> };
/** Default mass source: member self-weight when the model includes it, all D loads, no live load. */
export const defaultMassOpts = (m: UModel): MassOpts => ({ selfWeight: !!m.selfWeight, factors: { D: 1, L: 0 } });

/** Mass in tonnes from member self-weight (γA/g) and the downward (gravity) part of the loads in each case, times
 *  that case's factor. Upward and sideways loads carry no mass; moments are ignored. */
export function massOf(m: UModel, o: MassOpts): MassInput {
  const nodes = new Map(m.nodes.map((n) => [n.id, n])), line: LineMass[] = [], node: Record<string, number> = {};
  const geo = (id: string) => {
    const b = m.members.find((x) => x.id === id), A = b && nodes.get(b.a), B = b && nodes.get(b.b);
    if (!A || !B) return null;
    const L = Math.hypot(B.x - A.x, B.y - A.y) * 1000;
    return { L, c: ((B.x - A.x) * 1000) / L, s: ((B.y - A.y) * 1000) / L };
  };
  if (o.selfWeight) for (const b of m.members) {
    const g = geo(b.id), w = ((b.g ?? DEFAULT_GAMMA) * b.A * 1e-6) / G_MM; // N/mm → t/mm
    if (g && w) line.push({ member: b.id, s: 0, e: g.L, m1: w, m2: w });
  }
  const fac = (lc?: LoadCase) => o.factors[lc ?? "D"] ?? 0;
  for (const l of m.loads) {
    const k = fac(l.lc);
    if (k && l.Fy < 0) node[l.node] = (node[l.node] ?? 0) + (-l.Fy * 1000 * k) / G_MM;
  }
  for (const l of m.mloads) {
    const k = fac(l.lc), g = geo(l.member);
    if (!k || !g) continue;
    // Global Y part of a unit load in each direction.
    const yPart = l.dir === "gY" ? 1 : l.dir === "gX" ? 0 : l.dir === "ly" ? g.c : g.s;
    if (l.kind === "point") {
      const down = -l.P * yPart * k;
      if (down > 0) line.push({ member: l.member, s: l.at * 1000, e: l.at * 1000, m1: (down * 1000) / G_MM, m2: 0, point: true });
    } else {
      const s = l.from * 1000, e = l.to == null ? g.L : l.to * 1000;
      const d1 = Math.max(0, -l.w1 * yPart * k), d2 = Math.max(0, -l.w2 * yPart * k);
      if (d1 || d2) line.push({ member: l.member, s, e, m1: d1 / G_MM, m2: d2 / G_MM });
    }
  }
  return { line, node };
}

/** Modal analysis of the editor model with the given mass source. */
export function modalOf(m: UModel, o: MassOpts, nModes = 6): Modal {
  return modal(toEngine(m), massOf(m, o), nModes);
}
