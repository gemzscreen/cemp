// v3.16.0 (SA-28): checks second-order (P-Δ) analysis and buckling in 3D (lib/sa/second3.ts, geoK3 in frame3d.ts).
// 1) Euler loads: pinned-pinned and fixed-free columns about the weak axis, in both directions, and a pinned-end
//    member; 2) the 3D P-Δ and buckling of 2D models brought into 3D match the 2D engine (lib/sa/second.ts);
// 3) amplification against 1/(1 − P/Pcr) for a cantilever; tension stiffens; sway along Z as along X;
// 4) statics: forces still balance after P-Δ; 5) the reduced stiffness; 6) the steel building's combinations.
// Run: npx tsx scripts/sa-3d-second-check.ts  (must print ALL PASS)
import { analyse3, type Sa3Ok } from "@/lib/sa";
import type { Sa3Model } from "@/lib/sa/frame3d";
import { geoK3 } from "@/lib/sa/frame3d";
import { combos3, factor3, from2d, member3Props } from "@/lib/sa/design3d";
import { axialOf3, buckling3, pDelta3, reducedModel3, solveSecond3 } from "@/lib/sa/second3";
import { axialOf, buckling, pDelta } from "@/lib/sa/second";
import { example, toEngine } from "@/lib/sa/ui";
import { combosFor } from "@/lib/sa/combos";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import { sec3Props } from "@/lib/sa/edit3d";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-12);

const w = member3Props("W10x33")!, L = 4000, E = w.E;
const Imin = Math.min(w.Iy, w.Iz), Imax = Math.max(w.Iy, w.Iz);

// 0. the geometric stiffness is symmetric, and its force rows add to zero (it moves no load anywhere)
{
  const g = geoK3(-1e5, L, {});
  let asym = 0, rowSum = 0;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) asym = Math.max(asym, Math.abs(g[i][j] - g[j][i]));
  for (const c of [1, 2]) for (let j = 0; j < 12; j++) rowSum = Math.max(rowSum, Math.abs(g[c][j] + g[c + 6][j]));
  ok(asym === 0 && rowSum < 1e-9, "geoK3 is symmetric and its transverse forces balance");
}

// 1. Euler buckling loads
const col = (base: Record<string, boolean>, top: Record<string, boolean>, P: number, mem = {}): Sa3Model => ({
  nodes: [{ id: "A", x: 0, y: 0, z: 0 }, { id: "B", x: 0, y: L, z: 0 }],
  members: [{ id: "C", a: "A", b: "B", ...w, ...mem }], supports: [{ node: "A", ...base }, { node: "B", ...top }],
  loads: [{ node: "B", Fy: -P }],
});
const pin = { ux: true, uy: true, uz: true, ry: true }, guide = { ux: true, uz: true }, fix = { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true };
const P0 = 100e3;
{
  const m = col(pin, guide, P0), r = analyse3(m) as Sa3Ok, b = buckling3(m, axialOf3(r));
  const want = (Math.PI ** 2 * E * Imin) / L ** 2 / P0;
  ok(b.ok && rel(b.factors[0], want) < 0.01, `pinned column: λ = ${b.ok ? b.factors[0].toFixed(3) : "–"} against π²EI(weak)/L²P = ${want.toFixed(3)} (each member in ${b.ok ? b.seg : "?"})`);
  const b4 = buckling3(m, axialOf3(r), 4);
  ok(b4.ok && rel(b4.factors[0], want) < 0.001, `pinned column split in 4: within 0.1 % (${b4.ok ? (100 * rel(b4.factors[0], want)).toFixed(3) : "–"} %)`);
  const strong = (Math.PI ** 2 * E * Imax) / L ** 2 / P0;
  ok(b.ok && b.factors.some((f) => rel(f, strong) < 0.01), `the strong-axis mode is found too: λ = ${strong.toFixed(3)}`);
}
{
  const m = col(fix, {}, P0), r = analyse3(m) as Sa3Ok, b = buckling3(m, axialOf3(r));
  const want = (Math.PI ** 2 * E * Imin) / (4 * L ** 2) / P0;
  ok(b.ok && rel(b.factors[0], want) < 0.005, `fixed-free column: λ = ${b.ok ? b.factors[0].toFixed(3) : "–"} against π²EI/(4L²P) = ${want.toFixed(3)}`);
}
{ // the same pinned column drawn as a member pinned at both ends between fixed supports: same Euler load
  const m = col(fix, { ux: true, uz: true, rx: true, ry: true, rz: true }, P0, { ra: true, rb: true }), r = analyse3(m) as Sa3Ok, b = buckling3(m, axialOf3(r));
  const want = (Math.PI ** 2 * E * Imin) / L ** 2 / P0;
  ok(b.ok && rel(b.factors[0], want) < 0.01, `member pinned at both ends: λ = ${b.ok ? b.factors[0].toFixed(3) : "–"} against ${want.toFixed(3)}`);
}
{ // a truss bar in compression: string stiffness only, no sideways buckling of its own; a tension bar gives none
  const m = col(pin, guide, P0, { truss: true });
  const r = analyse3({ ...m, supports: [{ node: "A", ...fix }, { node: "B", ux: true, uz: true }] }) as Sa3Ok;
  ok(r.ok && Math.abs(axialOf3(r).C + P0) < 1e-6, "a vertical truss bar carries the load as axial force");
  const t = buckling3(col(fix, guide, -P0), axialOf3(analyse3(col(fix, guide, -P0)) as Sa3Ok));
  ok(!t.ok && !!t.none, "a column in tension has no buckling load");
}

// 2. 2D models brought into 3D give the 2D P-Δ and buckling answers
for (const id of ["portal-sway", "portal-combos", "rc-two-storey"]) {
  const m2 = example(id), m3 = from2d(m2).model, cs = combosFor(m2).filter((c) => c.method === "LRFD").slice(0, 4);
  let worstM = 0, worstAmp = 0, worstLam = 0, runs = 0;
  for (const c of cs.length ? cs : [{ id: "all", name: "all", method: "LRFD" as const, f: { D: 1, L: 1, Lr: 1, W: 1, E: 1 } }]) {
    const e2 = toEngine(m2, c.f), pd2 = pDelta(e2), pd3 = pDelta3(factor3(m3, c.f));
    if (!pd2.res.ok || !pd3.res.ok) continue;
    runs++;
    const r2 = pd2.res, r3 = pd3.res as Sa3Ok, Mmax = Math.max(1, ...Object.values(r2.members).map((q) => Math.max(...q.diagram.max.M.map(Math.abs))));
    for (const [mid, q] of Object.entries(r2.members)) worstM = Math.max(worstM, Math.abs(q.diagram.max.M[1] - r3.members[mid].max.Mz[1]) / Mmax, Math.abs(q.diagram.max.M[0] - r3.members[mid].max.Mz[0]) / Mmax);
    if (pd2.amp !== 1) worstAmp = Math.max(worstAmp, rel(pd3.amp, pd2.amp));
    const b2 = pd2.first.ok ? buckling(e2, axialOf(pd2.first)) : null, b3 = buckling3(factor3(m3, c.f), axialOf3(pd3.first as Sa3Ok), 4);
    if (b2?.ok && b3.ok) worstLam = Math.max(worstLam, rel(b3.factors[0], b2.factors[0]));
  }
  ok(runs > 0 && worstM < 1e-6 && worstAmp < 1e-6 && worstLam < 1e-3, `${id}: ${runs} combination(s), P-Δ moments and sway as in 2D (largest difference ${worstM.toExponential(1)} of the largest moment), buckling within ${(worstLam * 100).toFixed(3)} %`);
}

// 3. amplification: a cantilever column with a sideways load H at the top and a load P on it
{
  const H = 5e3, m = col(fix, {}, 0), Pcr = (Math.PI ** 2 * E * Imin) / (4 * L ** 2);
  // put the sideways load across the weak axis: find which global direction bends about the smaller I
  const r0 = analyse3({ ...m, loads: [{ node: "B", Fx: H }] }) as Sa3Ok, r1 = analyse3({ ...m, loads: [{ node: "B", Fz: H }] }) as Sa3Ok;
  const weakX = Math.abs(r0.disp.B.ux) > Math.abs(r1.disp.B.uz), dir = weakX ? "Fx" : "Fz";
  for (const frac of [0.2, 0.5]) {
    const pd = pDelta3({ ...m, loads: [{ node: "B", Fy: -frac * Pcr, [dir]: H }] });
    const want = 1 / (1 - frac); // close to the exact sway amplification of a cantilever (within ~2 % here)
    ok(pd.converged && rel(pd.amp, want) < 0.03, `cantilever at P = ${frac}Pcr: sway amplified ${pd.amp.toFixed(3)} times, 1/(1 − P/Pcr) = ${want.toFixed(3)}`);
  }
  const pt = pDelta3({ ...m, loads: [{ node: "B", Fy: 0.5 * Pcr, [dir]: H }] });
  ok(pt.amp < 1 && pt.amp > 0.5, `in tension the sway drops (${pt.amp.toFixed(3)} times): tension stiffens`);
  const past = pDelta3({ ...m, loads: [{ node: "B", Fy: -1.2 * Pcr, [dir]: H }] });
  ok(!past.res.ok || !past.converged || past.amp < 0, "past the buckling load the second-order solve has no stable answer");
  // a square tube bends the same both ways, so sway along Z is amplified as along X
  const box = sec3Props("SHS100x5");
  if (box && Math.abs(box.Iy - box.Iz) < 1e-6 * box.Iz) {
    const bm: Sa3Model = { ...m, members: [{ id: "C", a: "A", b: "B", ...box }] }, Pb = (Math.PI ** 2 * box.E * box.Iz) / (4 * L ** 2);
    const ax = pDelta3({ ...bm, loads: [{ node: "B", Fy: -0.4 * Pb, Fx: H }] }), az = pDelta3({ ...bm, loads: [{ node: "B", Fy: -0.4 * Pb, Fz: H }] });
    ok(rel(ax.amp, az.amp) < 1e-9, `a square tube sways the same along X and Z (${ax.amp.toFixed(4)} and ${az.amp.toFixed(4)})`);
  } else ok(true, "no square tube with equal Iy and Iz in the library to compare X and Z (skipped)");
}

// 4. statics after P-Δ: Σ forces still balance (moments about the origin don't, by design: they include the sway)
{
  const sb = EXAMPLES_3D.find((e) => e.key === "steel")!.model, c = combos3(sb).find((x) => x.method === "LRFD" && x.f.W)!;
  const fm = factor3(sb, c.f), pd = pDelta3(fm), r = pd.res as Sa3Ok, r1 = pd.first as Sa3Ok;
  const sum = (q: Sa3Ok, k: "Fx" | "Fy" | "Fz") => Object.values(q.reactions).reduce((a, v) => a + v[k], 0);
  ok(pd.converged && Math.abs(sum(r, "Fx") - sum(r1, "Fx")) < 1e-6 * Math.abs(sum(r1, "Fx")) && Math.abs(sum(r, "Fy") - sum(r1, "Fy")) < 1e-6 * Math.abs(sum(r1, "Fy")), `steel building, ${c.name}: after P-Δ (${pd.iter} solves) the reactions still add up to the loads`);
  ok(pd.amp > 1 && pd.amp < 1.2, `steel building, ${c.name}: sway amplified ${pd.amp.toFixed(3)} times at ${pd.node}`);
  const runs = solveSecond3(sb, combos3(sb).filter((x) => x.method === "LRFD"), true);
  const lam = Math.min(...runs.flatMap((q) => (q.buckle.ok ? [q.buckle.factors[0]] : [])));
  ok(runs.every((q) => q.res.ok) && lam > 1 && Number.isFinite(lam), `steel building: all ${runs.length} LRFD combinations solve second order with reduced stiffness; lowest λ = ${lam.toFixed(2)}`);
  const big = runs.find((q) => q.buckle.ok && q.buckle.factors[0] === lam)!;
  if (big.buckle.ok) ok(big.pd.amp <= 1 / (1 - 1 / lam) * 1.05, `the sway amplification (${big.pd.amp.toFixed(3)}) is within the 1/(1 − 1/λ) estimate (${(1 / (1 - 1 / lam)).toFixed(3)})`);
}

// 5. reduced stiffness
{
  const m: Sa3Model = { nodes: [{ id: "A", x: 0, y: 0, z: 0 }, { id: "B", x: 0, y: 3000, z: 0 }, { id: "C", x: 5000, y: 3000, z: 0 }], supports: [], loads: [],
    members: [{ id: "S", a: "A", b: "B", ...sec3Props("W10x33")! }, { id: "RC", a: "A", b: "B", ...sec3Props("RC400x400-28")! }, { id: "RB", a: "B", b: "C", ...sec3Props("RC300x600-28")! }, { id: "X", a: "B", b: "C", E: 1, G: 1, A: 1, Iy: 1, Iz: 1, J: 1 }] };
  const r = reducedModel3(m), by = (id: string) => [m.members.find((b) => b.id === id)!, r.members.find((b) => b.id === id)!];
  const [s0, s1] = by("S"), [c0, c1] = by("RC"), [b0, b1] = by("RB"), [x0, x1] = by("X");
  ok(rel(s1.E, 0.8 * s0.E) < 1e-12 && s1.Iz === s0.Iz && s1.A === s0.A, "steel: 0.8 E (so 0.8 EA and 0.8 EI), AISC 360 C2.3");
  ok(rel(c1.Iz, 0.7 * c0.Iz) < 1e-12 && rel(c1.Iy, 0.7 * c0.Iy) < 1e-12 && c1.A === c0.A, "RC column: 0.70 Ig about both axes, NSCP 406.6.3.1.1");
  ok(rel(b1.Iz, 0.35 * b0.Iz) < 1e-12 && rel(b1.Iy, 0.35 * b0.Iy) < 1e-12, "RC beam: 0.35 Ig about both axes");
  ok(JSON.stringify(x0) === JSON.stringify(x1), "custom values are left as entered");
}

console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
