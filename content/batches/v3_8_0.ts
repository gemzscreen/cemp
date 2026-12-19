// v3.8.0 (SA-20): supports and loads placed on the canvas.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.8.0",
  batch_name: "Structural Analysis: supports and loads on the canvas",
  notes: [
    "Support tool: pick Fixed, Pinned, Roller (holds Y), Roller (holds X) or Take off, then tap nodes",
    "Load tool: a load at a node (Fx, Fy, Mz), a point load on a member where you tap, or a distributed load over the whole member or part of it, uniform or trapezoidal, in any direction and load case",
    "Loads are drawn on the canvas as arrows with their size and case",
  ],
  clauses: [],
  entries: [],
};
export default batch;
