// v2.27.0: Structural Analysis SA-14 - influence lines (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.27.0",
  batch_name: "Structural Analysis influence lines",
  notes: [
    "Influence lines: a 1 kN downward load moves along the beams (or any members you pick) and the frame is solved for each position",
    "Draw the line for a support reaction, a member's moment, shear or axial force at any section, or a node's movement",
    "Shows the largest and smallest ordinates with where the load sits, and the positive, negative and total areas, so a moving load or a patterned uniform load can be placed for the worst effect",
    "Checked against the textbook shapes for simple, two-span and cantilever beams, and against direct analyses with a full uniform load",
  ],
  clauses: [],
  entries: [],
};
export default batch;
