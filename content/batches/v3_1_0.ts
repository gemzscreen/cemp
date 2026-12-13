// v3.1.0: Structural Analysis SA-16 - rotating 3D viewer (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.1.0",
  batch_name: "Structural Analysis 3D viewer",
  notes: [
    "The 3D models now turn: drag with a mouse or one finger, pinch or scroll to zoom, or use the arrow keys",
    "Quick views for 3D, front, plan and side, and a reset",
    "Colour members by main bending, sideways bending, torsion, axial force or movement, with the deflected shape over the original",
    "Click or tap a member, in the drawing or the table, to see its forces at both ends and its largest values",
    "Drawn in plain SVG, so it needs no new package and works on phones",
  ],
  clauses: [],
  entries: [],
};
export default batch;
