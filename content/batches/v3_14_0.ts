// v3.14.0 (SA-26): undo and quick setup in 3D.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.14.0",
  batch_name: "Structural Analysis: undo and quick setup in 3D",
  notes: [
    "Undo and Redo in the 3D editor (buttons, Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z): every tap, drag, table edit, Copy floor up, grid frame and opened model can be undone",
    "Support tool on the 3D view: tap a node to give it a fixed, pinned or roller support, or take it off",
    "Load tool on the 3D view: tap a node for a force, or a member for a uniform load along its length, in a global direction and load case; node loads show as arrows and loaded members dashed",
    "Make a grid frame: bays along X and Z and storey heights in m, column and beam sections, fixed or pinned bases, beam loads by case, wind per floor and self-weight",
  ],
  clauses: [],
  entries: [],
};
export default batch;
