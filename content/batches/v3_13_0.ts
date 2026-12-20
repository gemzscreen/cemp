// v3.13.0 (SA-25): draw a 3D model on the 3D view.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.13.0",
  batch_name: "Structural Analysis: draw on the 3D view",
  notes: [
    "Draw on the 3D view: pick a working plane (a floor at a level, or a wall at a Z or an X) and a snap grid",
    "Tools: Node (tap to place), Member (tap two nodes or grid points, keeps drawing from the last one), Move (drag a node along the plane) and Delete",
    "Drag the background to turn the view with any tool; a plane seen edge-on asks you to turn the view first",
    "Copy floor up: copies a floor's nodes, beams and their loads up by a storey height, with columns joining each node to the one below",
  ],
  clauses: [],
  entries: [],
};
export default batch;
