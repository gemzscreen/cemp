// v2.25.0 (SA-12) modal analysis: npx tsx scripts/sa-modal-check.ts must print ALL PASS.
// 1. Cantilever with its own mass: bending periods (β = 1.8751, 4.6941, 7.8548) and the axial period, closed form.
// 2. Simply supported beam: (nπ)² √(EI/mL⁴) for n = 1, 2, 3; a massless beam with a mid-span mass: √(48EI/mL³).
// 3. Shear buildings (rigid beams, massless columns, floor masses from dead loads): ωj = 2√(k/m) sin((2j−1)π/(2(2N+1)))
//    for N = 2, 3, 5 storeys, and the effective modal mass of each mode against the closed-form mode shapes.
// 4. Mass bookkeeping: every mode together carries all the mass; a full-length D load equals self-weight; the total
//    weight; loads that point up or sideways add no mass; a sloped member's perpendicular load counts by its Y part.
// 5. A mechanism and a massless frame are refused; every example and a 4-bay 2-storey frame solve, with the time.
// Writes /tmp/sa-modal.json for scripts/sa-modal-check.py (an independent numpy recalculation).
import { writeFileSync } from "node:fs";
import type { SaModel } from "../lib/sa";
import { G_MM, massOf, modal, modalOf, defaultMassOpts, type MassInput, type Modal } from "../lib/sa/modal";
import { EXAMPLES, example, toEngine, type UModel } from "../lib/sa/ui";

let fails = 0, n = 0;
const near = (name: string, got: number, want: number, rel: number, show = true) => {
  n++; const good = Math.abs(got - want) <= rel * Math.abs(want); if (!good) fails++;
  if (!good || show) console.log(`${good ? "ok  " : "FAIL"} ${name}: ${+got.toPrecision(7)} vs ${+want.toPrecision(7)} (${(((got - want) / want) * 100).toFixed(4)} %)`);
};
const yes = (name: string, c: boolean) => { n++; if (!c) fails++; console.log(`${c ? "ok  " : "FAIL"} ${name}`); };
const dump: { name: string; model: SaModel; mass: MassInput; seg: number; T: number[]; mx: number[]; my: number[] }[] = [];
const ok = (r: Modal) => { if (!r.ok) throw new Error(r.reason); return r; };
const keep = (name: string, model: SaModel, mass: MassInput, r: Modal) => {
  if (r.ok) dump.push({ name, model, mass, seg: r.seg, T: r.modes.map((m) => m.T), mx: r.modes.map((m) => m.mx), my: r.modes.map((m) => m.my) });
};

const E = 200000, I = 1e8, A = 1e4, L = 4000, mbar = (77 * A * 1e-6) / G_MM; // t/mm (steel, γ 77 kN/m³)
const line = (ids: string[], len: number): MassInput => ({ line: ids.map((id) => ({ member: id, s: 0, e: len, m1: mbar, m2: mbar })), node: {} });

console.log("1. Cantilever with its own mass");
for (const nm of [1, 3]) {
  const nodes = Array.from({ length: nm + 1 }, (_, i) => ({ id: `n${i}`, x: 0, y: (L * i) / nm }));
  const model: SaModel = { nodes, members: nodes.slice(1).map((nd, i) => ({ id: `m${i}`, a: `n${i}`, b: nd.id, E, A, I })), supports: [{ node: "n0", ux: true, uy: true, rz: true }], loads: [] };
  const mass = line(model.members.map((m) => m.id), L / nm), r = ok(modal(model, mass, 12));
  keep(`cantilever ${nm}`, model, mass, r);
  const bend = r.modes.filter((m) => m.mx > m.my), axial = r.modes.find((m) => m.my > 0.5);
  [1.8751040687, 4.6940911330, 7.8547574382].forEach((b, j) => near(`${nm} member(s) bending mode ${j + 1} ω`, bend[j].omega, b * b * Math.sqrt((E * I) / (mbar * L ** 4)), nm === 1 ? (j ? 0.01 : 1e-4) : 1e-3));
  near(`${nm} member(s) axial mode ω`, axial!.omega, (Math.PI / 2) * Math.sqrt(E * A / mbar) / L, nm === 1 ? 0.01 : 1e-3);
  const all = ok(modal(model, mass, 1000));
  near(`${nm} member(s): all ${all.modes.length} modes carry all the X mass`, all.modes.reduce((a, m) => a + m.mx, 0), 1, 1e-9, false);
  near(`${nm} member(s): and all the Y mass`, all.modes.reduce((a, m) => a + m.my, 0), 1, 1e-9, false);
  near(`${nm} member(s): total mass`, r.total, mbar * L, 1e-12);
}

console.log("2. Simply supported beam");
{
  const model: SaModel = { nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: L, y: 0 }], members: [{ id: "m", a: "a", b: "b", E, A, I }], supports: [{ node: "a", ux: true, uy: true }, { node: "b", uy: true }], loads: [] };
  const mass = line(["m"], L), r = ok(modal(model, mass, 8));
  keep("simply supported", model, mass, r);
  const bend = r.modes.filter((m) => m.my > 1e-6 || m.mx < 0.5);
  [1, 2, 3].forEach((k) => near(`mode ${k} ω`, bend[k - 1].omega, (k * Math.PI) ** 2 * Math.sqrt((E * I) / (mbar * L ** 4)), k === 1 ? 1e-3 : 0.03));
  const pm: MassInput = { line: [{ member: "m", s: L / 2, e: L / 2, m1: 2.5, m2: 0, point: true }], node: {} };
  const rp = ok(modal(model, pm, 4));
  keep("mid-span mass", model, pm, rp);
  near("massless beam, 2.5 t at mid-span: ω", rp.modes[0].omega, Math.sqrt((48 * E * I) / (2.5 * L ** 3)), 1e-9);
}

console.log("3. Shear buildings");
const Ic = 50, h = 3, bay = 6, mf = 20; // ×10⁶ mm⁴, m, t per floor
const shear = (N: number): UModel => {
  const nodes = [], members = [], supports = [], loads = [];
  for (let j = 0; j <= N; j++) for (const [k, x] of [["L", 0], ["R", bay]] as [string, number][]) nodes.push({ id: `${k}${j}`, x, y: j * h });
  for (const k of ["L", "R"]) { supports.push({ node: `${k}0`, kind: "fixed" as const }); for (let j = 0; j < N; j++) members.push({ id: `C${k}${j}`, a: `${k}${j}`, b: `${k}${j + 1}`, E, A: 1e6, I: Ic, ra: false, rb: false, g: 0 }); }
  for (let j = 1; j <= N; j++) {
    members.push({ id: `B${j}`, a: `L${j}`, b: `R${j}`, E, A: 1e6, I: 1e6, ra: false, rb: false, g: 0 });
    for (const k of ["L", "R"]) loads.push({ key: `${k}${j}`, node: `${k}${j}`, Fx: 0, Fy: -(mf / 2) * G_MM / 1000, Mz: 0, lc: "D" as const });
  }
  return { nodes, members, supports, loads, mloads: [], selfWeight: false };
};
for (const N of [2, 3, 5]) {
  const um = shear(N), o = defaultMassOpts(um), r = ok(modalOf(um, o, N));
  keep(`shear ${N}`, toEngine(um), massOf(um, o), r);
  const k = (2 * 12 * E * Ic * 1e6) / (h * 1000) ** 3, w0 = Math.sqrt(k / mf);
  for (let j = 1; j <= N; j++) {
    const th = ((2 * j - 1) * Math.PI) / (2 * (2 * N + 1)), want = 2 * w0 * Math.sin(th);
    near(`${N} storeys, mode ${j} ω`, r.modes[j - 1].omega, want, 1e-3);
    // Mode shape φi = sin(2 i θ) (i = 1..N); effective mass (Σφ)² / (N Σφ²) of the total.
    const phi = Array.from({ length: N }, (_, i) => Math.sin(2 * (i + 1) * th)), s1 = phi.reduce((a, v) => a + v, 0), s2 = phi.reduce((a, v) => a + v * v, 0);
    near(`${N} storeys, mode ${j} effective mass`, r.modes[j - 1].mx, (s1 * s1) / (N * s2), 2e-3, j === 1);
  }
  near(`${N} storeys: total mass`, r.total, N * mf, 1e-12, false);
}

console.log("4. Mass bookkeeping");
{
  const um = example(EXAMPLES[0].id), base = { ...um, selfWeight: true };
  const sw = massOf(base, { selfWeight: true, factors: {} }), tot = base.members.reduce((a, b) => {
    const A1 = base.nodes.find((x) => x.id === b.a)!, B1 = base.nodes.find((x) => x.id === b.b)!;
    return a + ((b.g ?? 77) * b.A * 1e-6 * Math.hypot(B1.x - A1.x, B1.y - A1.y) * 1000) / G_MM;
  }, 0);
  const r1 = ok(modal(toEngine(base), sw, 6));
  near(`${EXAMPLES[0].name}: total mass from self-weight`, r1.total, tot, 1e-12);
  // The same mass as full-length D loads on each member gives the same periods.
  const asLoads: UModel = { ...base, selfWeight: false, loads: [], mloads: base.members.map((b, i) => ({ key: `s${i}`, member: b.id, kind: "dist" as const, dir: "gY" as const, w1: -(b.g ?? 77) * b.A * 1e-6, w2: -(b.g ?? 77) * b.A * 1e-6, from: 0, to: null, lc: "D" as const })) };
  const r2 = ok(modalOf(asLoads, { selfWeight: false, factors: { D: 1 } }, 6));
  near("full-length D loads equal to the self-weight give the same first period", r2.modes[0].T, r1.modes[0].T, 1e-9);
  const up: UModel = { ...base, selfWeight: false, loads: [{ key: "u", node: base.nodes[1].id, Fx: 30, Fy: 40, Mz: 5, lc: "D" }], mloads: [] };
  yes("loads that point up or sideways add no mass", Object.keys(massOf(up, { selfWeight: false, factors: { D: 1 } }).node).length === 0);
  const live: UModel = { ...base, selfWeight: false, loads: [{ key: "l", node: base.nodes[1].id, Fx: 0, Fy: -100, Mz: 0, lc: "L" }], mloads: [] };
  near("25 % of a 100 kN live load is 2.549 t", massOf(live, { selfWeight: false, factors: { D: 1, L: 0.25 } }).node[base.nodes[1].id], 25000 / G_MM, 1e-12);
  const slope: UModel = { nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 4, y: 3 }], members: [{ id: "r", a: "a", b: "b", E, A, I: 100, ra: false, rb: false, g: 0 }], supports: [{ node: "a", kind: "pin" }, { node: "b", kind: "rollerY" }], loads: [], mloads: [{ key: "p", member: "r", kind: "dist", dir: "ly", w1: -10, w2: -10, from: 0, to: null, lc: "D" }] };
  near("a perpendicular load on a 3:4 slope counts by its Y part (0.8)", massOf(slope, { selfWeight: false, factors: { D: 1 } }).line[0].m1, 8 / G_MM, 1e-12);
  const part: UModel = { ...slope, mloads: [{ key: "p", member: "r", kind: "dist", dir: "gY", w1: -10, w2: -30, from: 1, to: 4, lc: "D" }, { key: "q", member: "r", kind: "point", dir: "gY", P: -12, at: 1.7 }] };
  const pm = massOf(part, { selfWeight: false, factors: { D: 1 } }), rp = ok(modal(toEngine(part), pm, 4));
  near("a partial trapezoid and a point load keep their mass when lumped", rp.total, ((60 + 12) * 1000) / G_MM, 1e-12);
  keep("sloped partial", toEngine(part), pm, rp);
}

console.log("5. Refusals, examples, speed");
{
  const mech: SaModel = { nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: L, y: 0 }], members: [{ id: "m", a: "a", b: "b", E, A, I }], supports: [{ node: "a", uy: true }, { node: "b", uy: true }], loads: [] };
  yes("a mechanism is refused", !modal(mech, line(["m"], L)).ok);
  yes("a massless frame is refused", !modal({ ...mech, supports: [{ node: "a", ux: true, uy: true }, { node: "b", uy: true }] }, { line: [], node: {} }).ok);
  const big = (): UModel => {
    const nodes = [], members = [], supports = [];
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 2; j++) nodes.push({ id: String.fromCharCode(65 + i) + j, x: i * 6, y: j * 3.5 });
    for (let i = 0; i <= 4; i++) { supports.push({ node: String.fromCharCode(65 + i) + "0", kind: "fixed" as const }); for (let j = 0; j < 2; j++) members.push({ id: `C${i}${j}`, a: String.fromCharCode(65 + i) + j, b: String.fromCharCode(65 + i) + (j + 1), E: 25000, A: 160000, I: 2133, ra: false, rb: false, g: 23.6 }); }
    for (let i = 0; i < 4; i++) for (let j = 1; j <= 2; j++) members.push({ id: `B${i}${j}`, a: String.fromCharCode(65 + i) + j, b: String.fromCharCode(66 + i) + j, E: 25000, A: 150000, I: 3125, ra: false, rb: false, g: 23.6 });
    const mloads = members.filter((b) => b.id.startsWith("B")).flatMap((b, k) => [{ key: `d${k}`, member: b.id, kind: "dist" as const, dir: "gY" as const, w1: -20, w2: -20, from: 0, to: null, lc: "D" as const }, { key: `l${k}`, member: b.id, kind: "dist" as const, dir: "gY" as const, w1: -12, w2: -12, from: 1.5, to: 4.5, lc: "L" as const }]);
    return { nodes, members, supports, loads: [], mloads, selfWeight: true };
  };
  const models: [string, UModel][] = [...EXAMPLES.map((e) => [e.name, example(e.id)] as [string, UModel]), ["4-bay 2-storey frame", big()]];
  for (const [name, um] of models) {
    const o = { ...defaultMassOpts(um), selfWeight: true, factors: { D: 1, L: 0.25 } };
    const t0 = performance.now(), r = modalOf(um, o, 6), ms = performance.now() - t0;
    yes(`${name}: ${r.ok ? `${r.modes.length} modes, T1 = ${r.modes[0].T.toFixed(4)} s` : r.reason}, ${ms.toFixed(0)} ms`, r.ok && r.modes.length > 0 && ms < 3000);
    if (name === "4-bay 2-storey frame" && r.ok) {
      keep("big", toEngine(um), massOf(um, o), r);
      yes("4-bay frame: periods come out longest first", r.modes.every((m, i) => !i || m.T <= r.modes[i - 1].T));
    }
  }
}

writeFileSync("/tmp/sa-modal.json", JSON.stringify(dump));
console.log(`wrote /tmp/sa-modal.json (${dump.length} models)`);
console.log(fails ? `${fails} FAILED of ${n}` : `ALL PASS (${n} checks)`);
process.exit(fails ? 1 : 0);
