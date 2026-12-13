// Validation cases for the SA engine with closed-form answers from standard beam and frame formulas.
// scripts/sa-dump.ts runs the engine on each case; scripts/sa-check.py solves them again with numpy and
// compares the engine, numpy and the closed form within 0.1%.
import type { SaModel, SaResult } from "./types";

/** A closed-form expectation. `at` is a path into the result, e.g. "disp.B.uy" or "members.AB.end.5". */
export type SaExpect = { at: string; value: number; label: string; abs?: number };
/** `mechanism`: must be reported unstable. `inputError`: must be refused as bad input. */
export type SaCase = { id: string; title: string; model: SaModel; expect: SaExpect[]; mechanism?: boolean; inputError?: boolean };

const E = 200000, I = 1e8, A = 5000; // MPa, mm⁴, mm² (a mid-size steel section)
const sec = { E, A, I };
const s30 = Math.sin(Math.PI / 6), c30 = Math.cos(Math.PI / 6);
const EI = E * I;
const beam = (ids: string[], span: number) => ({
  nodes: ids.map((id, i) => ({ id, x: (span * i) / (ids.length - 1), y: 0 })),
});
// Max deflection of a simply supported beam, point load P at a (b = L − a, a ≥ b): P b (L² − b²)^1.5 / (9√3 EI L).
const ssPointMax = (P: number, L: number, b: number) => (P * b * (L * L - b * b) ** 1.5) / (9 * Math.sqrt(3) * EI * L);

export const SA_CASES: SaCase[] = [
  {
    id: "cantilever-point",
    title: "Cantilever, L = 3 m, tip load 10 kN down and 20 kN axial",
    model: {
      nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 3000, y: 0 }],
      members: [{ id: "AB", a: "A", b: "B", ...sec }],
      supports: [{ node: "A", ux: true, uy: true, rz: true }],
      loads: [{ node: "B", Fx: 20000, Fy: -10000 }],
    },
    expect: [
      { at: "disp.B.uy", value: -4.5, label: "tip deflection −PL³/3EI" },
      { at: "disp.B.rz", value: -2.25e-3, label: "tip rotation −PL²/2EI" },
      { at: "disp.B.ux", value: 0.06, label: "axial extension FL/EA" },
      { at: "reactions.A.Rx", value: -20000, label: "Rx at A" },
      { at: "reactions.A.Ry", value: 10000, label: "Ry at A" },
      { at: "reactions.A.Mz", value: 3e7, label: "fixed-end moment PL" },
      { at: "members.AB.N", value: 20000, label: "axial force (tension)" },
    ],
  },
  {
    id: "cantilever-moment",
    title: "Cantilever, L = 3 m, tip moment 5 kN·m",
    model: {
      nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 3000, y: 0 }],
      members: [{ id: "AB", a: "A", b: "B", ...sec }],
      supports: [{ node: "A", ux: true, uy: true, rz: true }],
      loads: [{ node: "B", Mz: 5e6 }],
    },
    expect: [
      { at: "disp.B.rz", value: 7.5e-4, label: "tip rotation ML/EI" },
      { at: "disp.B.uy", value: 1.125, label: "tip deflection ML²/2EI" },
      { at: "reactions.A.Mz", value: -5e6, label: "fixed-end moment −M" },
    ],
  },
  {
    id: "simple-centre",
    title: "Simply supported beam, L = 6 m, 20 kN at midspan",
    model: {
      nodes: [{ id: "A", x: 0, y: 0 }, { id: "C", x: 3000, y: 0 }, { id: "B", x: 6000, y: 0 }],
      members: [{ id: "AC", a: "A", b: "C", ...sec }, { id: "CB", a: "C", b: "B", ...sec }],
      supports: [{ node: "A", ux: true, uy: true }, { node: "B", uy: true }],
      loads: [{ node: "C", Fy: -20000 }],
    },
    expect: [
      { at: "disp.C.uy", value: -4.5, label: "midspan deflection −PL³/48EI" },
      { at: "disp.A.rz", value: -2.25e-3, label: "end rotation −PL²/16EI" },
      { at: "disp.B.rz", value: 2.25e-3, label: "end rotation +PL²/16EI" },
      { at: "reactions.A.Ry", value: 10000, label: "R = P/2" },
      { at: "reactions.B.Ry", value: 10000, label: "R = P/2" },
      { at: "members.AC.end.5", value: 3e7, label: "midspan moment PL/4 (sagging)" },
    ],
  },
  {
    id: "fixed-centre",
    title: "Fixed-fixed beam, L = 6 m, 20 kN at midspan",
    model: {
      nodes: [{ id: "A", x: 0, y: 0 }, { id: "C", x: 3000, y: 0 }, { id: "B", x: 6000, y: 0 }],
      members: [{ id: "AC", a: "A", b: "C", ...sec }, { id: "CB", a: "C", b: "B", ...sec }],
      supports: [{ node: "A", ux: true, uy: true, rz: true }, { node: "B", ux: true, uy: true, rz: true }],
      loads: [{ node: "C", Fy: -20000 }],
    },
    expect: [
      { at: "disp.C.uy", value: -1.125, label: "midspan deflection −PL³/192EI" },
      { at: "reactions.A.Mz", value: 1.5e7, label: "fixed-end moment PL/8" },
      { at: "reactions.B.Mz", value: -1.5e7, label: "fixed-end moment −PL/8" },
      { at: "reactions.A.Ry", value: 10000, label: "R = P/2" },
      { at: "members.AC.end.5", value: 1.5e7, label: "midspan moment PL/8 (sagging)" },
    ],
  },
  {
    id: "two-span",
    title: "Two-span continuous beam, 2 × 6 m, 20 kN at each midspan",
    model: {
      nodes: [
        { id: "A", x: 0, y: 0 }, { id: "D", x: 3000, y: 0 }, { id: "B", x: 6000, y: 0 },
        { id: "E", x: 9000, y: 0 }, { id: "C", x: 12000, y: 0 },
      ],
      members: [
        { id: "AD", a: "A", b: "D", ...sec }, { id: "DB", a: "D", b: "B", ...sec },
        { id: "BE", a: "B", b: "E", ...sec }, { id: "EC", a: "E", b: "C", ...sec },
      ],
      supports: [{ node: "A", ux: true, uy: true }, { node: "B", uy: true }, { node: "C", uy: true }],
      loads: [{ node: "D", Fy: -20000 }, { node: "E", Fy: -20000 }],
    },
    expect: [
      { at: "reactions.A.Ry", value: 6250, label: "end reaction 5P/16" },
      { at: "reactions.B.Ry", value: 27500, label: "middle reaction 22P/16" },
      { at: "reactions.C.Ry", value: 6250, label: "end reaction 5P/16" },
      { at: "members.DB.end.5", value: -2.25e7, label: "support moment −3PL/16 (hogging)" },
      { at: "disp.B.rz", value: 0, label: "no rotation over the middle support (symmetry)" },
    ],
  },
  {
    id: "portal-sway",
    title: "Fixed-base portal with a stiff beam, h = 4 m, 10 kN sideways at the top",
    model: {
      nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 0, y: 4000 }, { id: "C", x: 6000, y: 4000 }, { id: "D", x: 6000, y: 0 }],
      members: [
        { id: "AB", a: "A", b: "B", E, A: 1e8, I },
        { id: "BC", a: "B", b: "C", E, A: 1e7, I: 1e12 },
        { id: "DC", a: "D", b: "C", E, A: 1e8, I },
      ],
      supports: [{ node: "A", ux: true, uy: true, rz: true }, { node: "D", ux: true, uy: true, rz: true }],
      loads: [{ node: "B", Fx: 10000 }],
    },
    expect: [
      { at: "disp.B.ux", value: 4 / 3, label: "sway H/(2·12EI/h³)" },
      { at: "reactions.A.Rx", value: -5000, label: "base shear H/2" },
      { at: "reactions.D.Rx", value: -5000, label: "base shear H/2" },
      { at: "reactions.A.Mz", value: 1e7, label: "base moment Hh/4" },
      { at: "reactions.D.Mz", value: 1e7, label: "base moment Hh/4" },
      { at: "reactions.D.Ry", value: 10000 / 3, label: "uplift couple (Hh − 2M)/L" },
    ],
  },
  {
    id: "spring-base",
    title: "Cantilever on a rotational spring kr = 10⁴ kN·m/rad, 10 kN at the tip",
    model: {
      nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 3000, y: 0 }],
      members: [{ id: "AB", a: "A", b: "B", ...sec }],
      supports: [{ node: "A", ux: true, uy: true, rz: 1e10 }],
      loads: [{ node: "B", Fy: -10000 }],
    },
    expect: [
      { at: "disp.A.rz", value: -3e-3, label: "spring rotation −PL/kr" },
      { at: "disp.B.uy", value: -13.5, label: "tip deflection −PL³/3EI − PL²/kr" },
      { at: "reactions.A.Mz", value: 3e7, label: "spring moment PL" },
    ],
  },
  {
    id: "inclined-cantilever",
    title: "Cantilever at 30°, L = 3 m, 10 kN perpendicular to the member",
    model: {
      nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 3000 * c30, y: 3000 * s30 }],
      members: [{ id: "AB", a: "A", b: "B", ...sec }],
      supports: [{ node: "A", ux: true, uy: true, rz: true }],
      loads: [{ node: "B", Fx: 10000 * s30, Fy: -10000 * c30 }],
    },
    expect: [
      { at: "disp.B.ux", value: 4.5 * s30, label: "PL³/3EI · sin30°" },
      { at: "disp.B.uy", value: -4.5 * c30, label: "−PL³/3EI · cos30°" },
      { at: "members.AB.N", value: 0, label: "no axial force", abs: 1e-6 },
      { at: "reactions.A.Mz", value: 3e7, label: "fixed-end moment PL" },
    ],
  },
  {
    id: "mechanism",
    title: "Beam on two rollers only: must be reported as unstable",
    mechanism: true,
    model: {
      nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 6000, y: 0 }],
      members: [{ id: "AB", a: "A", b: "B", ...sec }],
      supports: [{ node: "A", uy: true }, { node: "B", uy: true }],
      loads: [{ node: "B", Fy: -1000 }],
    },
    expect: [],
  },
  // ---- SA-02: member loads, releases, internal forces along members ----
  {
    id: "fixed-udl",
    title: "Fixed-fixed beam, L = 6 m, UDL 10 kN/m",
    model: {
      ...beam(["A", "B"], 6000),
      members: [{ id: "AB", a: "A", b: "B", ...sec }],
      supports: [{ node: "A", ux: true, uy: true, rz: true }, { node: "B", ux: true, uy: true, rz: true }],
      loads: [], memberLoads: [{ member: "AB", kind: "dist", wy1: -10 }],
    },
    expect: [
      { at: "reactions.A.Ry", value: 30000, label: "R = wL/2" },
      { at: "reactions.A.Mz", value: 3e7, label: "fixed-end moment wL²/12" },
      { at: "reactions.B.Mz", value: -3e7, label: "fixed-end moment −wL²/12" },
      { at: "members.AB.diagram.max.M.1", value: 1.5e7, label: "midspan moment wL²/24" },
      { at: "members.AB.diagram.max.M.0", value: -3e7, label: "support moment −wL²/12" },
      { at: "members.AB.diagram.max.v.0", value: -1.6875, label: "midspan deflection −wL⁴/384EI" },
    ],
  },
  {
    id: "propped-udl",
    title: "Propped cantilever, L = 6 m, UDL 10 kN/m",
    model: {
      ...beam(["A", "B"], 6000),
      members: [{ id: "AB", a: "A", b: "B", ...sec }],
      supports: [{ node: "A", ux: true, uy: true, rz: true }, { node: "B", uy: true }],
      loads: [], memberLoads: [{ member: "AB", kind: "dist", wy1: -10 }],
    },
    expect: [
      { at: "reactions.B.Ry", value: 22500, label: "prop reaction 3wL/8" },
      { at: "reactions.A.Ry", value: 37500, label: "fixed-end reaction 5wL/8" },
      { at: "reactions.A.Mz", value: 4.5e7, label: "fixed-end moment wL²/8" },
      { at: "members.AB.diagram.max.M.1", value: 2.53125e7, label: "span moment 9wL²/128" },
      { at: "members.AB.diagram.at.Mmax", value: 3750, label: "at x = 5L/8" },
    ],
  },
  {
    id: "two-span-udl",
    title: "Two-span continuous beam, 2 × 6 m, UDL 10 kN/m",
    model: {
      ...beam(["A", "B", "C"], 12000),
      members: [{ id: "AB", a: "A", b: "B", ...sec }, { id: "BC", a: "B", b: "C", ...sec }],
      supports: [{ node: "A", ux: true, uy: true }, { node: "B", uy: true }, { node: "C", uy: true }],
      loads: [], memberLoads: [{ member: "AB", kind: "dist", wy1: -10 }, { member: "BC", kind: "dist", wy1: -10 }],
    },
    expect: [
      { at: "reactions.A.Ry", value: 22500, label: "end reaction 3wL/8" },
      { at: "reactions.B.Ry", value: 75000, label: "middle reaction 10wL/8" },
      { at: "members.AB.diagram.max.M.0", value: -4.5e7, label: "support moment −wL²/8" },
      { at: "members.BC.diagram.max.M.1", value: 2.53125e7, label: "span moment 9wL²/128" },
    ],
  },
  {
    id: "pinned-truss",
    title: "Two members pinned at both ends act as truss bars: 10 kN at the apex",
    model: {
      nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 4000, y: 0 }, { id: "C", x: 2000, y: 1500 }],
      members: [
        { id: "AC", a: "A", b: "C", ...sec, releaseA: true, releaseB: true },
        { id: "BC", a: "B", b: "C", ...sec, releaseA: true, releaseB: true },
      ],
      supports: [{ node: "A", ux: true, uy: true }, { node: "B", ux: true, uy: true }],
      loads: [{ node: "C", Fy: -10000 }],
    },
    expect: [
      { at: "members.AC.N", value: -25000 / 3, label: "bar force −P/(2 sin θ), compression" },
      { at: "members.BC.N", value: -25000 / 3, label: "bar force −P/(2 sin θ), compression" },
      { at: "members.AC.diagram.max.M.1", value: 0, label: "no bending", abs: 1e-3 },
      { at: "members.AC.diagram.max.M.0", value: 0, label: "no bending", abs: 1e-3 },
      { at: "reactions.A.Rx", value: 20000 / 3, label: "horizontal thrust P/(2 tan θ)" },
    ],
  },
  {
    id: "released-udl",
    title: "Member pinned at both ends between fixed supports acts as simply supported, UDL 10 kN/m",
    model: {
      ...beam(["A", "B"], 6000),
      members: [{ id: "AB", a: "A", b: "B", ...sec, releaseA: true, releaseB: true }],
      supports: [{ node: "A", ux: true, uy: true, rz: true }, { node: "B", ux: true, uy: true, rz: true }],
      loads: [], memberLoads: [{ member: "AB", kind: "dist", wy1: -10 }],
    },
    expect: [
      { at: "reactions.A.Ry", value: 30000, label: "R = wL/2" },
      { at: "reactions.A.Mz", value: 0, label: "no moment through the hinge", abs: 1e-3 },
      { at: "members.AB.diagram.max.M.1", value: 4.5e7, label: "midspan moment wL²/8" },
      { at: "members.AB.diagram.max.v.0", value: -8.4375, label: "midspan deflection −5wL⁴/384EI" },
      { at: "members.AB.dl.2", value: -4.5e-3, label: "end rotation −wL³/24EI" },
    ],
  },
  {
    id: "ss-point-member",
    title: "Simply supported beam, L = 6 m, 12 kN at 2 m (as a member load)",
    model: {
      ...beam(["A", "B"], 6000),
      members: [{ id: "AB", a: "A", b: "B", ...sec }],
      supports: [{ node: "A", ux: true, uy: true }, { node: "B", uy: true }],
      loads: [], memberLoads: [{ member: "AB", kind: "point", Py: -12000, at: 2000 }],
    },
    expect: [
      { at: "reactions.A.Ry", value: 8000, label: "R = Pb/L" },
      { at: "reactions.B.Ry", value: 4000, label: "R = Pa/L" },
      { at: "members.AB.diagram.max.M.1", value: 1.6e7, label: "moment under the load Pab/L" },
      { at: "members.AB.diagram.max.V.1", value: 8000, label: "shear left of the load" },
      { at: "members.AB.diagram.max.V.0", value: -4000, label: "shear right of the load" },
      { at: "members.AB.diagram.max.v.0", value: -ssPointMax(12000, 6000, 2000), label: "max deflection Pb(L²−b²)^1.5/(9√3EIL)" },
    ],
  },
  {
    id: "ss-triangle",
    title: "Simply supported beam, L = 6 m, load rising from 0 to 12 kN/m",
    model: {
      ...beam(["A", "B"], 6000),
      members: [{ id: "AB", a: "A", b: "B", ...sec }],
      supports: [{ node: "A", ux: true, uy: true }, { node: "B", uy: true }],
      loads: [], memberLoads: [{ member: "AB", kind: "dist", wy1: 0, wy2: -12 }],
    },
    expect: [
      { at: "reactions.A.Ry", value: 12000, label: "R = W/3" },
      { at: "reactions.B.Ry", value: 24000, label: "R = 2W/3" },
      { at: "members.AB.diagram.max.M.1", value: (12 * 36e6) / (9 * Math.sqrt(3)), label: "max moment wL²/(9√3)" },
      { at: "members.AB.diagram.at.Mmax", value: 6000 / Math.sqrt(3), label: "at x = L/√3" },
    ],
  },
  {
    id: "inclined-gravity",
    title: "Inclined simply supported member (rise 3.6 m over 4.8 m), self-weight-type load 10 kN/m vertical",
    model: {
      nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 4800, y: 3600 }],
      members: [{ id: "AB", a: "A", b: "B", ...sec }],
      supports: [{ node: "A", ux: true, uy: true }, { node: "B", uy: true }],
      loads: [], memberLoads: [{ member: "AB", kind: "dist", axes: "global", wy1: -10 }],
    },
    expect: [
      { at: "reactions.A.Ry", value: 30000, label: "half the 60 kN load" },
      { at: "reactions.B.Ry", value: 30000, label: "half the 60 kN load" },
      { at: "reactions.A.Rx", value: 0, label: "no horizontal reaction", abs: 1e-6 },
      { at: "members.AB.diagram.max.M.1", value: 3.6e7, label: "(w cos θ) L²/8 with L = 6 m" },
    ],
  },
  {
    id: "ss-partial-udl",
    title: "Simply supported beam, L = 6 m, 10 kN/m on the first 3 m",
    model: {
      ...beam(["A", "B"], 6000),
      members: [{ id: "AB", a: "A", b: "B", ...sec }],
      supports: [{ node: "A", ux: true, uy: true }, { node: "B", uy: true }],
      loads: [], memberLoads: [{ member: "AB", kind: "dist", wy1: -10, from: 0, to: 3000 }],
    },
    expect: [
      { at: "reactions.A.Ry", value: 22500, label: "R = W(L − 1.5)/L" },
      { at: "reactions.B.Ry", value: 7500, label: "R = W·1.5/L" },
      { at: "members.AB.diagram.max.M.1", value: 2.53125e7, label: "max moment R²/2w" },
      { at: "members.AB.diagram.at.Mmax", value: 2250, label: "at x = R/w" },
    ],
  },
  {
    id: "three-pinned-portal",
    title: "Three-pinned portal, h = 4 m, span 6 m, UDL 10 kN/m on the beam",
    model: {
      nodes: [
        { id: "A", x: 0, y: 0 }, { id: "B", x: 0, y: 4000 }, { id: "M", x: 3000, y: 4000 },
        { id: "C", x: 6000, y: 4000 }, { id: "D", x: 6000, y: 0 },
      ],
      members: [
        { id: "AB", a: "A", b: "B", ...sec }, { id: "BM", a: "B", b: "M", ...sec, releaseB: true },
        { id: "MC", a: "M", b: "C", ...sec, releaseA: true }, { id: "DC", a: "D", b: "C", ...sec },
      ],
      supports: [{ node: "A", ux: true, uy: true }, { node: "D", ux: true, uy: true }],
      loads: [], memberLoads: [{ member: "BM", kind: "dist", wy1: -10 }, { member: "MC", kind: "dist", wy1: -10 }],
    },
    expect: [
      { at: "reactions.A.Ry", value: 30000, label: "R = wL/2" },
      { at: "reactions.A.Rx", value: 11250, label: "thrust wL²/8h" },
      { at: "reactions.D.Rx", value: -11250, label: "thrust wL²/8h" },
      { at: "members.BM.end.2", value: 4.5e7, label: "knee moment Hh (hogging)" },
      { at: "members.BM.end.5", value: 0, label: "no moment at the crown hinge", abs: 1e-3 },
    ],
  },
  {
    id: "hinge-with-moment",
    title: "A moment applied where every member is pinned: refused as input",
    inputError: true,
    model: {
      nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 4000, y: 0 }, { id: "C", x: 2000, y: 1500 }],
      members: [
        { id: "AC", a: "A", b: "C", ...sec, releaseB: true },
        { id: "BC", a: "B", b: "C", ...sec, releaseB: true },
      ],
      supports: [{ node: "A", ux: true, uy: true }, { node: "B", ux: true, uy: true }],
      loads: [{ node: "C", Mz: 1e6 }],
    },
    expect: [],
  },
];

/** Reads a value from a result by a dotted path such as "members.AB.end.5". */
export function pick(r: SaResult, path: string): number {
  let v: unknown = r;
  for (const k of path.split(".")) v = (v as Record<string, unknown>)?.[k];
  return typeof v === "number" ? v : NaN;
}
