// v2.25.0: Structural Analysis SA-12 - modal (free vibration) analysis (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.25.0",
  batch_name: "Structural Analysis modal analysis",
  notes: [
    "Modal analysis: switch it on to get the frame's natural periods, frequencies and mode shapes",
    "Each mode shows how much of the frame's mass it moves in X and in Y, with running totals so you can see when 90 % is reached",
    "Mass comes from member self-weight and the downward part of the dead loads, plus a live load share you choose (for example 25 % for storage floors)",
    "Pick a mode to see its shape drawn on the frame, with its participation factors",
    "Periods match closed form for cantilevers, simply supported beams and 2, 3 and 5 storey shear buildings. The printed calculation sheet adds a modal analysis section",
  ],
  clauses: [],
  entries: [],
};
export default batch;
