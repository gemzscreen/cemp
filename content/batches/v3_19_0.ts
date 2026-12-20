// v3.19.0 (SA-36): influence lines tidy-up.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.19.0",
  batch_name: "Structural Analysis: influence lines tidy-up",
  notes: [
    "The influence line panel's settings (response, component, node or member, section, load path) are saved with the model",
    "Type your own moving load P and uniform load w to get the largest and smallest effect, with w placed only where the line has the sign wanted (pattern live load)",
    "The influence line goes on the printed calc sheet and in the Excel file, where P and w are input cells and the effects recalculate",
  ],
  clauses: [],
  entries: [],
};
export default batch;
