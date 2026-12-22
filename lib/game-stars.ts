// v3.32.0: stars earned and available per game, for the dashboard, the subject pages and the games hub. Three stars a level.
import { LEVELS } from "@/lib/truss/levels";
import { CPM_LEVELS } from "@/lib/cpm/levels";
import { BEAM_LEVELS } from "@/lib/beam";
import { QTY_LEVELS } from "@/lib/qty";
import { SCENES } from "@/lib/hazard";
import { PIPE_LEVELS } from "@/lib/pipe";
import { SUPPLY_LEVELS } from "@/lib/pipe/supply";
import { SPLICE_LEVELS } from "@/lib/splice";

const N: Record<string, number> = {
  truss: LEVELS.length, cpm: CPM_LEVELS.length, beam: BEAM_LEVELS.length, qty: QTY_LEVELS.length,
  hazard: SCENES.length, pipe: PIPE_LEVELS.length + SUPPLY_LEVELS.length, splice: SPLICE_LEVELS.length,
};
export function gameStars(bests: { game: string; stars: number | null }[] | null) {
  const got: Record<string, number> = {};
  for (const b of bests ?? []) got[b.game] = (got[b.game] ?? 0) + Number(b.stars ?? 0);
  return (slug: string) => ({ got: got[slug] ?? 0, max: (N[slug] ?? 0) * 3, levels: N[slug] ?? 0 });
}
