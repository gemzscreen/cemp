// v3.10.0 (SA-22): checks the 3D force diagrams (lib/sa/diagram3d.ts) and the 3D workbook (lib/sa/xlsx3d.ts).
// Needs LibreOffice (soffice) on PATH. Run: npx tsx scripts/sa-3d-results-check.ts  (must print ALL PASS)
import { execFileSync } from "child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import ExcelJS from "exceljs";
import { analyse3, type Sa3Ok } from "@/lib/sa";
import type { Sa3Model } from "@/lib/sa/frame3d";
import { LOAD_CASES } from "@/lib/sa/combos";
import { cases3, combos3, factor3, solveCombos3 } from "@/lib/sa/design3d";
import { diagram3, maxAbs3, scale3, shown3, stations3, tiny3 } from "@/lib/sa/diagram3d";
import { sec3Props } from "@/lib/sa/edit3d";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import { buildSa3Workbook, COMPS3 } from "@/lib/sa/xlsx3d";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const solve = (m: Sa3Model) => { const r = analyse3(m); if (!r.ok) throw new Error(r.reason); return r as Sa3Ok; };
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(1e-9, Math.abs(b));
const s = sec3Props("W10x33")!, L = 6000, w = 10; // 10 kN/m = 10 N/mm
const beam = (ml: NonNullable<Sa3Model["memberLoads"]>[number]): Sa3Model => ({
  nodes: [{ id: "A", x: 0, y: 0, z: 0 }, { id: "B", x: L, y: 0, z: 0 }], members: [{ id: "M", a: "A", b: "B", ...s }],
  supports: [{ node: "A", ux: true, uy: true, uz: true, rx: true }, { node: "B", uy: true, uz: true }], loads: [], memberLoads: [ml],
});

async function main() {
  // simply supported beam, gravity UDL: Mz = wL²/8 sagging at midspan, drawn below the beam (tension side)
  const g = beam({ member: "M", axes: "global", wy: -w }), rg = solve(g), dg = diagram3(g, rg, "M", "Mz", 1e-6)!;
  ok(rel(dg.peak.v, (w * L * L) / 8) < 1e-9 && rel(dg.base[dg.peak.i][0], L / 2) < 1e-9, `gravity UDL: Mz = wL²/8 = ${shown3("Mz", dg.peak.v).toFixed(2)} kN·m at midspan, sagging positive`);
  ok(dg.tip[dg.peak.i][1] < -1e-9 && Math.abs(dg.tip[dg.peak.i][2]) < 1e-9, "gravity UDL: moment drawn below the beam (tension side)");
  const vg = diagram3(g, rg, "M", "Vy", 1e-6)!;
  ok(rel(Math.abs(vg.vals[0]), (w * L) / 2) < 1e-9 && rel(Math.abs(vg.vals[vg.vals.length - 1]), (w * L) / 2) < 1e-9 && Math.abs(vg.vals[dg.peak.i]) < 1e-6, "gravity UDL: shear wL/2 at the ends, zero at midspan");
  // sideways UDL along +Z: My = wL²/8, drawn on the +Z face (tension side)
  const h = beam({ member: "M", axes: "global", wz: w }), rh = solve(h), dh = diagram3(h, rh, "M", "My", 1e-6)!;
  ok(rel(Math.abs(dh.peak.v), (w * L * L) / 8) < 1e-9 && dh.tip[dh.peak.i][2] > 1e-9 && Math.abs(dh.tip[dh.peak.i][1]) < 1e-9, "sideways UDL: My = wL²/8, drawn on the +Z face (tension side)");
  // cantilever column pushed along +X then +Z at the top: base moment PL, drawn on the back face (tension side)
  const col = (Fx: number, Fz: number): Sa3Model => ({ nodes: [{ id: "A", x: 0, y: 0, z: 0 }, { id: "B", x: 0, y: 3500, z: 0 }], members: [{ id: "C", a: "A", b: "B", ...s }],
    supports: [{ node: "A", ux: true, uy: true, uz: true, rx: true, ry: true, rz: true }], loads: [{ node: "B", Fx, Fz }], memberLoads: [] });
  const cx = col(10000, 0), dx = diagram3(cx, solve(cx), "C", "Mz", 1e-6)!, cz = col(0, 10000), dz = diagram3(cz, solve(cz), "C", "My", 1e-6)!;
  ok(rel(Math.abs(dx.vals[0]), 10000 * 3500) < 1e-9 && dx.tip[0][0] < 0 && Math.abs(dx.vals[dx.vals.length - 1]) < 1e-3, "column pushed +X: base moment PL drawn on the −X face, zero at the top");
  ok(rel(Math.abs(dz.vals[0]), 10000 * 3500) < 1e-9 && dz.tip[0][2] < 0, "column pushed +Z: base moment PL drawn on the −Z face");
  // stations and scaling
  const st = stations3(rg.members.M);
  ok(st.length === 21 && st.some((q) => Math.abs(q.x - L / 2) < 1e-6) && st.every((q, i) => i === 0 || q.x >= st[i - 1].x), "21 stations with the zero-shear point (here on a station, so not repeated), in order along the member");
  for (const ex of EXAMPLES_3D) {
    const r = solve(ex.model);
    let worst = 0, onLine = true;
    for (const b of ex.model.members) {
      const d = diagram3(ex.model, r, b.id, "Mz", 1)!, mx = r.members[b.id].max.Mz;
      worst = Math.max(worst, Math.abs(Math.abs(d.peak.v) - Math.max(Math.abs(mx[0]), Math.abs(mx[1]))) / Math.max(1, maxAbs3(r, "Mz")));
      const A = ex.model.nodes.find((n) => n.id === b.a)!, B = ex.model.nodes.find((n) => n.id === b.b)!, end = d.base[d.base.length - 1];
      onLine &&= Math.hypot(d.base[0][0] - A.x, d.base[0][1] - A.y, d.base[0][2] - A.z) < 1e-6 && Math.hypot(end[0] - B.x, end[1] - B.y, end[2] - B.z) < 1e-6;
    }
    ok(worst < 1e-9 && onLine, `${ex.key}: diagram peaks match the member maxima and diagrams start and end on the member`);
    const R = 10000, sc = scale3(r, "Mz", R);
    if (maxAbs3(r, "Mz") <= tiny3("Mz")) { ok(sc === 0, `${ex.key}: bending is only round-off (${maxAbs3(r, "Mz").toExponential(1)} N·mm), so no Mz diagram is drawn`); continue; }
    const big = Math.max(...ex.model.members.map((b) => { const d = diagram3(ex.model, r, b.id, "Mz", sc)!; return Math.max(...d.tip.map((p, i) => Math.hypot(p[0] - d.base[i][0], p[1] - d.base[i][1], p[2] - d.base[i][2]))); }));
    ok(rel(big, 0.15 * R) < 1e-9, `${ex.key}: the largest diagram stands out 15 % of the model size`);
  }

  // workbook: recalculated by LibreOffice, member lengths and every combination's reactions by formula
  const model = EXAMPLES_3D.find((e) => e.key === "steel")!.model, cases = cases3(model), combos = combos3(model);
  const caseRes = Object.fromEntries([...cases].map((k) => [k, solve(factor3(model, { [k]: 1 }))]));
  const comboRes = Object.fromEntries(solveCombos3(model, combos).map((r) => [r.combo.id, r.res as Sa3Ok]));
  const buf = await buildSa3Workbook({ name: "Steel check", date: "20 December 2026", version: "test", model, cases, caseRes, combos, comboRes, shown: { label: "All loads", res: solve(model) }, cache: false }, ExcelJS);
  const dir = mkdtempSync(join(tmpdir(), "sa3-xlsx-"));
  writeFileSync(join(dir, "book.xlsx"), Buffer.from(buf));
  execFileSync("soffice", ["--headless", "--calc", "--convert-to", 'csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,true,false,false,false,-1', "--outdir", dir, join(dir, "book.xlsx")], { stdio: "ignore" });
  const sheets = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".csv")).map((f) => [f.replace(/^book-|\.csv$/g, ""), readFileSync(join(dir, f), "utf8").split("\n").map((l) => l.split(",").map((c) => c.replace(/^"|"$/g, "")))]));
  ok(["Summary", "Nodes", "Members", "Loads", "Case reactions", "Combinations", "Results", "Diagrams"].every((k) => sheets[k]), `LibreOffice opened the workbook: ${Object.keys(sheets).length} sheets`);
  const num = (x: string) => Number(String(x).replace(/,/g, ""));
  let worstL = 0, nL = 0;
  for (const r of sheets.Members) {
    const b = model.members.find((x) => x.id === r[0]); if (!b) continue;
    const A = model.nodes.find((n) => n.id === b.a)!, B = model.nodes.find((n) => n.id === b.b)!;
    worstL = Math.max(worstL, Math.abs(num(r[12]) - Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) / 1000)); nL++;
  }
  ok(nL === model.members.length && worstL < 1e-6, `member L by formula for ${nL} members (worst ${worstL.toExponential(1)} m)`);
  const co = sheets.Combinations, hdr = co.findIndex((r) => r[0] === "Node" && r[1] === "Reaction");
  let worstR = 0, nR = 0;
  for (const r of co.slice(hdr + 1)) {
    const c = COMPS3.find(([k]) => k === r[1]); if (!c || !r[0]) continue;
    combos.forEach((cb, j) => {
      const direct = comboRes[cb.id].reactions[r[0]]?.[c[0]] ?? 0, v = c[1] === "kN" ? direct / 1000 : direct / 1e6;
      worstR = Math.max(worstR, Math.abs(num(r[3 + LOAD_CASES.length + j]) - v)); nR++;
    });
  }
  ok(nR === model.supports.length * 6 * combos.length && worstR < 1e-3, `${nR} combination reactions by SUMPRODUCT match each combination solved directly (worst ${worstR.toExponential(1)})`);
  const rows = sheets.Diagrams.filter((r) => model.members.some((b) => b.id === r[0])).length;
  ok(rows === Object.values(solve(model).members).reduce((t, m) => t + stations3(m).length, 0), `Diagrams sheet lists every station (${rows} rows)`);

  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
}
main();
