// v2.15.0: Structural Analysis SA-02 - member loads, releases, N/V/M along members (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.15.0",
  batch_name: "Structural Analysis member loads",
  notes: [
    "The Structural Analysis engine now takes loads on members: uniform, partial and linearly varying distributed loads and point loads, in member or global directions (so self-weight on a sloping member works)",
    "Member ends can be pinned (moment releases): hinges inside frames, three-pinned portals, and members pinned at both ends that act as truss bars",
    "Axial force, shear, bending moment and deflection along every member, with the maximum and minimum and where they occur",
    "Checked against textbook results (fixed-fixed and propped beams under UDL, continuous beams, triangular and partial loads, a three-pinned portal, a two-bar truss) within 0.1%, and against an independent numpy model",
  ],
  clauses: [],
  entries: [],
};
export default batch;
