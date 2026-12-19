// v3.6.0 (SA-18): Structural Analysis editor shell: toolbar, Model data panel beside the drawing, status bar.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.6.0",
  batch_name: "Structural Analysis editor shell",
  notes: [
    "Toolbar along the top of the Structural Analysis page, in groups: View, Draw, Properties, Conditions, Analyze, Results and File",
    "Model data panel beside the drawing with Nodes, Members, Materials, Sections, Supports and Loads tabs; it can be closed for a full-width drawing",
    "New Materials and Sections tabs list what the members use; \"Change all to\" swaps a section on every member that has it",
    "Status bar under the drawing: model size, selection, units and whether the model solved",
    "The analysis page uses a wider column (up to 1,560 px) so the editor has room",
  ],
  clauses: [],
  entries: [],
};
export default batch;
