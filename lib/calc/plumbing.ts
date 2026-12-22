// v3.31.0 plumbing estimators: sanitary drainage (DWV) and cold-water supply sizing with a bill of materials.
// The sizing rules are the Pipe Puzzle tables (lib/pipe, lib/pipe/supply), so the game and the tools always agree.
// UPC numbering; the Revised National Plumbing Code of the Philippines is UPC-based: every result carries a verify note.
import { type Calc, type Inputs, n, r } from "./core";
import { FIXTURES, HCAP, VCAP, SIZES, INCH, ARM_MAX, WC_ARM_MAX, SLOPE_FACTOR_1PCT, type FixKind, type Size } from "@/lib/pipe";
import { WFIX, WSIZES, WINCH, PPR_OD, COL_FT, COL_M, CAP, capOf, KPA_PER_M, MIN_SUPPLY, RANGE_KPA, type WKind, type WSize, type Range } from "@/lib/pipe/supply";

const ceil = (x: number) => Math.ceil(x - 1e-9);
const cnt = (v: number | string) => Math.max(0, Math.round(n(v)));
const opt = (v: string, label: string) => ({ value: v, label });
export const DWV_NOTE = "Sizes follow UPC Tables 702.1, 703.2 and 1002.2, on which the Revised National Plumbing Code of the Philippines is based: check the RNPCP edition and the local office. Vents are not sized here.";
export const WS_NOTE = "Sizes follow UPC Tables 610.3 and 610.4 for a ¾″ meter, on which the RNPCP is based. Many water districts fit ½″ meters: check the meter size, the RNPCP edition and the water district.";

/* ---------------- sanitary drainage ---------------- */
const DWV_KINDS: FixKind[] = ["wc", "lav", "shower", "tub", "sink", "washer", "fd", "ltub"];
/** Smallest horizontal drain for a DFU and WC count at a slope (Table 703.2 + notes); null if none in the list. */
export function hSize(dfu: number, wc: number, slope: 1 | 2, min: Size = 32): Size | null {
  return SIZES.find((s) => s >= min && dfu <= (slope === 1 ? Math.floor(HCAP[s] * SLOPE_FACTOR_1PCT) : HCAP[s]) && (wc === 0 || (s > 50 && (s >= 100 || wc <= 3))) && (slope === 2 || s >= 100)) ?? null;
}
export function vSize(dfu: number, wc: number, min: Size = 32): Size | null {
  return SIZES.find((s) => s >= min && dfu <= VCAP[s] && (wc === 0 || (s > 50 && (s >= 100 || wc <= 4)))) ?? null;
}
type Floor = { dfu: number; wc: number; count: number; trap: Size };
function floorOf(i: Inputs, p: "g" | "u"): Floor {
  let dfu = 0, wc = 0, count = 0, trap: Size = 32;
  for (const k of DWV_KINDS) { const c = cnt(i[`${p}_${k}`] ?? 0); if (!c) continue; dfu += c * FIXTURES[k].dfu; count += c; if (k === "wc") wc += c; if (FIXTURES[k].trap > trap) trap = FIXTURES[k].trap; }
  return { dfu, wc, count, trap };
}

const sanitary: Calc = {
  key: "est-sanitary", title: "Sanitary drainage sizing (DWV)", clauses: [],
  fields: [
    ...DWV_KINDS.map((k) => ({ key: `g_${k}`, label: FIXTURES[k].name, unit: "nos", type: "number" as const, default: ({ wc: 1, lav: 1, shower: 1, sink: 1, washer: 1, fd: 1 } as Record<string, number>)[k] ?? 0, group: "Ground floor fixtures" })),
    ...DWV_KINDS.map((k) => ({ key: `u_${k}`, label: FIXTURES[k].name, unit: "nos", type: "number" as const, default: ({ wc: 1, lav: 1, shower: 1 } as Record<string, number>)[k] ?? 0, group: "Upper floor fixtures (all upper floors, down one stack)" })),
    { key: "nUp", label: "Upper floors on the stack", unit: "floors", type: "number", default: 1, group: "Layout", help: "0 for a bungalow" },
    { key: "storeyH", label: "Floor-to-floor height", unit: "m", type: "number", default: 3, group: "Layout" },
    { key: "arm", label: "Average trap arm length", unit: "m", type: "number", default: 0.75, group: "Layout", help: "Trap weir to the vent; a 32 mm lavatory arm may be 0.76 m at most" },
    { key: "brG", label: "Ground floor branch drains, total", unit: "m", type: "number", default: 6, group: "Layout" },
    { key: "brU", label: "Upper floor branch drains, total", unit: "m", type: "number", default: 4, group: "Layout" },
    { key: "drain", label: "Building drain to the septic tank or sewer", unit: "m", type: "number", default: 12, group: "Layout" },
    { key: "slope", label: "Building drain slope", type: "select", default: "2", group: "Layout", options: [opt("2", "2% (¼″ per ft)"), opt("1", "1% (⅛″ per ft), 100 mm and up only")] },
    { key: "stock", label: "Pipe length", unit: "m", type: "number", default: 3, group: "Materials" },
    { key: "waste", label: "Pipe cutting allowance", unit: "%", type: "number", default: 5, group: "Materials" },
  ],
  compute(i) {
    const G = floorOf(i, "g"), U = floorOf(i, "u"), nUp = cnt(i.nUp), slope = (String(i.slope) === "1" ? 1 : 2) as 1 | 2;
    const up = nUp > 0 && U.count > 0;
    if (G.count + (up ? U.count : 0) === 0) throw new Error("enter at least one fixture");
    const totDfu = G.dfu + (up ? U.dfu : 0), totWc = G.wc + (up ? U.wc : 0);
    // branches: one horizontal branch per floor carrying that floor's fixtures (conservative), never smaller than its largest trap
    const brG = G.count ? hSize(G.dfu, G.wc, 2, G.trap) : null, brU = up ? hSize(U.dfu, U.wc, 2, U.trap) : null;
    const stack = up ? vSize(U.dfu, U.wc, brU ?? 32) : null;
    const drainMin = Math.max(brG ?? 32, stack ?? 32) as Size;
    const drain = hSize(totDfu, totWc, slope, drainMin);
    if (!drain || (G.count && !brG) || (up && (!brU || !stack))) throw new Error("the load is beyond a 150 mm drain; size it by hand");
    const arm = n(i.arm), Lst = up ? nUp * n(i.storeyH) + 1 : 0, Ld = n(i.drain), fall = (Ld * slope) / 100;
    const allFix = DWV_KINDS.flatMap((k) => { const c = cnt(i[`g_${k}`] ?? 0) + (up ? cnt(i[`u_${k}`] ?? 0) : 0); return c ? [{ k, c }] : []; });
    const armBad = allFix.filter(({ k }) => arm > (k === "wc" ? WC_ARM_MAX : ARM_MAX[FIXTURES[k].trap]) + 1e-9);
    // pipe metres by size
    const m = new Map<Size, number>(), add = (s: Size, L: number) => m.set(s, (m.get(s) ?? 0) + L);
    allFix.forEach(({ k, c }) => add(FIXTURES[k].trap, c * arm));
    if (brG && G.count) add(brG, n(i.brG));
    if (brU && up) add(brU, n(i.brU));
    if (stack) add(stack, Lst);
    add(drain, Ld);
    const w = 1 + n(i.waste) / 100, stockL = Math.max(0.5, n(i.stock));
    const pipes = [...m.entries()].filter(([, L]) => L > 0).sort((a, b) => a[0] - b[0]).map(([s, L]) => ({ s, L, pcs: ceil((L * w) / stockL) }));
    // fittings: one wye (or sanitary tee into a stack) per fixture connection, sized at the pipe it joins; a P-trap and an elbow per
    // fixture other than a water closet (integral trap) and floor drain (trap in the body); cleanouts at the stack base, the
    // building drain's upper end and every 15 m; solvent cement 1 can per 30 joints
    const fit = new Map<string, { name: string; qty: number }>(), addF = (key: string, name: string, q: number) => q > 0 && fit.set(key, { name: fit.get(key)?.name ?? name, qty: (fit.get(key)?.qty ?? 0) + q });
    if (G.count) addF(`pvc-wye-${brG}`, `uPVC wye ${brG} mm`, G.count);
    if (up) { addF(`pvc-wye-${brU}`, `uPVC wye ${brU} mm`, U.count); addF(`pvc-santee-${stack}`, `uPVC sanitary tee ${stack} mm (branch into stack)`, nUp); addF(`pvc-bend-${stack}`, `uPVC long-sweep ¼ bend ${stack} mm (stack base)`, 1); }
    addF(`pvc-wye-${drain}`, `uPVC wye ${drain} mm`, (G.count ? 1 : 0) + (up ? 1 : 0));
    allFix.forEach(({ k, c }) => { if (k === "wc") addF("pvc-closet-bend-75", "uPVC closet bend 75 mm (water closet)", c); if (k === "fd") addF("floor-drain-50", "Floor drain 50 mm, body and grate", c); if (k === "wc" || k === "fd") return; const s = FIXTURES[k].trap; addF(`ptrap-${s}`, `P-trap ${s} mm`, c); addF(`pvc-elbow-${s}`, `uPVC elbow ${s} mm`, c); });
    const co = 1 + (up ? 1 : 0) + Math.floor(Ld / 15);
    addF(`cleanout-${drain}`, `Cleanout plug ${drain} mm`, co);
    const joints = pipes.reduce((a, p) => a + p.pcs * 2, 0) + [...fit.values()].reduce((a, f) => a + f.qty * 2, 0), cans = Math.max(1, ceil(joints / 30));
    const ins = (s: Size) => `${s} mm (${INCH[s]})`;
    return {
      results: [
        { label: "Fixture units", value: totDfu, unit: "DFU", main: true },
        { label: "Building drain", value: ins(drain), main: true },
        ...(stack ? [{ label: "Soil stack", value: ins(stack), main: true }] : []),
        ...(brG ? [{ label: "Ground floor branch", value: ins(brG) }] : []),
        ...(brU ? [{ label: "Upper floor branch", value: ins(brU) }] : []),
        { label: "Fall of the building drain", value: r(fall, 2), unit: "m" },
        { label: "Pipe, total", value: r(pipes.reduce((a, p) => a + p.L, 0), 1), unit: "m" },
      ],
      checks: [
        { label: "Trap arm length", ok: !armBad.length, detail: armBad.length ? `${arm} m is longer than allowed for ${armBad.map(({ k }) => `${FIXTURES[k].name.toLowerCase()} (${k === "wc" ? WC_ARM_MAX : ARM_MAX[FIXTURES[k].trap]} m)`).join(", ")}: add a vent closer or upsize (UPC Table 1002.2)` : `${arm} m is within UPC Table 1002.2 for every fixture` },
        { label: "1% slope", ok: slope === 2 || drain >= 100, detail: slope === 2 ? "2% slope on the building drain" : "1% is allowed for 100 mm and larger, with the AHJ's approval (UPC 708.1)" },
        { label: "Vents", ok: true, detail: "Not sized here: every trap needs a vent within its trap-arm length (UPC Chapter 9)" },
        { label: "Code basis", ok: true, detail: DWV_NOTE },
      ],
      steps: [
        `Ground floor: ${G.count} fixtures, ${G.dfu} DFU, ${G.wc} WC${up ? `; upper floors: ${U.count} fixtures, ${U.dfu} DFU, ${U.wc} WC` : ""} (UPC Table 702.1, private)`,
        ...(brG ? [`Ground branch: ${G.dfu} DFU, ${G.wc} WC at 2% → ${brG} mm (Table 703.2 horizontal ${HCAP[brG]} DFU; not smaller than the ${G.trap} mm trap)`] : []),
        ...(brU ? [`Upper branch: ${U.dfu} DFU → ${brU} mm; stack: ${U.dfu} DFU, ${U.wc} WC → ${stack} mm (vertical ${VCAP[stack!]} DFU${U.wc ? "; a 75 mm stack takes up to 4 WC" : ""}; never smaller than the branch)`] : []),
        `Building drain: ${totDfu} DFU, ${totWc} WC at ${slope}% → ${drain} mm (horizontal ${slope === 1 ? `0.8 × ${HCAP[drain]} = ${Math.floor(HCAP[drain] * SLOPE_FACTOR_1PCT)}` : HCAP[drain]} DFU; no WC on 50 mm, max 3 on 75 mm; not smaller than anything above it)`,
        `Fall = ${Ld} m × ${slope}% = ${r(fall, 2)} m`,
        ...pipes.map((p) => `${p.s} mm pipe: ${r(p.L, 2)} m × ${r(w, 2)} / ${stockL} m → ${p.pcs} pcs`),
        `Solvent cement: about ${joints} joints / 30 per can → ${cans} can(s)`,
      ],
      table: { columns: ["Pipe", "Size", "Length (m)", "DFU"], rows: [
        ...allFix.map(({ k, c }) => [`${FIXTURES[k].name} trap arms × ${c}`, `${FIXTURES[k].trap} mm`, r(c * arm, 2), c * FIXTURES[k].dfu]),
        ...(brG ? [["Ground floor branch", `${brG} mm`, n(i.brG), G.dfu]] : []), ...(brU ? [["Upper floor branch", `${brU} mm`, n(i.brU), U.dfu]] : []),
        ...(stack ? [["Soil stack", `${stack} mm`, r(Lst, 2), U.dfu]] : []), ["Building drain", `${drain} mm`, Ld, totDfu],
      ] },
      materials: [
        ...pipes.map((p) => ({ key: `pvc-s1000-${p.s}-${stockL}m`, name: `uPVC S-1000 sanitary pipe ${p.s} mm × ${stockL} m`, unit: "pcs", qty: p.pcs })),
        ...[...fit.entries()].map(([key, f]) => ({ key, name: f.name, unit: "pcs", qty: f.qty })),
        { key: "pvc-solvent-cement", name: "PVC solvent cement", unit: "cans", qty: cans },
      ],
    };
  },
};

/* ---------------- cold-water supply ---------------- */
const WS_KINDS: WKind[] = ["wc", "lav", "shower", "tub", "sink", "washer", "lsink", "hb"];
/** WSFU for fixture counts (hose bibbs 2.5 for the first, 1.0 for each one after). */
export function wsfuFor(c: Partial<Record<WKind, number>>) {
  const hb = c.hb ?? 0, other = WS_KINDS.filter((k) => k !== "hb").reduce((s, k) => s + (c[k] ?? 0) * WFIX[k].wsfu, 0);
  return Math.round((other + (hb ? 2.5 + (hb - 1) : 0)) * 10) / 10;
}
export function rangeFor(kPa: number): Range | null {
  if (kPa >= RANGE_KPA["46-60"][0]) return "46-60";
  if (kPa >= RANGE_KPA["30-45"][0]) return "30-45";
  return null;
}
/** Smallest pipe for a WSFU load on a ¾″ meter; null if beyond the meter. */
export const wsSize = (w: number, rg: Range, col: number, min: WSize = 15): WSize | null => WSIZES.find((s) => s >= min && w <= capOf(rg, s, col) + 1e-9) ?? null;

const waterLine: Calc = {
  key: "est-water-line", title: "Cold-water supply sizing", clauses: [],
  fields: [
    ...WS_KINDS.map((k) => ({ key: k, label: WFIX[k].name, unit: "nos", type: "number" as const, default: ({ wc: 2, lav: 2, shower: 2, sink: 1, washer: 1, hb: 1 } as Record<string, number>)[k] ?? 0, group: "Fixtures (whole house)" })),
    { key: "kPa", label: "Static pressure at the meter", unit: "kPa", type: "number", default: 300, group: "Pressure", help: "Ask the water district; 100 kPa ≈ 14.5 psi" },
    { key: "rise", label: "Highest fixture above the meter", unit: "m", type: "number", default: 4, group: "Pressure" },
    { key: "run", label: "Longest run, meter to the farthest fixture", unit: "m", type: "number", default: 25, group: "Lengths", help: "Developed length along the pipes" },
    { key: "bsup", label: "Building supply (meter to the house)", unit: "m", type: "number", default: 10, group: "Lengths" },
    { key: "main", label: "Distribution mains inside", unit: "m", type: "number", default: 12, group: "Lengths", help: "Sized here for the whole load (conservative)" },
    { key: "branch", label: "Average fixture branch length", unit: "m", type: "number", default: 1.5, group: "Lengths" },
    { key: "stock", label: "PPR pipe length", unit: "m", type: "number", default: 4, group: "Materials" },
    { key: "waste", label: "Pipe cutting allowance", unit: "%", type: "number", default: 5, group: "Materials" },
  ],
  compute(i) {
    const c = Object.fromEntries(WS_KINDS.map((k) => [k, cnt(i[k] ?? 0)])) as Record<WKind, number>;
    const nFix = WS_KINDS.reduce((s, k) => s + c[k], 0);
    if (!nFix) throw new Error("enter at least one fixture");
    const w = wsfuFor(c), p = n(i.kPa) - KPA_PER_M * n(i.rise), rg = rangeFor(p), L = n(i.run);
    const col = COL_M.findIndex((m) => m >= L - 1e-9);
    if (col < 0) throw new Error(`the longest run is over ${COL_M.at(-1)} m (200 ft), beyond the table`);
    const useRg: Range = rg ?? "30-45";
    const sup = wsSize(w, useRg, col, MIN_SUPPLY), main = wsSize(w, useRg, col);
    const meter = capOf(useRg, 32, col);
    // fixture branches: each fixture's own WSFU through the same table row (½″ minimum)
    const used = WS_KINDS.filter((k) => c[k]), fbOf = Object.fromEntries(used.map((k) => [k, wsSize(WFIX[k].wsfu, useRg, col) ?? 20])) as Record<WKind, WSize>;
    const fbSizes = [...new Set(used.map((k) => fbOf[k]))].sort((a, b) => a - b);
    const fbText = fbSizes.map((s, j) => j === 0 ? WINCH[s] : `${WINCH[s]} for ${used.filter((k) => fbOf[k] === s).map((k) => WFIX[k].name.toLowerCase()).join(", ")}`).join("; ");
    const wst = 1 + n(i.waste) / 100, stockL = Math.max(0.5, n(i.stock));
    const supS = sup ?? 32, mainS = main ?? 32;
    const m = new Map<WSize, number>(), add = (s: WSize, x: number) => m.set(s, (m.get(s) ?? 0) + x);
    add(supS, n(i.bsup)); add(mainS, n(i.main)); used.forEach((k) => add(fbOf[k], c[k] * n(i.branch)));
    const pipes = [...m.entries()].filter(([, x]) => x > 0).sort((a, b) => a[0] - b[0]).map(([s, x]) => ({ s, x, pcs: ceil((x * wst) / stockL) }));
    const ppr = (s: WSize) => `${WINCH[s]} (PPR ${PPR_OD[s]} mm)`;
    return {
      results: [
        { label: "Fixture units", value: w, unit: "WSFU", main: true },
        { label: "Building supply", value: WINCH[supS], unit: `PPR ${PPR_OD[supS]} mm`, main: true },
        { label: "Distribution main", value: WINCH[mainS], unit: `PPR ${PPR_OD[mainS]} mm`, main: true },
        { label: "Fixture branches", value: fbText, main: true },
        { label: "Pressure at the highest fixture", value: r(p, 0), unit: "kPa" },
        { label: "Table 610.4 column", value: `${COL_FT[col]} ft (${COL_M[col]} m), ${useRg} psi` },
        { label: "Pipe, total", value: r(pipes.reduce((a, q) => a + q.x, 0), 1), unit: "m" },
      ],
      checks: [
        { label: "Pressure in the table", ok: !!rg && p <= 552, detail: !rg ? `${r(p, 0)} kPa is below 207 kPa (30 psi): the table doesn't cover it. Sizes shown use the 30–45 psi row; add a booster pump or tank, or size by friction loss.` : p > 552 ? `${r(p, 0)} kPa is over 552 kPa (80 psi): fit a pressure-reducing valve (UPC 608.2)` : `${r(p, 0)} kPa is in the ${rg} psi range` },
        { label: "¾″ meter", ok: w <= meter, detail: w <= meter ? `${w} WSFU ≤ ${meter} WSFU for a ¾″ meter in this column` : `${w} WSFU is more than a ¾″ meter serves here (${meter}): ask for a 1″ meter and size from its rows` },
        { label: "Building supply ¾″ minimum", ok: true, detail: `${ppr(supS)}${sup && w <= capOf(useRg, 15, col) ? ": the ¾″ minimum governs, not the load" : ""}` },
        { label: "Code basis", ok: true, detail: WS_NOTE },
      ],
      steps: [
        `WSFU (UPC Table 610.3, private): ${WS_KINDS.filter((k) => c[k]).map((k) => k === "hb" ? `${c.hb} hose bibb → 2.5${c.hb > 1 ? ` + ${c.hb - 1} × 1.0` : ""}` : `${c[k]} × ${WFIX[k].wsfu}`).join(" + ")} = ${w}`,
        `Pressure = ${n(i.kPa)} − 9.81 × ${n(i.rise)} m = ${r(p, 1)} kPa = ${r(p / 6.895, 1)} psi → ${rg ?? "below 30 psi"}`,
        `Longest run ${L} m → first column not shorter: ${COL_FT[col]} ft = ${COL_M[col]} m`,
        `¾″ meter, ${useRg} psi, ${COL_FT[col]} ft: ½″ ${CAP[useRg][15][col]}, ¾″ ${CAP[useRg][20][col]}, 1″ ${CAP[useRg][25][col]}, 1¼″ ${CAP[useRg][32][col]} WSFU`,
        `Building supply: ${w} WSFU, not under ¾″ → ${WINCH[supS]}; mains carry the same load → ${WINCH[mainS]}; fixture branches by each fixture's WSFU: ${used.map((k) => `${WFIX[k].tag} ${WFIX[k].wsfu} → ${WINCH[fbOf[k]]}`).join(", ")}`,
        ...pipes.map((q) => `${WINCH[q.s]} PPR: ${r(q.x, 2)} m × ${r(wst, 2)} / ${stockL} m → ${q.pcs} pcs`),
      ],
      materials: [
        ...pipes.map((q) => ({ key: `ppr-pn20-${PPR_OD[q.s]}-${stockL}m`, name: `PPR PN20 pipe ${PPR_OD[q.s]} mm (${WINCH[q.s]}) × ${stockL} m`, unit: "pcs", qty: q.pcs })),
        { key: `ppr-tee-${PPR_OD[mainS]}`, name: `PPR tee ${PPR_OD[mainS]} mm (reducing to the branch)`, unit: "pcs", qty: nFix },
        ...fbSizes.flatMap((s) => { const q = used.filter((k) => fbOf[k] === s).reduce((a, k) => a + c[k], 0); return [
          { key: `ppr-elbow-${PPR_OD[s]}`, name: `PPR elbow ${PPR_OD[s]} mm`, unit: "pcs", qty: 2 * q },
          { key: `ppr-female-adaptor-${PPR_OD[s]}`, name: `PPR female threaded adaptor ${PPR_OD[s]} mm`, unit: "pcs", qty: q },
        ]; }),
        { key: `ppr-ball-valve-${PPR_OD[supS]}`, name: `PPR ball valve ${PPR_OD[supS]} mm (main shut-off)`, unit: "pcs", qty: 1 },
        { key: `ppr-union-${PPR_OD[supS]}`, name: `PPR union ${PPR_OD[supS]} mm (at the meter)`, unit: "pcs", qty: 1 },
      ],
    };
  },
};

export const PLUMBING_CALCS: Calc[] = [sanitary, waterLine];
