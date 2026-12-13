// v2.26.0: Structural Analysis SA-13 - NSCP 2015 Section 208 static seismic forces (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.26.0",
  batch_name: "Structural Analysis seismic forces",
  notes: [
    "Seismic lateral forces by the NSCP 2015 Section 208 static force procedure: pick the zone, soil, fault source and distance, occupancy and frame system",
    "The base shear is worked out with all four limits (208-8 to 208-11), showing which one governs, with Ft at the top when T is above 0.7 s",
    "Period by Method A (Ct hn^¾) or Method B from the modal analysis, capped at 1.3 TA in zone 4 and 1.4 TA in zone 2",
    "The forces are spread up the height by weight × height and shared among the nodes of each level; the weight is the same as the modal analysis mass",
    "One button puts the forces in as load case E, so the LRFD and ASD combinations with E (both directions) use them",
    "A three-storey frame worked by hand and a ten-storey frame check every step. The printed calculation sheet adds a seismic section",
  ],
  clauses: [],
  entries: [],
};
export default batch;
