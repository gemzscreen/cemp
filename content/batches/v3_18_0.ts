// v3.18.0 (SA-30): response spectrum analysis in 3D.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.18.0",
  batch_name: "Structural Analysis: response spectrum in 3D",
  notes: [
    "Response spectrum analysis in the 3D seismic panel (NSCP 2015 Sec. 208.5.3): the Figure 208-3 design spectrum, the modes of the cracked structure, storey shears combined by CQC with 5 % damping",
    "The dynamic base shear is raised, when needed, to 90 % of the static base shear for a regular structure or 100 % for an irregular one, and the storey forces can be put in as load case E with the drift worked out",
    "The 3D modal and seismic panel settings are saved with the 3D model",
  ],
  clauses: [],
  entries: [],
};
export default batch;
