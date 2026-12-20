// v3.24.0 (SA-35): NSCP 2015 Section 207 wind loads in 3D.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.24.0",
  batch_name: "Structural Analysis: wind loads in 3D (NSCP 207)",
  notes: [
    "A wind panel in the 3D editor works out the wall forces of a building by the directional procedure of NSCP 2015 Sec. 207B: qz = 0.613 Kz Kzt Kd V², windward and leeward Cp, G = 0.85, the 0.77 kPa minimum",
    "The forces go in as load case W, one force per node at each level, and print on the calc sheet and go into the Excel file",
  ],
  clauses: [],
  entries: [],
};
export default batch;
