// v2.16.0: Structural Analysis SA-03 - the /analysis page (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.16.0",
  batch_name: "Structural Analysis page",
  notes: [
    "New Structural Analysis page (dashboard tile and Library menu): build a 2D frame, beam or truss in tables of nodes, members, supports and loads, and see it drawn as you type",
    "Results update on every change: support reactions, node movements, and for each member the axial force, largest shear, largest sagging and hogging moments with where they occur, and the largest deflection",
    "Switch the drawing between the model, the deflected shape (auto-magnified) and the axial, shear and bending moment diagrams, with the moment drawn on the tension side",
    "Eight worked examples to start from: simply supported beams with point and partial loads, a propped cantilever, a two-span beam, a sway portal, a three-pinned portal, a sloping rafter and a two-bar truss",
    "Inputs in kN, m, kN/m and kN·m; supports can be fixed, pinned or rollers; member ends can be pinned. Runs in your browser; saving and step-by-step working come next",
  ],
  clauses: [],
  entries: [],
};
export default batch;
