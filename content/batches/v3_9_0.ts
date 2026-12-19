// v3.9.0 (SA-21): 3D editing and saving, with a 2D / 3D switch.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.9.0",
  batch_name: "Structural Analysis: edit and save 3D models",
  notes: [
    "A 2D frame / 3D frame switch at the top of Structural Analysis; the page remembers your choice",
    "3D editor tables: nodes (X, Y up, Z in m), members with a library section or your own E, G, A, Iz, Iy, J and roll, supports (Fixed, Pinned, Roller or any of the six movements), node loads and uniform member loads by load case",
    "Start from a built-in 3D model, a new model, or a copy of your 2D model",
    "Save 3D models to your account, this device or a .json file, the same as 2D models",
  ],
  clauses: [],
  entries: [],
};
export default batch;
