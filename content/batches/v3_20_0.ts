// v3.20.0 (SA-31): RC beam and column design in 3D.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.20.0",
  batch_name: "Structural Analysis: RC design in 3D",
  notes: [
    "RC beams in the 3D editor are designed for Mz and Vy as on the 2D page, with the torsion threshold of NSCP 2015 422.7.1",
    "RC columns are designed about both axes, each with its own moment magnifier (406.6.4), with biaxial bending by the reciprocal load method (Pu ≥ 0.1 f'c Ag) or the straight-line interaction below it",
    "A new 3D example: an RC building with wind in X and earthquake in Z",
  ],
  clauses: [],
  entries: [],
};
export default batch;
