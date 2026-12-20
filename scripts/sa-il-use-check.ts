// v3.19.0 (SA-36): influence line tidy-up checks. npx tsx scripts/sa-il-use-check.ts must print ALL PASS.
// Needs LibreOffice (soffice) on PATH for part 5.
// 1. Your own load on a simply supported beam: RA and mid-span M from P and w on the line equal a direct analysis
//    (RA = P + wL/2, M = PL/4 + wL²/8).
// 2. Two-span continuous beam, pattern live load: w on the positive part only of the mid-span M line equals a direct
//    analysis with w on span 1 only; w on the negative part of the support M line equals −wL²/8 (full load, both spans).
// 3. The panel's settings resolve to an existing support, member and path when ids are gone or wrong.
// 4. Saved settings read back in range; junk gives the defaults.
// 5. The workbook's Influence line sheet: P and w are inputs, and LibreOffice recalculates the largest and smallest
//    effects from them to the same values as the page.
import { execFileSync } from "child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import ExcelJS from "exceljs";
import { analyse, stationAt, type SaModel, type SaOk } from "@/lib/sa";
import { IL_DEFAULT, ilEffect, ilOf, ilResolve, parseILUi, type ILUi } from "@/lib/sa/influence";
import { combosFor, presentCases } from "@/lib/sa/combos";
import { example, toEngine } from "@/lib/sa/ui";
import { buildSaWorkbook } from "@/lib/sa/xlsx";

let fails = 0;
const near = (name: string, got: number, want: number, tol = 1e-6) => {
  const good = Math.abs(got - want) <= tol * Math.max(1, Math.abs(want)); if (!good) fails++;
  console.log(`${good ? "ok  " : "FAIL"} ${name}: ${+got.toPrecision(8)} vs ${+want.toPrecision(8)}`);
};
const yes = (name: string, c: boolean) => { if (!c) fails++; console.log(`${c ? "ok  " : "FAIL"} ${name}`); };
const E = 200000, A = 1e4, I = 1e8, L = 6000, Lm = 6;
const beam = (spans: number): SaModel => {
  const nodes = Array.from({ length: spans + 1 }, (_, i) => ({ id: `n${i}`, x: i * L, y: 0 }));
  return { nodes, members: nodes.slice(1).map((b, i) => ({ id: `m${i}`, a: `n${i}`, b: b.id, E, A, I })), supports: nodes.map((nd, i) => ({ node: nd.id, ux: i === 0, uy: true })), loads: [] };
};
const ui = (p: Partial<ILUi>): ILUi => ({ ...IL_DEFAULT, open: true, ...p });
const line = (m: SaModel, u: ILUi) => { const r = ilOf(m, u); if (!r || !r.il.ok) throw new Error("no line"); return r.il; };
const Mat = (r: SaOk, mem: string, x: number) => { const q = r.members[mem]; return stationAt(q.end, q.loads, x, true).M / 1e6; };
const P = 100, w = 10; // kN, kN/m

// 1. simply supported beam
{
  const m = beam(1);
  const ra = ilEffect(line(m, ui({ kind: "reaction", node: "n0", comp: "Ry", P, w })), P, w);
  near("1 RA largest = P + wL/2", ra.max, P + (w * Lm) / 2, 1e-4);
  near("1 RA smallest = 0 (no position pulls it down)", ra.min, 0);
  const mid = ilEffect(line(m, ui({ kind: "section", member: "m0", at: 0.5, comp: "M" })), P, w);
  const d = analyse({ ...m, memberLoads: [{ member: "m0", kind: "point", axes: "global", Py: -P * 1000, at: L / 2 }, { member: "m0", kind: "dist", axes: "global", wy1: -w }] }) as SaOk;
  near("1 mid-span M largest = PL/4 + wL²/8", mid.max, (P * Lm) / 4 + (w * Lm * Lm) / 8, 1e-4);
  near("1 the same from a direct analysis with P at mid-span and w on the whole span", mid.max, Mat(d, "m0", L / 2), 1e-4);
}
// 2. two-span continuous beam, pattern live load
{
  const m = beam(2);
  const mid = line(m, ui({ kind: "section", member: "m0", at: 0.5, comp: "M", path: ["m0", "m1"] }));
  const span1 = analyse({ ...m, memberLoads: [{ member: "m0", kind: "dist", axes: "global", wy1: -w }] }) as SaOk;
  near("2 span-1 mid M, w on the positive part only = w on span 1 only", ilEffect(mid, 0, w).max, Mat(span1, "m0", L / 2), 2e-4);
  yes("2 span-1 mid M line is positive on span 1 and negative on span 2", mid.members[0].pts.every((p) => p.v >= -1e-12) && mid.members[1].pts.every((p) => p.v <= 1e-12));
  const sup = line(m, ui({ kind: "section", member: "m0", at: 1, comp: "M", path: ["m0", "m1"] }));
  near("2 support M, w on the negative part = −wL²/8", ilEffect(sup, 0, w).min, (-w * Lm * Lm) / 8, 2e-4);
  near("2 support M, nothing makes it positive", ilEffect(sup, 0, w).max, 0, 1e-9);
}
// 3. resolving the settings
{
  const m = beam(2);
  const r1 = ilResolve(m, ui({ kind: "reaction", node: "gone", comp: "XX" }));
  yes("3 a missing node falls back to the first support, a wrong component to Ry", r1.target?.kind === "reaction" && r1.target.node === "n0" && r1.target.comp === "Ry");
  const r2 = ilResolve(m, ui({ kind: "section", member: "gone", at: 0.25 }));
  yes("3 a missing member falls back to the first member, at keeps its share", r2.target?.kind === "section" && r2.target.member === "m0" && Math.abs(r2.target.x - 0.25 * L) < 1e-9);
  const r3 = ilResolve(m, ui({ path: ["m1", "gone"] }));
  yes("3 deleted members drop off the load path", r3.path.join() === "m1");
  yes("3 no path saved means the beams", ilResolve(m, ui({})).path.join() === "m0,m1");
  yes("3 a closed panel gives no line", ilOf(m, { ...IL_DEFAULT }) === null);
  yes("3 an empty load path gives no line", ilOf(m, ui({ path: [] })) === null);
}
// 4. reading saved settings
{
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  yes("4 junk reads as the defaults", same(parseILUi("x"), IL_DEFAULT) && same(parseILUi(null), IL_DEFAULT));
  const p = parseILUi({ open: true, kind: "disp", comp: "M", at: 7, P: -5, w: 1e9, path: ["a", 3, "b"], node: 12 });
  yes("4 a component that doesn't fit the response goes back to its first", p.kind === "disp" && p.comp === "uy");
  yes("4 at, P and w are kept in range", p.at === 1 && p.P === 0 && p.w === 1e6);
  yes("4 only text ids are kept in the path and node", same(p.path, ["a", "b"]) && p.node === "");
}
// 5. workbook
async function book() {
  const model = example("portal-combos");
  const eng = toEngine(model);
  const u = ui({ kind: "section", member: model.members[1].id, at: 0.5, comp: "M", P: 25, w: 3.5 });
  const r = ilOf(eng, u)!; if (!r.il.ok) throw new Error(r.il.reason);
  const e = ilEffect(r.il, u.P, u.w);
  const cases = presentCases(model), combos = combosFor(model);
  const buf = await buildSaWorkbook({
    name: "IL check", date: "20 December 2026", version: "test", model, cases, caseRes: {}, combos, comboRes: {},
    shown: { label: "x", res: analyse(eng) as SaOk, env: null }, cache: false,
    infl: { label: r.label, comp: r.comp, il: r.il, P: u.P, w: u.w },
  }, ExcelJS);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf as ArrayBuffer);
  const ws = wb.getWorksheet("Influence line");
  yes("5 the workbook has an Influence line sheet", !!ws);
  const fB11 = (ws?.getCell("B11").value as { formula?: string })?.formula;
  yes("5 the largest effect is a live formula on the P and w cells", fB11 === "B9*MAX(B4,0)+B10*MAX(B6,0)");
  const dir = mkdtempSync(join(tmpdir(), "sa-il-"));
  writeFileSync(join(dir, "book.xlsx"), Buffer.from(buf));
  execFileSync("soffice", ["--headless", "--calc", "--convert-to", 'csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,true,false,false,false,-1', "--outdir", dir, join(dir, "book.xlsx")], { stdio: "ignore" });
  const f = readdirSync(dir).find((x) => x.includes("Influence"));
  yes("5 LibreOffice opened the sheet", !!f);
  if (!f) return;
  const csv = (l: string) => { const out: string[] = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; };
  const rows = readFileSync(join(dir, f), "utf8").split(/\r?\n/).map(csv);
  const num = (row: number) => parseFloat((rows[row - 1]?.[1] ?? "").replace(/"/g, ""));
  near("5 largest effect recalculated in LibreOffice", num(11), e.max, 1e-3);
  near("5 smallest effect recalculated in LibreOffice", num(12), e.min, 1e-3);
  yes("5 one ordinate row per sampled point", rows.filter((x, i) => i >= 14 && x.length >= 5 && x[0] !== "").length === r.il.members.reduce((s, mm) => s + mm.pts.length, 0));
}
book().then(() => { console.log(fails ? `${fails} FAILED` : "ALL PASS"); process.exit(fails ? 1 : 0); }, (e) => { console.error(e); process.exit(1); });
