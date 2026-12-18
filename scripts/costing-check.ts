// v3.5.0: checks the costing engine (private and government / DUPA mode) and the project workbook.
// Run: npx tsx scripts/costing-check.ts && python3 scripts/costing-check.py   (both must print ALL PASS; needs LibreOffice)
// 1. Builds a sample project from three estimators, costs it in both modes and writes /tmp/costing.json
//    (BOM lines, prices, labour, settings, app results) for the independent Python check.
// 2. Builds the .xlsx with formulas only (cached results stripped), has LibreOffice recalculate it, and compares
//    every item amount, VAT and total with the app.
import { execFileSync } from "child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import ExcelJS from "exceljs";
import { CALCS, type Inputs } from "@/lib/calc";
import { groupByItem } from "@/lib/bom";
import { ceilingCheck, computeCost, normalizeCosting, type Costing } from "@/lib/costing";
import { DEFAULT_LABOUR } from "@/lib/costing";
import { buildWorkbook } from "@/lib/quote-xlsx";
import { normalizeIssuer } from "@/lib/issuer";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };

function item(id: string, calcKey: string, label: string, over: Inputs = {}) {
  const c = CALCS[calcKey], inputs: Inputs = {};
  for (const f of c.fields) inputs[f.key] = over[f.key] ?? f.default;
  return { id, calcKey, label, inputs, materials: c.compute(inputs).materials ?? [] };
}
const items = [item("a", "est-footing", "Footings F1"), item("b", "est-chb", "CHB walls"), item("c", "est-plaster", "Plaster")];
// Test prices (arithmetic check only, not a canvass): every material key gets a price.
const prices: Record<string, number> = {};
for (const g of groupByItem(items)) for (const l of g.lines) prices[l.key] ??= Math.round((50 + (l.key.length * 37) % 900) * 100) / 100;

const base = normalizeCosting({
  ocm: 9, profit: 8, vat: 12, tools: 10,
  items: { a: { mode: "trade" }, b: { mode: "crew", crew: 2, rate: 675, days: 3.5, equip: 1500 }, c: { mode: "pct", pct: 35, equip: 250 } },
});
const priv: Costing = { ...base, kind: "private", vat: 12 };
const govt: Costing = { ...base, kind: "govt", vat: 5 };
const rp = computeCost(items, prices, priv, DEFAULT_LABOUR), rg = computeCost(items, prices, govt, DEFAULT_LABOUR);

// Old projects (no kind/tools) normalise to private, 0% tools: same figures as before v3.5.0
const old = normalizeCosting({ ocm: 15, profit: 10, vat: 12 });
ok(old.kind === "private" && old.tools === 0, "pre-v3.5 costing normalises to private, no minor tools");
const ro = computeCost(items, prices, old, DEFAULT_LABOUR);
ok(ro.items.every((i) => i.tools === 0 && i.vatAmt === 0 && i.lump === i.base), "private mode: item amount = lump sum before VAT, no VAT inside items");
ok(Math.abs(ro.vat - Math.round(ro.subtotal * 12) / 100) < 0.006, "private mode: VAT once on the subtotal");
ok(Math.abs(rg.total - rg.items.reduce((s, i) => s + i.lump, 0)) < 0.005, "government mode: VAT-inclusive item amounts add up to the total");
ok(rg.items.every((i) => Math.abs(i.lump - (i.base + i.vatAmt)) < 0.005), "government mode: amount = before-VAT + VAT per item");
const c1 = ceilingCheck({ ocm: 9, profit: 8 }, 4e6), c2 = ceilingCheck({ ocm: 12, profit: 10 }, 20e6), c3 = ceilingCheck({ ocm: 6, profit: 8 }, 2e8);
ok(c1.over.length === 0 && c1.bracket.ocm === 12, "ceiling: 9/8 within the ≤ ₱5M bracket");
ok(c2.over.join() === "ocm,profit" && c2.bracket.profit === 8, "ceiling: 12/10 over the ₱5M–₱50M bracket (9/8)");
ok(c3.over.length === 0 && c3.bracket.ocm === 6, "ceiling: 6/8 within the over ₱150M bracket");

writeFileSync("/tmp/costing.json", JSON.stringify({
  groups: groupByItem(items).map((g) => ({ id: g.id, lines: g.lines.map((l) => ({ key: l.key, show: l.show })) })),
  prices, labourRates: DEFAULT_LABOUR,
  trade: Object.fromEntries(rg.items.map((i) => [i.id, i.trade ? { days: i.trade.days, dayCost: i.trade.dayCost, qty: i.trade.qty } : null])),
  costing: { ocm: base.ocm, profit: base.profit, tools: base.tools, items: base.items },
  app: { private: rp, govt: rg },
}, null, 1));

async function xlsxCheck(c: Costing, r: ReturnType<typeof computeCost>, tag: string) {
  const buf = await buildWorkbook({
    project: { id: "abcd1234", name: "Check", client: "Client", location: null }, items, prices, costing: c, issuer: normalizeIssuer({}), signer: "Engr. Test",
    labour: DEFAULT_LABOUR, cur: "PHP", quote: { no: "Q-1", dateLong: "18 December 2026", validUntilLong: null }, calcTitle: (k) => CALCS[k]?.title ?? k,
  });
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf as unknown as ArrayBuffer);
  wb.eachSheet((ws) => ws.eachRow((row) => row.eachCell((cell) => { const v = cell.value as { formula?: string } | null; if (v && typeof v === "object" && "formula" in v && v.formula) cell.value = { formula: v.formula } as ExcelJS.CellFormulaValue; })));
  const dir = mkdtempSync(join(tmpdir(), "cost-xlsx-"));
  writeFileSync(join(dir, "book.xlsx"), Buffer.from(await wb.xlsx.writeBuffer() as ArrayBuffer));
  execFileSync("soffice", ["--headless", "--calc", "--convert-to", 'csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,true,false,false,false,-1', "--outdir", dir, join(dir, "book.xlsx")], { stdio: "ignore" });
  const sheets = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".csv")).map((f) => [f.replace(/^book-|\.csv$/g, ""), readFileSync(join(dir, f), "utf8").split("\n").map((l) => l.match(/("[^"]*"|[^,]*)(,|$)/g)!.map((x) => x.replace(/,$/, "").replace(/^"|"$/g, "")))]));
  const want = tag === "govt" ? ["Quotation", "Cost build-up", "BOM", "DUPA"] : ["Quotation", "Cost build-up", "BOM"];
  ok(want.every((s) => sheets[s]), `${tag}: LibreOffice opened ${Object.keys(sheets).join(", ")}`);
  const num = (s: string) => Number(String(s ?? "").replace(/[₱,\s]/g, ""));
  const allText = Object.values(sheets).flat(2).join(" ");
  ok(!/#(REF|VALUE|NAME|DIV\/0|N\/A)|Err:/.test(allText), `${tag}: no formula errors after recalculation`);
  const cbRows = sheets["Cost build-up"];
  for (const it of r.items) {
    const row = cbRows.find((x) => x[0] === String(it.no) && x[1] === it.label)!;
    ok(!!row && Math.abs(num(row[14]) - it.lump) < 0.006 && Math.abs(num(row[13]) - it.vatAmt) < 0.006, `${tag}: item ${it.no} amount ${num(row?.[14]).toFixed(2)} = app ${it.lump.toFixed(2)}`);
  }
  const q = sheets.Quotation, tot = q.find((x) => x[0].startsWith("TOTAL CONTRACT PRICE"))!;
  ok(Math.abs(num(tot[4]) - r.total) < 0.006, `${tag}: quotation total ${num(tot[4]).toFixed(2)} = app ${r.total.toFixed(2)}`);
  if (tag === "govt") {
    const du = sheets.DUPA, js = du.filter((x) => x[0] === "J"), is = du.filter((x) => x[0] === "I");
    ok(is.length === r.items.length && is.every((x, k) => Math.abs(num(x[2]) - r.items[k].lump) < 0.006), "govt: DUPA I lines = item amounts");
    ok(js.every((x, k) => { const it = r.items[k], q = it.trade && it.trade.qty > 0 ? it.trade.qty : 1; return Math.abs(num(x[2]) - it.lump / q) < 0.006; }), "govt: DUPA J unit costs = I ÷ quantity");
    const vatRow = q.find((x) => x[0].startsWith("of which VAT"))!;
    ok(Math.abs(num(vatRow[4]) - r.vat) < 0.006, `govt: quotation VAT ${num(vatRow[4]).toFixed(2)} = app ${r.vat.toFixed(2)}`);
  }
}
(async () => {
  await xlsxCheck(priv, rp, "private");
  await xlsxCheck(govt, rg, "govt");
  console.log(fails ? `${fails} FAIL` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})();
