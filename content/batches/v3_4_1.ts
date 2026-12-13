// v3.4.1: Structural Analysis audit fixes - RC columns: (EI)eff from βdns, tie size check.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.4.1",
  batch_name: "Structural Analysis RC column fixes",
  notes: [
    "RC column moment magnifier uses (EI)eff = 0.4EcIg/(1 + βdns) with βdns from the dead load of each combination (NSCP 2015 eq. 406.6.4.4.4a) instead of a fixed 0.25EcIg",
    "RC column detailing checks the tie size: 10 mm around bars up to 32 mm, 12 mm around 36 mm and larger (NSCP 425.7.2.2)",
  ],
  clauses: [],
  entries: [],
};
export default batch;
