// v2.22.0: Structural Analysis SA-09 - RC beam design, NSCP 2015 Vol. 1 LRFD (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.22.0",
  batch_name: "Structural Analysis RC beam design",
  notes: [
    "RC beam design: every member with an RC rectangle gets bottom bars, top bars and stirrups designed for the worst LRFD combination, then checked for bending, shear and bar fit to NSCP 2015 Vol. 1",
    "Leave a box blank to have it designed, or type your own bars and spacing to check them",
    "Shear includes the member's axial force: compression raises the concrete share, tension lowers it",
    "A member with axial compression over 0.10 f'c Ag is flagged to be designed as a column",
    "The same section and bars give the same φMn and φVn as the Beam Optimizer and the STRUCTEST beam cards",
    "New example: a two-storey RC frame. The printed calculation sheet adds an RC beam design section",
  ],
  clauses: [],
  entries: [],
};
export default batch;
