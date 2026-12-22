// v3.25.0: fixes from the browser audit (Night mode, blank inputs, over-reinforced beams, times, releases).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.25.0",
  batch_name: "Audit fixes: Night mode, calculators, dates",
  notes: [
    "Night mode is readable everywhere: buttons, table headings, result rows, practice cards, bills of materials and formulas",
    "Beam capacity (tool, Structural Analysis and Beam Optimizer): when the steel doesn't yield, Mn now uses the real steel stress instead of fy, which gave too high an answer",
    "Beam design tool: Bars fit in one layer is now a real check",
    "An empty or negative box in a calculator now says what to fill in, instead of showing Infinity or negative quantities",
    "Dates and times on projects, notes and history are in Brunei / Philippine time",
    "Admin: one button records all the releases that have no content to load",
  ],
  clauses: [],
  entries: [],
};
export default batch;
