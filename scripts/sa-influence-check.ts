// v2.27.0 (SA-14) influence lines: npx tsx scripts/sa-influence-check.ts must print ALL PASS.
// 1. Simply supported beam (Müller-Breslau closed forms): RA = 1 − a/L; mid-span M = a/2 left of mid, (L − a)/2 right;
//    the shear line jumps by 1 at the section; areas L/2 and L²/8.
// 2. Two-span continuous beam: middle reaction ξ(3 − ξ²)/2 on each span (ξ = distance from the end support / L), area 1.25L.
// 3. Cantilever: fixed-end Ry = 1 and Mz = a (kN·m); tip deflection line equals the beam's own deflection (Maxwell–Betti).
// 4. For every target, the total area times 1 kN/m equals a direct analysis with a full 1 kN/m downward load.
// 5. A missing support or member is refused.
import { analyse, stationAt, type SaModel } from "../lib/sa";
import { influence, deckOf, type ILTarget } from "../lib/sa/influence";

let fails = 0, n = 0;
const near = (name: string, got: number, want: number, tol = 1e-6) => {
  n++; const good = Math.abs(got - want) <= tol * Math.max(1, Math.abs(want)); if (!good) fails++;
  console.log(`${good ? "ok  " : "FAIL"} ${name}: ${+got.toPrecision(8)} vs ${+want.toPrecision(8)}`);
};
const yes = (name: string, c: boolean) => { n++; if (!c) fails++; console.log(`${c ? "ok  " : "FAIL"} ${name}`); };
const ok = (r: ReturnType<typeof influence>) => { if (!r.ok) throw new Error(r.reason); return r; };
const E = 200000, A = 1e4, I = 1e8, L = 6000, Lm = L / 1000;
const beam = (spans: number, fixedLeft = false): SaModel => {
  const nodes = Array.from({ length: spans + 1 }, (_, i) => ({ id: `n${i}`, x: i * L, y: 0 }));
  return {
    nodes, members: nodes.slice(1).map((b, i) => ({ id: `m${i}`, a: `n${i}`, b: b.id, E, A, I })),
    supports: fixedLeft ? [{ node: "n0", ux: true, uy: true, rz: true }] : nodes.map((nd, i) => ({ node: nd.id, ux: i === 0, uy: true })),
    loads: [],
  };
};
const udl = (m: SaModel, t: ILTarget) => { // direct response to 1 kN/m (= 1 N/mm) down on every path member
  const r = analyse({ ...m, memberLoads: m.members.map((b) => ({ member: b.id, kind: "dist" as const, axes: "global" as const, wy1: -1 })) });
  if (!r.ok) throw new Error(r.reason);
  if (t.kind === "reaction") return t.comp === "Mz" ? r.reactions[t.node].Mz / 1e6 : r.reactions[t.node][t.comp] / 1000;
  if (t.kind === "disp") return r.disp[t.node][t.comp];
  const f = r.members[t.member], s = stationAt(f.end, f.loads, t.x); return t.comp === "N" ? s.N / 1000 : t.comp === "V" ? s.V / 1000 : s.M / 1e6;
};

console.log("1. Simply supported beam");
const ss = beam(1);
yes("deck default is the beam", deckOf(ss).join() === "m0");
const ra = ok(influence(ss, ["m0"], { kind: "reaction", node: "n0", comp: "Ry" }));
for (const p of ra.members[0].pts) near(`RA at a = ${p.s} mm`, ra.members[0].pts.find((q) => q.s === p.s)!.v, 1 - p.s / L, 1e-9);
near("RA area (kN per kN/m = m)", ra.total, Lm / 2, 1e-9);
const mm = ok(influence(ss, ["m0"], { kind: "section", member: "m0", x: L / 2, comp: "M" }));
for (const p of mm.members[0].pts) near(`M mid at a = ${p.s}`, p.v, (p.s <= L / 2 ? p.s : L - p.s) / 2000, 1e-9);
near("M mid max = L/4", mm.max.v, Lm / 4, 1e-9);
near("M mid area = L²/8", mm.total, (Lm * Lm) / 8, 1e-9);
near("M mid negative area", mm.neg, 0, 1e-12);
const vv = ok(influence(ss, ["m0"], { kind: "section", member: "m0", x: 2000, comp: "V" }));
const at = vv.members[0].pts.filter((p) => Math.abs(p.s - 2000) < 1e-9);
yes("V line has two values at the section", at.length === 2);
near("V jump at the section = 1", Math.abs(at[0].v - at[1].v), 1, 1e-9);
near("V area positive + negative", vv.pos + vv.neg, vv.total, 1e-12);

console.log("2. Two-span beam, middle reaction");
const two = beam(2);
const rb = ok(influence(two, deckOf(two), { kind: "reaction", node: "n1", comp: "Ry" }));
for (const p of rb.members[0].pts) { const xi = p.s / L; near(`span 1 ξ = ${xi.toFixed(4)}`, p.v, (xi * (3 - xi * xi)) / 2, 1e-7); }
for (const p of rb.members[1].pts) { const xi = 1 - p.s / L; near(`span 2 ξ = ${xi.toFixed(4)}`, p.v, (xi * (3 - xi * xi)) / 2, 1e-7); }
near("middle reaction area = 1.25L", rb.total, 1.25 * Lm, 1e-7);
const ra2 = ok(influence(two, deckOf(two), { kind: "reaction", node: "n0", comp: "Ry" }));
yes("end reaction goes negative over span 2", ra2.min.v < 0 && ra2.min.member === "m1" && ra2.neg < 0);

console.log("3. Cantilever");
const ct = beam(1, true);
const rz = ok(influence(ct, ["m0"], { kind: "reaction", node: "n0", comp: "Ry" }));
for (const p of rz.members[0].pts) near(`Ry at a = ${p.s}`, p.v, 1, 1e-9);
const mz = ok(influence(ct, ["m0"], { kind: "reaction", node: "n0", comp: "Mz" }));
for (const p of mz.members[0].pts) near(`Mz at a = ${p.s} (= a)`, p.v, p.s / 1000, 1e-9);
const tip = ok(influence(ct, ["m0"], { kind: "disp", node: "n1", comp: "uy" }));
for (const p of tip.members[0].pts) { const a = p.s; near(`tip uy, load at ${a} (Maxwell–Betti)`, p.v, -(1000 * a * a * (3 * L - a)) / (6 * E * I), 1e-7); }

console.log("4. Areas equal a full 1 kN/m load");
const portal: SaModel = {
  nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 0, y: 4000 }, { id: "C", x: 8000, y: 4000 }, { id: "D", x: 8000, y: 0 }],
  members: [{ id: "c1", a: "A", b: "B", E, A, I }, { id: "bm", a: "B", b: "C", E, A, I }, { id: "c2", a: "D", b: "C", E, A, I }],
  supports: [{ node: "A", ux: true, uy: true, rz: true }, { node: "D", ux: true, uy: true }], loads: [],
};
yes("portal deck default is the beam only", deckOf(portal).join() === "bm");
const cases: [string, SaModel, ILTarget][] = [
  ["SS RA", ss, { kind: "reaction", node: "n0", comp: "Ry" }],
  ["SS M at 2 m", ss, { kind: "section", member: "m0", x: 2000, comp: "M" }],
  ["SS V at 2 m", ss, { kind: "section", member: "m0", x: 2000, comp: "V" }],
  ["two-span M over the support", two, { kind: "section", member: "m0", x: L, comp: "M" }],
  ["two-span M at 0.4L", two, { kind: "section", member: "m0", x: 0.4 * L, comp: "M" }],
  ["cantilever tip uy", ct, { kind: "disp", node: "n1", comp: "uy" }],
];
for (const [name, m, t] of cases) near(name, ok(influence(m, deckOf(m), t)).total, udl(m, t), 1e-7);
// portal: the UDL on the beam only
const pudl = (t: ILTarget) => { const m = { ...portal, members: portal.members }; const r = analyse({ ...m, memberLoads: [{ member: "bm", kind: "dist", axes: "global", wy1: -1 }] }); if (!r.ok) throw new Error(r.reason);
  if (t.kind === "reaction") return t.comp === "Mz" ? r.reactions[t.node].Mz / 1e6 : r.reactions[t.node][t.comp] / 1000;
  if (t.kind === "disp") return r.disp[t.node][t.comp];
  const f = r.members[t.member], s = stationAt(f.end, f.loads, t.x); return t.comp === "N" ? s.N / 1000 : t.comp === "V" ? s.V / 1000 : s.M / 1e6; };
for (const t of [{ kind: "reaction", node: "A", comp: "Mz" }, { kind: "reaction", node: "D", comp: "Rx" }, { kind: "section", member: "bm", x: 3000, comp: "M" }, { kind: "section", member: "c1", x: 4000, comp: "N" }, { kind: "disp", node: "C", comp: "ux" }] as ILTarget[])
  near(`portal ${t.kind} ${"comp" in t ? t.comp : ""}`, ok(influence(portal, ["bm"], t)).total, pudl(t), 1e-7);

console.log("5. Refusals");
yes("no support at the node", !influence(ss, ["m0"], { kind: "reaction", node: "zz", comp: "Ry" }).ok);
yes("no such member", !influence(ss, ["zz"], { kind: "reaction", node: "n0", comp: "Ry" }).ok);
const t0 = Date.now(); influence(two, deckOf(two), { kind: "section", member: "m0", x: 0.4 * L, comp: "M" }); console.log(`time: ${Date.now() - t0} ms`);

console.log(fails ? `${fails} of ${n} FAILED` : `ALL PASS (${n} checks)`);
process.exit(fails ? 1 : 0);
