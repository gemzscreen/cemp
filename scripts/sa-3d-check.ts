// v3.0.0 (SA-15) 3D frame engine: npx tsx scripts/sa-3d-check.ts must print ALL PASS.
// 1. Cantilever in biaxial bending and torsion against closed form; the same cantilever turned to a skew direction
//    with a roll angle gives the same local results.
// 2. Uniform loads (local and global) on cantilevers and a fixed-fixed beam; a spring support.
// 3. An L-shaped grillage (bending plus torsion) against closed form.
// 4. A space truss (tripod) against statics and virtual work; truss joints get their rotations restrained.
// 5. 2D models solved by lib/sa/frame.ts and again as 3D models in the plane Z = 0 agree.
// 6. A 5-storey space frame: equilibrium, band reduction by reverse Cuthill-McKee, time; mechanisms are reported.
// 7. (v3.1.0) the viewer: view matrices are rotations, the preset views project as drawn, the built-in models solve.
// Writes /tmp/sa-3d.json for scripts/sa-3d-check.py (an independent dense numpy solve).
import { writeFileSync } from "node:fs";
import { analyse, analyse3, memberAxes, type SaModel, type SaOk, type Sa3Model, type Sa3Ok } from "../lib/sa";
import { VIEWS, project, turn, viewMatrix } from "../lib/sa/view3d";
import { EXAMPLES_3D } from "../lib/sa/examples3d";

let fails = 0, n = 0;
const near = (name: string, got: number, want: number, rel: number, abs = 0) => {
  n++; const good = Math.abs(got - want) <= Math.max(rel * Math.abs(want), abs); if (!good) fails++;
  console.log(`${good ? "ok  " : "FAIL"} ${name}: ${+got.toPrecision(7)} vs ${+want.toPrecision(7)}`);
};
const yes = (name: string, c: boolean) => { n++; if (!c) fails++; console.log(`${c ? "ok  " : "FAIL"} ${name}`); };
const dump: { name: string; model: Sa3Model; disp: Record<string, number[]>; reactions: Record<string, number[]> }[] = [];
const run = (name: string, m: Sa3Model): Sa3Ok => {
  const r = analyse3(m);
  if (!r.ok) { fails++; n++; console.log(`FAIL ${name}: ${r.reason}`); throw new Error(r.reason); }
  dump.push({ name, model: m, disp: Object.fromEntries(Object.entries(r.disp).map(([k, d]) => [k, Object.values(d)])),
    reactions: Object.fromEntries(Object.entries(r.reactions).map(([k, d]) => [k, Object.values(d)])) });
  const f = Math.max(...r.residual.slice(0, 3).map(Math.abs)), mo = Math.max(...r.residual.slice(3).map(Math.abs));
  const loadScale = Math.max(1, ...m.loads.flatMap((l) => [l.Fx ?? 0, l.Fy ?? 0, l.Fz ?? 0].map(Math.abs)), ...(m.memberLoads ?? []).flatMap((l) => [l.wx ?? 0, l.wy ?? 0, l.wz ?? 0].map((v) => Math.abs(v) * 1e4)));
  yes(`${name}: equilibrium residual (${f.toExponential(1)} N, ${mo.toExponential(1)} N·mm)`, f < 1e-6 * loadScale + 1e-6 && mo < 1e-3 * loadScale + 1e-3);
  return r;
};

const E = 200000, G = 77000, A = 5000, Iy = 2e7, Iz = 8e7, J = 1e6, L = 3000;
const sec = { E, G, A, Iy, Iz, J };
const fixedAll = { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true } as const;

console.log("1. Cantilever, biaxial bending and torsion");
const Fy = -10000, Fz = 5000, Mx = 2e6;
{
  const m: Sa3Model = { nodes: [{ id: "a", x: 0, y: 0, z: 0 }, { id: "b", x: L, y: 0, z: 0 }], members: [{ id: "m", a: "a", b: "b", ...sec }],
    supports: [{ node: "a", ...fixedAll }], loads: [{ node: "b", Fy, Fz, Mx }] };
  const r = run("cantilever", m), d = r.disp.b, R = r.reactions.a, s = r.members.m;
  near("tip uy = Fy L³/3EIz (mm)", d.uy, (Fy * L ** 3) / (3 * E * Iz), 1e-9);
  near("tip uz = Fz L³/3EIy (mm)", d.uz, (Fz * L ** 3) / (3 * E * Iy), 1e-9);
  near("tip rx = Mx L/GJ (rad)", d.rx, (Mx * L) / (G * J), 1e-9);
  near("tip rz = Fy L²/2EIz (rad)", d.rz, (Fy * L ** 2) / (2 * E * Iz), 1e-9);
  near("tip ry = −Fz L²/2EIy (rad)", d.ry, (-Fz * L ** 2) / (2 * E * Iy), 1e-9);
  near("root reaction Fy (N)", R.Fy, -Fy, 1e-9); near("root reaction Mx (N·mm)", R.Mx, -Mx, 1e-9);
  near("root reaction My = L Fz (N·mm)", R.My, L * Fz, 1e-9); near("root reaction Mz = −L Fy (N·mm)", R.Mz, -L * Fy, 1e-9);
  near("root section Mz = L Fy (hogging)", s.stations[0].Mz, L * Fy, 1e-9);
  near("section torsion T = Mx", s.stations[5].T, Mx, 1e-9);
  near("mid-length section My = −(L/2) Fz", s.stations[5].My, (-L / 2) * Fz, 1e-9);

  // the same cantilever along a skew direction with a 30° roll; loads given in its local axes
  const dir = [1 / 3, 2 / 3, 2 / 3], bpt = dir.map((v) => v * L), ax = memberAxes([0, 0, 0], bpt, 30);
  const g = (v: number[]) => [0, 1, 2].map((i) => ax[0][i] * v[0] + ax[1][i] * v[1] + ax[2][i] * v[2]);
  const [fX, fY, fZ] = g([0, Fy, Fz]), [mX, mY, mZ] = g([Mx, 0, 0]);
  const sk: Sa3Model = { nodes: [{ id: "a", x: 0, y: 0, z: 0 }, { id: "b", x: bpt[0], y: bpt[1], z: bpt[2] }],
    members: [{ id: "m", a: "a", b: "b", ...sec, roll: 30 }], supports: [{ node: "a", ...fixedAll }], loads: [{ node: "b", Fx: fX, Fy: fY, Fz: fZ, Mx: mX, My: mY, Mz: mZ }] };
  const rs = run("skew cantilever", sk), db = rs.disp.b;
  const loc = (v: number[]) => ax.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
  const tl = loc([db.ux, db.uy, db.uz]), rl = loc([db.rx, db.ry, db.rz]);
  near("skew: local v matches", tl[1], d.uy, 1e-9); near("skew: local w matches", tl[2], d.uz, 1e-9);
  near("skew: local twist matches", rl[0], d.rx, 1e-9); near("skew: local θy matches", rl[1], d.ry, 1e-9);
  near("skew: root section Mz matches", rs.members.m.stations[0].Mz, L * Fy, 1e-9);
  yes("skew: local axes are orthonormal", Math.abs(ax[0][0] * ax[1][0] + ax[0][1] * ax[1][1] + ax[0][2] * ax[1][2]) < 1e-12 && Math.abs(Math.hypot(...ax[2]) - 1) < 1e-12);
}

console.log("2. Uniform loads and springs");
{
  const w = -2; // N/mm
  const cant = (ml: Sa3Model["memberLoads"]): Sa3Model => ({ nodes: [{ id: "a", x: 0, y: 0, z: 0 }, { id: "b", x: L, y: 0, z: 0 }],
    members: [{ id: "m", a: "a", b: "b", ...sec }], supports: [{ node: "a", ...fixedAll }], loads: [], memberLoads: ml });
  const r1 = run("cantilever, global uniform Y", cant([{ member: "m", axes: "global", wy: w }]));
  near("tip uy = wL⁴/8EIz", r1.disp.b.uy, (w * L ** 4) / (8 * E * Iz), 1e-9);
  near("root Mz = wL²/2", r1.members.m.stations[0].Mz, (w * L * L) / 2, 1e-9);
  near("root reaction Fy = −wL", r1.reactions.a.Fy, -w * L, 1e-9);
  const r2 = run("cantilever, local uniform z", cant([{ member: "m", wz: w }]));
  near("tip uz = wL⁴/8EIy", r2.disp.b.uz, (w * L ** 4) / (8 * E * Iy), 1e-9);
  near("root My = −wL²/2", r2.members.m.stations[0].My, (-w * L * L) / 2, 1e-9);
  const ff: Sa3Model = { nodes: [{ id: "a", x: 0, y: 0, z: 0 }, { id: "c", x: L / 2, y: 0, z: 0 }, { id: "b", x: L, y: 0, z: 0 }],
    members: [{ id: "m1", a: "a", b: "c", ...sec }, { id: "m2", a: "c", b: "b", ...sec }], supports: [{ node: "a", ...fixedAll }, { node: "b", ...fixedAll }], loads: [],
    memberLoads: [{ member: "m1", axes: "global", wy: w }, { member: "m2", axes: "global", wy: w }] };
  const r3 = run("fixed-fixed beam, uniform load", ff);
  near("midspan uy = wL⁴/384EIz", r3.disp.c.uy, (w * L ** 4) / (384 * E * Iz), 1e-9);
  near("end moment reaction = −wL²/12", r3.reactions.a.Mz, (-w * L * L) / 12, 1e-9);
  near("midspan section Mz = −wL²/24 (sagging +)", r3.members.m1.stations[10].Mz, (-w * L * L) / 24, 1e-9);
  const k = 500; // N/mm
  const sp: Sa3Model = { ...cant([]), supports: [{ node: "a", ...fixedAll }, { node: "b", uz: k }], loads: [{ node: "b", Fz: 1000 }] };
  const ke = (3 * E * Iy) / L ** 3, r4 = run("cantilever on a spring", sp);
  near("tip uz = F/(3EIy/L³ + k)", r4.disp.b.uz, 1000 / (ke + k), 1e-9);
  near("spring reaction = −k uz", r4.reactions.b.Fz, -k * r4.disp.b.uz, 1e-9);
}

console.log("3. L-shaped grillage");
{
  const a = 3000, b = 2000, P = -8000;
  const m: Sa3Model = { nodes: [{ id: "o", x: 0, y: 0, z: 0 }, { id: "c", x: a, y: 0, z: 0 }, { id: "t", x: a, y: 0, z: b }],
    members: [{ id: "m1", a: "o", b: "c", ...sec }, { id: "m2", a: "c", b: "t", ...sec }], supports: [{ node: "o", ...fixedAll }], loads: [{ node: "t", Fy: P }] };
  const r = run("L grillage", m);
  // vertical bending of both legs uses Iz (local y is up for horizontal members); leg 1 twists by P·b
  const want = (P * b ** 3) / (3 * E * Iz) + (P * a ** 3) / (3 * E * Iz) + (P * b * b * a) / (G * J);
  near("tip uy = Pb³/3EI + Pa³/3EI + Pb²a/GJ", r.disp.t.uy, want, 1e-9);
  near("torsion in leg 1 = P·b", Math.abs(r.members.m1.T), Math.abs(P * b), 1e-9);
  near("root torque reaction |Mx| = |P|·b", Math.abs(r.reactions.o.Mx), Math.abs(P) * b, 1e-9);
}

console.log("4. Space truss (tripod)");
{
  const h = 4000, rr = 3000, Ab = 1200, P = [3000, -20000, 1500];
  const base = [0, 1, 2].map((i) => [rr * Math.cos((2 * Math.PI * i) / 3 + 0.3), 0, rr * Math.sin((2 * Math.PI * i) / 3 + 0.3)]);
  const m: Sa3Model = { nodes: [{ id: "top", x: 0, y: h, z: 0 }, ...base.map((p, i) => ({ id: `b${i}`, x: p[0], y: p[1], z: p[2] }))],
    members: base.map((_, i) => ({ id: `t${i}`, a: `b${i}`, b: "top", E, G, A: Ab, Iy: 1, Iz: 1, J: 1, truss: true })),
    supports: base.map((_, i) => ({ node: `b${i}`, ux: true, uy: true, uz: true })), loads: [{ node: "top", Fx: P[0], Fy: P[1], Fz: P[2] }] };
  const r = run("tripod", m);
  // statics: Σ N_i e_i = −P at the apex, e_i the unit vector from the apex to base i (N tension +)
  const e = base.map((p) => { const v = [p[0], p[1] - h, p[2]], l = Math.hypot(...v); return { v: v.map((c) => c / l), l }; });
  const solve3 = (M: number[][], f: number[]) => {
    const det = (q: number[][]) => q[0][0] * (q[1][1] * q[2][2] - q[1][2] * q[2][1]) - q[0][1] * (q[1][0] * q[2][2] - q[1][2] * q[2][0]) + q[0][2] * (q[1][0] * q[2][1] - q[1][1] * q[2][0]);
    const D = det(M); return [0, 1, 2].map((c) => det(M.map((row, i) => row.map((v, j) => (j === c ? f[i] : v)))) / D);
  };
  const Mm = [0, 1, 2].map((i) => e.map((x) => x.v[i])), N = solve3(Mm, P.map((v) => -v));
  e.forEach((_, i) => near(`bar t${i} force by statics (N)`, r.members[`t${i}`].N, N[i], 1e-9));
  for (const [c, k] of [[0, "ux"], [1, "uy"], [2, "uz"]] as const) {
    const unitN = solve3(Mm, [0, 1, 2].map((i) => (i === c ? -1 : 0)));
    const vw = e.reduce((s, x, i) => s + (N[i] * unitN[i] * x.l) / (E * Ab), 0);
    near(`apex ${k} by virtual work (mm)`, r.disp.top[k], vw, 1e-9);
  }
  yes("truss joints: 12 rotations restrained automatically", r.auto.length === 12);
  const bad = analyse3({ ...m, loads: [{ node: "top", Mx: 1e6 }] });
  yes("a moment on a truss-only joint is reported as a mechanism", !bad.ok && bad.code === "mechanism");
}

console.log("5. 2D models in the plane Z = 0");
{
  const to3 = (m: SaModel): Sa3Model => ({
    nodes: m.nodes.map((p) => ({ id: p.id, x: p.x, y: p.y, z: 0 })),
    members: m.members.map((b) => ({ id: b.id, a: b.a, b: b.b, E: b.E, G: b.E / 2.6, A: b.A, Iz: b.I, Iy: b.I, J: b.I })),
    supports: m.nodes.map((p) => { const s = m.supports.find((q) => q.node === p.id); return { node: p.id, uz: true, rx: true, ry: true, ...(s ? { ux: s.ux, uy: s.uy, rz: s.rz } : {}) }; }),
    loads: m.loads.map((l) => ({ node: l.node, Fx: l.Fx, Fy: l.Fy, Mz: l.Mz })),
    memberLoads: (m.memberLoads ?? []).map((l) => (l.kind === "dist" ? { member: l.member, axes: l.axes ?? "local", wx: l.wx1, wy: l.wy1 } : { member: l.member })),
  });
  const portal: SaModel = {
    nodes: [{ id: "1", x: 0, y: 0 }, { id: "2", x: 0, y: 4000 }, { id: "3", x: 6000, y: 4500 }, { id: "4", x: 6000, y: 0 }],
    members: [{ id: "c1", a: "1", b: "2", E, A: 8000, I: 1.2e8 }, { id: "r", a: "2", b: "3", E, A: 6000, I: 2e8 }, { id: "c2", a: "4", b: "3", E, A: 8000, I: 1.2e8 }],
    supports: [{ node: "1", ux: true, uy: true, rz: true }, { node: "4", ux: true, uy: true }], loads: [{ node: "2", Fx: 15000 }, { node: "3", Mz: 4e6 }],
    memberLoads: [{ member: "r", kind: "dist", axes: "global", wy1: -12 }, { member: "c1", kind: "dist", wx1: 0, wy1: 3 }],
  };
  const beam: SaModel = {
    nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 5000, y: 0 }, { id: "c", x: 9000, y: 0 }],
    members: [{ id: "ab", a: "a", b: "b", E, A: 5000, I: 9e7 }, { id: "bc", a: "b", b: "c", E, A: 5000, I: 9e7 }],
    supports: [{ node: "a", ux: true, uy: true }, { node: "b", uy: 2e4 }, { node: "c", uy: true, rz: 5e10 }], loads: [{ node: "b", Fy: -30000 }],
    memberLoads: [{ member: "bc", kind: "dist", wy1: -8 }],
  };
  for (const [name, m2] of [["sloped portal", portal], ["beam on springs", beam]] as const) {
    const r2 = analyse(m2) as SaOk, r3 = run(`${name} as 3D`, to3(m2));
    let worst = 0;
    for (const p of m2.nodes) for (const [a, b] of [["ux", "ux"], ["uy", "uy"], ["rz", "rz"]] as const) {
      const v2 = r2.disp[p.id][a], v3 = r3.disp[p.id][b]; worst = Math.max(worst, Math.abs(v2 - v3) / Math.max(1e-6, Math.abs(v2)));
    }
    yes(`${name}: every displacement matches the 2D engine (worst ${worst.toExponential(1)})`, worst < 1e-7);
    for (const s of m2.supports) {
      near(`${name}: reaction Ry at ${s.node}`, r3.reactions[s.node].Fy, r2.reactions[s.node].Ry, 1e-7, 1e-6);
    }
    for (const b of m2.members) near(`${name}: member ${b.id} end moment at b`, r3.members[b.id].stations[10].Mz, r2.members[b.id].diagram.M.at(-1)!, 1e-7, 1e-3);
  }
}

console.log("6. Space frame, band and mechanisms");
{
  const bays = 6, storeys = 5, sx = 6000, sz = 5000, hs = 3500;
  const nodes: Sa3Model["nodes"] = [], members: Sa3Model["members"] = [], supports: Sa3Model["supports"] = [], loads: Sa3Model["loads"] = [];
  const id = (i: number, j: number, k: number) => `n${i}_${j}_${k}`;
  const col = { E, G, A: 12000, Iy: 1.5e8, Iz: 1.5e8, J: 3e7 }, bm = { E, G, A: 7000, Iy: 2e7, Iz: 2.2e8, J: 4e5 };
  for (let k = 0; k <= storeys; k++) for (let i = 0; i <= bays; i++) for (let j = 0; j <= bays; j++) {
    nodes.push({ id: id(i, j, k), x: i * sx, y: k * hs, z: j * sz });
    if (k === 0) { supports.push({ node: id(i, j, k), ...fixedAll }); continue; }
    members.push({ id: `c${i}_${j}_${k}`, a: id(i, j, k - 1), b: id(i, j, k), ...col });
    if (i > 0) members.push({ id: `bx${i}_${j}_${k}`, a: id(i - 1, j, k), b: id(i, j, k), ...bm });
    if (j > 0) members.push({ id: `bz${i}_${j}_${k}`, a: id(i, j - 1, k), b: id(i, j, k), ...bm });
    loads.push({ node: id(i, j, k), Fx: 4000 * k, Fz: 1500 * k });
  }
  const memberLoads = members.filter((m) => m.id.startsWith("b")).map((m) => ({ member: m.id, axes: "global" as const, wy: -20 }));
  // number the nodes badly on purpose so the reordering has something to do
  const shuffled = [...nodes].sort((p, q) => ((p.id.length * 7919 + p.id.charCodeAt(2) * 31 + p.id.charCodeAt(4)) % 97) - ((q.id.length * 7919 + q.id.charCodeAt(2) * 31 + q.id.charCodeAt(4)) % 97));
  const m: Sa3Model = { nodes: shuffled, members, supports, loads, memberLoads };
  const r = run("5-storey space frame", m);
  console.log(`     ${r.free} free DOF, half-bandwidth ${r.band.given} as numbered, ${r.band.used} after reordering, ${r.ms} ms`);
  yes("reordering narrows the band", r.band.used < r.band.given);
  yes("solves in under 3 s", r.ms < 3000);
  const Ry = Object.values(r.reactions).reduce((s, q) => s + q.Fy, 0);
  const totalW = members.filter((q) => q.id.startsWith("bx")).length * 20 * sx + members.filter((q) => q.id.startsWith("bz")).length * 20 * sz;
  near("Σ vertical reactions = Σ beam loads (N)", Ry, totalW, 1e-9);
  const free: Sa3Model = { ...m, supports: [] };
  const f = analyse3(free);
  yes("an unsupported frame is reported as a mechanism", !f.ok && f.code === "mechanism");
}

console.log("7. Viewer");
{
  const close = (p: number[], q: number[]) => p.every((v, i) => Math.abs(v - q[i]) < 1e-12);
  for (const v of [...VIEWS.map((x) => x.v), { yaw: 123, pitch: -37 }, { yaw: -170, pitch: 64 }]) {
    const V = viewMatrix(v), ok = V.every((r, i) => V.every((q, j) => Math.abs(r[0] * q[0] + r[1] * q[1] + r[2] * q[2] - (i === j ? 1 : 0)) < 1e-12));
    const c = [V[0][1] * V[1][2] - V[0][2] * V[1][1], V[0][2] * V[1][0] - V[0][0] * V[1][2], V[0][0] * V[1][1] - V[0][1] * V[1][0]];
    yes(`view yaw ${v.yaw.toFixed(1)}°, pitch ${v.pitch.toFixed(1)}°: a right-handed rotation`, ok && close(c, V[2]));
  }
  const by = (k: string) => viewMatrix(VIEWS.find((x) => x.key === k)!.v), p = [3, 5, 7];
  yes("front view draws X right and Y up", close(project(by("front"), p).slice(0, 2), [3, 5]));
  yes("plan view draws X right and Z down the screen (towards the viewer)", close(project(by("top"), p).slice(0, 2), [3, -7]));
  yes("side view draws Y up", Math.abs(project(by("side"), p)[1] - 5) < 1e-12);
  const iso = by("iso"), len = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => Math.hypot(...project(iso, e).slice(0, 2)));
  yes("3D view is isometric: the three axes draw the same length", Math.abs(len[0] - len[1]) < 1e-12 && Math.abs(len[1] - len[2]) < 1e-12);
  yes("pitch stops at ±90° and yaw wraps", turn({ yaw: 170, pitch: 80 }, 30, 30).pitch === 90 && Math.abs(turn({ yaw: 170, pitch: 0 }, 30, 0).yaw + 160) < 1e-9);
  for (const e of EXAMPLES_3D) yes(`built-in model "${e.name}" solves`, analyse3(e.model).ok);
}

writeFileSync("/tmp/sa-3d.json", JSON.stringify(dump));
console.log(fails ? `${fails} of ${n} FAILED` : `ALL PASS (${n} checks)`);
process.exit(fails ? 1 : 0);
