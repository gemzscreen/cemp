// v3.28.0: Pipe Puzzle water-supply levels (app only, nothing to load).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.28.0",
  batch_name: "Pipe Puzzle: water supply",
  notes: [
    "Pipe Puzzle has four water-supply levels (6 to 9): size the cold-water pipes from the meter to every fixture",
    "Each pipe is sized by the fixture units it carries, the pressure left at the highest fixture and the longest run from the meter (UPC Tables 610.3 and 610.4, ¾″ meter; verify against the RNPCP)",
    "The sizing table is in the game, with the pressure range and length column for the level picked out",
    "Pipe prices are PPR PN20 from the Pakyawan Guide price list; check them against a current canvass",
  ],
  clauses: [],
  entries: [],
};
export default batch;
