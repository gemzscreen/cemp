// v3.3.0: Structural Analysis audit fixes - seismic combinations, NSCP 2015 code tables, cracked RC, drift, minimum beam depth.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.3.0",
  batch_name: "Structural Analysis seismic and code table fixes",
  notes: [
    "Earthquake combinations now use E = ρEh + Ev (NSCP 208.6.1): vertical part Ev = 0.5CaID on the dead load and the redundancy factor ρ, set from the seismic panel",
    "Allowable stress combination 203-13 now includes roof live load; the alternate ASD combinations 203-16 to 203-18 can be added",
    "R values corrected from Tables 208-11A and 208-11B; intermediate and ordinary moment frames are refused in zone 4",
    "Ca for soil SE in zone 4 corrected to 0.44Na (Table 208-7)",
    "Earthquake combinations and the modal periods use cracked concrete stiffness (0.70 columns, 0.35 beams)",
    "New storey drift check (0.7RΔs against 0.025h or 0.020h) and static-procedure limits",
    "Accidental torsion (5% of the building width) in the 3D preview",
    "RC beams are checked against the Table 409.3.1.1 minimum depth",
  ],
  clauses: [],
  entries: [],
};
export default batch;
