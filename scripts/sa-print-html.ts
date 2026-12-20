// v2.20.0: writes the printed calculation sheet of three models as HTML (with the app's CSS) for scripts/sa-print-check.py.
// Run: npx tsx --tsconfig scripts/tsconfig.sa-render.json scripts/sa-print-html.ts /tmp/sa-print
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { IL_DEFAULT, ilOf } from "@/lib/sa/influence";
import { seis3Default } from "@/lib/sa/panels";
import { WIND_DEFAULT } from "@/lib/sa/wind3d";
import SaCalcSheet from "@/components/SaCalcSheet";
import Sa3dCalcSheet from "@/components/Sa3dCalcSheet";
import { analyse3, type Sa3Ok } from "@/lib/sa";
import { cases3, combos3, factor3 } from "@/lib/sa/design3d";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import { analyse, type SaOk } from "@/lib/sa";
import { combosFor, envelope, presentCases, solveCombos } from "@/lib/sa/combos";
import { colChecks, rcChecks } from "@/lib/sa/design";
import { steelChecksDam } from "@/lib/sa/stability";
import { solveSecond } from "@/lib/sa/second";
import { modalOf } from "@/lib/sa/modal";
import { defaultSeis, seismic } from "@/lib/sa/seismic";
import { example, toEngine, type UModel } from "@/lib/sa/ui";

const out = process.argv[2] ?? "/tmp/sa-print";
mkdirSync(out, { recursive: true });
const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

// a bigger model: four-bay, two-storey frame, to see how long tables break across pages
function big(): UModel {
  const m = example("portal-combos");
  const nodes = [], members = [], supports = [], mloads = [];
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 2; j++) nodes.push({ id: String.fromCharCode(65 + i) + j, x: i * 6, y: j * 3.5 });
  const col = m.members[0], bm = m.members[1];
  for (let i = 0; i <= 4; i++) { supports.push({ node: String.fromCharCode(65 + i) + "0", kind: "fixed" as const }); for (let j = 0; j < 2; j++) members.push({ ...col, id: `C${i}${j}`, a: String.fromCharCode(65 + i) + j, b: String.fromCharCode(65 + i) + (j + 1) }); }
  let k = 0;
  for (let i = 0; i < 4; i++) for (let j = 1; j <= 2; j++) {
    const id = `B${i}${j}`;
    members.push({ ...bm, id, a: String.fromCharCode(65 + i) + j, b: String.fromCharCode(66 + i) + j });
    mloads.push({ key: `W${++k}`, member: id, kind: "dist" as const, dir: "gY" as const, w1: -15, w2: -15, from: 0, to: null });
    mloads.push({ key: `W${++k}`, member: id, kind: "dist" as const, dir: "gY" as const, w1: -9, w2: -9, from: 0, to: null, lc: "L" as const });
  }
  return { nodes, members, supports, loads: [{ key: "L1", node: "A1", Fx: 10, Fy: 0, Mz: 0, lc: "W" }, { key: "L2", node: "A2", Fx: 12, Fy: 0, Mz: 0, lc: "W" }], mloads, selfWeight: true };
}

const jobs: [string, UModel, "env" | "U2" | "all"][] = [["portal-envelope", example("portal-combos"), "env"], ["portal-lrfd2", example("portal-combos"), "U2"], ["beam-all", example("two-span-udl"), "all"], ["frame-4bay-envelope", big(), "env"], ["rc-two-storey-envelope", example("rc-two-storey"), "env"]];
for (const [file, model, what] of jobs) {
  const cases = presentCases(model), combos = combosFor(model);
  const c2 = combos.find((c) => c.id === "U2");
  const ok = analyse(toEngine(model, what === "U2" ? c2?.f : undefined)) as SaOk;
  const env = what === "env" ? envelope(solveCombos(model, combos.filter((c) => c.method === "LRFD"))) : null;
  const dam = file.startsWith("portal") ? steelChecksDam(model, combos.filter((c) => c.method === "LRFD")) : null;
  const sheet = renderToStaticMarkup(createElement(SaCalcSheet, {
    name: file, date: "13 December 2026", version: "v2.26.0", model, ok, env, combos, cases, only: null,
    steel: dam?.checks ?? null, steelDam: dam?.runs ?? null,
    rc: file.startsWith("rc-") ? rcChecks(model, solveCombos(model, combos.filter((c) => c.method === "LRFD"))) : null,
    cols: file.startsWith("rc-") ? colChecks(model, solveCombos(model, combos.filter((c) => c.method === "LRFD"))) : null,
    second: file === "portal-envelope" || file.startsWith("rc-") ? solveSecond(model, combos.filter((c) => c.method === "LRFD"), true) : null, secondReduce: true,
    modal: file.startsWith("rc-") || file.startsWith("frame-") ? modalOf(model, { selfWeight: true, factors: { D: 1, L: 0.25 } }, 6) : null, modalL: 0.25,
    seis: file.startsWith("rc-") || file.startsWith("frame-") ? seismic(model, { ...defaultSeis({ selfWeight: true, factors: { D: 1, L: 0.25 } }), method: "B" }) : null, seisOpts: { ...defaultSeis({ selfWeight: true, factors: { D: 1, L: 0.25 } }), method: "B" },
    // v3.19.0 (SA-36): the influence line section, on the beam (mid-span M of the first span, P and w set) and the big frame
    ...(() => { if (file !== "beam-all" && !file.startsWith("frame-")) return {}; const eng = toEngine(model);
      const r = ilOf(eng, { ...IL_DEFAULT, open: true, kind: "section", member: eng.members[0].id, at: 0.5, comp: "M", P: file === "beam-all" ? 50 : 0, w: file === "beam-all" ? 4.8 : 0 });
      return r && r.il.ok ? { infl: { ...r, il: r.il, P: file === "beam-all" ? 50 : 0, w: file === "beam-all" ? 4.8 : 0 }, engine: eng } : {}; })(),
    label: what === "env" ? "LRFD envelope" : what === "U2" ? "LRFD 2" : "All loads together, unfactored",
  }));
  writeFileSync(join(out, `${file}.html`), `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div class="sa sa-printing"><div class="sa-calc-wrap">${sheet}</div></div></body></html>`);
  console.log(`${file}.html`);
}

// v3.10.0 (SA-22): the 3D calc sheet, printed from a box straight under <body>
for (const [file, key, combo] of [["3d-steel-lrfd", "steel", "LRFD"], ["3d-frame-all", "frame", null], ["3d-grillage-all", EXAMPLES_3D[0].key, null], ["3d-pinned-lrfd", "pinned", "LRFD"], ["3d-rc-seismic", "rc", "LRFD"]] as const) {
  const model = EXAMPLES_3D.find((e) => e.key === key)!.model, cases = cases3(model), combos = combos3(model);
  const c = combo ? combos.find((x) => x.method === combo && Object.keys(x.f).length > 2) ?? combos[0] : null;
  const res = analyse3(c ? factor3(model, c.f) : model) as Sa3Ok;
  // v3.21.0 (SA-32): the RC building prints its RC design and the seismic panel's forces along Z
  const seisUi = file === "3d-rc-seismic" ? { ...seis3Default(true), open: true, dir: "Z" as const } : undefined;
  const sheet = renderToStaticMarkup(createElement(Sa3dCalcSheet, { name: file, date: "20 December 2026", version: "v3.10.0", model, res, label: c ? c.name : "All loads at 1.0", combos, cases, seisUi, dam: file === "3d-steel-lrfd", windUi: file === "3d-rc-seismic" ? { open: true, o: { ...WIND_DEFAULT }, dir: "X" as const } : undefined }));  // v3.22.0: the steel building prints its DAM steel checks
  writeFileSync(join(out, `${file}.html`), `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div class="sa3-print">${sheet}</div></body></html>`);
  console.log(`${file}.html`);
}
