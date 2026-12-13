// v3.2.0: Structural Analysis SA-17 - 3D load cases, combinations and steel checks (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.2.0",
  batch_name: "Structural Analysis 3D loads and design",
  notes: [
    "3D loads now carry a load case (dead, live, roof live, wind, earthquake), as in 2D",
    "Pick one load case or any NSCP 2015 LRFD or ASD combination to see in the 3D viewer",
    "Envelope over all combinations: axial force, both bending moments and the combination that governs",
    "Steel checks about both axes: the 2D strong-axis checks plus weak-axis bending (F6), weak-axis shear (G6) and H1-1 with both moments",
    "A new built-in steel building (W10x33 columns, W12x35 beams) with wind in one direction and earthquake in the other",
    "Checked: 2D models and validation cases built in 3D give the same answers, combinations and steel ratios",
  ],
  clauses: [],
  entries: [],
};
export default batch;
