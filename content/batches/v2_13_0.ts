// v2.13.0: Games - Pipe Puzzle (code + migration; this batch carries the release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.13.0",
  batch_name: "Pipe Puzzle",
  notes: [
    "New game: Pipe Puzzle. Size every trap arm, branch, stack and house drain, choose 2% or 1% slope and a sanitary tee or wye at each junction, then check the layout against the plumbing-code sizing rules",
    "Five levels: toilet and bath, kitchen and laundry, two-storey house, a duplex with only 0.30 m of fall to the sewer, and a walk-up stack where four water closets fit a 75 mm stack but not a 75 mm drain",
    "Checks follow the UPC fixture-unit tables (702.1, 703.2, 1002.2) and fitting and slope rules (706, 708.1) that the Revised National Plumbing Code is based on; verify against the RNPCP and the local AHJ",
    "Live ₱ meter from uPVC S-1000 pipe and fitting prices (Pakyawan Guide price list); 3★ within 2% of the cheapest passing layout. Playable offline; drawings stay light in Night mode",
  ],
  clauses: [],
  entries: [],
};
export default batch;
