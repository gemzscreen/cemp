// v3.13.0 (SA-25): checks drawing on the 3D view (lib/sa/draw3d.ts): taps put on the working plane in every view,
// snapping, picking, a frame drawn by taps, moving nodes and copying a floor up.
// Run: npx tsx scripts/sa-3d-draw-check.ts  (must print ALL PASS)
import { analyse3, type Sa3Ok } from "@/lib/sa";
import type { Sa3Model } from "@/lib/sa/frame3d";
import { addMember3, sec3Props, setSupport3 } from "@/lib/sa/edit3d";
import { copyFloorUp, levels3, memberAtScreen, moveNode3, nodeAt3, nodeAtScreen, pickOnPlane, snapOnPlane, toScreen, type Plane3, type Screen } from "@/lib/sa/draw3d";
import { VIEWS, viewMatrix } from "@/lib/sa/view3d";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const scr = (key: string, c = [3000, 1500, 2500], sc = 0.05): Screen => ({ V: viewMatrix(VIEWS.find((v) => v.key === key)!.v), c, sc, W: 760, H: 460 });
const close = (p: number[] | null, q: number[], tol = 1e-6) => !!p && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < tol;

// 1. a point on a plane, drawn and tapped, comes back as itself; an edge-on plane gives no point
const planes: [Plane3, number[]][] = [[{ kind: "floor", at: 3500 }, [2000, 3500, 4000]], [{ kind: "wallZ", at: 5000 }, [6000, 2500, 5000]], [{ kind: "wallX", at: 0 }, [0, 1000, 3000]]];
for (const v of ["iso", "front", "top", "side"]) for (const [pl, p] of planes) {
  const s = scr(v), q = toScreen(s, p), back = pickOnPlane(s, q.x, q.y, pl);
  const edge = (v === "front" && pl.kind !== "wallZ") || (v === "top" && pl.kind !== "floor") || (v === "side" && pl.kind !== "wallX");
  ok(edge ? back === null : close(back, p, 1e-6), `${v} view, ${pl.kind}: ${edge ? "edge-on, so the tap is refused" : "the tapped point is the drawn point"}`);
}
// a tap off a drawn point still lands on the plane
const s0 = scr("iso"), off = pickOnPlane(s0, 123, 321, { kind: "floor", at: 3500 })!;
ok(Math.abs(off[1] - 3500) < 1e-9, "any tap in the 3D view lands exactly on the floor's level");
// 2. snapping keeps the plane's coordinate and rounds the other two
const sn = snapOnPlane([1234.4, 3500, 2760.1], { kind: "floor", at: 3500 }, 500);
ok(sn[0] === 1000 && sn[1] === 3500 && sn[2] === 3000, `snap to a 0.5 m grid on the floor: (${sn.map((v) => v / 1000).join(", ")}) m`);
const sw = snapOnPlane([0.4, 1260, 2740], { kind: "wallX", at: 0 }, 250);
ok(sw[0] === 0 && sw[1] === 1250 && sw[2] === 2750, "snap on a wall at X = 0 to a 0.25 m grid");

// 3. draw a one-bay, one-storey portal by taps in the 3D view, then check it against the intended geometry
const sec = sec3Props("W10x33")!;
let m: Sa3Model = { nodes: [], members: [], supports: [], loads: [], memberLoads: [] };
const s = scr("iso", [3000, 1750, 0], 0.06);
const tapAt = (p: number[], pl: Plane3) => { const q = toScreen(s, p); const hit = nodeAtScreen(m, s, q.x, q.y); if (hit) return hit; const r = nodeAt3(m, snapOnPlane(pickOnPlane(s, q.x + 2, q.y - 1, pl)!, pl, 500)); m = r.m; return r.id; };
const floor0: Plane3 = { kind: "floor", at: 0 }, wall: Plane3 = { kind: "wallZ", at: 0 };
const A = tapAt([0, 0, 0], floor0), B = tapAt([6000, 0, 0], floor0);
const C = tapAt([0, 3500, 0], wall), D = tapAt([6000, 3500, 0], wall);
m = { ...m, members: [{ id: "M1", a: A, b: C, ...sec }] };
m = addMember3(addMember3(m, C, D), D, B);
ok(m.nodes.length === 4 && m.members.length === 3, `tapped 4 nodes and drew 3 members (${m.nodes.map((n) => `${n.id}(${n.x / 1000},${n.y / 1000},${n.z / 1000})`).join(" ")})`);
ok(close([m.nodes[2].x, m.nodes[2].y, m.nodes[2].z], [0, 3500, 0]) && close([m.nodes[3].x, m.nodes[3].y, m.nodes[3].z], [6000, 3500, 0]), "taps a little off the grid snapped to the exact corners");
const again = tapAt([0, 3500, 0], wall);
ok(again === C && m.nodes.length === 4, "tapping on an existing node reuses it");
m = setSupport3(setSupport3(m, A, "fixed"), B, "fixed");
m = { ...m, loads: [{ node: C, Fx: 10000 }] };
const r = analyse3(m) as Sa3Ok;
ok(r.ok && Math.abs(r.reactions[A].Fx + r.reactions[B].Fx + 10000) < 1e-6, "the drawn portal solves and its base shears add up to the 10 kN load");
// picking members and nodes on the screen
const mid = toScreen(s, [3000, 3500, 0]);
ok(memberAtScreen(m, s, mid.x, mid.y + 3) === m.members[1].id, "tapping near the middle of the beam picks the beam");
ok(nodeAtScreen(m, s, mid.x, mid.y) === null, "no node is picked away from the nodes");
// moving: along the plane, refused onto another node
const mv = moveNode3(m, D, [6000, 4000, 0]);
ok(mv.nodes.find((n) => n.id === D)!.y === 4000, "move a node to a new point");
ok(moveNode3(m, D, [0, 3500, 0]) === m, "moving a node onto another node is refused");

// 4. copy the floor up: a 6 × 5 m floor of 4 beams with loads on a 3.5 m storey
let f: Sa3Model = { nodes: [], members: [], supports: [], loads: [], memberLoads: [] };
const corners = [[0, 0], [6000, 0], [6000, 5000], [0, 5000]];
corners.forEach(([x, z], i) => { f.nodes.push({ id: `B${i}`, x, y: 0, z }, { id: `T${i}`, x, y: 3500, z }); f.supports.push({ node: `B${i}`, ux: true, uy: true, uz: true, rx: true, ry: true, rz: true }); f.members.push({ id: `C${i}`, a: `B${i}`, b: `T${i}`, ...sec }); });
corners.forEach((_, i) => { f.members.push({ id: `G${i}`, a: `T${i}`, b: `T${(i + 1) % 4}`, ...sec3Props("W12x35")!, ra: true, rb: true }); f.memberLoads!.push({ member: `G${i}`, axes: "global", wy: -10, lc: "D" }); });
const up1 = copyFloorUp(f, 3500, 3500, true);
ok(up1.nodes === 4 && up1.members === 8 && up1.m.memberLoads!.length === 8, `copy floor up: 4 nodes, 4 beams and 4 columns, beam loads copied (${up1.nodes} nodes, ${up1.members} members)`);
const newCols = up1.m.members.filter((b) => b.id.startsWith("C") && !f.members.some((q) => q.id === b.id));
ok(newCols.length === 4 && newCols.every((b) => !b.ra && !b.rb && b.Iz === sec.Iz), "new columns take the existing column section and aren't pinned");
ok(up1.m.members.filter((b) => b.ra && b.rb).length === 8, "copied beams keep their pins");
ok(levels3(up1.m).join(",") === "0,3500,7000", "levels now 0, 3.5 and 7 m");
const up2 = copyFloorUp(up1.m, 3500, 3500, true);
ok(up2.nodes === 0 && up2.members === 0, "copying the same floor to a level that's already there adds nothing");
const r2 = analyse3(up1.m) as Sa3Ok, sumFy = Object.values(r2.reactions).reduce((t, q) => t + q.Fy, 0);
ok(r2.ok && Math.abs(sumFy - 2 * 10 * (2 * 6000 + 2 * 5000)) < 1e-6, "the two-storey frame solves and carries both floors' loads, 440 kN");
const noCols = copyFloorUp(f, 3500, 3500, false);
ok(noCols.members === 4, "without columns only the beams are copied");

console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
