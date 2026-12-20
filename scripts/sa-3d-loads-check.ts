// v3.12.0 (SA-24): checks the new 3D member loads (point, partial, trapezoidal), end pins and self-weight against
// closed forms, saving, and the factoring by load case. Run: npx tsx scripts/sa-3d-loads-check.ts (must print ALL PASS)
import { analyse3, type Sa3Ok } from "@/lib/sa";
import { condense3, localK3, stationAt3, type Sa3MemberLoad, type Sa3Model } from "@/lib/sa/frame3d";
import { cases3, combos3, factor3 } from "@/lib/sa/design3d";
import { describeLoad3, loadDir3, loadType3, sec3Props } from "@/lib/sa/edit3d";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import { parse3, stored3 } from "@/lib/sa/store3d";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const solve = (m: Sa3Model) => { const r = analyse3(m); if (!r.ok) throw new Error(r.reason); return r as Sa3Ok; };
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(1e-9, Math.abs(b));
const s = sec3Props("W10x33")!, L = 6000, EI = s.E * s.Iz;
const pin = { ux: true, uy: true, uz: true, rx: true } as const, roller = { uy: true, uz: true } as const, fix = { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true } as const;
const beam = (loads: Sa3MemberLoad[], sa: object = pin, sb: object = roller, mem: object = {}): Sa3Model => ({
  nodes: [{ id: "A", x: 0, y: 0, z: 0 }, { id: "B", x: L, y: 0, z: 0 }], members: [{ id: "M", a: "A", b: "B", ...s, ...mem }],
  supports: [{ node: "A", ...sa }, { node: "B", ...sb }], loads: [], memberLoads: loads.map((l) => ({ ...l, member: "M" })),
});
const M = (r: Sa3Ok) => r.members.M;

// 1. point load on a simple beam: reactions Pb/L and Pa/L, peak Pab/L under the load, deflection there Pa²b²/(3EIL),
//    and a jump of P in the shear across it
const P = 30000, a = 2000, b = L - a;
const r1 = solve(beam([{ member: "M", kind: "point", axes: "global", at: a, Py: -P }]));
ok(rel(r1.reactions.A.Fy, (P * b) / L) < 1e-9 && rel(r1.reactions.B.Fy, (P * a) / L) < 1e-9, `point load: reactions Pb/L = ${(P * b / L / 1000).toFixed(2)} kN and Pa/L = ${(P * a / L / 1000).toFixed(2)} kN`);
ok(rel(M(r1).max.Mz[1], (P * a * b) / L) < 1e-9, `point load: peak Mz = Pab/L = ${(P * a * b / L / 1e6).toFixed(2)} kN·m`);
const def = (P * a * a * b * b) / (3 * EI * L), d1 = analyse3({ ...beam([{ member: "M", kind: "point", axes: "global", at: a, Py: -P }]), nodes: [{ id: "A", x: 0, y: 0, z: 0 }, { id: "C", x: a, y: 0, z: 0 }, { id: "B", x: L, y: 0, z: 0 }], members: [{ id: "M1", a: "A", b: "C", ...s }, { id: "M2", a: "C", b: "B", ...s }], memberLoads: [], loads: [{ node: "C", Fy: -P }] }) as Sa3Ok;
ok(rel(-d1.disp.C.uy, def) < 1e-9, `point load: deflection under it Pa²b²/(3EIL) = ${def.toFixed(3)} mm (cross-check with a node there)`);
const before = stationAt3(M(r1), a, -1), after = stationAt3(M(r1), a, 1);
ok(rel(before.Vy - after.Vy, -P) < 1e-9 && Math.abs(before.Mz - after.Mz) < 1e-6, "point load: shear jumps by P across it, moment is continuous");
ok(Math.abs(Math.max(Math.abs(M(r1).max.Vy[0]), Math.abs(M(r1).max.Vy[1])) - (P * b) / L) < 1e-6, "point load: largest shear Pb/L found at the face of the load");
// fixed-fixed: end moments Pab²/L² and Pa²b/L²
const r2 = solve(beam([{ member: "M", kind: "point", axes: "global", at: a, Py: -P }], fix, fix));
ok(rel(Math.abs(r2.reactions.A.Mz), (P * a * b * b) / (L * L)) < 1e-9 && rel(Math.abs(r2.reactions.B.Mz), (P * a * a * b) / (L * L)) < 1e-9, "fixed-fixed point load: end moments Pab²/L² and Pa²b/L²");
// the same load sideways (global Z): the same moment about the other axis
const r3 = solve(beam([{ member: "M", kind: "point", axes: "global", at: a, Pz: P }]));
ok(rel(Math.abs(M(r3).max.My[0]) + Math.abs(M(r3).max.My[1]), (P * a * b) / L) < 1e-9 && Math.abs(M(r3).max.Mz[1]) < 1e-6, "point load along Z: My = Pab/L, no Mz");

// 2. partial UDL on a simple beam, w over c..d: reactions by statics and the peak at zero shear
const w = 12, c = 1000, d = 4500, W = w * (d - c), xc = (c + d) / 2, Rb = (W * xc) / L, Ra = W - Rb;
const r4 = solve(beam([{ member: "M", axes: "global", from: c, to: d, wy: -w }]));
const x0 = c + Ra / w, Mpk = Ra * x0 - (w * (x0 - c) ** 2) / 2;
ok(rel(r4.reactions.A.Fy, Ra) < 1e-9 && rel(r4.reactions.B.Fy, Rb) < 1e-9, `partial UDL: reactions ${(Ra / 1000).toFixed(3)} and ${(Rb / 1000).toFixed(3)} kN by statics`);
ok(rel(M(r4).max.Mz[1], Mpk) < 1e-9, `partial UDL: peak ${(Mpk / 1e6).toFixed(3)} kN·m at zero shear, ${(x0 / 1000).toFixed(3)} m from A`);
// 3. triangular load 0 → w over the whole beam: Ra = wL/6, Rb = wL/3, peak wL²/(9√3) at L/√3
const r5 = solve(beam([{ member: "M", axes: "global", from: 0, to: L, wy: 0, wy2: -w }]));
ok(rel(r5.reactions.A.Fy, (w * L) / 6) < 1e-9 && rel(r5.reactions.B.Fy, (w * L) / 3) < 1e-9, "triangular load: reactions wL/6 and wL/3");
ok(rel(M(r5).max.Mz[1], (w * L * L) / (9 * Math.sqrt(3))) < 1e-9, `triangular load: peak wL²/(9√3) = ${(w * L * L / (9 * Math.sqrt(3)) / 1e6).toFixed(3)} kN·m`);
// fixed-fixed triangular: end moments wL²/30 (light end) and wL²/20 (heavy end)
const r6 = solve(beam([{ member: "M", axes: "global", from: 0, to: L, wy: 0, wy2: -w }], fix, fix));
ok(rel(Math.abs(r6.reactions.A.Mz), (w * L * L) / 30) < 1e-9 && rel(Math.abs(r6.reactions.B.Mz), (w * L * L) / 20) < 1e-9, "fixed-fixed triangular load: end moments wL²/30 and wL²/20");
// a partial load on part of a member equals the same load with the member split there
const split: Sa3Model = { nodes: [{ id: "A", x: 0, y: 0, z: 0 }, { id: "C", x: c, y: 0, z: 0 }, { id: "D", x: d, y: 0, z: 0 }, { id: "B", x: L, y: 0, z: 0 }],
  members: [{ id: "M1", a: "A", b: "C", ...s }, { id: "M2", a: "C", b: "D", ...s }, { id: "M3", a: "D", b: "B", ...s }], supports: [{ node: "A", ...fix }, { node: "B", ...fix }], loads: [], memberLoads: [{ member: "M2", axes: "global", wy: -w }] };
const r7 = solve(beam([{ member: "M", axes: "global", from: c, to: d, wy: -w }], fix, fix)), r7s = solve(split);
ok(rel(r7.reactions.A.Mz, r7s.reactions.A.Mz) < 1e-9 && rel(r7.reactions.B.Fy, r7s.reactions.B.Fy) < 1e-9, "partial load on a fixed beam = the same load on a member split at its ends (fixed-end forces by Gauss points)");

// 4. pins: fixed supports but the member pinned at both ends is a simple beam; pinned at b only is a propped cantilever
const r8 = solve(beam([{ member: "M", axes: "global", wy: -w }], fix, fix, { ra: true, rb: true }));
ok(Math.abs(r8.reactions.A.Mz) < 1e-3 && Math.abs(r8.reactions.B.Mz) < 1e-3 && rel(M(r8).max.Mz[1], (w * L * L) / 8) < 1e-9, "pinned both ends: no end moments, wL²/8 at midspan");
const r9 = solve(beam([{ member: "M", axes: "global", wy: -w }], fix, fix, { rb: true }));
ok(rel(Math.abs(r9.reactions.A.Mz), (w * L * L) / 8) < 1e-9 && rel(r9.reactions.B.Fy, (3 * w * L) / 8) < 1e-9 && Math.abs(r9.reactions.B.Mz) < 1e-3, "pinned at b: propped cantilever, wL²/8 at the fixed end, 3wL/8 at the pin");
const k = localK3(s, L), cd = condense3(k, Array(12).fill(0), [10, 11]);
ok(cd.k[10].every((v) => v === 0) && cd.k[11].every((v) => v === 0) && rel(cd.k[5][5], (3 * s.E * s.Iz) / L) < 1e-12, "condensation: released rows are zero and the far-pinned rotational stiffness is 3EI/L");
const mech = analyse3({ ...beam([], fix, fix, { ra: true }), nodes: [{ id: "A", x: 0, y: 0, z: 0 }, { id: "B", x: L, y: 0, z: 0 }], supports: [{ node: "A", ux: true, uy: true, uz: true }, { node: "B", ...fix }], loads: [{ node: "A", Mz: 1e6 }] });
ok(!mech.ok && /pinned/.test(mech.reason), `a moment at a node where only pinned members meet is refused: ${mech.ok ? "" : mech.reason}`);

// 5. self-weight: γA per mm; truss bars half to each end; factored as dead load
const sw = solve({ ...beam([]), selfWeight: true, members: [{ id: "M", a: "A", b: "B", ...s, g: 77 }] }), wsw = (77 * s.A) / 1e6;
ok(rel(sw.reactions.A.Fy, (wsw * L) / 2) < 1e-9 && rel(M(sw).max.Mz[1], (wsw * L * L) / 8) < 1e-9, `self-weight: γA = ${wsw.toFixed(4)} kN/m, reactions γAL/2, midspan γAL²/8`);
const truss = EXAMPLES_3D.find((e) => e.key === "tripod")!.model, ts = solve({ ...truss, selfWeight: true, members: truss.members.map((b) => ({ ...b, g: 77 })) }), tn = solve(truss);
const tw = truss.members.reduce((t, b) => { const A = truss.nodes.find((n) => n.id === b.a)!, B = truss.nodes.find((n) => n.id === b.b)!; return t + (77 * b.A / 1e6) * Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z); }, 0);
const sumFy = (r: Sa3Ok) => Object.values(r.reactions).reduce((t, x) => t + x.Fy, 0);
ok(rel(sumFy(ts) - sumFy(tn), tw) < 1e-9, `truss self-weight: reactions grow by the bars' weight ${(tw / 1000).toFixed(3)} kN (half at each end, no bending)`);
const swm: Sa3Model = { ...beam([{ member: "M", kind: "point", axes: "global", at: a, Py: -P, lc: "L" }]), selfWeight: true };
ok(cases3(swm).has("D") && cases3(swm).has("L"), "self-weight counts as dead load D among the cases");
const lrfd1 = combos3(swm).find((x) => x.name === "LRFD 1")!, f1 = solve(factor3(swm, lrfd1.f)), dOnly = solve({ ...beam([]), selfWeight: true });
ok(rel(f1.reactions.A.Fy, 1.4 * dOnly.reactions.A.Fy) < 1e-9, "LRFD 1 (1.4D) takes 1.4 × the self-weight and leaves out the live point load");
const lrfd2 = combos3(swm).find((x) => x.name === "LRFD 2")!, f2 = solve(factor3(swm, lrfd2.f));
ok(rel(f2.reactions.A.Fy, 1.2 * dOnly.reactions.A.Fy + 1.6 * (P * b) / L) < 1e-9, "LRFD 2 (1.2D + 1.6L) factors the point load as live load");

// 6. saving keeps every new field, with the same answers
const ex = EXAMPLES_3D.find((e) => e.key === "pinned")!.model, back = parse3(JSON.parse(JSON.stringify(stored3(ex))))!;
ok(back.selfWeight === true && back.members.filter((m) => m.ra && m.rb).length === 4 && back.memberLoads!.some((l) => l.kind === "point" && l.at === 2000) && back.memberLoads!.some((l) => l.wy === undefined && l.wy2 === -15), "saving keeps pins, self-weight, point and triangular loads");
const ra = solve(ex), rb = solve(back);
ok(Object.keys(ra.reactions).every((id) => Math.abs(ra.reactions[id].Fy - rb.reactions[id].Fy) < 1e-6 && Math.abs(ra.reactions[id].Mz - rb.reactions[id].Mz) < 1e-3), "pinned-frame example: same reactions after saving");
ok(Math.max(...ra.residual.map(Math.abs)) < 1e-3 * 1e6, "pinned-frame example: loads and reactions balance");

// 7. editor helpers
const lp: Sa3MemberLoad = { member: "M", kind: "point", axes: "global", at: 2000, Py: -30000 }, lt: Sa3MemberLoad = { member: "M", axes: "global", from: 0, to: 5000, wy2: -15 };
ok(loadType3(lp) === "point" && loadType3(lt) === "partial" && loadType3({ member: "M", wy: -1 }) === "uniform" && loadDir3(lp) === "y" && loadDir3({ member: "M", from: 0, wz: 2 }) === "z", "load type and direction read back for the table");
const dp = describeLoad3(lp, 6000), dt = describeLoad3(lt, 5000);
ok(dp.values === "PY -30.00 kN" && dp.where === "at 2.000" && dt.type === "Varying" && dt.values === "wY 0 → -15.00 kN/m" && dt.where === "0.000 to 5.000", `descriptions: "${dp.values} ${dp.where}", "${dt.type} ${dt.values} ${dt.where}"`);
// a load past the end of its member is refused in plain words
const bad = analyse3(beam([{ member: "M", kind: "point", axes: "global", at: 7000, Py: -1 }]));
ok(!bad.ok && /beyond its length/.test(bad.reason), `a point load past the member end is refused: ${bad.ok ? "" : bad.reason}`);

console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
