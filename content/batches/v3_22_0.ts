// v3.22.0 (SA-33): Direct Analysis Method in 3D.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.22.0",
  batch_name: "Structural Analysis: Direct Analysis Method in 3D",
  notes: [
    "Steel checks in the 3D editor can use the Direct Analysis Method of NSCP 2015 Appendix A-7, as the 2D page does: second-order analysis, notional loads 0.002Yi, 0.8EA and 0.8τbEI, K = 1",
    "Gravity-only combinations run with the notional loads in +X, −X, +Z and −Z",
    "Fix: the 3D steel interaction no longer shows an empty ratio when the axial force passes the weak-axis buckling load with no weak-axis moment",
  ],
  clauses: [],
  entries: [],
};
export default batch;
