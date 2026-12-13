// v2.17.0: Structural Analysis SA-04 - step-by-step working, saving, offline (code + one migration; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.17.0",
  batch_name: "Structural Analysis working and saving",
  notes: [
    "Structural Analysis now shows the working: degrees of freedom, each member's stiffness matrix in member and global axes, fixed-end forces, the assembled equations, displacements, reactions and member end forces, with proper maths formatting",
    "Name and save your models. They save to your account, or to this device when you're offline, and the model you were working on comes back when you reopen the page",
    "Download a model as a .json file and open it again later or on another device",
    "Save the Structural Analysis page for offline use; it runs entirely in the browser",
  ],
  clauses: [],
  entries: [],
};
export default batch;
