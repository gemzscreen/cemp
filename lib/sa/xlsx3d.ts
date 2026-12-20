// v3.10.0 (SA-22): 3D frame workbook (exceljs), built in the browser, laid out like the 2D one (lib/sa/xlsx.ts).
// Inputs as entered; member lengths are live formulas from the node coordinates. Load-case reactions are solver
// values, and each combination's reactions are live SUMPRODUCT formulas (factor row × case row), valid because the
// analysis is linear. The Results and Diagrams sheets hold the values for the loads picked on the page. Every formula
// also carries its computed result unless `cache: false` (used by scripts/sa-3d-results-check.ts).
import type ExcelJSNS from "exceljs";
import type { Sa3Model, Sa3Ok } from "./frame3d";
import { LOAD_CASES, comboText, type Combo, type LoadCase } from "./combos";
import { describeLoad3, DOFS3 } from "./edit3d";
import { stations3 } from "./diagram3d";

import type { MemberDesign3 } from "./design3d";
import type { RcDesign3 } from "./rc3d";
import type { seis3Of } from "./seismic3d";
import type { Wind3 } from "./wind3d";
export type Sa3BookInput = {
  name: string; date: string; version: string; model: Sa3Model; cases: Set<LoadCase>;
  caseRes: Partial<Record<LoadCase, Sa3Ok>>; combos: Combo[]; comboRes: Record<string, Sa3Ok>;
  shown: { label: string; res: Sa3Ok }; cache?: boolean;
  /** v3.21.0 (SA-32): the steel and RC design over the LRFD combinations, and the seismic panel's result. */
  steel?: MemberDesign3[] | null; rc?: RcDesign3 | null; seis?: ReturnType<typeof seis3Of>;
  /** v3.24.0 (SA-35): the wind panel's result. */
  wind?: Wind3 | null;
};

const NAVY = "FF1E2A3A", BLUE = "FF1F5FBF";
const thin = { style: "thin" as const, color: { argb: "FFD0D7E0" } };
const box = { top: thin, left: thin, bottom: thin, right: thin };
const N2 = "#,##0.00", N3 = "#,##0.000";
export const COMPS3 = [["Fx", "kN"], ["Fy", "kN"], ["Fz", "kN"], ["Mx", "kN·m"], ["My", "kN·m"], ["Mz", "kN·m"]] as const;
const conv = (u: string, v: number) => (u === "kN" ? v / 1000 : v / 1e6);
/** Spreadsheet column letters for a 0-based index. */
export const colOf = (n: number) => { let s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

export async function buildSa3Workbook(d: Sa3BookInput, ExcelJS: typeof ExcelJSNS): Promise<ArrayBuffer> {
  const cache = d.cache !== false, m = d.model, ml = m.memberLoads ?? [];
  const F = (formula: string, result: number) => (cache ? { formula, result } : { formula });
  const wb = new ExcelJS.Workbook();
  wb.creator = "CEMP"; wb.created = new Date(); wb.calcProperties.fullCalcOnLoad = true;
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
  const cases = LOAD_CASES.filter((k) => d.cases.has(k)), P = new Map(m.nodes.map((n) => [n.id, n]));

  // ---------- Summary ----------
  const su = wb.addWorksheet("Summary", page());
  su.columns = [{ width: 26 }, { width: 80 }];
  title(su, `${d.name}: 3D structural analysis`, `CEMP ${d.version} · ${d.date}`);
  const info: [string, string][] = [
    ["Method", "3D frame, direct stiffness method; six movements per node; linear elastic, first order, small deflections; St Venant torsion, warping and shear deformation ignored"],
    ["Units", "m, kN, kN/m, kN·m; E and G in MPa, A in mm², Iz, Iy and J in ×10⁶ mm⁴; movements in mm, rotations in mrad"],
    ["Axes", "Global X right, Y up, Z towards the viewer. Member x from end a to end b; y up in the vertical plane through a sloping or level member; z = x × y; vertical members: z = global Z"],
    ["Signs", "Reactions and loads along the global axes; member forces on the cut face looking from a to b: N tension +, Mz + sagging (tension on −y), My + with tension on +z"],
    ["Model", `${m.nodes.length} nodes, ${m.members.length} members, ${m.supports.length} supports, ${m.loads.length + ml.length} loads`],
    ["Load cases", cases.length ? cases.join(", ") : "none"],
    ["Combinations", d.combos.length ? `${d.combos.length}, NSCP 2015 Sec. 203.3.1 (LRFD) and 203.4.1 (ASD), F, H, T, R = 0` : "none"],
    ["Results sheet shows", d.shown.label],
    ["Sheets", "Nodes, Members (L by formula), Loads · Case reactions · Combinations (reactions by formula) · Results · Diagrams"],
    ["Note", "Check results by hand or another program before relying on them for design."],
  ];
  info.forEach(([a, b], i) => { const r = su.getRow(4 + i); r.values = [a, b]; r.getCell(1).font = { bold: true }; r.getCell(2).alignment = { wrapText: true, vertical: "top" }; });

  // ---------- Nodes ----------
  const no = wb.addWorksheet("Nodes", { ...page(), views: [{ state: "frozen", ySplit: 3 }] });
  no.columns = [{ width: 10 }, { width: 11 }, { width: 11 }, { width: 11 }, { width: 30 }];
  title(no, "Nodes and supports");
  head(no, 3, ["Node", "X (m)", "Y (m)", "Z (m)", "Support holds"]);
  m.nodes.forEach((n, i) => {
    const s = m.supports.find((x) => x.node === n.id);
    const held = s ? DOFS3.filter((k) => s[k] != null).map((k) => (typeof s[k] === "number" ? `${k} spring ${s[k]}` : k)).join(", ") : "";
    no.getRow(4 + i).values = [n.id, n.x / 1000, n.y / 1000, n.z / 1000, held]; fmt(no, 4 + i, [2, 3, 4], N3);
  });
  const nLast = 3 + m.nodes.length;
  const nc = (c: "B" | "C" | "D", cell: string) => `INDEX(Nodes!$${c}$4:$${c}$${nLast},MATCH(${cell},Nodes!$A$4:$A$${nLast},0))`;

  // ---------- Members ----------
  const me = wb.addWorksheet("Members", { ...page(true), views: [{ state: "frozen", ySplit: 3 }] });
  me.columns = [{ width: 9 }, { width: 7 }, { width: 7 }, { width: 16 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 7 }, { width: 7 }, { width: 10 }];
  title(me, "Members", "L is a formula from the node coordinates.");
  head(me, 3, ["Member", "End a", "End b", "Section", "E (MPa)", "G (MPa)", "A (mm²)", "Iz (×10⁶ mm⁴)", "Iy (×10⁶ mm⁴)", "J (×10⁶ mm⁴)", "Roll (°)", "Truss or pins", "L (m)"]);
  m.members.forEach((b, i) => {
    const r = 4 + i, row = me.getRow(r), A = P.get(b.a), B = P.get(b.b);
    row.values = [b.id, b.a, b.b, b.sec ?? "Custom", b.E, b.G, b.A, b.Iz / 1e6, b.Iy / 1e6, b.J / 1e6, b.roll ?? 0, b.truss ? "truss" : [b.ra && "pin a", b.rb && "pin b"].filter(Boolean).join(", ")];
    const L = A && B ? Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) / 1000 : 0;
    row.getCell(13).value = F(`SQRT((${nc("B", `C${r}`)}-${nc("B", `B${r}`)})^2+(${nc("C", `C${r}`)}-${nc("C", `B${r}`)})^2+(${nc("D", `C${r}`)}-${nc("D", `B${r}`)})^2)`, L);
    fmt(me, r, [5, 6, 7], "#,##0"); fmt(me, r, [8, 9, 10], "0.0000"); fmt(me, r, [13], N3);
  });

  // ---------- Loads ----------
  const lo = wb.addWorksheet("Loads", page(true));
  lo.columns = [{ width: 7 }, { width: 10 }, { width: 11 }, { width: 11 }, { width: 22 }, { width: 18 }, { width: 11 }, { width: 11 }];
  title(lo, "Loads (service level, by load case)", "Node loads along the global axes; member loads uniform over the whole member, per metre.");
  head(lo, 3, ["Case", "Node", "Fx (kN)", "Fy (kN)", "Fz (kN)", "Mx (kN·m)", "My (kN·m)", "Mz (kN·m)"]);
  let r = 4;
  for (const l of m.loads) { lo.getRow(r).values = [l.lc ?? "D", l.node, ...COMPS3.map(([k, u]) => conv(u, l[k] ?? 0))]; fmt(lo, r, [3, 4, 5, 6, 7, 8], N2); r++; }
  if (!m.loads.length) lo.getRow(r++).values = ["", "none"];
  r += 1;
  head(lo, r++, ["Case", "Member", "Type", "Axes", "Values", "Where (m from end a)"]);
  for (const l of ml) {
    const b = m.members.find((x) => x.id === l.member), A = b && P.get(b.a), B = b && P.get(b.b), d = describeLoad3(l, A && B ? Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) : 0);
    lo.getRow(r++).values = [l.lc ?? "D", l.member, d.type, l.axes === "global" ? "Global" : "Member", d.values, d.where];
  }
  if (m.selfWeight) lo.getRow(r++).values = ["D", "All", "Self-weight γ·A", "Global", `γ (kN/m³): ${[...new Set(m.members.map((b) => b.g ?? 77))].join(", ")}`, "whole length; truss bars half at each end"];
  if (!ml.length && !m.selfWeight) lo.getRow(r++).values = ["", "none"];

  // ---------- Case reactions ----------
  const comps = m.supports.flatMap((s) => COMPS3.map(([k, u]) => ({ node: s.node, k, u })));
  const cr = wb.addWorksheet("Case reactions", page());
  cr.columns = [{ width: 8 }, { width: 9 }, { width: 7 }, ...LOAD_CASES.map(() => ({ width: 12 }))];
  title(cr, "Reactions per load case (unfactored, from the solver)", "Columns follow the factor columns on Combinations, so each combination is a SUMPRODUCT of a factor row and a reaction row.");
  head(cr, 3, ["Node", "Reaction", "Unit", ...LOAD_CASES]);
  comps.forEach((c, i) => {
    cr.getRow(4 + i).values = [c.node, c.k, c.u, ...LOAD_CASES.map((k) => { const res = d.caseRes[k]; return res ? conv(c.u, res.reactions[c.node]?.[c.k] ?? 0) : 0; })];
    fmt(cr, 4 + i, LOAD_CASES.map((_, j) => 4 + j), N3);
  });

  // ---------- Combinations ----------
  const co = wb.addWorksheet("Combinations", { ...page(true), views: [{ state: "frozen", xSplit: 3 }] });
  co.columns = [{ width: 11 }, { width: 8 }, { width: 30 }, ...LOAD_CASES.map(() => ({ width: 8 })), ...d.combos.map(() => ({ width: 11 }))];
  title(co, "Load combinations, NSCP 2015", "Factors in blue can be changed; the reactions below recalculate. F, H, T and R are taken as zero.");
  head(co, 3, ["Combination", "Method", "Factored loads", ...LOAD_CASES]);
  d.combos.forEach((c, i) => {
    const row = co.getRow(4 + i);
    row.values = [c.name, c.method, comboText(c, d.cases), ...LOAD_CASES.map((k) => c.f[k] ?? 0)];
    for (let j = 0; j < LOAD_CASES.length; j++) { const cell = row.getCell(4 + j); cell.numFmt = "0.000"; cell.font = { color: { argb: BLUE } }; cell.border = box; }
  });
  const rr = 4 + d.combos.length + 2, c0 = colOf(3), c1 = colOf(3 + LOAD_CASES.length - 1);
  co.getCell(`A${rr - 1}`).value = "Reactions per combination (formulas)"; co.getCell(`A${rr - 1}`).font = { bold: true };
  head(co, rr, ["Node", "Reaction", "Unit", ...LOAD_CASES.map(() => null), ...d.combos.map((c) => c.name)]);
  comps.forEach((c, i) => {
    const row = co.getRow(rr + 1 + i);
    row.values = [c.node, c.k, c.u];
    d.combos.forEach((cb, j) => {
      const fr = 4 + j, res = d.comboRes[cb.id], cell = row.getCell(4 + LOAD_CASES.length + j);
      cell.value = F(`SUMPRODUCT($${c0}$${fr}:$${c1}$${fr},'Case reactions'!$${c0}$${4 + i}:$${c1}$${4 + i})`, res ? conv(c.u, res.reactions[c.node]?.[c.k] ?? 0) : 0);
      cell.numFmt = N3;
    });
  });

  // ---------- Results for the loads shown ----------
  const s = d.shown.res;
  const re = wb.addWorksheet("Results", page(true));
  re.columns = [{ width: 10 }, ...Array.from({ length: 7 }, () => ({ width: 12 }))];
  title(re, `Results: ${d.shown.label}`);
  r = 3;
  head(re, r++, ["Node", "Fx (kN)", "Fy (kN)", "Fz (kN)", "Mx (kN·m)", "My (kN·m)", "Mz (kN·m)"]);
  for (const [id, x] of Object.entries(s.reactions)) { re.getRow(r).values = [id, ...COMPS3.map(([k, u]) => conv(u, x[k]))]; fmt(re, r++, [2, 3, 4, 5, 6, 7], N3); }
  r += 1;
  head(re, r++, ["Node", "ux (mm)", "uy (mm)", "uz (mm)", "rx (mrad)", "ry (mrad)", "rz (mrad)"]);
  for (const n of m.nodes) { const x = s.disp[n.id]; re.getRow(r).values = [n.id, x.ux, x.uy, x.uz, x.rx * 1000, x.ry * 1000, x.rz * 1000]; fmt(re, r++, [2, 3, 4, 5, 6, 7], "0.0000"); }
  r += 1;
  head(re, r++, ["Member", "L (m)", "N (kN)", "Vy (kN)", "Vz (kN)", "T (kN·m)", "My (kN·m)", "Mz (kN·m)"]);
  re.getCell(`A${r}`).value = "Largest value along each member (the one with the largest size)"; re.getCell(`A${r++}`).font = { italic: true, size: 9 };
  const big = (p: [number, number]) => (Math.abs(p[0]) > Math.abs(p[1]) ? p[0] : p[1]);
  for (const [id, x] of Object.entries(s.members)) {
    re.getRow(r).values = [id, x.L / 1000, big(x.max.N) / 1000, big(x.max.Vy) / 1000, big(x.max.Vz) / 1000, big(x.max.T) / 1e6, big(x.max.My) / 1e6, big(x.max.Mz) / 1e6];
    fmt(re, r++, [2, 3, 4, 5, 6, 7, 8], N3);
  }

  // ---------- Diagrams: forces along each member ----------
  const di = wb.addWorksheet("Diagrams", { ...page(), views: [{ state: "frozen", ySplit: 3 }] });
  di.columns = [{ width: 10 }, ...Array.from({ length: 7 }, () => ({ width: 11 }))];
  title(di, `Forces along the members: ${d.shown.label}`, "21 evenly spaced points per member, plus the points of zero shear where a moment peaks.");
  head(di, 3, ["Member", "x (m)", "N (kN)", "Vy (kN)", "Vz (kN)", "T (kN·m)", "My (kN·m)", "Mz (kN·m)"]);
  r = 4;
  for (const [id, x] of Object.entries(s.members)) for (const st of stations3(x)) {
    di.getRow(r).values = [id, st.x / 1000, st.N / 1000, st.Vy / 1000, st.Vz / 1000, st.T / 1e6, st.My / 1e6, st.Mz / 1e6];
    fmt(di, r, [2], N3); fmt(di, r++, [3, 4, 5, 6, 7, 8], N3);
  }

  const sheets = [su, no, me, lo, cr, co, re, di];
  // ---------- Design (v3.21.0, SA-32): governing ratio of each designed member, LRFD, first order ----------
  const steel = (d.steel ?? []).filter((q) => q.best), rcB = d.rc?.beams ?? [], rcC = d.rc?.cols ?? [];
  if (steel.length || rcB.length || rcC.length) {
    const de = wb.addWorksheet("Design", { ...page(true), views: [{ state: "frozen", ySplit: 3 }] });
    de.columns = [{ width: 10 }, { width: 12 }, { width: 18 }, { width: 26 }, { width: 10 }, { width: 34 }, { width: 18 }, { width: 14 }];
    title(de, "Member design, NSCP 2015, LRFD", "Steel: Chapter 5 about both axes (508.1). RC: Chapter 4; columns about both axes (reciprocal load or straight-line interaction). First-order forces.");
    head(de, 3, ["Member", "Kind", "Section", "Bars", "Ratio", "Governs", "Clause", "Combination"]);
    r = 4;
    const row = (vals: (string | number)[]) => { de.getRow(r).values = vals; fmt(de, r, [5], N3); if ((vals[4] as number) > 1) de.getRow(r).getCell(5).font = { bold: true, color: { argb: "FFC0392B" } }; r++; };
    for (const q of steel) { const g = q.best!.parts.find((p) => p.key === q.best!.governs); row([q.id, "Steel", q.props?.name ?? q.secKey ?? "", "", q.best!.ratio, g?.label ?? "", g?.clause ?? "", q.best!.combo]); }
    for (const q of rcB) { const g = q.best.parts.find((p) => p.key === q.best.governs); row([q.id, "RC beam", `${q.sec.b}×${q.sec.h}, f'c ${q.sec.fc}`, `${q.bars.nb}-${q.bars.db} bottom, ${q.bars.nt}-${q.bars.dt} top, ${q.bars.ds} at ${q.bars.s}`, q.best.ratio, g?.label ?? "", g?.clause ?? "", q.best.combo]); }
    for (const q of rcC) { const g = q.best.parts.find((p) => p.key === q.best.governs); row([q.id, "RC column", `${q.sec.b}×${q.sec.h}, f'c ${q.sec.fc}`, `${2 * q.bars.nf + 2 * q.bars.ns}-${q.bars.db}, ties ${q.bars.ds} at ${q.bars.s}`, q.best.ratio, g?.label ?? "", g?.clause ?? "", q.best.combo]); }
    sheets.push(de);
  }

  // ---------- Seismic (v3.21.0, SA-32): the seismic panel's levels and drift ----------
  if (d.seis?.res.ok) {
    const sr = d.seis.res, ui = d.seis.ui, se = wb.addWorksheet("Seismic", page());
    se.columns = [{ width: 14 }, { width: 14 }, { width: 14 }, { width: 16 }, { width: 14 }, { width: 12 }];
    title(se, `Seismic forces along ${ui.dir}, NSCP 2015 Section 208, ${ui.proc === "rsa" ? "response spectrum (208.5.3)" : "static force procedure (208.5.2)"}`,
      `V = ${sr.V.toFixed(2)} kN, T = ${sr.T.toFixed(3)} s, Ev = ${sr.Ev.toFixed(3)}, ρ = ${sr.rho.toFixed(2)}. Storey shear is a live running sum of the forces.`);
    head(se, 3, ["Level h (m)", "Weight (kN)", `Force F${ui.dir.toLowerCase()} (kN)`, "Storey shear (kN)"]);
    r = 4;
    let vs = 0;
    for (const l of sr.levels) { vs += l.F; se.getRow(r).values = [l.h, l.w, l.F, F(r === 4 ? `C${r}` : `D${r - 1}+C${r}`, vs)]; fmt(se, r++, [1, 2, 3, 4], N2); }
    if (d.seis.drift) {
      r += 1; se.getRow(r).getCell(1).value = "Storey drift, 208.6.4 and 208.6.5 (ΔM = 0.7RΔs, ρ = 1, cracked RC)"; se.getRow(r++).getCell(1).font = { bold: true };
      head(se, r++, ["Level h (m)", "Storey height (m)", "Δs (mm)", "ΔM = 0.7RΔs (mm)", "Limit (mm)", "Check"]);
      for (const q of d.seis.drift) { se.getRow(r).values = [q.h, q.hs, q.ds, q.dm, q.lim, q.ok ? "OK" : "Too much"]; fmt(se, r++, [1, 2, 3, 4, 5], N2); }
    }
    sheets.push(se);
  }
  // ---------- Wind (v3.24.0, SA-35): qz is a live formula from V, Kz, Kzt and Kd ----------
  if (d.wind?.ok) {
    const w = d.wind, wi = wb.addWorksheet("Wind", page());
    wi.columns = [{ width: 30 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }];
    title(wi, `Wind forces on the walls along ${w.dir}, NSCP 2015 Section 207B`, "Directional procedure, rigid building; walls only. Yellow cells are inputs; qz recalculates from them.");
    const inp: [string, number][] = [["V (km/h, Figure 207A.5-1)", w.o.V], ["Kd (Table 207A.6-1)", w.o.Kd], ["Kzt (207A.8)", w.o.Kzt], ["G (207A.9.1)", w.o.G], ["Leeward Cp (Figure 207B.4-1)", w.cpl], ["qh (kPa)", w.qh], ["B (m)", w.B]];
    inp.forEach(([k, v], i) => { wi.getRow(4 + i).values = [k, v]; fmt(wi, 4 + i, [2], N3); if (i < 4) wi.getRow(4 + i).getCell(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF5D6" } }; });
    head(wi, 12, ["Level z (m)", "Kz", "qz (kPa)", "Strip from (m)", "Strip to (m)", "Force (kN)"]);
    w.levels.forEach((l, i) => { const r0 = 13 + i; wi.getRow(r0).values = [l.z, l.Kz, F(`0.613*B${r0}*$B$6*$B$5*($B$4/3.6)^2/1000`, l.qz), l.from, l.to, l.F]; fmt(wi, r0, [1, 4, 5], N2); fmt(wi, r0, [2, 3], N3); fmt(wi, r0, [6], N2); });
    sheets.push(wi);
  }
  for (const ws of sheets) ws.headerFooter = { oddFooter: `&L${d.name.replace(/&/g, "&&")}&C&A&RPage &P of &N` };
  return wb.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}
