// v3.0.0: Structural Analysis SA-15 - 3D frame engine (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.0.0",
  batch_name: "Structural Analysis 3D frame engine",
  notes: [
    "A 3D frame engine: six movements at every node, bending about both member axes, torsion, and pin-ended truss bars",
    "Uniform member loads along the member's own axes or the global axes, joint loads and moments, fixed and spring supports",
    "The stiffness is renumbered to keep it narrow and solved as a band, so space frames of a few thousand unknowns solve in the browser",
    "A 3D preview on the Structural Analysis page with three built-in models: an L-shaped balcony beam, a tripod and a 3-storey space frame",
    "Checked against closed forms (biaxial bending, torsion, a grillage, a space truss), against the 2D engine, and by an independent numpy solve",
  ],
  clauses: [],
  entries: [],
};
export default batch;
