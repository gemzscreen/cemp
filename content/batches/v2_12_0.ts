// v2.12.0: Games - Spot the Hazard (code + migration; this batch carries the release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.12.0",
  batch_name: "Spot the Hazard",
  notes: [
    "New game: Spot the Hazard. Five site scenes (column pour, sewer trench, facade scaffold, second-floor slab, fit-out) with four hazards each: tap the unsafe acts and conditions; tapping something safe counts as a miss",
    "Every hazard shows why it is dangerous, the fix and the OSHA 29 CFR 1926 clause, with a note to check local limits under RA 11058 and DOLE DO 252 s.2025",
    "Stars: 3★ all found with at most one miss, 2★ one left or up to three misses, 1★ half found; best time per scene",
    "Games hub and dashboard count the new stars; playable offline; scenes stay light in Night mode",
  ],
  clauses: [],
  entries: [],
};
export default batch;
