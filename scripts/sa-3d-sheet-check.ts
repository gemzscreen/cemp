// v3.21.0 (SA-32): the 3D design and seismic results on the calc sheet and in the workbook.
// npx tsx scripts/sa-3d-sheet-check.ts must print ALL PASS. Needs LibreOffice (soffice) on PATH.
// 1. The RC building's workbook has a Design sheet with one row per RC beam and column, each with the page's bars,
//    ratio and combination, and a Seismic sheet whose storey shears LibreOffice recalculates to the panel's V.
// 2. The steel building's Design sheet lists every steel member with the page's ratio.
// 3. With the seismic panel shut, or nothing designed, those sheets are left out.
// 4. seis3Of gives the panel's numbers (static, and response spectrum when picked), with drift.
// The printed sheet is checked by scripts/sa-print-html.ts + sa-print-check.py (3d-rc-seismic job).
import { execFileSync } from "child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import ExcelJS from "exceljs";
import { analyse3, type Sa3Ok } from "@/lib/sa/frame3d";
import { cases3, combos3, solveCombos3, steelChecks3 } from "@/lib/sa/design3d";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import { rcChecks3 } from "@/lib/sa/rc3d";
import { rsa3, seis3Of, seismic3, withoutSeismic3 } from "@/lib/sa/seismic3d";
import { seis3Default, type Seis3Ui } from "@/lib/sa/panels";
import { buildSa3Workbook } from "@/lib/sa/xlsx3d";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const csv = (l: string) => { const out: string[] = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; };

async function book(key: string, seisUi: Seis3Ui | null, cache = true) {
  const model = EXAMPLES_3D.find((e) => e.key === key)!.model, has = cases3(model), combos = combos3(model), runs = solveCombos3(model, combos);
  const comboRes = Object.fromEntries(runs.flatMap((r) => (r.res.ok ? [[r.combo.id, r.res]] : [])));
  const steel = steelChecks3(model, runs), rc = rcChecks3(model, runs), seis = seisUi ? seis3Of(model, seisUi) : null;
  const buf = await buildSa3Workbook({ name: key, date: "20 December 2026", version: "test", model, cases: has, caseRes: {}, combos, comboRes, shown: { label: "All", res: analyse3(model) as Sa3Ok }, steel, rc, seis, cache }, ExcelJS);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf as ArrayBuffer);
  return { model, steel, rc, seis, wb, buf };
}

async function main() {
  const ui: Seis3Ui = { ...seis3Default(true), open: true, dir: "Z" };
  // 1. RC building
  const a = await book("rc", ui, false);
  const de = a.wb.getWorksheet("Design");
  ok(!!de, "1 the RC building's workbook has a Design sheet");
  const rows: (string | number)[][] = [];
  de?.eachRow((row, i) => { if (i >= 4) rows.push((row.values as (string | number)[]).slice(1)); });
  ok(rows.length === a.rc!.beams.length + a.rc!.cols.length, `1 one Design row per RC member (${rows.length})`);
  const allMatch = [...a.rc!.beams.map((q) => ({ id: q.id, kind: "RC beam", r: q.best.ratio, c: q.best.combo })), ...a.rc!.cols.map((q) => ({ id: q.id, kind: "RC column", r: q.best.ratio, c: q.best.combo }))]
    .every((q) => rows.some((w) => w[0] === q.id && w[1] === q.kind && near(w[4] as number, q.r) && w[7] === q.c));
  ok(allMatch, "1 each row has the page's kind, ratio and combination");
  const c0 = a.rc!.cols[0], cr = rows.find((w) => w[0] === c0.id)!;
  ok(String(cr[3]).startsWith(`${2 * c0.bars.nf + 2 * c0.bars.ns}-${c0.bars.db}, ties ${c0.bars.ds} at ${c0.bars.s}`), `1 column ${c0.id} bars read "${cr[3]}"`);
  const se = a.wb.getWorksheet("Seismic");
  ok(!!se && a.seis!.res.ok, "1 the workbook has a Seismic sheet for the panel's forces along Z");
  const dir = mkdtempSync(join(tmpdir(), "sa-3dsheet-"));
  writeFileSync(join(dir, "book.xlsx"), Buffer.from(a.buf));
  execFileSync("soffice", ["--headless", "--calc", "--convert-to", 'csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,true,false,false,false,-1', "--outdir", dir, join(dir, "book.xlsx")], { stdio: "ignore" });
  const f = readdirSync(dir).find((x) => x.includes("Seismic"));
  ok(!!f, "1 LibreOffice opened the Seismic sheet");
  if (f && a.seis!.res.ok) {
    const lines = readFileSync(join(dir, f), "utf8").split(/\r?\n/).map(csv);
    const lv = a.seis!.res.levels.length, last = parseFloat(lines[3 + lv - 1][3]);
    ok(near(last, a.seis!.res.V, 1e-3), `1 the storey shear at the base, recalculated, is V = ${last} kN`);
    ok(lines.some((w) => w[0].startsWith("Storey drift")), "1 the drift table follows");
  }
  // 2. steel building
  const b = await book("steel", null);
  const ds = b.wb.getWorksheet("Design"), st = b.steel!.filter((q) => q.best);
  let n = 0, good = true;
  ds?.eachRow((row, i) => { if (i < 4) return; n++; const v = (row.values as (string | number)[]).slice(1); const q = st.find((x) => x.id === v[0]); good &&= !!q && v[1] === "Steel" && near(v[4] as number, q.best!.ratio); });
  ok(!!ds && n === st.length && good, `2 the steel building's Design sheet lists its ${st.length} steel members with the page's ratios`);
  ok(!b.wb.getWorksheet("Seismic"), "3 with the seismic panel shut there is no Seismic sheet");
  const g = await book("grillage", null);
  ok(!g.wb.getWorksheet("Design"), "3 a model with nothing to design has no Design sheet");
  // 4. seis3Of
  const m = a.model, clean = withoutSeismic3(m), s1 = seismic3(clean, ui.o, "Z"), r1 = seis3Of(m, ui)!;
  ok(r1.res.ok && s1.ok && near(r1.res.V, s1.V) && !!r1.drift, `4 static along Z: V = ${s1.ok ? s1.V.toFixed(2) : "–"} kN as the panel, with drift`);
  const r2 = seis3Of(m, { ...ui, proc: "rsa", frac: 1 })!, d2 = rsa3(clean, ui.o, "Z", 1);
  ok(r2.res.ok && d2.ok && near(r2.res.V, d2.V) && r2.dyn === r2.res, `4 response spectrum at 100 %: V = ${d2.ok ? d2.V.toFixed(2) : "–"} kN as the panel`);
  ok(seis3Of(m, { ...ui, open: false }) === null, "4 the panel shut gives nothing");
}
main().then(() => { console.log(fails ? `${fails} FAILED` : "ALL PASS"); process.exit(fails ? 1 : 0); }, (e) => { console.error(e); process.exit(1); });
