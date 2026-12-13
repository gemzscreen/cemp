// Validation cases for the SA engine with closed-form answers from standard beam and frame formulas.
// scripts/sa-dump.ts runs the engine on each case; scripts/sa-check.py solves them again with numpy and
// compares the engine, numpy and the closed form within 0.1%.
import type { SaModel, SaResult } from "./types";

/** A closed-form expectation. `at` is a path into the result, e.g. "disp.B.uy" or "members.AB.end.5". */
export type SaExpect = { at: string; value: number; label: string };
export type SaCase = { id: string; title: string; model: SaModel; expect: SaExpect[]; mechanism?: boolean };

const E = 200000, I = 1e8, A = 5000; // MPa, mm⁴, mm² (a mid-size steel section)
const sec = { E, A, I };
const s30 = Math.sin(Math.PI / 6), c30 = Math.cos(Math.PI / 6);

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
      { at: "members.AB.N", value: 0, label: "no axial force" },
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
];

/** Reads a value from a result by a dotted path such as "members.AB.end.5". */
export function pick(r: SaResult, path: string): number {
  let v: unknown = r;
  for (const k of path.split(".")) v = (v as Record<string, unknown>)?.[k];
  return typeof v === "number" ? v : NaN;
}
