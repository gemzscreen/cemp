// v2.19.0: Structural Analysis SA-06 - load cases, NSCP 2015 load combinations, envelopes (code only; release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.19.0",
  batch_name: "Structural Analysis load cases and combinations",
  notes: [
    "Put every load in a case: D dead, L live, Lr roof live, W wind or E earthquake; self-weight counts as dead load",
    "The page builds the NSCP 2015 basic combinations for your loads: LRFD (Sec. 203.3.1) and ASD (Sec. 203.4.1), with the f₁ choice for public assembly, heavy live loads and garages",
    "Wind and earthquake are also checked acting the other way unless you untick it; combinations that come out the same for your loads are listed once",
    "See results for one load case, one combination, or the LRFD or ASD envelope: max and min diagrams, with the governing combination beside every design value",
  ],
  clauses: [],
  entries: [],
};
export default batch;
