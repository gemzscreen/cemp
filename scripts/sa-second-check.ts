// v2.24.0 (SA-11) second-order (P-Δ) analysis and buckling: npx tsx scripts/sa-second-check.ts must print ALL PASS.
// 1. Euler loads for the four standard end conditions within 1 % (one member) and 0.1 % (three members).
// 2. A column with both ends released (hinges) buckles at π²EI/L²; a stable frame with no axial force has no λ.
// 3. P-Δ: cantilever tip sway against the exact beam-column formula; tension stiffens; the iteration settles.
// 4. Portal frame: P-Δ sway amplification against the B2 estimate of NSCP 2015 / AISC 360 Appendix 8, and against
//    1/(1 − 1/λ); λ below 1 makes the P-Δ solve fail as buckling.
// 5. Every example and a 4-bay 2-storey frame: all LRFD combinations solve; time; the design checks take the runs.
// Writes /tmp/sa-second.json for scripts/sa-second-check.py (an independent numpy recalculation).
import { writeFileSync } from "node:fs";
import { analyse, geoK, type SaModel, type SaOk } from "../lib/sa";
import { axialOf, buckling, pDelta, solveSecond, reducedModel } from "../lib/sa/second";
import { jacobiEigen, topEigen } from "../lib/sa/eigen";
import { combosFor } from "../lib/sa/combos";
import { colChecks, steelChecks } from "../lib/sa/design";
import { EXAMPLES, example, toEngine, type UModel } from "../lib/sa/ui";

let fails = 0, n = 0;
const near = (name: string, got: number, want: number, rel: number, show = true) => {
  n++; const good = Math.abs(got - want) <= rel * Math.abs(want); if (!good) fails++;
  if (!good || show) console.log(`${good ? "ok  " : "FAIL"} ${name}: ${+got.toPrecision(7)} vs ${+want.toPrecision(7)} (${(((got - want) / want) * 100).toFixed(3)} %)`);
};
const yes = (name: string, c: boolean) => { n++; if (!c) fails++; console.log(`${c ? "ok  " : "FAIL"} ${name}`); };
const dump: { name: string; model: SaModel; lam: number[]; pd?: Record<string, { ux: number; uy: number; rz: number }>; seg: number }[] = [];

const E = 200000, I = 1e8, A = 1e4, L = 4000;
const column = (top: object, bot: object, nm = 1, P = 1000): SaModel => {
  const nodes = Array.from({ length: nm + 1 }, (_, i) => ({ id: `n${i}`, x: 0, y: (L * i) / nm }));
  return { nodes, members: nodes.slice(1).map((nd, i) => ({ id: `m${i}`, a: `n${i}`, b: nd.id, E, A, I })), supports: [{ node: "n0", ...bot }, { node: `n${nm}`, ...top }], loads: [{ node: `n${nm}`, Fy: -P }] };
};
const lam = (m: SaModel) => { const r = analyse(m) as SaOk, b = buckling(m, axialOf(r)); if (!b.ok) throw new Error(b.reason); return b; };

console.log("1. Euler loads");
const pe = (Math.PI ** 2 * E * I) / L ** 2;
for (const [name, top, bot, exact] of [
  ["fixed-free (K = 2)", {}, { ux: true, uy: true, rz: true }, pe / 4],
  ["pinned-pinned (K = 1)", { ux: true }, { ux: true, uy: true }, pe],
  ["fixed-pinned (K = 0.699)", { ux: true }, { ux: true, uy: true, rz: true }, (20.1907286 * E * I) / L ** 2],
  ["fixed-fixed (K = 0.5)", { ux: true, rz: true }, { ux: true, uy: true, rz: true }, 4 * pe],
] as [string, object, object, number][]) {
  for (const nm of [1, 3]) {
    const m = column(top, bot, nm), b = lam(m);
    near(`${name}, ${nm} member${nm > 1 ? "s" : ""}: Pcr (N)`, b.factors[0] * 1000, exact, nm === 1 ? 0.01 : 0.001);
    dump.push({ name: `euler ${name} ${nm}`, model: m, lam: b.factors, seg: b.seg });
  }
}

console.log("2. Releases and no axial force");
{
  const m = column({ ux: true }, { ux: true, uy: true }); m.members[0].releaseA = true; m.members[0].releaseB = true;
  const b = lam(m);
  near("pinned-pinned by member releases: Pcr (N)", b.factors[0] * 1000, pe, 0.01);
  dump.push({ name: "released column", model: m, lam: b.factors, seg: b.seg });
  const beam: SaModel = { nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 6000, y: 0 }], members: [{ id: "m", a: "a", b: "b", E, A, I }], supports: [{ node: "a", ux: true, uy: true }, { node: "b", uy: true }], loads: [{ node: "b", Mz: 1e6 }] };
  const r = analyse(beam) as SaOk, bb = buckling(beam, axialOf(r));
  yes("a beam with no axial force has no buckling factor", !bb.ok && !!bb.none);
  const k = geoK(1234, 3000);
  yes("geometric stiffness is symmetric", k.every((row, i) => row.every((v, j) => Math.abs(v - k[j][i]) < 1e-9)));
}

{
  // The fast eigen solver against full Jacobi on a random symmetric matrix with a repeated eigenvalue.
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
  const nn = 40, Q = Array.from({ length: nn }, () => new Float64Array(nn)), A0 = Array.from({ length: nn }, () => new Float64Array(nn));
  for (let i = 0; i < nn; i++) for (let j = 0; j <= i; j++) { const v = rnd(); A0[i][j] = A0[j][i] = v; }
  A0[0][0] += 50; A0[1][1] += 50; for (let i = 2; i < nn; i++) A0[i][i] -= 3; void Q;
  const all = Array.from(jacobiEigen(A0).values).sort((a, b) => b - a), top = topEigen(A0, 5);
  yes("tridiagonal + bisection eigenvalues equal Jacobi's (5 largest, 1e-10)", top.values.every((v, i) => Math.abs(v - all[i]) < 1e-10 * Math.abs(all[0])));
  const res = top.vectors.map((x, m) => { let worst = 0; for (let i = 0; i < nn; i++) { let t = 0; for (let j = 0; j < nn; j++) t += A0[i][j] * x[j]; worst = Math.max(worst, Math.abs(t - top.values[m] * x[i])); } return worst; });
  yes(`eigenvectors satisfy A x = μ x (worst residual ${Math.max(...res).toExponential(1)})`, Math.max(...res) < 1e-8);
}

console.log("3. P-Δ on a cantilever");
{
  const P = 0.5 * (pe / 4), H = 2000, kk = Math.sqrt(P / (E * I)), exact = (H * (Math.tan(kk * L) - kk * L)) / (P * kk);
  for (const nm of [1, 4]) {
    const m = column({}, { ux: true, uy: true, rz: true }, nm, P); m.loads[0].Fx = H;
    const pd = pDelta(m), r = pd.res as SaOk;
    near(`tip sway at P = 0.5 Pcr, ${nm} member${nm > 1 ? "s" : ""}`, r.disp[`n${nm}`].ux, exact, nm === 1 ? 0.01 : 0.0005);
    yes(`settled in ${pd.iter} solve(s)`, pd.converged);
    // Base moment in the deformed shape: H L + P Δ.
    near(`base moment = H L + P Δ (${nm})`, Math.abs(r.reactions.n0.Mz), H * L + P * r.disp[`n${nm}`].ux, 1e-6);
    dump.push({ name: `cantilever pd ${nm}`, model: m, lam: [], pd: r.disp, seg: 4 });
  }
  const m = column({}, { ux: true, uy: true, rz: true }, 1, -0.5 * (pe / 4)); m.loads[0].Fx = H; // tension
  const pd = pDelta(m), r = pd.res as SaOk, lin = (H * L ** 3) / (3 * E * I);
  yes(`tension reduces the sway (${(r.disp.n1.ux / lin).toFixed(3)} × first order)`, r.disp.n1.ux < lin && pd.converged);
}

console.log("4. Portal frame against B2");
{
  // Fixed-base portal, 4 m columns, 8 m beam; gravity P on each column top and a lateral H at the beam level.
  const Ic = 1.2e8, Ib = 3.0e8, Hh = 20000;
  const portal = (P: number): SaModel => ({
    nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 0, y: 4000 }, { id: "C", x: 8000, y: 4000 }, { id: "D", x: 8000, y: 0 }],
    members: [{ id: "AB", a: "A", b: "B", E, A, I: Ic }, { id: "BC", a: "B", b: "C", E, A, I: Ib }, { id: "DC", a: "D", b: "C", E, A, I: Ic }],
    supports: [{ node: "A", ux: true, uy: true, rz: true }, { node: "D", ux: true, uy: true, rz: true }],
    loads: [{ node: "B", Fx: Hh, Fy: -P }, { node: "C", Fy: -P }],
  });
  const P1 = 1e5, b1 = lam(portal(P1)), Pcr = b1.factors[0] * 2 * P1;
  console.log(`     storey buckling load ΣPcr = ${(Pcr / 1e3).toFixed(1)} kN`);
  for (const frac of [0.1, 0.2, 0.3, 0.4]) {
    const P = (frac * Pcr) / 2, m = portal(P), pd = pDelta(m), first = pd.first as SaOk;
    const dH = (first.disp.B.ux + first.disp.C.ux) / 2, PeStory = 0.85 * Hh * 4000 / dH, B2 = 1 / (1 - (2 * P) / PeStory);
    const b = lam(m), est = 1 / (1 - 1 / b.factors[0]);
    near(`ΣP = ${frac} ΣPcr: P-Δ sway amplification vs B2 (RM = 0.85)`, pd.amp, B2, 0.03);
    near(`ΣP = ${frac} ΣPcr: P-Δ sway amplification vs 1/(1 − 1/λ)`, pd.amp, est, 0.02);
    dump.push({ name: `portal ${frac}`, model: m, lam: b.factors, pd: (pd.res as SaOk).disp, seg: b.seg });
  }
  {
    // Beam pinned at both ends: each column is a cantilever, the beam a link (P-Δ through released member ends).
    const m = portal(0.2 * Pcr / 2); m.members[1].releaseA = true; m.members[1].releaseB = true;
    const pd = pDelta(m), b = lam(m);
    yes(`hinged-beam portal: P-Δ settles (${pd.iter} solves) and λ = ${b.factors[0].toFixed(3)} is lower than the rigid portal's 5`, pd.converged && b.factors[0] < 5);
    dump.push({ name: "hinged-beam portal", model: m, lam: b.factors, pd: (pd.res as SaOk).disp, seg: b.seg });
  }
  const over = pDelta(portal((1.05 * Pcr) / 2));
  yes(`ΣP = 1.05 ΣPcr: the P-Δ solve fails as buckling (${over.res.ok ? "solved" : over.res.code})`, !over.res.ok && over.res.code === "buckling");
}

console.log("5. Examples on the page");
{
  const big = (): UModel => {
    const m = example("portal-combos"), col = m.members[0], bm = m.members[1];
    const nodes = [], members = [], supports = [];
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 2; j++) nodes.push({ id: String.fromCharCode(65 + i) + j, x: i * 6, y: j * 3.5 });
    for (let i = 0; i <= 4; i++) { supports.push({ node: String.fromCharCode(65 + i) + "0", kind: "fixed" as const }); for (let j = 0; j < 2; j++) members.push({ ...col, id: `C${i}${j}`, a: String.fromCharCode(65 + i) + j, b: String.fromCharCode(65 + i) + (j + 1) }); }
    for (let i = 0; i < 4; i++) for (let j = 1; j <= 2; j++) members.push({ ...bm, id: `B${i}${j}`, a: String.fromCharCode(65 + i) + j, b: String.fromCharCode(66 + i) + j });
    const loads = [{ key: "w1", node: "A1", Fx: 20, Fy: 0, Mz: 0, lc: "W" as const }, { key: "w2", node: "A2", Fx: 10, Fy: 0, Mz: 0, lc: "W" as const }];
    const mloads = members.filter((b) => b.id.startsWith("B")).flatMap((b, k) => [{ key: `d${k}`, member: b.id, kind: "dist" as const, dir: "gY" as const, w1: -20, w2: -20, from: 0, to: null, lc: "D" as const }, { key: `l${k}`, member: b.id, kind: "dist" as const, dir: "gY" as const, w1: -12, w2: -12, from: 0, to: null, lc: "L" as const }]);
    return { ...m, nodes, members, supports, loads, mloads };
  };
  const models: [string, UModel][] = [...EXAMPLES.map((e) => [e.name, example(e.id)] as [string, UModel]), ["4-bay 2-storey frame", big()]];
  for (const [name, um] of models) {
    const lr = combosFor(um).filter((c) => c.method === "LRFD");
    if (!lr.length) continue;
    const t0 = performance.now(), runs = solveSecond(um, lr, true), ms = performance.now() - t0;
    const solved = runs.filter((r) => r.res.ok).length, lams = runs.filter((r) => r.buckle.ok).map((r) => (r.buckle.ok ? r.buckle.factors[0] : 0));
    yes(`${name}: ${solved}/${runs.length} combinations solve second order, lowest λ ${lams.length ? Math.min(...lams).toFixed(2) : "none"}, ${ms.toFixed(0)} ms`, solved === runs.length && runs.every((r) => r.pd.converged || !r.res.ok));
    const st = steelChecks(um, runs), co = colChecks(um, runs, true);
    if (st) yes(`${name}: steel checks take the second-order runs`, st.length > 0);
    if (co?.length) yes(`${name}: RC columns take them without the sway warning`, co.every((d) => d.all.every((c) => !c.warn.some((w) => w.includes("sway magnifier")))));
    if (name === "4-bay 2-storey frame") {
      const r = runs.find((x) => x.buckle.ok && x.combo.f.W) ?? runs.find((x) => x.buckle.ok)!, eng = toEngine(reducedModel(um), r.combo.f);
      dump.push({ name: `big ${r.combo.name}`, model: eng, lam: r.buckle.ok ? r.buckle.factors : [], pd: (r.res as SaOk).disp, seg: 4 });
      yes(`${name}: stiffness reduction lowers λ`, (() => { const p = solveSecond(um, [r.combo], false)[0]; return p.buckle.ok && r.buckle.ok && r.buckle.factors[0] < p.buckle.factors[0]; })());
    }
  }
}

writeFileSync("/tmp/sa-second.json", JSON.stringify(dump));
console.log(`wrote /tmp/sa-second.json (${dump.length} models)`);
console.log(fails ? `${fails} FAILED of ${n}` : `ALL PASS (${n} checks)`);
process.exit(fails ? 1 : 0);
