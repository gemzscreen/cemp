// v2.11.0: Games - Guess the Quantity (code + migration; this batch carries the release notes).
import type { Batch } from "../types";
const batch: Batch = {
  version: "v2.11.0",
  batch_name: "Guess the Quantity",
  notes: [
    "New game: Guess the Quantity. Ten real jobs (slab, CHB wall, plaster, footings, columns, tie beam, tiles, ceiling, water tank, septic tank): read the facts and the sketch, guess one quantity",
    "The answer comes from CEMP's own estimators with the full working and bill of materials, so the game always matches the Estimate tools",
    "Stars for closeness: 3★ within 5%, 2★ within 15%, 1★ within 30% (whole-unit margin for small counts); the hint shows the key factors and a rule of thumb but caps the level at 2★",
    "Games hub and dashboard count the new stars; playable offline like the other games",
  ],
  clauses: [],
  entries: [],
};
export default batch;
