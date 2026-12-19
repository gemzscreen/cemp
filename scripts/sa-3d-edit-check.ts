// v3.9.0 (SA-21): checks 3D saving (lib/sa/store3d.ts) and the 3D editor's edits (lib/sa/edit3d.ts).
// Run: npx tsx scripts/sa-3d-edit-check.ts (must print ALL PASS)
import { analyse3, type Sa3Ok } from "@/lib/sa";
import type { Sa3Model } from "@/lib/sa/frame3d";
import { from2d } from "@/lib/sa/design3d";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import { example } from "@/lib/sa/ui";
import { parseModel } from "@/lib/sa/store";
import { FORMAT3, fromFile3, parse3, stored3, toFile3 } from "@/lib/sa/store3d";
import {
  addMember3, addNode3, EMPTY3, problems3, removeMember3, removeNode3, renameNode3, sec3Props, setSupport3, supportKind3, toggleDof3,
} from "@/lib/sa/edit3d";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const solve = (m: Sa3Model) => { const r = analyse3(m); if (!r.ok) throw new Error(r.reason); return r as Sa3Ok; };
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(1e-9, Math.abs(b));
/** Largest difference in node movements and reactions between two solves, relative to the largest value. */
function same(a: Sa3Ok, b: Sa3Ok) {
  let big = 0, diff = 0;
  for (const [id, d] of Object.entries(a.disp)) for (const k of Object.keys(d) as (keyof typeof d)[]) { big = Math.max(big, Math.abs(d[k])); diff = Math.max(diff, Math.abs(d[k] - (b.disp[id]?.[k] ?? NaN))); }
  for (const [id, d] of Object.entries(a.reactions)) for (const k of Object.keys(d) as (keyof typeof d)[]) diff = Math.max(diff, Math.abs(d[k] - (b.reactions[id]?.[k] ?? NaN)) / 1e6);
  return Number.isFinite(diff) && diff <= 1e-9 * Math.max(1, big);
}

async function main() {
  // saving: every built-in model survives the stored form and a .json file with identical results
  for (const ex of EXAMPLES_3D) {
    const back = parse3(JSON.parse(JSON.stringify(stored3(ex.model))));
    ok(!!back && back.nodes.length === ex.model.nodes.length && back.members.length === ex.model.members.length, `${ex.key}: stored form reads back`);
    if (back) ok(same(solve(ex.model), solve(back)), `${ex.key}: same movements and reactions after saving`);
    const f = await fromFile3(new File([await toFile3(ex.name, ex.model).text()], "m.json"));
    ok(!!f && f.name === ex.name && !!f.model && same(solve(ex.model), solve(f.model)), `${ex.key}: .json file round trip keeps the name and the answers`);
    ok(parseModel(stored3(ex.model)) === null, `${ex.key}: the 2D lists skip a 3D model`);
  }
  // load cases and design lengths kept
  const st = EXAMPLES_3D.find((e) => e.key === "steel")!.model, stBack = parse3(stored3(st))!;
  ok(JSON.stringify(stBack.memberLoads!.map((l) => l.lc ?? "D")) === JSON.stringify(st.memberLoads!.map((l) => l.lc ?? "D")), "load cases kept on member loads");
  ok(stBack.members.every((b, i) => b.lb === st.members[i].lb && b.sec === st.members[i].sec), "section keys and braced lengths kept");
  // a member load with no axes is local in the engine, and stays local after saving
  const loc: Sa3Model = { ...EMPTY3, loads: [], memberLoads: [{ member: "M1", wy: -5 }] };
  ok(parse3(stored3(loc))!.memberLoads![0].axes === "local" && same(solve(loc), solve(parse3(stored3(loc))!)), "a member load with no axes stays in member axes");
  // bad input refused
  const bad: [string, unknown][] = [["null", null], ["a 2D model", example("portal-sway")], ["no format mark", { ...EMPTY3 }],
    ["negative E", { ...stored3(EMPTY3), members: [{ ...EMPTY3.members[0], E: -1 }] }], ["a coordinate that isn't a number", { ...stored3(EMPTY3), nodes: [{ id: "N1", x: "0", y: 0, z: 0 }] }],
    ["nodes not a list", { ...stored3(EMPTY3), nodes: {} }]];
  for (const [what, x] of bad) ok(parse3(x) === null, `refused: ${what}`);
  ok(parse3({ format: FORMAT3, name: "x", model3: stored3(EMPTY3) }) !== null, "a file object with model3 inside is read");

  // "New 3D model": cantilever column, tip movement δ = PL³/(3EIz) (vertical member: load along X is along local y)
  const e = solve(EMPTY3), c = EMPTY3.members[0], d = (10000 * 3500 ** 3) / (3 * c.E * c.Iz);
  ok(rel(e.disp.N2.ux, d) < 1e-6, `new model: tip movement ${e.disp.N2.ux.toFixed(3)} mm = PL³/(3EIz) ${d.toFixed(3)} mm`);
  ok(rel(-e.reactions.N1.Fx, 10000) < 1e-9 && rel(Math.abs(e.reactions.N1.Mz), 10000 * 3500) < 1e-9, "new model: base shear 10 kN and base moment 35 kN·m");

  // copy of a 2D model (the editor's "Copy my 2D model") keeps its answers after saving
  const two = from2d(example("portal-sway")).model, twoBack = parse3(stored3(two))!;
  ok(same(solve(two), solve(twoBack)), "copied 2D portal: same answers after saving as 3D");

  // section values
  const rc = sec3Props("RC300x450-21")!, b = 300, h = 450, q = b / h, beta = 1 / 3 - 0.21 * q * (1 - q ** 4 / 12);
  ok(rc.A === b * h && rel(rc.Iz, (b * h ** 3) / 12) < 1e-12 && rel(rc.Iy, (h * b ** 3) / 12) < 1e-12, "RC 300×450: A = bh, Iz = bh³/12, Iy = hb³/12");
  ok(rel(rc.J, beta * h * b ** 3) < 1e-12 && Math.abs(beta - 0.1956) < 1e-4, `RC 300×450: J = βhb³ with β = ${beta.toFixed(4)}`);
  ok(rc.E === Math.round(4700 * Math.sqrt(21)) && rel(rc.G, rc.E / 2.4) < 1e-12, `RC f′c 21: E = 4,700√f′c = ${rc.E} MPa, G = E/2.4`);
  const w = sec3Props("W10x33")!;
  ok(w.E === 200000 && w.Iz > w.Iy && w.sec === "W10x33", "W10×33: steel E, strong axis as Iz");
  ok(sec3Props("nonsense") === null, "unknown section refused");

  // edits
  let m = addNode3(EMPTY3, 6000, 3500, 0);
  ok(m.nodes.length === 3 && m.nodes[2].id === "N3", "add node takes the next free name");
  m = addMember3(m, "N2", "N3");
  ok(m.members.length === 2 && m.members[1].id === "M2" && m.members[1].Iz === EMPTY3.members[0].Iz, "add member copies the last member's section");
  ok(addMember3(m, "N3", "N2") === m && addMember3(m, "N2", "N2") === m && addMember3(m, "N2", "X") === m, "duplicate, self and missing-node members refused");
  m = { ...m, memberLoads: [{ member: "M2", axes: "global", wy: -10 }], loads: [...m.loads, { node: "N3", Fy: -5000 }] };
  const ren = renameNode3(m, "N3", "C1");
  ok(ren.nodes.some((n) => n.id === "C1") && ren.members[1].b === "C1" && ren.loads.some((l) => l.node === "C1"), "rename updates members and loads");
  ok(renameNode3(m, "N3", "N1") === m, "rename to a taken name refused");
  const gone = removeNode3(m, "N3");
  ok(gone.nodes.length === 2 && gone.members.length === 1 && gone.loads.every((l) => l.node !== "N3") && (gone.memberLoads ?? []).length === 0, "remove node takes its members, loads and member loads");
  ok((removeMember3(m, "M2").memberLoads ?? []).length === 0, "remove member takes its loads");
  let s = setSupport3(m, "N3", "pinned");
  ok(supportKind3(s.supports.find((x) => x.node === "N3")) === "pinned", "pinned preset holds ux, uy, uz");
  s = toggleDof3(s, "N3", "rz", true);
  ok(supportKind3(s.supports.find((x) => x.node === "N3")) === "custom", "adding rz makes it custom");
  s = setSupport3(s, "N3", "free");
  ok(!s.supports.some((x) => x.node === "N3"), "None removes the support");
  s = toggleDof3(toggleDof3(s, "N3", "uy", true), "N3", "uy", false);
  ok(!s.supports.some((x) => x.node === "N3"), "unticking the last movement removes the support row");
  ok(supportKind3(EMPTY3.supports[0]) === "fixed" && supportKind3({ node: "x", ux: 5 }) === "custom", "fixed and spring supports recognised");
  // portal built in the editor solves like a hand-made one
  const portal = setSupport3(addMember3(addNode3(m, 6000, 0, 0), "N3", "N4"), "N4", "fixed");
  ok(problems3(portal).length === 0 && solve(portal).ok, "a portal built with the edits solves");
  ok(problems3({ ...EMPTY3, supports: [] }).some((p) => /no supports/.test(p)), "no supports is reported");
  ok(problems3({ ...EMPTY3, nodes: [...EMPTY3.nodes, { id: "N3", x: 0, y: 3500, z: 0 }], members: [...EMPTY3.members, { ...EMPTY3.members[0], id: "M2", a: "N2", b: "N3" }] }).some((p) => /zero length/.test(p)), "zero-length member is reported");
  ok(problems3({ ...EMPTY3, members: [{ ...EMPTY3.members[0], b: "Q" }] }).some((p) => /doesn't exist/.test(p)), "member to a missing node is reported");

  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
}
main();
