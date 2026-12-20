// v3.16.0 (SA-28): second-order (P-Δ) analysis and buckling in 3D.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.16.0",
  batch_name: "Structural Analysis: P-Δ and buckling in 3D",
  notes: [
    "Second-order (P-Δ) analysis in 3D: every LRFD combination solved again with the stiffness lost to axial compression, with sway in X and Z, until the forces settle",
    "Elastic buckling load factor λ in 3D for every LRFD combination, with the sway amplification beside the 1/(1 − 1/λ) estimate",
    "Option to reduce stiffness as the codes ask (steel 0.8 EA and EI, AISC 360 C2.3; RC columns 0.70 Ig and beams 0.35 Ig, NSCP 406.6.3.1.1) and to use the second-order forces in the envelope and steel checks",
  ],
  clauses: [],
  entries: [],
};
export default batch;
