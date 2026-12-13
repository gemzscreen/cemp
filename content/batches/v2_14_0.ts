// v2.14.0: Structural Analysis SA-01 - 2D frame engine (code only; this batch carries the release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.14.0",
  batch_name: "Structural Analysis engine",
  notes: [
    "Groundwork for the new Structural Analysis module: a 2D frame solver (direct stiffness, 3 degrees of freedom per joint) for beams, portals and continuous spans",
    "Supports can be fixed, pinned, rollers or springs; loads are joint forces and moments for now. Member loads, the analysis page and N/V/M diagrams follow in the next releases",
    "Checked against textbook formulas (cantilever, simply supported, fixed-fixed, two-span beam, portal sway, spring base, inclined member) within 0.1%, and against an independent numpy solve",
  ],
  clauses: [],
  entries: [],
};
export default batch;
