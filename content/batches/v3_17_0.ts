// v3.17.0 (SA-29): modal analysis and NSCP 208 seismic forces in 3D.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.17.0",
  batch_name: "Structural Analysis: modal and seismic in 3D",
  notes: [
    "Modal analysis in the 3D editor: periods, frequencies and the effective mass in X, Y and Z for each mode, with running totals",
    "NSCP 2015 Section 208 static lateral forces in 3D, along X or along Z: base shear with its limits, Method A or Method B (modal) period, storey forces and storey drift",
    "Put the seismic forces in as load case E, with Ev and ρ for the earthquake combinations; putting them in again replaces them, and they can be taken out",
  ],
  clauses: [],
  entries: [],
};
export default batch;
