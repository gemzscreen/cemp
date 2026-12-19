// v3.7.0 (SA-19): draw the frame on the canvas: snap grid, Node and Member tools, Move (drag, pan, zoom), Delete, Undo/Redo.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.7.0",
  batch_name: "Structural Analysis: draw on the canvas",
  notes: [
    "Draw tools on the Structural Analysis toolbar: Select, Move, Node and Member. Tap the canvas to place nodes; tap two nodes or grid points to draw a member, and keep tapping to draw a chain (Esc to stop)",
    "Snap grid of 0.1 to 5 m (on by default), snapping to nodes nearby; zoom with the mouse wheel or the + and − buttons, Fit to see the whole model",
    "Move tool: drag a node to move it, drag the background to pan, tap to select",
    "Edit group: Undo, Redo and Delete, with Ctrl+Z, Ctrl+Y and the Delete key; table edits, examples and opened models can be undone too",
    "New members copy the section of the last member drawn",
  ],
  clauses: [],
  entries: [],
};
export default batch;
