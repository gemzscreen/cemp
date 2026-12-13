// v2.23.0: Structural Analysis SA-10 - RC column design, P-M interaction, NSCP 2015 Vol. 1 LRFD (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.23.0",
  batch_name: "Structural Analysis RC column design",
  notes: [
    "RC column design: every RC member that stands more upright than flat is designed as a tied column, with bars on each face and side and ties, for the worst LRFD combination",
    "The P-M interaction diagram is drawn for the chosen bars, with every combination's axial load and magnified moment marked on it",
    "Slender columns get the non-sway moment magnifier δns, with a minimum moment and a warning when the sway magnifier would be needed (that comes with P-Δ analysis in a later version)",
    "Shear uses the column's axial force, and bar ratio, bar spacing and tie spacing are checked",
    "Switch any RC member between beam and column design with one button; type k to change the effective length",
    "The same section and bars give the same φPn,max as the STRUCTEST column card. The printed calculation sheet adds an RC column design section",
  ],
  clauses: [],
  entries: [],
};
export default batch;
