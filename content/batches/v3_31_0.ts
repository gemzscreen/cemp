// v3.31.0: plumbing sizing estimators (app only, nothing to load).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.31.0",
  batch_name: "Plumbing sizing estimators",
  notes: [
    "Estimate → Plumbing has two new calculators: sanitary drainage sizing and cold-water supply sizing",
    "Sanitary drainage: fixture counts per floor give the drainage fixture units, then the branch, soil stack and building drain sizes (UPC Tables 702.1, 703.2), the trap arm check (Table 1002.2) and the fall; the bill lists uPVC pipe, wyes, traps, cleanouts and solvent cement",
    "Water supply: fixture counts, meter pressure, rise and longest run give the building supply, main and fixture branch sizes (UPC Tables 610.3 and 610.4, ¾″ meter); the bill lists PPR pipe, tees, elbows, adaptors and the main valve",
    "Both use the Pipe Puzzle tables, so the game and the tools always agree; add the result to a project to price it. Sizes follow the UPC on which the RNPCP is based: verify against the RNPCP edition and the water district",
  ],
  clauses: [],
  entries: [],
};
export default batch;
