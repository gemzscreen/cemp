// v2.20.0: checks the Structural Analysis workbook (SA-07). Needs LibreOffice (soffice) on PATH.
// Run: npx tsx scripts/sa-xlsx-check.ts  (must print ALL PASS)
// Builds the portal-combos workbook with formulas only (no cached results), has LibreOffice recalculate it and
// export every sheet as CSV, and compares with the app: member lengths, self-weight, load resultants, and every
// combination's reactions (SUMPRODUCT of factors × case reactions) against the combination solved directly.
import { execFileSync } from "child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import ExcelJS from "exceljs";
import { analyse, type SaOk } from "@/lib/sa";
import { LOAD_CASES, combosFor, crackedFor, presentCases, solveCombos } from "@/lib/sa/combos";
import { example, toEngine } from "@/lib/sa/ui";
import { buildSaWorkbook } from "@/lib/sa/xlsx";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };

async function main() {
  const model = example("portal-combos");
  const cases = presentCases(model), combos = combosFor(model);
  const caseRes = Object.fromEntries([...cases].map((k) => [k, analyse(toEngine(model, { [k]: 1 })) as SaOk]));
  const comboRes = Object.fromEntries(combos.map((c) => [c.id, analyse(toEngine(model, c.f)) as SaOk]));
  const buf = await buildSaWorkbook({
    name: "Portal check", date: "13 December 2026", version: "test", model, cases, caseRes, combos, comboRes,
    shown: { label: "All loads together", res: analyse(toEngine(model)) as SaOk, env: null }, cache: false,
  }, ExcelJS);
  const dir = mkdtempSync(join(tmpdir(), "sa-xlsx-"));
  writeFileSync(join(dir, "book.xlsx"), Buffer.from(buf));
  execFileSync("soffice", ["--headless", "--calc", "--convert-to", 'csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,true,false,false,false,-1', "--outdir", dir, join(dir, "book.xlsx")], { stdio: "ignore" });
  const sheets = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".csv")).map((f) => [f.replace(/^book-|\.csv$/g, ""), readFileSync(join(dir, f), "utf8").split("\n").map((l) => l.split(",").map((c) => c.replace(/^"|"$/g, "")))]));
  ok(["Summary", "Nodes", "Members", "Supports", "Loads", "Case reactions", "Combinations", "Results", "Diagrams"].every((s) => sheets[s]), `LibreOffice opened the workbook: ${Object.keys(sheets).length} sheets`);
  const num = (s: string) => Number(String(s).replace(/,/g, ""));

  // Members: L, self-weight, weight
  const mem = sheets.Members.filter((r) => model.members.some((b) => b.id === r[0]));
  let worstL = 0;
  for (const r of mem) {
    const b = model.members.find((x) => x.id === r[0])!, A = model.nodes.find((n) => n.id === b.a)!, B = model.nodes.find((n) => n.id === b.b)!;
    const L = Math.hypot(B.x - A.x, B.y - A.y), sw = (b.g ?? 77) * b.A / 1e6;
    worstL = Math.max(worstL, Math.abs(num(r[10]) - L), Math.abs(num(r[11]) - sw), Math.abs(num(r[12]) - sw * L));
  }
  ok(mem.length === 3 && worstL < 1e-6, `member L, γA and weight recalculated: ${mem.map((r) => `${r[0]} ${r[10]} m`).join(", ")} (worst ${worstL.toExponential(1)})`);

  // Loads: resultant of the distributed loads
  const ld = sheets.Loads.filter((r) => r[2]?.startsWith("Distributed"));
  ok(ld.length === 3 && ld.every((r) => Math.abs(num(r[8]) - (num(r[4]) + num(r[5])) / 2 * (num(r[7]) - num(r[6]))) < 1e-9 && Math.abs(num(r[7]) - 6) < 1e-9), `load resultants and "to end" = member length: ${ld.map((r) => r[8]).join(", ")} kN`);

  // Combination reactions vs direct solve
  const co = sheets.Combinations, hr = co.findIndex((r) => r[0] === "Node");
  ok(hr > 0, "combination reaction block found");
  let worst = 0, n = 0;
  for (const r of co.slice(hr + 1).filter((x) => x[0] && x[1])) {
    combos.forEach((c, j) => {
      const R = comboRes[c.id].reactions[r[0]], v = num(r[3 + LOAD_CASES.length + j]);
      const want = r[1] === "Mz" ? R.Mz / 1e6 : (r[1] === "Rx" ? R.Rx : R.Ry) / 1000;
      worst = Math.max(worst, Math.abs(v - want)); n++;
    });
  }
  ok(n === 6 * combos.length && worst < 1e-6, `${n} combination reactions from SUMPRODUCT match the direct factored solves (worst ${worst.toExponential(1)} kN or kN·m)`);
  // Edit a factor in the recalculated file? Covered by formulas; check one factor row is numeric and blue cells present
  const f2 = co.find((r) => r[0] === "LRFD 2")!;
  ok(num(f2[3]) === 1.2 && num(f2[4]) === 1.6, `LRFD 2 factors D ${f2[3]}, L ${f2[4]}`);

  // v3.5.1: RC frame with E loads. Combinations with E are solved with cracked RC (NSCP 208.6.2); their workbook
  // reactions must sum the cracked case reactions and match the page and design checks (solveCombos), not the uncracked solve.
  {
    const m2 = example("rc-two-storey");
    m2.loads.push({ key: "E1", node: "B", Fx: 20, Fy: 0, Mz: 0, lc: "E" }, { key: "E2", node: "E", Fx: 30, Fy: 0, Mz: 0, lc: "E" });
    const cases2 = presentCases(m2), combos2 = combosFor(m2), crk = crackedFor(m2)!;
    ok(!!crk && combos2.some((c) => c.f.E), "RC + E model: cracked model built and E combinations present");
    const caseRes2 = Object.fromEntries([...cases2].map((k) => [k, analyse(toEngine(m2, { [k]: 1 })) as SaOk]));
    const caseResCracked = Object.fromEntries([...cases2].map((k) => [k, analyse(toEngine(crk, { [k]: 1 })) as SaOk]));
    const comboRes2 = Object.fromEntries(solveCombos(m2, combos2).map((r) => [r.combo.id, r.res as SaOk]));
    const buf2 = await buildSaWorkbook({
      name: "RC E check", date: "19 December 2026", version: "test", model: m2, cases: cases2, caseRes: caseRes2, caseResCracked, combos: combos2, comboRes: comboRes2,
      shown: { label: "All loads together", res: analyse(toEngine(m2)) as SaOk, env: null }, cache: false,
    }, ExcelJS);
    const dir2 = mkdtempSync(join(tmpdir(), "sa-xlsx-"));
    writeFileSync(join(dir2, "book.xlsx"), Buffer.from(buf2));
    execFileSync("soffice", ["--headless", "--calc", "--convert-to", 'csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,true,false,false,false,-1', "--outdir", dir2, join(dir2, "book.xlsx")], { stdio: "ignore" });
    const co2 = readFileSync(join(dir2, "book-Combinations.csv"), "utf8").split("\n").map((l) => l.split(",").map((c) => c.replace(/^"|"$/g, "")));
    const h2 = co2.findIndex((r) => r[0] === "Node");
    let worst2 = 0, n2 = 0, nE = 0, gapE = 0;
    for (const r of co2.slice(h2 + 1).filter((x) => x[0] && x[1])) {
      combos2.forEach((c, j) => {
        const R = comboRes2[c.id].reactions[r[0]], v = num(r[3 + LOAD_CASES.length + j]);
        const want = r[1] === "Mz" ? R.Mz / 1e6 : (r[1] === "Rx" ? R.Rx : R.Ry) / 1000;
        worst2 = Math.max(worst2, Math.abs(v - want)); n2++;
        if (c.f.E) {
          nE++;
          const U = (analyse(toEngine(m2, c.f)) as SaOk).reactions[r[0]], unc = r[1] === "Mz" ? U.Mz / 1e6 : (r[1] === "Rx" ? U.Rx : U.Ry) / 1000;
          gapE = Math.max(gapE, Math.abs(unc - want));
        }
      });
    }
    ok(n2 === 6 * combos2.length && nE > 0 && worst2 < 1e-6, `RC + E: ${n2} combination reactions (${nE} with E) from SUMPRODUCT match solveCombos with cracked RC (worst ${worst2.toExponential(1)})`);
    ok(gapE > 1, `RC + E: cracked and uncracked E combinations differ (largest gap ${gapE.toFixed(2)} kN or kN·m), so the check would catch the old behaviour`);
  }
  console.log(fails ? `${fails} FAILED` : "ALL PASS");
  process.exit(fails ? 1 : 0);
}
main();
