// v3.4.0: Structural Analysis audit fixes - steel: design wall thickness, slender tube flange, Cb limit, Direct Analysis Method, NSCP clause numbers.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.4.0",
  batch_name: "Structural Analysis steel fixes",
  notes: [
    "Steel member forces now come from the Direct Analysis Method (NSCP 2015 Appendix A-7): second-order analysis, notional loads 0.002Yi, stiffness 0.8EA and 0.8τbEI, K = 1",
    "Square tubes and pipes are checked with the design wall thickness 0.93t (NSCP 503.1)",
    "A slender square-tube flange in bending uses the effective section modulus (NSCP 506.7) instead of 0.8FyS",
    "Cb is limited to 3.0 (NSCP eq. 506.1-1)",
    "Steel checks cite NSCP 2015 section numbers (504 to 508), which follow AISC 360-05",
  ],
  clauses: [],
  entries: [],
};
export default batch;
