// v3.23.0 (SA-34): torsional amplification Ax (eq. 208-7) and orthogonal effects 100 % + 30 % (208.7.1).
// npx tsx scripts/sa-3d-ax-check.ts must print ALL PASS.
// 1. A symmetric building is torsionally regular: Ax = 1 at every level and the model is the plain ±5 % one.
// 2. A one-storey frame stiff on one side and flexible on the other is irregular: Ax = (δmax/1.2δavg)², and the torque
//    added at that level is Ax × 5 % × B × F (moment of the added forces about the level's centre).
// 3. A very lopsided frame stops at Ax = 3.0.
// 4. Orthogonal effects: the loads are 100 % along the direction plus ±30 % of the other direction's forces; their
//    sums are V and ±0.3 V(other); ρ is the larger; the setting is saved and read back.
import { analyse3, type Sa3Model, type Sa3Ok } from "@/lib/sa/frame3d";
import { accTorsion3, accTorsionAx3, axOf, factor3, member3Props } from "@/lib/sa/design3d";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import { orthogonal3, seis3Of, seismic3, withoutSeismic3 } from "@/lib/sa/seismic3d";
import { parseSeis3Ui, seis3Default, type Seis3Ui } from "@/lib/sa/panels";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const fixed = { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true } as const;

// 1. symmetric: a 2 × 2 bay single storey frame with equal columns and the same force at every top node
const grid = (colKey: (i: number, j: number) => string, F = 10000): Sa3Model => {
  const m: Sa3Model = { nodes: [], members: [], supports: [], loads: [] };
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const b = `b${i}${j}`, t = `t${i}${j}`;
    m.nodes.push({ id: b, x: i * 5000, y: 0, z: j * 5000 }, { id: t, x: i * 5000, y: 3500, z: j * 5000 });
    m.supports.push({ node: b, ...fixed });
    m.members.push({ id: `C${i}${j}`, a: b, b: t, ...member3Props(colKey(i, j))! });
    m.loads.push({ node: t, Fx: F, lc: "E" });
  }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    if (i < 2) m.members.push({ id: `X${i}${j}`, a: `t${i}${j}`, b: `t${i + 1}${j}`, ...member3Props("W12x35")! });
    if (j < 2) m.members.push({ id: `Z${i}${j}`, a: `t${i}${j}`, b: `t${i}${j + 1}`, ...member3Props("W12x35")! });
  }
  return m;
};
{
  const m = grid(() => "W10x33"), r = accTorsionAx3(m, 1);
  ok(r.levels.length === 1 && r.levels.every((l) => !l.irregular && l.Ax === 1), `1 symmetric frame: δmax/δavg = ${(r.levels[0].dmax / r.levels[0].davg).toFixed(3)} ≤ 1.2, Ax = 1`);
  ok(JSON.stringify(r.model) === JSON.stringify(accTorsion3(m, 1)), "1 the model is the plain ±5 % torsion one");
}
// 2. stiff at z = 0 (W10x33 columns), flexible at z = 10 m (75 mm tubes)
const torqueOf = (m: Sa3Model, base: Sa3Model) => {
  const extra = m.loads.slice(base.loads.length), P = new Map(m.nodes.map((n) => [n.id, n]));
  const zs = base.nodes.filter((n) => n.y > 0).map((n) => n.z), z0 = zs.reduce((a, v) => a + v, 0) / zs.length;
  return extra.reduce((a, l) => a + (l.Fx ?? 0) * (P.get(l.node)!.z - z0), 0);
};
{
  const m = grid((_i, j) => (j === 0 ? "W10x33" : j === 1 ? "W8x31" : "SHS75x4")), r = accTorsionAx3(m, 1), l = r.levels[0];
  const want = Math.min(3, (l.dmax / (1.2 * l.davg)) ** 2);
  ok(l.irregular && l.Ax > 1 && near(l.Ax, want), `2 lopsided frame: end drifts ${l.dA.toFixed(3)} and ${l.dB.toFixed(3)} mm, δmax/δavg = ${(l.dmax / l.davg).toFixed(3)} > 1.2, Ax = ${l.Ax.toFixed(3)}`);
  const F = 9 * 10000, B = 10000, T = torqueOf(r.model, m);
  ok(near(Math.abs(T), l.Ax * 0.05 * B * F, 1e-9), `2 the torque added is Ax × 0.05 × B × F = ${(Math.abs(T) / 1e6).toFixed(2)} kN·m`);
  const plain = torqueOf(accTorsion3(m, 1), m);
  ok(near(T / plain, l.Ax, 1e-9), "2 it is Ax times the plain 5 % torque");
  const res = analyse3(factor3(r.model, { E: 1 })) as Sa3Ok;
  ok(res.ok, "2 the amplified model solves");
}
// 3. cap: ends moving opposite ways (a storey mostly twisting) give a large ratio, held at 3.0
{
  const a = axOf(10, -2), b = axOf(10, 8), c = axOf(10, 10);
  ok(a.irregular && a.Ax === 3 && near(a.davg, 4), `3 end drifts 10 and −2 mm: δavg = 4, (10/4.8)² = ${((10 / 4.8) ** 2).toFixed(2)}, held at Ax = 3.0`);
  ok(!b.irregular && b.Ax === 1 && !c.irregular, "3 end drifts 10 and 8 mm (ratio 1.11) and 10 and 10 are regular: Ax = 1");
  const d = axOf(10, 4);
  ok(d.irregular && near(d.Ax, (10 / (1.2 * 7)) ** 2), `3 end drifts 10 and 4 mm: Ax = (10/8.4)² = ${d.Ax.toFixed(4)}`);
}
// 4. orthogonal effects on the RC building
{
  const m = withoutSeismic3(EXAMPLES_3D.find((e) => e.key === "rc")!.model);
  for (const [dir, sign] of [["X", 1], ["Z", -1]] as const) {
    const ui: Seis3Ui = { ...seis3Default(true), open: true, dir, orth: sign };
    const main = seismic3(m, ui.o, dir), other = seismic3(m, ui.o, dir === "X" ? "Z" : "X");
    if (!main.ok || !other.ok) { ok(false, "4 seismic forces solve"); continue; }
    const o = orthogonal3(m, ui, main);
    if (!o.ok) { ok(false, `4 ${o.reason}`); continue; }
    const sx = o.loads.reduce((a, l) => a + (l.Fx ?? 0), 0) / 1000, sz = o.loads.reduce((a, l) => a + (l.Fz ?? 0), 0) / 1000;
    const [vm, vo] = dir === "X" ? [sx, sz] : [sz, sx];
    ok(near(vm, main.V, 1e-9) && near(vo, sign * 0.3 * other.V, 1e-9), `4 along ${dir} with ${sign > 0 ? "+" : "−"}30 %: ΣF along ${dir} = ${vm.toFixed(2)} kN = V, across = ${vo.toFixed(2)} kN = ${sign > 0 ? "" : "−"}0.3 × ${other.V.toFixed(2)}`);
    ok(o.rho === Math.max(main.rho, other.rho) && o.loads.every((l) => l.src === "eq" && l.lc === "E"), "4 ρ is the larger of the two, and every load is the panel's, case E");
    const s = seis3Of(m, ui)!;
    ok(!!s.orth?.ok && s.orth.loads.length === o.loads.length, "4 the calc sheet and workbook get the same orthogonal loads");
  }
  ok(parseSeis3Ui({ orth: -1 }).orth === -1 && parseSeis3Ui({ orth: 5 }).orth === undefined && parseSeis3Ui({}).orth === undefined, "4 the setting is read back, and a bad value is dropped");
}
console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
