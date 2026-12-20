// v2.20.0 (SA-07): Structural Analysis workbook (exceljs), built in the browser.
// Input sheets carry the model as entered; member lengths, self-weight and load resultants are live formulas.
// Load-case reactions are values from the solver, and every combination's reactions are live SUMPRODUCT formulas
// (factor row × case row), so the workbook shows how each combination is built and recalculates if a factor changes.
// Results and diagram stations of the view being shown are values. Every formula also carries its computed result
// (viewers that don't recalculate still show figures) unless `cache: false` (used by the check script).
import type ExcelJSNS from "exceljs";
import type { SaOk } from "@/lib/sa";
import { LOAD_CASES, comboText, type Combo, type Env, type LoadCase } from "./combos";
import { DIR_LABEL, SUPPORT_LABEL, type UModel } from "./ui";
import { IL_AREA, IL_UNIT, ilEffect, type IL } from "./influence";

export type SaBookInput = {
  name: string; date: string; version: string;
  model: UModel; cases: Set<LoadCase>;
  caseRes: Partial<Record<LoadCase, SaOk>>;   // one unfactored solve per load case present
  caseResCracked?: Partial<Record<LoadCase, SaOk>>; // v3.5.1: the same with cracked RC (NSCP 208.6.2), used by combinations with E
  combos: Combo[]; comboRes: Record<string, SaOk>;
  shown: { label: string; res: SaOk | null; env: Env | null };
  infl?: { label: string; comp: string; il: Extract<IL, { ok: true }>; P: number; w: number }; // v3.19.0 (SA-36)
  cache?: boolean;
};

const NAVY = "FF1E2A3A", BLUE = "FF1F5FBF";
const thin = { style: "thin" as const, color: { argb: "FFD0D7E0" } };
const box = { top: thin, left: thin, bottom: thin, right: thin };
const N2 = "#,##0.00", N3 = "#,##0.000", N4 = "0.0000";

export async function buildSaWorkbook(d: SaBookInput, ExcelJS: typeof ExcelJSNS): Promise<ArrayBuffer> {
  const cache = d.cache !== false;
  const F = (formula: string, result: number) => (cache ? { formula, result } : { formula });
  const wb = new ExcelJS.Workbook();
  wb.creator = "CEMP"; wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;
  const page = (landscape = false) => ({ pageSetup: { paperSize: 9, orientation: landscape ? "landscape" as const : "portrait" as const, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.6, right: 0.6, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 } } });
  const head = (ws: ExcelJSNS.Worksheet, r: number, vals: (string | null)[]) => {
    const row = ws.getRow(r); row.values = vals;
    row.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } }; c.alignment = { vertical: "middle", wrapText: true }; });
  };
  const title = (ws: ExcelJSNS.Worksheet, t: string, sub?: string) => {
    ws.getCell("A1").value = t; ws.getCell("A1").font = { bold: true, size: 13 };
    if (sub) { ws.getCell("A2").value = sub; ws.getCell("A2").font = { size: 9, color: { argb: "FF6B7785" } }; }
  };
  const fmt = (ws: ExcelJSNS.Worksheet, r: number, cols: number[], numFmt: string) => cols.forEach((c) => (ws.getRow(r).getCell(c).numFmt = numFmt));
  const kN = (n: number) => n / 1000, kNm = (n: number) => n / 1e6;
  const m = d.model;
  const has = (k: LoadCase) => d.cases.has(k);
  const cases = LOAD_CASES.filter(has);
  const len = (id: string) => {
    const b = m.members.find((x) => x.id === id), A = b && m.nodes.find((n) => n.id === b.a), B = b && m.nodes.find((n) => n.id === b.b);
    return A && B ? Math.hypot(B.x - A.x, B.y - A.y) : 0;
  };

  // ---------- Summary ----------
  const su = wb.addWorksheet("Summary", page());
  su.columns = [{ width: 26 }, { width: 70 }];
  title(su, `${d.name}: structural analysis`, `CEMP ${d.version} · ${d.date}`);
  const info: [string, string][] = [
    ["Method", "2D frame, direct stiffness method; linear elastic, first order, small deflections, shear deformation ignored"],
    ["Units", "m, kN, kN/m, kN·m; E in MPa, A in mm², I in ×10⁶ mm⁴; movements in mm"],
    ["Signs", "x right, y up, moments counterclockwise; member forces: N tension positive, M sagging positive"],
    ["Model", `${m.nodes.length} nodes, ${m.members.length} members, ${m.supports.length} supports, ${m.loads.length + m.mloads.length} loads${m.selfWeight ? ", self-weight included as D" : ""}`],
    ["Load cases", cases.length ? cases.join(", ") : "none"],
    ["Combinations", d.combos.length ? `${d.combos.length}, NSCP 2015 Sec. 203.3.1 (LRFD) and 203.4.1 (ASD), F, H, T, R = 0` : "none"],
    ["Results sheet shows", d.shown.label],
    ["Sheets", "Nodes, Members, Supports, Loads (inputs; L, self-weight and resultants are formulas) · Case reactions · Combinations (reactions by formula) · Results · Diagrams or Envelope"],
    ["Note", "Check results by hand or another program before relying on them for design."],
  ];
  info.forEach(([a, b], i) => { const r = su.getRow(4 + i); r.values = [a, b]; r.getCell(1).font = { bold: true }; r.getCell(2).alignment = { wrapText: true, vertical: "top" }; });

  // ---------- Nodes ----------
  const no = wb.addWorksheet("Nodes", { ...page(), views: [{ state: "frozen", ySplit: 3 }] });
  no.columns = [{ width: 10 }, { width: 12 }, { width: 12 }];
  title(no, "Nodes");
  head(no, 3, ["Node", "x (m)", "y (m)"]);
  m.nodes.forEach((n, i) => { no.getRow(4 + i).values = [n.id, n.x, n.y]; fmt(no, 4 + i, [2, 3], N3); });
  const nLast = 3 + m.nodes.length;
  const nx = (cell: string) => `INDEX(Nodes!$B$4:$B$${nLast},MATCH(${cell},Nodes!$A$4:$A$${nLast},0))`;
  const ny = (cell: string) => `INDEX(Nodes!$C$4:$C$${nLast},MATCH(${cell},Nodes!$A$4:$A$${nLast},0))`;

  // ---------- Members ----------
  const me = wb.addWorksheet("Members", { ...page(true), views: [{ state: "frozen", ySplit: 3 }] });
  me.columns = [{ width: 9 }, { width: 7 }, { width: 7 }, { width: 18 }, { width: 11 }, { width: 11 }, { width: 11 }, { width: 9 }, { width: 8 }, { width: 8 }, { width: 10 }, { width: 12 }, { width: 11 }];
  title(me, "Members", "L, self-weight per metre (γ·A) and member weight are formulas.");
  head(me, 3, ["Member", "From", "To", "Section", "E (MPa)", "A (mm²)", "I (×10⁶ mm⁴)", "γ (kN/m³)", "Pin start", "Pin end", "L (m)", "Self-weight (kN/m)", "Weight (kN)"]);
  m.members.forEach((b, i) => {
    const r = 4 + i, row = me.getRow(r), L = len(b.id), g = b.g ?? 77, sw = (g * b.A) / 1e6;
    row.values = [b.id, b.a, b.b, b.sec ?? "Custom", b.E, b.A, b.I, g, b.ra ? "yes" : "", b.rb ? "yes" : ""];
    row.getCell(11).value = F(`SQRT((${nx(`C${r}`)}-${nx(`B${r}`)})^2+(${ny(`C${r}`)}-${ny(`B${r}`)})^2)`, L);
    row.getCell(12).value = F(`H${r}*F${r}/1000000`, sw);
    row.getCell(13).value = F(`L${r}*K${r}`, sw * L);
    fmt(me, r, [5, 6], "#,##0"); fmt(me, r, [7], N4); fmt(me, r, [8], "0.0"); fmt(me, r, [11], N3); fmt(me, r, [12, 13], N3);
  });
  const mLast = 3 + m.members.length;
  const tw = me.getRow(mLast + 1);
  tw.getCell(12).value = "Total"; tw.getCell(12).font = { bold: true };
  tw.getCell(13).value = F(`SUM(M4:M${mLast})`, m.members.reduce((s, b) => s + ((b.g ?? 77) * b.A / 1e6) * len(b.id), 0)); tw.getCell(13).numFmt = N3; tw.getCell(13).font = { bold: true };
  const memL = (cell: string) => `INDEX(Members!$K$4:$K$${mLast},MATCH(${cell},Members!$A$4:$A$${mLast},0))`;

  // ---------- Supports ----------
  const sp = wb.addWorksheet("Supports", page());
  sp.columns = [{ width: 10 }, { width: 22 }];
  title(sp, "Supports");
  head(sp, 3, ["Node", "Support"]);
  m.supports.forEach((s, i) => (sp.getRow(4 + i).values = [s.node, SUPPORT_LABEL[s.kind]]));

  // ---------- Loads ----------
  const lo = wb.addWorksheet("Loads", { ...page(true) });
  lo.columns = [{ width: 7 }, { width: 10 }, { width: 13 }, { width: 24 }, { width: 11 }, { width: 11 }, { width: 10 }, { width: 10 }, { width: 14 }];
  title(lo, "Loads (service level, by load case)", "Signs follow the axes: x right, y up, moments counterclockwise. Distributed loads per metre of member length; the resultant is a formula.");
  head(lo, 3, ["Case", "Node", "Fx (kN)", "Fy (kN)", "Mz (kN·m)"]);
  let r = 4;
  for (const l of m.loads) { lo.getRow(r).values = [l.lc ?? "D", l.node, l.Fx, l.Fy, l.Mz]; fmt(lo, r, [3, 4, 5], N2); r++; }
  if (!m.loads.length) lo.getRow(r++).values = ["", "none"];
  r += 1;
  head(lo, r, ["Case", "Member", "Type", "Direction", "w1 or P", "w2 (kN/m)", "From (m)", "To (m)", "Resultant (kN)"]);
  r++;
  for (const l of m.mloads) {
    const row = lo.getRow(r);
    if (l.kind === "point") {
      row.values = [l.lc ?? "D", l.member, "Point (kN)", DIR_LABEL[l.dir], l.P, null, l.at, null];
      row.getCell(9).value = F(`E${r}`, l.P);
    } else {
      const to = l.to ?? len(l.member);
      row.values = [l.lc ?? "D", l.member, "Distributed (kN/m)", DIR_LABEL[l.dir], l.w1, l.w2, l.from];
      row.getCell(8).value = l.to == null ? F(memL(`B${r}`), to) : l.to;
      row.getCell(9).value = F(`(E${r}+F${r})/2*(H${r}-G${r})`, ((l.w1 + l.w2) / 2) * (to - l.from));
    }
    fmt(lo, r, [5, 6, 9], N2); fmt(lo, r, [7, 8], N3); r++;
  }
  if (!m.mloads.length) lo.getRow(r++).values = ["", "none"];

  // ---------- Case reactions (solver values) ----------
  const sup = m.supports.map((s) => s.node);
  const comps: { node: string; k: "Rx" | "Ry" | "Mz"; unit: string; conv: (n: number) => number }[] = sup.flatMap((node) => [
    { node, k: "Rx" as const, unit: "kN", conv: kN }, { node, k: "Ry" as const, unit: "kN", conv: kN }, { node, k: "Mz" as const, unit: "kN·m", conv: kNm }]);
  const cr = wb.addWorksheet("Case reactions", page());
  cr.columns = [{ width: 8 }, { width: 8 }, { width: 8 }, ...LOAD_CASES.map(() => ({ width: 12 }))];
  title(cr, "Reactions per load case (unfactored, from the solver)", "Columns follow the factor columns on Combinations, so each combination is a SUMPRODUCT of a factor row and a reaction row.");
  head(cr, 3, ["Node", "Reaction", "Unit", ...LOAD_CASES]);
  const caseVal = (k: LoadCase, c: (typeof comps)[number]) => { const res = d.caseRes[k]; return res ? c.conv(res.reactions[c.node]?.[c.k] ?? 0) : 0; };
  comps.forEach((c, i) => { cr.getRow(4 + i).values = [c.node, c.k, c.unit, ...LOAD_CASES.map((k) => caseVal(k, c))]; fmt(cr, 4 + i, [4, 5, 6, 7, 8], N3); });
  // v3.5.1: combinations with E are solved with cracked RC members (NSCP 208.6.2), so they sum a second block of case
  // reactions from the cracked model; without RC members or E there is no second block.
  const crk = d.caseResCracked, crk0 = 4 + comps.length + 2;
  if (crk) {
    cr.getCell(`A${crk0 - 1}`).value = "Reactions per load case with RC members cracked (NSCP 208.6.2), used by the combinations with E";
    cr.getCell(`A${crk0 - 1}`).font = { bold: true };
    head(cr, crk0, ["Node", "Reaction", "Unit", ...LOAD_CASES]);
    const crkVal = (k: LoadCase, c: (typeof comps)[number]) => { const res = crk[k]; return res ? c.conv(res.reactions[c.node]?.[c.k] ?? 0) : 0; };
    comps.forEach((c, i) => { cr.getRow(crk0 + 1 + i).values = [c.node, c.k, c.unit, ...LOAD_CASES.map((k) => crkVal(k, c))]; fmt(cr, crk0 + 1 + i, [4, 5, 6, 7, 8], N3); });
  }

  // ---------- Combinations (factors + reactions by formula) ----------
  const co = wb.addWorksheet("Combinations", { ...page(true), views: [{ state: "frozen", xSplit: 3 }] });
  co.columns = [{ width: 11 }, { width: 8 }, { width: 30 }, ...LOAD_CASES.map(() => ({ width: 8 })), ...d.combos.map(() => ({ width: 11 }))];
  title(co, "Load combinations, NSCP 2015", "Factors in blue can be changed; the reactions below recalculate. F, H, T and R are taken as zero.");
  head(co, 3, ["Combination", "Method", "Factored loads", ...LOAD_CASES]);
  d.combos.forEach((c, i) => {
    const row = co.getRow(4 + i);
    row.values = [c.name, c.method, comboText(c, d.cases), ...LOAD_CASES.map((k) => c.f[k] ?? 0)];
    for (let j = 0; j < LOAD_CASES.length; j++) { const cell = row.getCell(4 + j); cell.numFmt = "0.000"; cell.font = { color: { argb: BLUE } }; cell.border = box; }
  });
  const rr = 4 + d.combos.length + 2;
  co.getCell(`A${rr - 1}`).value = "Reactions per combination (formulas)"; co.getCell(`A${rr - 1}`).font = { bold: true };
  const col = (n: number) => { let s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
  head(co, rr, ["Node", "Reaction", "Unit", ...LOAD_CASES.map(() => null), ...d.combos.map((c) => c.name)]);
  const caseCols = `${col(3)}:${col(3 + LOAD_CASES.length - 1)}`.split(":");
  comps.forEach((c, i) => {
    const row = co.getRow(rr + 1 + i);
    row.values = [c.node, c.k, c.unit];
    d.combos.forEach((cb, j) => {
      const fr = 4 + j, res = d.comboRes[cb.id], crRow = crk && cb.f.E ? crk0 + 1 + i : 4 + i;
      const cell = row.getCell(4 + LOAD_CASES.length + j);
      cell.value = F(`SUMPRODUCT($${caseCols[0]}$${fr}:$${caseCols[1]}$${fr},'Case reactions'!$D$${crRow}:$H$${crRow})`, res ? c.conv(res.reactions[c.node]?.[c.k] ?? 0) : 0);
      cell.numFmt = N3;
    });
  });

  // ---------- Results of the view shown ----------
  const re = wb.addWorksheet("Results", { ...page(true) });
  re.columns = [{ width: 10 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 14 }, { width: 14 }];
  title(re, `Results: ${d.shown.label}`);
  r = 3;
  const res = d.shown.res, env = d.shown.env;
  if (env) {
    head(re, r++, ["Node", "Rx min (kN)", "Rx max (kN)", "Ry min (kN)", "Ry max (kN)", "Mz min (kN·m)", "Mz max (kN·m)"]);
    for (const nd of sup) { const e = env.reactions[nd]; if (!e) continue; re.getRow(r).values = [nd, kN(e.Rx[0].v), kN(e.Rx[1].v), kN(e.Ry[0].v), kN(e.Ry[1].v), kNm(e.Mz[0].v), kNm(e.Mz[1].v)]; fmt(re, r++, [2, 3, 4, 5, 6, 7], N2); }
    r++;
    head(re, r++, ["Member", "M+ (kN·m)", "at (m)", "from", "M− (kN·m)", "at (m)", "from", "|V| max (kN)", "from"]);
    for (const b of m.members) {
      const e = env.members[b.id]; if (!e) continue; const x = e.ext;
      re.getRow(r).values = [b.id, kNm(x.Mmax.v), x.Mmax.at / 1000, x.Mmax.by, kNm(x.Mmin.v), x.Mmin.at / 1000, x.Mmin.by, kN(Math.abs(x.Vabs.v)), x.Vabs.by];
      fmt(re, r++, [2, 3, 5, 6, 8], N2);
    }
    r++;
    head(re, r++, ["Member", "N tension (kN)", "from", "N compression (kN)", "from", "Deflection (mm)", "from"]);
    for (const b of m.members) {
      const e = env.members[b.id]; if (!e) continue; const x = e.ext;
      re.getRow(r).values = [b.id, kN(Math.max(0, x.Nmax.v)), x.Nmax.by, kN(Math.min(0, x.Nmin.v)), x.Nmin.by, x.vabs.v, x.vabs.by];
      fmt(re, r++, [2, 4], N2); re.getRow(r - 1).getCell(6).numFmt = N3;
    }
  } else if (res) {
    head(re, r++, ["Node", "Rx (kN)", "Ry (kN)", "Mz (kN·m)"]);
    for (const nd of sup) { const R = res.reactions[nd] ?? { Rx: 0, Ry: 0, Mz: 0 }; re.getRow(r).values = [nd, kN(R.Rx), kN(R.Ry), kNm(R.Mz)]; fmt(re, r++, [2, 3, 4], N2); }
    r++;
    head(re, r++, ["Node", "ux (mm)", "uy (mm)", "rz (×10⁻³ rad)"]);
    for (const n of m.nodes) { const u = res.disp[n.id]; re.getRow(r).values = [n.id, u.ux, u.uy, u.rz * 1000]; fmt(re, r++, [2, 3, 4], N3); }
    r++;
    head(re, r++, ["Member", "Na (kN)", "Va (kN)", "Ma (kN·m)", "Nb (kN)", "Vb (kN)", "Mb (kN·m)", "M+ (kN·m)", "M− (kN·m)"]);
    for (const b of m.members) {
      const q = res.members[b.id]; if (!q) continue; const e = q.end;
      re.getRow(r).values = [b.id, kN(e[0]), kN(e[1]), kNm(e[2]), kN(e[3]), kN(e[4]), kNm(e[5]), kNm(Math.max(0, q.diagram.max.M[1])), kNm(Math.min(0, q.diagram.max.M[0]))];
      fmt(re, r++, [2, 3, 4, 5, 6, 7, 8, 9], N2);
    }
    re.getCell(`A${r + 1}`).value = "End forces in member axes acting on the member (stiffness convention). M+ sagging, M− hogging.";
    re.getCell(`A${r + 1}`).font = { size: 9, color: { argb: "FF6B7785" } };
  }

  // ---------- Diagrams (stations) or Envelope stations ----------
  const dg = wb.addWorksheet(env ? "Envelope" : "Diagrams", { views: [{ state: "frozen", ySplit: 3 }] });
  dg.columns = [{ width: 9 }, { width: 10 }, ...Array.from({ length: 6 }, () => ({ width: 12 }))];
  title(dg, env ? `Envelope stations: ${d.shown.label}` : `Diagram stations: ${d.shown.label}`, "x from the member's start; values at both sides of point loads.");
  head(dg, 3, env ? ["Member", "x (m)", "N max (kN)", "N min (kN)", "V max (kN)", "V min (kN)", "M max (kN·m)", "M min (kN·m)"] : ["Member", "x (m)", "N (kN)", "V (kN)", "M (kN·m)", "v (mm)"]);
  r = 4;
  for (const b of m.members) {
    if (env) {
      const e = env.members[b.id]; if (!e) continue;
      e.x.forEach((x, i) => { dg.getRow(r).values = [b.id, x / 1000, kN(e.Nmax[i]), kN(e.Nmin[i]), kN(e.Vmax[i]), kN(e.Vmin[i]), kNm(e.Mmax[i]), kNm(e.Mmin[i])]; fmt(dg, r, [3, 4, 5, 6, 7, 8], N3); fmt(dg, r++, [2], N3); });
    } else if (res) {
      const q = res.members[b.id]; if (!q) continue; const D = q.diagram;
      D.x.forEach((x, i) => { dg.getRow(r).values = [b.id, x / 1000, kN(D.N[i]), kN(D.V[i]), kNm(D.M[i]), D.v[i]]; fmt(dg, r++, [2, 3, 4, 5, 6], N3); });
    }
  }
  // ---------- Influence line (v3.19.0, SA-36) ----------
  // Ordinates and areas are values from the solver; P and w are input cells and the largest and smallest effects are
  // live formulas, so a different live load can be tried in Excel.
  const sheets = [su, no, me, sp, lo, cr, co, re, dg];
  if (d.infl) {
    const { il, comp, P, w } = d.infl, u = IL_UNIT[comp] ?? "", au = IL_AREA[comp] ?? "";
    const ws = wb.addWorksheet("Influence line", page());
    ws.columns = [{ width: 34 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }];
    title(ws, `Influence line: ${d.infl.label}`, "A 1 kN downward load moved along the load path; value of the response for the load at each point.");
    const rows: [string, number, string][] = [
      ["Largest ordinate (per kN)", il.max.v, u], ["Smallest ordinate (per kN)", il.min.v, u],
      ["Positive area (per kN/m)", il.pos, au], ["Negative area (per kN/m)", il.neg, au], ["Total area (per kN/m)", il.total, au],
      ["Your moving load P (kN)", P, "kN"], ["Your uniform load w (kN/m)", w, "kN/m"],
    ];
    rows.forEach(([k, v, un], i) => { ws.getRow(4 + i).values = [k, v, un]; fmt(ws, 4 + i, [2], i < 5 ? N4 : N2); });
    for (const c of ["B9", "B10"]) ws.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF5D6" } };
    const e = ilEffect(il, P, w);
    ws.getRow(11).values = ["Largest effect = P·max(ordinate,0) + w·positive area", F("B9*MAX(B4,0)+B10*MAX(B6,0)", e.max), u];
    ws.getRow(12).values = ["Smallest effect = P·min(ordinate,0) + w·negative area", F("B9*MIN(B5,0)+B10*MIN(B7,0)", e.min), u];
    fmt(ws, 11, [2], N3); fmt(ws, 12, [2], N3);
    ws.getCell("B11").font = { bold: true, color: { argb: BLUE } }; ws.getCell("B12").font = { bold: true, color: { argb: BLUE } };
    head(ws, 14, ["Member (load on)", "s (m)", "x (m)", "y (m)", `Value (${u} per kN)`]);
    let q = 15;
    for (const mm of il.members) for (const pt of mm.pts) { ws.getRow(q).values = [mm.id, pt.s / 1000, pt.x / 1000, pt.y / 1000, pt.v]; fmt(ws, q, [2, 3, 4], N3); fmt(ws, q++, [5], N4); }
    sheets.push(ws);
  }
  for (const ws of sheets) ws.headerFooter = { oddFooter: `&L${d.name.replace(/&/g, "&&")}&C&A&RPage &P of &N` };
  return wb.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}
