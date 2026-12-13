// v2.20.0: Structural Analysis SA-07 - Excel export and printed calculation sheet (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.20.0",
  batch_name: "Structural Analysis Excel export and calculation sheet",
  notes: [
    "Download Excel: the model, loads, each load case's reactions, every combination and the results in one workbook, with lengths, weights, load totals and combination reactions as live formulas you can check",
    "Change a blue factor in the Combinations sheet and its reactions update",
    "Print calculation sheet: an A4 sheet with a title block, method and units, the model drawing and tables, the load combinations and the results you picked on the page",
    "The sheet leaves Prepared by and Checked by blank for signatures",
  ],
  clauses: [],
  entries: [],
};
export default batch;
