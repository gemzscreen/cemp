// v2.18.0: Structural Analysis SA-05 - section and material library, self-weight (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.18.0",
  batch_name: "Structural Analysis sections and self-weight",
  notes: [
    "Pick a member's section from a library instead of typing E, A and I: 11 common W shapes, the square tubes and round pipes from Truss Builder, and RC rectangles from 200×300 to 400×400 in f′c 21 and 28 MPa",
    "Concrete stiffness uses E = 4,700√f′c (NSCP 419.2.2.1); unit weights are 77 kN/m³ for steel and 23.6 kN/m³ for reinforced concrete (NSCP Table 204-1)",
    "Tick Include self-weight to add each member's own weight as a downward load; the total is shown beside the box",
    "W-shape properties come from nominal plate sizes with fillets ignored, 0.4% to 3.3% below the AISC tables on the safe side for deflection",
  ],
  clauses: [],
  entries: [],
};
export default batch;
