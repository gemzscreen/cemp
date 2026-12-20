// v3.23.0 (SA-34): torsional amplification Ax and orthogonal effects in 3D.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.23.0",
  batch_name: "Structural Analysis: torsional amplification and orthogonal effects in 3D",
  notes: [
    "The ±5 % accidental torsion in 3D is multiplied by Ax = (δmax / 1.2δavg)², 1 to 3.0 (NSCP 2015 eq. 208-7), at levels that are torsionally irregular, with a table of the end drifts per level",
    "The 3D seismic panel can add 30 % of the forces along the other direction, either way, to the forces put in as load case E (orthogonal effects, 208.7.1)",
  ],
  clauses: [],
  entries: [],
};
export default batch;
