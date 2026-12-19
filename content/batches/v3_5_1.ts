// v3.5.1: Structural Analysis fixes from Gemz's review: tick boxes, the Save button, file buttons, E combinations
// shown with cracked RC, design settings kept on save.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.5.1",
  batch_name: "Structural Analysis page fixes",
  notes: [
    "Tick boxes sit beside their labels again across the app (the modal, second-order, seismic and influence panels, the password and rate forms)",
    "The Save button on the Structural Analysis page shows its text (it was white on white); selected buttons in toolbars and in Night mode are dark again",
    "Open saved… and Upload .json replace Open… and Open a file, so the two ways of opening a model are clear",
    "A combination or load case with E is shown with RC members cracked (NSCP 208.6.2), the same as the envelope, design checks and Excel; the workbook gets a cracked block of case reactions for those combinations",
    "Ev, ρ, the alternate ASD combinations and the cracked-RC switch are kept when a model is saved, reloaded or downloaded",
  ],
  clauses: [],
  entries: [],
};
export default batch;
