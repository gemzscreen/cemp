// v2.24.0: Structural Analysis SA-11 - P-Δ second-order analysis and elastic buckling (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.24.0",
  batch_name: "Structural Analysis P-Δ and buckling",
  notes: [
    "Second-order (P-Δ) analysis: switch it on to re-solve every LRFD combination with the frame's axial forces stiffening or softening it, until the forces settle",
    "Buckling load factor λ for each combination, with the first buckled shape drawn; λ below 1 means the frame buckles under those loads",
    "Each combination shows how much the sway grows (amplification) next to the simple estimate 1/(1 − 1/λ)",
    "Reduced stiffness for the second-order run is on by default: steel 0.8E, RC columns 0.7Ig and RC beams 0.35Ig",
    "Tick one box to design steel members and RC columns with the second-order forces; the sway factors B2 and δs are then not applied",
    "Euler loads for the four standard end conditions come out within 1%, and the sway amplification of a portal frame within 3% of the code's B2 estimate. The printed calculation sheet adds a second-order section",
  ],
  clauses: [],
  entries: [],
};
export default batch;
