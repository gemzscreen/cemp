// v2.21.0: Structural Analysis SA-08 - steel member checks, NSCP 2015 Ch. 5 / AISC 360-10 LRFD (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.21.0",
  batch_name: "Structural Analysis steel member checks",
  notes: [
    "Steel design checks: every W shape, square tube and pipe member is checked for tension, compression, bending, shear and combined axial and bending over all LRFD combinations, to NSCP 2015 Chapter 5 (AISC 360-10)",
    "Each member shows its governing combination and ratio; tap the ratio for the clause-by-clause working",
    "Set the in-plane K factor, the out-of-plane brace spacing and the unbraced length for bending per member; blank uses the member length",
    "Pick ASTM A36 or A572 Gr 50 for W shapes; tubes and pipes use the Truss Builder grades, and give the same capacities as the Truss Builder checks",
    "The printed calculation sheet adds a steel checks section with the working for each member",
  ],
  clauses: [],
  entries: [],
};
export default batch;
