// v3.12.0 (SA-24): point, partial and trapezoidal member loads, member end pins and self-weight in 3D.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.12.0",
  batch_name: "Structural Analysis: loads, pins and self-weight in 3D",
  notes: [
    "3D member loads can now be a point load anywhere along the member, or a partial or varying (trapezoidal) load, in member or global axes",
    "Pin a 3D member at either end to release its bending moments there, like a simple beam-to-column connection",
    "Self-weight in 3D as dead load, from each member's unit weight (steel 77, concrete 23.6 kN/m³)",
    "Copy my 2D model now brings across hinges, point and partial loads and self-weight, so the 3D answers match 2D",
    "New built-in 3D model: a one-bay frame with pinned beams, a point load, a partial load and a triangular load",
  ],
  clauses: [],
  entries: [],
};
export default batch;
