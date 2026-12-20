// v3.15.0 (SA-27): checks that the second-order, modal and seismic panel settings are saved with a 2D model and read
// back in range (lib/sa/panels.ts, lib/sa/store.ts parseModel), and the two-finger pinch maths (lib/sa/edit.ts pinchCam).
// Run: npx tsx scripts/sa-panels-check.ts  (must print ALL PASS)
import { parseModel } from "@/lib/sa/store";
import { MODAL_DEFAULT, SECOND_DEFAULT, panelsToSave, parsePanels, seisDefault, type SaPanels } from "@/lib/sa/panels";
import { PPM_MAX, pinchCam, type Cam } from "@/lib/sa/edit";
import type { UModel } from "@/lib/sa/ui";
import { IL_DEFAULT } from "@/lib/sa/influence";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const base: UModel = {
  nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 6, y: 0 }], members: [{ id: "AB", a: "A", b: "B", E: 200000, A: 5000, I: 1e8, ra: false, rb: false }],
  supports: [{ node: "A", kind: "pin" }, { node: "B", kind: "rollerY" }], loads: [], mloads: [],
};

// 1. nothing saved: defaults, and a plain model stays plain
const d = parsePanels(undefined);
ok(same(d.second, SECOND_DEFAULT) && same(d.modal, MODAL_DEFAULT) && same(d.seis, seisDefault()) && same(d.infl, IL_DEFAULT), "a model with no panel settings opens with the defaults");
ok(panelsToSave(d) === undefined, "default settings add nothing to the saved model");
ok(!("panels" in parseModel(base)!), "a model saved before v3.15.0 reads back without panel settings");

// 2. settings set in the panels come back exactly through a save (file, device or account all store the same JSON)
const set: Required<SaPanels> = {
  second: { open: true, reduce: false, use: true },
  modal: { open: true, sw: true, L: 0.25, n: 9 },
  seis: { open: true, o: { zone: 4, soil: "SC", source: "B", km: 6.5, imp: "essential", sys: "st-smrf", method: "B", mass: { selfWeight: true, factors: { D: 1, L: 0.25 } }, rho: 1.1 } },
  infl: { open: true, kind: "section", comp: "V", node: "", member: "AB", at: 0.25, path: ["AB"], P: 50, w: 4.8 }, // v3.19.0
};
const saved = JSON.parse(JSON.stringify({ format: "cemp-sa-model", name: "x", model: { ...base, panels: panelsToSave(set) } }));
const back = parseModel(saved)!, p = parsePanels(back.panels);
ok(same(p.second, set.second), "second-order panel: open, reduce stiffness off and use P-Δ results come back");
ok(same(p.modal, set.modal), "modal panel: open, self-weight on, live share 0.25 and 9 modes come back");
ok(same(p.infl, set.infl), "influence line panel: section V in AB at 0.25, load path, P = 50 kN and w = 4.8 kN/m come back (v3.19.0)");
ok(same(p.seis, set.seis), "seismic panel: zone, soil SC, source B at 6.5 km, essential, steel SMRF, Method B, live share and ρ come back");
const custom = parsePanels({ seis: { open: true, o: { ...set.seis.o, sys: "custom", R: 4.5, Ct: 0.0488 } } }).seis.o;
ok(custom.sys === "custom" && custom.R === 4.5 && custom.Ct === 0.0488, "an Other system keeps its R and Ct");
const notCustom = parsePanels({ seis: { o: { ...set.seis.o, R: 4.5, Ct: 0.0488 } } }).seis.o;
ok(notCustom.R == null && notCustom.Ct == null, "R and Ct are only kept for an Other system (a listed system uses Table 208-11)");

// 3. bad or out-of-range values are put back in range or dropped
const bad = parsePanels({ second: { open: "yes", reduce: 3 }, modal: { open: true, L: 7, n: 400, sw: "x" }, seis: { open: true, o: { zone: 3, soil: "SX", source: "Q", km: -5, imp: "palace", sys: "made-up", method: "C", rho: 2.4, mass: { selfWeight: "y", factors: { L: -1, D: 9 } } } } });
ok(same(bad.second, SECOND_DEFAULT), "second-order settings that aren't true/false fall back to the defaults");
ok(bad.modal.open && bad.modal.L === 1 && bad.modal.n === 20 && bad.modal.sw === null, "modal: live share capped at 1, modes at 20, a bad self-weight choice goes back to the model's");
const bs = bad.seis.o, ds = seisDefault().o;
ok(bs.zone === 4 && bs.soil === ds.soil && bs.source === ds.source && bs.km === 0 && bs.imp === ds.imp && bs.sys === ds.sys && bs.method === "A", "seismic: unknown zone, soil, source, importance, system and method fall back to the defaults; distance not below 0");
ok(bs.rho == null && bs.mass.factors.D === 1 && bs.mass.factors.L === 0 && bs.mass.selfWeight === ds.mass.selfWeight, "seismic: ρ above 1.5 is dropped, D share stays 1.0, live share not below 0");
ok(parseModel({ ...base, panels: "rubbish" }) !== null && !("panels" in parseModel({ ...base, panels: "rubbish" })!), "a model with unreadable panel settings still opens");

// 4. pinch: the model point under the fingers stays under them while zooming and moving
const W = 760, H = 460, c0: Cam = { cx: 3, cy: 1, ppm: 40 };
const toScreen = (c: Cam, x: number, y: number) => ({ u: W / 2 + (x - c.cx) * c.ppm, v: H / 2 - (y - c.cy) * c.ppm });
const mid0 = { u: 300, v: 200 }, mx = c0.cx + (mid0.u - W / 2) / c0.ppm, my = c0.cy - (mid0.v - H / 2) / c0.ppm;
for (const [k, du, dv] of [[1.8, 0, 0], [0.6, 40, -25], [2.5, -60, 30]] as const) {
  const c = pinchCam(c0, k, mx, my, du, dv), s = toScreen(c, mx, my);
  ok(Math.abs(c.ppm - c0.ppm * k) < 1e-9 && Math.hypot(s.u - (mid0.u + du), s.v - (mid0.v + dv)) < 1e-9, `pinch ×${k} moving ${du}, ${dv}: scale ${c.ppm.toFixed(1)} per m and the point under the fingers stays under them`);
}
const cMax = pinchCam(c0, 100, mx, my, 0, 0), sMax = toScreen(cMax, mx, my);
ok(cMax.ppm === PPM_MAX && Math.hypot(sMax.u - mid0.u, sMax.v - mid0.v) < 1e-9, "a pinch past the zoom limit stops at the limit and still keeps the point in place");

console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
