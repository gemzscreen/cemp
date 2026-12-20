// v3.14.0 (SA-26): the grid-frame maker. Builds a regular 3D building frame from bay spans in X and Z and storey
// heights: a column at every grid point on every storey, beams along both grid directions at every floor, a support
// at every base node, and uniform beam loads by load case. Units in the model: N, mm, MPa (1 kN/m = 1 N/mm).
// Grid names follow the built-in 3D models: letters A, B, C… along X, numbers 1, 2, 3… along Z, and the level after a
// dash (A1-0 is the base of grid line A1, A1-2 the second floor). Members: C (column), BX (beam along X), BZ (beam
// along Z), named after their top or far node. Pure, so scripts/sa-3d-undo-check.ts can test it.
import type { Sa3Model } from "./frame3d";
import { sec3Props } from "./edit3d";

export type GridSpec = {
  /** Bay spans along X and Z, and storey heights, in mm, bottom storey first. */
  x: number[]; z: number[]; h: number[];
  /** Library keys of the column and beam sections. */
  col: string; beam: string;
  base: "fixed" | "pinned";
  /** Uniform beam loads in kN/m, downwards: floors carry D and L; the roof carries roof D and Lr. */
  floorD: number; floorL: number; roofD: number; roofLr: number;
  /** Wind (W) along +X in kN at each floor level, shared equally by that level's nodes. 0 for none. */
  windX: number;
  selfWeight: boolean;
};

export const GRID_DEFAULT: GridSpec = {
  x: [6000, 6000], z: [5000], h: [3500, 3500], col: "W10x33", beam: "W12x35", base: "fixed",
  floorD: 10, floorL: 7.5, roofD: 6, roofLr: 3, windX: 0, selfWeight: true,
};
export const GRID_LIMITS = { bays: 12, storeys: 20, spanMin: 500, spanMax: 30000, nodes: 2000 };

/** Reads a list such as "6, 6, 4.5" or "3 x 6" (three spans of 6) in metres, into mm. Null when it can't. */
export function parseSpans(t: string): number[] | null {
  const out: number[] = [];
  for (const part of t.replace(/\s*([x×*])\s*/gi, "$1").split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean)) {
    const rep = /^(\d+)\s*[x×*]\s*([\d.]+)$/i.exec(part);
    if (rep) { const n = +rep[1], v = +rep[2]; if (!(n >= 1 && n <= 50 && v > 0)) return null; for (let i = 0; i < n; i++) out.push(Math.round(v * 1000)); continue; }
    const v = Number(part);
    if (!(Number.isFinite(v) && v > 0)) return null;
    out.push(Math.round(v * 1000));
  }
  return out.length ? out : null;
}

/** What stops the spec being built, in plain words; empty when it can be built. */
export function gridProblems(g: GridSpec): string[] {
  const out: string[] = [], L = GRID_LIMITS;
  if (!g.x.length || !g.z.length) out.push("Give at least one bay in X and one in Z.");
  if (g.x.length > L.bays || g.z.length > L.bays) out.push(`Keep to ${L.bays} bays or fewer each way.`);
  if (!g.h.length) out.push("Give at least one storey height.");
  if (g.h.length > L.storeys) out.push(`Keep to ${L.storeys} storeys or fewer.`);
  if ([...g.x, ...g.z, ...g.h].some((v) => !(v >= L.spanMin && v <= L.spanMax))) out.push(`Each span and storey height should be between ${L.spanMin / 1000} m and ${L.spanMax / 1000} m.`);
  if ((g.x.length + 1) * (g.z.length + 1) * (g.h.length + 1) > L.nodes) out.push(`That grid has more than ${L.nodes} nodes. Use fewer bays or storeys.`);
  if (!sec3Props(g.col)) out.push("Pick a column section.");
  if (!sec3Props(g.beam)) out.push("Pick a beam section.");
  if ([g.floorD, g.floorL, g.roofD, g.roofLr, g.windX].some((v) => !Number.isFinite(v))) out.push("Every load should be a number (0 for none).");
  return out;
}

const fixedAll = { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true } as const;
const pinnedAll = { ux: true, uy: true, uz: true } as const;
const letter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(65 + i - 26)}`);
const cum = (v: number[]) => v.reduce<number[]>((a, s) => [...a, a[a.length - 1] + s], [0]);

/** Builds the frame. Call gridProblems first; this throws when the spec can't be built. */
export function gridFrame(g: GridSpec): Sa3Model {
  const bad = gridProblems(g);
  if (bad.length) throw new Error(bad.join(" "));
  const col = sec3Props(g.col)!, bm = sec3Props(g.beam)!, X = cum(g.x), Z = cum(g.z), Y = cum(g.h), top = g.h.length;
  const m: Sa3Model = { nodes: [], members: [], supports: [], loads: [], memberLoads: [], ...(g.selfWeight ? { selfWeight: true } : {}) };
  const id = (i: number, j: number, k: number) => `${letter(i)}${j + 1}-${k}`;
  const beamLoads = (b: string, k: number) => {
    const roof = k === top, D = roof ? g.roofD : g.floorD, Lv = roof ? g.roofLr : g.floorL;
    if (D) m.memberLoads!.push({ member: b, axes: "global", wy: -D, lc: "D" });
    if (Lv) m.memberLoads!.push({ member: b, axes: "global", wy: -Lv, lc: roof ? "Lr" : "L" });
  };
  for (let k = 0; k <= top; k++) {
    const perNode = g.windX && k > 0 ? (g.windX * 1000) / (X.length * Z.length) : 0;
    for (let i = 0; i < X.length; i++) for (let j = 0; j < Z.length; j++) {
      m.nodes.push({ id: id(i, j, k), x: X[i], y: Y[k], z: Z[j] });
      if (k === 0) { m.supports.push({ node: id(i, j, k), ...(g.base === "fixed" ? fixedAll : pinnedAll) }); continue; }
      m.members.push({ id: `C${id(i, j, k)}`, a: id(i, j, k - 1), b: id(i, j, k), ...col });
      if (i > 0) { const b = `BX${id(i, j, k)}`; m.members.push({ id: b, a: id(i - 1, j, k), b: id(i, j, k), ...bm }); beamLoads(b, k); }
      if (j > 0) { const b = `BZ${id(i, j, k)}`; m.members.push({ id: b, a: id(i, j - 1, k), b: id(i, j, k), ...bm }); beamLoads(b, k); }
      if (perNode) m.loads.push({ node: id(i, j, k), Fx: perNode, lc: "W" });
    }
  }
  return m;
}

/** One line for the editor after making a frame. */
export function gridSummary(g: GridSpec, m: Sa3Model): string {
  const wx = g.x.reduce((a, b) => a + b, 0) / 1000, wz = g.z.reduce((a, b) => a + b, 0) / 1000, ht = g.h.reduce((a, b) => a + b, 0) / 1000;
  return `Made a ${g.x.length} × ${g.z.length} bay, ${g.h.length}-storey frame, ${wx} m by ${wz} m and ${ht} m high: ${m.nodes.length} nodes, ${m.members.length} members, ${g.base} bases.`;
}
