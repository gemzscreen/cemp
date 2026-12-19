// v3.7.0 (SA-19): checks the canvas drawing edits in lib/sa/edit.ts. Run: npx tsx scripts/sa-edit-check.ts (must print ALL PASS)
import { analyse, type SaOk } from "@/lib/sa";
import { DEFAULT_LOAD, addMemberBetween, addMemberLoad, addNodeAt, addNodeLoad, along, fitCam, moveNode, nodeNear, redo, remember, removeSel, setSupport, snap, undo, zoomAt, type Hist } from "@/lib/sa/edit";
import { combosFor, solveCombos } from "@/lib/sa/combos";
import { example, toEngine, type UModel } from "@/lib/sa/ui";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };

// snapping
ok(snap(0.30000000000000004, 0.1) === 0.3 && snap(2.74, 0.5) === 2.5 && snap(2.76, 0.5) === 3 && snap(-1.26, 0.25) === -1.25, "snap rounds to the grid and cleans round-off");

// rebuild the sway portal by drawing: nodes by tap, members node to node, then copy supports and loads
const ref = example("portal-sway");
let m: UModel = { nodes: [], members: [], supports: [], loads: [], mloads: [] };
const ids: Record<string, string> = {};
for (const n of ref.nodes) { const r = addNodeAt(m, n.x, n.y); m = r.m; ids[n.id] = r.id; }
ok(m.nodes.length === ref.nodes.length && ref.nodes.every((n) => m.nodes.some((q) => q.id === ids[n.id] && q.x === n.x && q.y === n.y)), `${m.nodes.length} nodes placed at the example's points`);
const again = addNodeAt(m, ref.nodes[0].x, ref.nodes[0].y + 0.0004);
ok(!again.added && again.id === ids[ref.nodes[0].id] && again.m === m, "tapping on an existing node (within 1 mm) reuses it");
for (const b of ref.members) {
  const r = addMemberBetween(m, ids[b.a], ids[b.b]);
  if (!r.ok) { ok(false, r.reason); continue; }
  m = { ...r.m, members: r.m.members.map((q) => (q.id === r.id ? { ...q, E: b.E, A: b.A, I: b.I, ra: b.ra, rb: b.rb } : q)) };
}
ok(m.members.length === ref.members.length, `${m.members.length} members drawn`);
const dup = addMemberBetween(m, ids[ref.members[0].b], ids[ref.members[0].a]);
ok(!dup.ok && /already joined/.test(dup.reason), `drawing the same pair again (reversed) is refused: ${dup.ok ? "" : dup.reason}`);
const self = addMemberBetween(m, ids[ref.nodes[0].id], ids[ref.nodes[0].id]);
ok(!self.ok, "a member from a node to itself is refused");
m = { ...m, supports: ref.supports.map((s) => ({ ...s, node: ids[s.node] })), loads: ref.loads.map((l) => ({ ...l, node: ids[l.node] })),
  mloads: ref.mloads.map((l) => ({ ...l, member: m.members[ref.members.findIndex((b) => b.id === l.member)].id })) };
const ra = analyse(toEngine(ref)) as SaOk, rb = analyse(toEngine(m)) as SaOk;
let worst = 0;
for (const s of ref.supports) { const A = ra.reactions[s.node], B = rb.reactions[ids[s.node]]; worst = Math.max(worst, Math.abs(A.Rx - B.Rx), Math.abs(A.Ry - B.Ry), Math.abs(A.Mz - B.Mz) / 1000); }
ok(ra.ok && rb.ok && worst < 1e-6, `drawn portal solves to the same reactions as the example (worst ${worst.toExponential(1)} N)`);

// new members copy the last member's section
const sec = example("rc-two-storey");
const n1 = addNodeAt(sec, 12, 0), n2 = addNodeAt(n1.m, 12, 3.5);
const mm = addMemberBetween(n2.m, n1.id, n2.id);
const last = sec.members[sec.members.length - 1];
ok(mm.ok && (() => { const q = mm.m.members.find((b) => b.id === mm.id)!; return q.sec === last.sec && q.E === last.E && q.A === last.A && q.I === last.I && !q.ra && !q.rb; })(), `a new member copies the last member's section (${last.sec})`);
const blank = addMemberBetween(addNodeAt(addNodeAt({ nodes: [], members: [], supports: [], loads: [], mloads: [] }, 0, 0).m, 5, 0).m, "A", "B");
ok(blank.ok && blank.m.members[0].E === 200000 && blank.m.members[0].A === 5000, "the first member of an empty model gets the default section");

// delete and move
const del = removeSel(sec, { kind: "node", id: "B" });
ok(!del.nodes.some((n) => n.id === "B") && !del.members.some((b) => b.a === "B" || b.b === "B") && !del.mloads.some((l) => ["AB", "BC", "BE"].includes(l.member)), "deleting a node removes its members and their loads");
const delm = removeSel(sec, { kind: "member", id: "BC" });
ok(delm.nodes.length === sec.nodes.length && !delm.members.some((b) => b.id === "BC") && !delm.mloads.some((l) => l.member === "BC"), "deleting a member keeps its nodes and removes its loads");
const mv = moveNode(sec, "E", 0, 7);
ok(mv.nodes.find((n) => n.id === "E")!.y === 7 && moveNode(sec, "E", 6, 6.5) === sec, "a node moves, but not onto another node");
ok(nodeNear(sec, 0.05, 3.48, 0.1) === "B" && nodeNear(sec, 3, 3, 0.1) === null, "picking a node near the pointer");

// camera
const c = fitCam(sec, 800, 480);
const inView = sec.nodes.every((n) => { const X = 400 + (n.x - c.cx) * c.ppm, Y = 240 - (n.y - c.cy) * c.ppm; return X >= 69 && X <= 731 && Y >= 69 && Y <= 411; });
ok(inView, `fit puts every node inside the view with a margin (scale ${c.ppm.toFixed(1)} per m)`);
const z = zoomAt(c, 2, 1, 2), X0 = 400 + (1 - c.cx) * c.ppm, X1 = 400 + (1 - z.cx) * z.ppm, Y0 = 240 - (2 - c.cy) * c.ppm, Y1 = 240 - (2 - z.cy) * z.ppm;
ok(Math.abs(z.ppm - 2 * c.ppm) < 1e-9 && Math.abs(X0 - X1) < 1e-9 && Math.abs(Y0 - Y1) < 1e-9, "zoom keeps the point under the cursor in place");
ok(zoomAt(c, 1e6, 0, 0).ppm === 600 && zoomAt(c, 1e-6, 0, 0).ppm === 4, "zoom stays between 4 and 600 per m");

// undo and redo
let h: Hist = { past: [], future: [] }, cur = sec;
h = remember(h, cur); cur = removeSel(cur, { kind: "member", id: "EF" });
h = remember(h, cur); cur = moveNode(cur, "F", 6, 7);
const u1 = undo(h, cur)!; const u2 = undo(u1.h, u1.m)!;
ok(u2.m === sec && u2.h.past.length === 0 && u2.h.future.length === 2, "two undos bring the model back");
const r1 = redo(u2.h, u2.m)!, r2 = redo(r1.h, r1.m)!;
ok(r2.m === cur && redo(r2.h, r2.m) === null, "two redos repeat the edits, a third does nothing");
const after = remember(u1.h, u1.m);
ok(after.future.length === 0, "a new edit after undo clears the redo list");
let big: Hist = { past: [], future: [] }; for (let i = 0; i < 130; i++) big = remember(big, sec);
ok(big.past.length === 100, "history keeps the last 100 steps");

// ---- v3.8.0 (SA-20): supports and loads placed on the canvas ----
{
  const base = example("portal-combos");
  const s1 = setSupport(base, "A", "pin");
  ok(s1.supports.length === 2 && s1.supports.find((q) => q.node === "A")?.kind === "pin", "a support on a node that has one replaces it");
  const s2 = setSupport(s1, "A", null);
  ok(s2.supports.length === 1 && !s2.supports.some((q) => q.node === "A"), "Take off removes the support");
  ok(setSupport(base, "Z", "fixed") === base, "a support on a missing node changes nothing");

  // rebuild every load of the portal-combos example with the Load tool and compare all combinations
  let m2: UModel = { ...base, loads: [], mloads: [] };
  for (const l of base.loads) { const r = addNodeLoad(m2, l.node, { ...DEFAULT_LOAD, kind: "node", lc: l.lc ?? "D", Fx: l.Fx, Fy: l.Fy, Mz: l.Mz }); if (r.ok) m2 = r.m; else ok(false, r.reason); }
  for (const l of base.mloads) {
    const sp = l.kind === "point" ? { ...DEFAULT_LOAD, kind: "point" as const, lc: l.lc ?? "D", dir: l.dir, P: l.P } : { ...DEFAULT_LOAD, kind: "dist" as const, lc: l.lc ?? "D", dir: l.dir, w1: l.w1, w2: l.w2, partial: l.to != null || l.from > 0, from: l.from, to: l.to ?? 0 };
    const r = addMemberLoad(m2, l.member, sp, l.kind === "point" ? l.at : 0); if (r.ok) m2 = r.m; else ok(false, r.reason);
  }
  const ca = solveCombos(base, combosFor(base)), cb = solveCombos(m2, combosFor(m2));
  let w = 0;
  ca.forEach((r, i) => { const A = r.res as SaOk, B = cb[i].res as SaOk; for (const k of Object.keys(A.reactions)) w = Math.max(w, Math.abs(A.reactions[k].Rx - B.reactions[k].Rx), Math.abs(A.reactions[k].Ry - B.reactions[k].Ry), Math.abs(A.reactions[k].Mz - B.reactions[k].Mz) / 1000); });
  ok(ca.length === cb.length && ca.length > 0 && w < 1e-6, `portal-combos loads placed with the Load tool give the same reactions in all ${ca.length} combinations (worst ${w.toExponential(1)} N)`);

  // partial distributed load and a point load where you tap
  const ref = example("ss-partial-udl"), pl = ref.mloads[0];
  if (pl.kind === "dist") {
    const r = addMemberLoad({ ...ref, mloads: [] }, pl.member, { ...DEFAULT_LOAD, kind: "dist", dir: pl.dir, w1: pl.w1, w2: pl.w2, partial: true, from: pl.from, to: pl.to ?? 99 });
    const A = analyse(toEngine(ref)) as SaOk, B = r.ok ? (analyse(toEngine(r.m)) as SaOk) : null;
    ok(!!B && Object.keys(A.reactions).every((k) => Math.abs(A.reactions[k].Ry - B.reactions[k].Ry) < 1e-6), `partial UDL from ${pl.from} to ${pl.to ?? "end"} m gives the example's reactions`);
  }
  const L = 6;
  const cut = addMemberLoad(base, "BC", { ...DEFAULT_LOAD, kind: "dist", partial: true, from: 4, to: 9 });
  ok(cut.ok && (() => { const q = cut.m.mloads[cut.m.mloads.length - 1]; return q.kind === "dist" && q.from === 4 && q.to === null; })(), "a partial load running past the end is clipped to the member (to = end)");
  const bad = addMemberLoad(base, "BC", { ...DEFAULT_LOAD, kind: "dist", partial: true, from: 5, to: 2 });
  ok(!bad.ok, "a partial load that ends before it starts is refused");
  ok(!addMemberLoad(base, "BC", { ...DEFAULT_LOAD, kind: "dist", w1: 0, w2: 0 }).ok && !addNodeLoad(base, "B", { ...DEFAULT_LOAD, kind: "node", Fx: 0, Fy: 0, Mz: 0 }).ok, "zero loads are refused");
  const at = along(base, "BC", 2.2, 4.7);
  ok(Math.abs(at - 2.2) < 1e-9 && along(base, "BC", -3, 4) === 0 && along(base, "BC", 9, 4) === L, `a tap on a member maps to the distance along it (2.2 m), kept between 0 and ${L} m`);
  const pt = addMemberLoad(base, "BC", { ...DEFAULT_LOAD, kind: "point", lc: "L", P: -20 }, 99);
  ok(pt.ok && (() => { const q = pt.m.mloads[pt.m.mloads.length - 1]; return q.kind === "point" && q.at === L && q.lc === "L"; })(), "a point load is kept on the member and takes the chosen case");
  const nl = addNodeLoad(base, "C", { ...DEFAULT_LOAD, kind: "node", lc: "D", Fx: 0, Fy: -5, Mz: 0 });
  ok(nl.ok && !("lc" in nl.m.loads[nl.m.loads.length - 1]) && new Set([...nl.m.loads, ...nl.m.mloads].map((l) => l.key)).size === nl.m.loads.length + nl.m.mloads.length, "case D is stored as the default and every load key is unique");
}

console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
