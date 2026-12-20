// v3.14.0 (SA-26): checks undo and quick setup in 3D: the undo history on 3D models, supports and loads placed by a
// tap (lib/sa/draw3d.ts tapLoad3, lib/sa/edit3d.ts setSupport3) and the grid-frame maker (lib/sa/grid3d.ts).
// Run: npx tsx scripts/sa-3d-undo-check.ts  (must print ALL PASS)
import { analyse3, type Sa3Ok } from "@/lib/sa";
import type { Sa3Model } from "@/lib/sa/frame3d";
import { factor3 } from "@/lib/sa/design3d";
import { EMPTY3, removeNode3, sec3Props, setSupport3, supportKind3 } from "@/lib/sa/edit3d";
import { tapLoad3 } from "@/lib/sa/draw3d";
import { HIST_LIMIT, redo, remember, undo, type Hist } from "@/lib/sa/edit";
import { GRID_DEFAULT, gridFrame, gridProblems, parseSpans, type GridSpec } from "@/lib/sa/grid3d";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const solve = (m: Sa3Model) => { const r = analyse3(m); if (!r.ok) throw new Error(r.reason); return r as Sa3Ok; };
const sumR = (r: Sa3Ok, k: "Fx" | "Fy" | "Fz") => Object.values(r.reactions).reduce((a, q) => a + q[k], 0);
const len = (m: Sa3Model, id: string) => { const b = m.members.find((q) => q.id === id)!, A = m.nodes.find((n) => n.id === b.a)!, B = m.nodes.find((n) => n.id === b.b)!; return Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z); };

// 1. undo history on 3D models
let h: Hist<Sa3Model> = { past: [], future: [] }, cur = EMPTY3;
const step = (next: Sa3Model) => { h = remember(h, cur); cur = next; };
step(setSupport3(cur, "N2", "pinned")); step(tapLoad3(cur, { node: "N2" }, "Y", -20, "D")); step(removeNode3(cur, "N2"));
ok(cur.nodes.length === 1 && h.past.length === 3, "three edits make three undo steps");
let u = undo(h, cur)!; h = u.h; cur = u.m;
ok(cur.nodes.length === 2 && cur.loads.length === 2 && h.future.length === 1, "undo brings back the removed node with its load and support");
u = undo(h, cur)!; h = u.h; cur = u.m;
ok(cur.loads.length === 1 && supportKind3(cur.supports.find((q) => q.node === "N2")) === "pinned", "a second undo takes the tapped load off and keeps the support");
const rd = redo(h, cur)!; h = rd.h; cur = rd.m;
ok(cur.loads.length === 2 && h.future.length === 1, "redo puts the load back");
step(tapLoad3(cur, { node: "N1" }, "X", 5, "W"));
ok(h.future.length === 0 && !redo(h, cur), "a new edit after undo clears the redo steps");
u = undo(h, cur)!; u = undo(u.h, u.m)!; u = undo(u.h, u.m)!; // 3 steps: support, load, the W load (the removal was undone)
ok(JSON.stringify(u.m) === JSON.stringify(EMPTY3) && !undo(u.h, u.m), "undoing every step gets back exactly the starting model, and no further");
let big: Hist<Sa3Model> = { past: [], future: [] };
for (let i = 0; i < 150; i++) big = remember(big, EMPTY3);
ok(big.past.length === HIST_LIMIT, `the history keeps the last ${HIST_LIMIT} steps`);

// 2. loads and supports by tap
const col = EMPTY3; // 3.5 m W10×33 column fixed at N1, free at N2
const tN = tapLoad3({ ...col, loads: [] }, { node: "N2" }, "Z", 12, "W");
ok(tN.loads.length === 1 && tN.loads[0].Fz === 12000 && tN.loads[0].lc === "W", "a tap on a node adds a force in N along the chosen axis, in the chosen case");
const tM = tapLoad3({ ...col, loads: [] }, { member: "M1" }, "X", 4, "L");
const ml = tM.memberLoads![0];
ok(ml.member === "M1" && ml.axes === "global" && ml.wx === 4 && ml.lc === "L" && ml.from == null && ml.kind == null, "a tap on a member adds a uniform global load in kN/m (= N/mm) over its whole length");
ok(tapLoad3(col, { node: "N2" }, "Y", 0, "D") === col && tapLoad3(col, { node: "N9" }, "Y", -5, "D") === col && tapLoad3(col, { member: "M9" }, "Y", -5, "D") === col, "a zero load or a missing node or member is refused");
// a 4 kN/m sideways load on a 3.5 m cantilever column: base shear wL = 14 kN, base moment wL²/2 = 24.5 kN·m
const rc = solve(tM), base = rc.reactions.N1;
ok(near(base.Fx, -14000, 1e-6) && near(Math.abs(base.Mz), 24.5e6, 1), `tapped member load solves: base shear ${(-base.Fx / 1000).toFixed(3)} kN (wL = 14), base moment ${(Math.abs(base.Mz) / 1e6).toFixed(3)} kN·m (wL²/2 = 24.5)`);
const sNone = setSupport3(col, "N1", "free");
ok(sNone.supports.length === 0, "Support tool with None takes the support off");
const sRoll = setSupport3(col, "N2", "roller");
ok(supportKind3(sRoll.supports.find((q) => q.node === "N2")) === "roller" && sRoll.supports.length === 2, "Support tool puts a roller on the tapped node and keeps the others");

// 3. spans as typed
const sp: [string, number[] | null][] = [["6, 6, 4.5", [6000, 6000, 4500]], ["3 x 6", [6000, 6000, 6000]], ["2×5.5; 3", [5500, 5500, 3000]], ["6 6", [6000, 6000]], ["abc", null], ["", null], ["0", null], ["-3", null]];
for (const [t, want] of sp) ok(JSON.stringify(parseSpans(t)) === JSON.stringify(want), `spans "${t}" read as ${want ? want.map((v) => v / 1000).join(", ") + " m" : "not valid"}`);

// 4. the grid frame: counts, names and loads
const g: GridSpec = { ...GRID_DEFAULT }, m = gridFrame(g);
const nx = g.x.length + 1, nz = g.z.length + 1, ns = g.h.length;
ok(m.nodes.length === nx * nz * (ns + 1), `nodes: ${m.nodes.length} = (${nx} × ${nz} grid points) × ${ns + 1} levels`);
const nC = m.members.filter((b) => b.id.startsWith("C")).length, nBX = m.members.filter((b) => b.id.startsWith("BX")).length, nBZ = m.members.filter((b) => b.id.startsWith("BZ")).length;
ok(nC === nx * nz * ns && nBX === (nx - 1) * nz * ns && nBZ === nx * (nz - 1) * ns, `members: ${nC} columns, ${nBX} beams along X, ${nBZ} along Z`);
ok(m.supports.length === nx * nz && m.supports.every((q) => supportKind3(q) === "fixed"), "a fixed support at every base node");
ok(new Set(m.nodes.map((n) => n.id)).size === m.nodes.length && new Set(m.members.map((b) => b.id)).size === m.members.length, "every node and member name is different");
const c0 = m.members.find((b) => b.id === "CA1-1")!, w = sec3Props("W10x33")!;
ok(c0.a === "A1-0" && c0.b === "A1-1" && c0.A === w.A && c0.Iz === w.Iz && c0.g === 77, "column CA1-1 joins A1-0 to A1-1 with the W10×33 values");
const roofBeam = (m.memberLoads ?? []).filter((l) => l.member === "BXB1-2");
ok(roofBeam.length === 2 && roofBeam.some((l) => l.lc === "D" && l.wy === -6) && roofBeam.some((l) => l.lc === "Lr" && l.wy === -3), "roof beams carry roof D and Lr; floor beams D and L");

// 5. statics: total vertical reaction equals the total load, case by case
const beamLen = (k: number) => m.members.filter((b) => b.id.startsWith("B") && b.id.endsWith(`-${k}`)).reduce((a, b) => a + len(m, b.id), 0);
const floorL = Array.from({ length: ns - 1 }, (_, i) => beamLen(i + 1)).reduce((a, b) => a + b, 0), roofL = beamLen(ns); // mm of beam
const selfW = m.members.reduce((a, b) => a + (b.g ?? 0) * b.A * 1e-6 * len(m, b.id), 0); // γ (kN/m³) · A (mm²) · 1e-6 = N/mm
const wantD = g.floorD * floorL + g.roofD * roofL + selfW, wantL = g.floorL * floorL, wantLr = g.roofLr * roofL;
for (const [lc, want] of [["D", wantD], ["L", wantL], ["Lr", wantLr]] as const) {
  const r = solve(factor3(m, { [lc]: 1 })), got = sumR(r, "Fy");
  ok(near(got, want, 1e-6 * want), `case ${lc}: Σ vertical reaction ${(got / 1000).toFixed(3)} kN = total load ${(want / 1000).toFixed(3)} kN`);
}
const gw = gridFrame({ ...g, windX: 20 }), rw = solve(factor3(gw, { W: 1 }));
ok(near(sumR(rw, "Fx"), -20000 * ns, 1e-6) && near(sumR(rw, "Fy"), 0, 1e-6), `wind 20 kN per floor: Σ horizontal reaction ${(-sumR(rw, "Fx") / 1000).toFixed(3)} kN = 20 × ${ns} floors`);
// symmetry: the 2 × 1 bay frame is symmetric about its middle grid line, so the end columns carry the same load
const rD = solve(factor3(m, { D: 1 }));
ok(near(rD.reactions["A1-0"].Fy, rD.reactions["C1-0"].Fy, 1e-6 * wantD) && near(rD.reactions["A1-0"].Fy, rD.reactions["C2-0"].Fy, 1e-6 * wantD), "a symmetric frame gives equal reactions at its four corners");
// pinned bases carry no moment
const gp = gridFrame({ ...g, base: "pinned", windX: 20 }), rp = solve(factor3(gp, { W: 1 }));
ok(Object.values(rp.reactions).every((q) => q.Mx === 0 && q.My === 0 && q.Mz === 0), "pinned bases: no base moments under wind");

// 6. cross-check against the built-in steel building: same grid, sections and D loads on every beam → same reactions
const ex = EXAMPLES_3D.find((e) => e.key === "steel")?.model;
if (!ex) ok(false, "the built-in steel building is there to compare with");
else {
  const exD: Sa3Model = { ...ex, loads: [], memberLoads: ex.members.filter((b) => b.id.startsWith("B")).map((b) => ({ member: b.id, axes: "global" as const, wy: b.id.endsWith("-2") ? -6 : -10, lc: "D" as const })) };
  const gd = gridFrame({ ...GRID_DEFAULT, floorL: 0, roofLr: 0, selfWeight: false });
  const a = solve(factor3(exD, { D: 1 })), b = solve(factor3(gd, { D: 1 }));
  const worst = Math.max(...Object.keys(a.reactions).map((k) => Math.max(...(["Fx", "Fy", "Fz", "Mx", "My", "Mz"] as const).map((c) => Math.abs(a.reactions[k][c] - (b.reactions[k]?.[c] ?? NaN))))));
  ok(Object.keys(a.reactions).length === Object.keys(b.reactions).length && worst < 1e-6, `the grid frame matches the built-in steel building's reactions under the same dead load (largest difference ${worst.toExponential(1)})`);
}

// 7. what the maker refuses
ok(gridProblems({ ...g, x: Array(13).fill(6000) }).length > 0, "more than 12 bays is refused");
ok(gridProblems({ ...g, h: [3500, 100] }).length > 0, "a storey under 0.5 m is refused");
ok(gridProblems({ ...g, col: "nope" }).length > 0, "an unknown section is refused");
ok(gridProblems({ ...g, x: Array(12).fill(5000), z: Array(12).fill(5000), h: Array(12).fill(3000) }).length > 0, "a grid over 2,000 nodes is refused");
ok(gridProblems(g).length === 0, "the default grid can be built");
const rc2 = gridFrame({ ...g, col: "RC400x400-28", beam: "RC300x600-28" });
ok(rc2.members[0].g === 23.6 && rc2.selfWeight === true, "concrete sections carry γ = 23.6 kN/m³ for self-weight (NSCP 2015 Table 204-1)");

console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
