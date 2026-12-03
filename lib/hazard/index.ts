// v2.12.0 Spot the Hazard. Five site scenes drawn in SVG from simple parts (components/HazardHunt.tsx). Every item
// sits in a box [x, y, w, h] on an 800 × 460 canvas (ground lines are drawn by the scene); tapping a hazard finds it,
// tapping a safe item ("decoy") counts as a miss, tapping empty ground does nothing.
// Limits quoted are US OSHA 29 CFR 1926 (clause checked Dec 2026). PH sites: RA 11058 and its revised IRR,
// DOLE DO 252 s.2025, plus the OSH Standards construction rules; the UI shows a "verify" note for local limits.
export type Kind =
  | "worker" | "ladder" | "stepladder" | "rebar" | "cord" | "puddle" | "extinguisher" | "blocks" | "baseplate"
  | "planks" | "norail" | "rail" | "trench" | "spoil" | "pipes" | "bucket" | "cones" | "hole" | "cover" | "stack"
  | "lumber" | "sign" | "edge";
export type Item = {
  id: string; kind: Kind; box: [number, number, number, number];
  p?: Record<string, string | number | boolean | number[]>; // drawing props (hat, vest, harness, tied anchor [x,y], caps…)
  bg?: boolean;                                             // drawn but not tappable
  hazard?: { name: string; why: string; fix: string; ref: string };
  safe?: string;                                            // why this one is fine (shown on a wrong tap)
};
export type Scene = { id: number; name: string; blurb: string; ground: number; top: number; // top = first visible y (crops empty sky)
  deck?: [number, number, number]; wall?: [number, number, number, number]; items: Item[] };

const W = (o: Record<string, string | number | boolean | number[]>) => o;

export const SCENES: Scene[] = [
  { id: 1, top: 150, name: "Column pour", blurb: "Ground-floor columns are being poured next to a finished deck.", ground: 400, deck: [430, 770, 290],
    items: [
      { id: "ladder", kind: "ladder", box: [388, 290, 52, 110],
        hazard: { name: "Ladder does not reach above the landing", why: "The rails stop at the deck level, so there is nothing to hold when stepping on or off.", fix: "Extend the rails at least 0.9 m (3 ft) above the landing, or secure the top and add a grab rail.", ref: "OSHA 1926.1053(b)(1)" } },
      { id: "rebar", kind: "rebar", box: [120, 345, 44, 55], p: W({ caps: false }),
        hazard: { name: "Uncapped starter bars", why: "Exposed bar ends can impale a worker who trips or falls onto them.", fix: "Fit rebar caps or bend the bars over until they are covered by the next lift.", ref: "OSHA 1926.701(b)" } },
      { id: "rebar2", kind: "rebar", box: [205, 345, 44, 55], p: W({ caps: true }), safe: "These starter bars are capped." },
      { id: "nohat", kind: "worker", box: [560, 220, 30, 70], p: W({ hat: false, vest: true }),
        hazard: { name: "No hard hat", why: "Work is going on overhead and around the deck; a falling tool or bump can cause a head injury.", fix: "Hard hats on at all times inside the site boundary.", ref: "OSHA 1926.100(a)" } },
      { id: "ok1", kind: "worker", box: [282, 330, 30, 70], p: W({ hat: true, vest: true, boots: true }), safe: "Hard hat, vest and boots: properly dressed." },
      { id: "cord", kind: "cord", box: [480, 380, 230, 20], p: W({ damaged: true, wet: true }),
        hazard: { name: "Taped cord lying in water", why: "A damaged, taped extension cord in a puddle can energise the water and anyone stepping in it.", fix: "Take the cord out of service, use a GFCI-protected supply and keep cords off wet ground.", ref: "OSHA 1926.416(e)(1); 1926.404(b)(1)" } },
      { id: "ext", kind: "extinguisher", box: [40, 360, 20, 40], safe: "Fire extinguisher in place and visible." },
    ] },
  { id: 2, top: 120, name: "Sewer trench", blurb: "A 1.8 m deep trench for the sewer line, dug by excavator.", ground: 330,
    items: [
      { id: "trench", kind: "trench", box: [258, 330, 86, 72], p: W({ shored: false }),
        hazard: { name: "Unshored trench over 1.5 m deep", why: "Vertical soil walls this deep can collapse with no warning onto the worker inside.", fix: "Slope or bench the sides, or install trench boxes or shoring designed for the soil.", ref: "OSHA 1926.652(a)(1)" } },
      { id: "spoil", kind: "spoil", box: [344, 296, 84, 34],
        hazard: { name: "Spoil pile at the trench edge", why: "Soil heaped at the edge loads the trench wall and can roll back in.", fix: "Keep spoil and equipment at least 0.61 m (2 ft) back from the edge, or retain it.", ref: "OSHA 1926.651(j)(2)" } },
      { id: "pipes", kind: "pipes", box: [60, 286, 96, 44], p: W({ chocks: false }),
        hazard: { name: "Pipe stack not chocked", why: "Round pipes stacked without chocks can roll toward the trench and the people near it.", fix: "Chock or rack the bottom row and keep the stack well back from the edge.", ref: "OSHA 1926.250(a)(1)" } },
      { id: "bucket", kind: "bucket", box: [400, 180, 80, 150],
        hazard: { name: "Worker under the excavator bucket", why: "A loaded bucket or a dropped load can strike the worker standing below it.", fix: "Nobody under the bucket or load; keep a banksman and a marked exclusion zone.", ref: "OSHA 1926.651(e)" } },
      { id: "tladder", kind: "ladder", box: [300, 290, 24, 112], p: W({ vertical: true }), safe: "Exit ladder in the trench, extending above the edge." },
      { id: "cones", kind: "cones", box: [176, 300, 66, 30], safe: "Cones and barrier tape keep people back from the edge." },
    ] },
  { id: 3, top: 36, name: "Facade scaffold", blurb: "A three-lift tube scaffold against a new block wall.", ground: 400, wall: [610, 60, 190, 340],
    items: [
      { id: "blocks", kind: "blocks", box: [292, 372, 36, 28],
        hazard: { name: "Scaffold leg on hollow blocks", why: "Concrete hollow blocks can crack or shift under a loaded leg and topple the scaffold.", fix: "Stand every leg on a base plate and mud sill on firm, level ground.", ref: "OSHA 1926.451(c)(2)(ii)" } },
      { id: "plate", kind: "baseplate", box: [414, 386, 36, 14], safe: "Base plate on a timber mud sill: correct footing." },
      { id: "plate2", kind: "baseplate", box: [532, 386, 36, 14], bg: true },
      { id: "gap", kind: "planks", box: [312, 192, 236, 10], p: W({ gap: 430 }),
        hazard: { name: "Gap in the platform planks", why: "A missing plank leaves a hole a worker can step or fall through.", fix: "Fully plank every working platform; gaps no wider than about 25 mm (1 in).", ref: "OSHA 1926.451(b)(1)" } },
      { id: "norail", kind: "norail", box: [306, 60, 248, 42],
        hazard: { name: "No guardrail on the top lift", why: "The top platform is over 3 m up with open sides and no fall arrest.", fix: "Fit top rail, mid rail and toe boards on open sides above 3 m (10 ft), or use personal fall arrest.", ref: "OSHA 1926.451(g)(1), (g)(4)" } },
      { id: "climb", kind: "worker", box: [352, 214, 30, 70], p: W({ hat: true, vest: true, pose: "climb" }),
        hazard: { name: "Climbing the cross braces", why: "Braces are not built as a ladder; a foot can slip and the brace can be dislodged.", fix: "Use the access ladder or stair tower.", ref: "OSHA 1926.451(e)(1)" } },
      { id: "tied", kind: "worker", box: [476, 132, 30, 70], p: W({ hat: true, vest: true, harness: true, anchor: [520, 104] }), safe: "Harness clipped to an anchor above: fall arrest in use." },
      { id: "access", kind: "ladder", box: [568, 70, 28, 330], p: W({ vertical: true }), safe: "Proper access ladder fixed to the scaffold." },
    ] },
  { id: 4, top: 110, name: "Second-floor slab", blurb: "Blockwork is starting on the newly stripped 2F slab.", ground: 430, deck: [90, 720, 250],
    items: [
      { id: "edge", kind: "edge", box: [700, 160, 40, 90],
        hazard: { name: "Open slab edge, no guardrail", why: "The edge is 3 m above the ground with nothing to stop a fall.", fix: "Install a guardrail (top rail about 1.07 m high plus mid rail) or use personal fall arrest.", ref: "OSHA 1926.501(b)(1); 1926.502(b)" } },
      { id: "untied", kind: "worker", box: [604, 180, 30, 70], p: W({ hat: true, vest: true, harness: true }),
        hazard: { name: "Harness worn but not tied off", why: "A harness only works when the lanyard is clipped to an anchor.", fix: "Clip on to a rated anchor before going near the open edge.", ref: "OSHA 1926.501(b)(1); 1926.502(d)" } },
      { id: "stack", kind: "stack", box: [652, 196, 44, 54],
        hazard: { name: "Blocks stacked at the edge", why: "Material at an unguarded edge can be knocked off onto people below.", fix: "Store material at least 3 m (10 ft) from an exterior edge without a wall.", ref: "OSHA 1926.250(b)(1)" } },
      { id: "hole", kind: "hole", box: [388, 236, 52, 14],
        hazard: { name: "Uncovered floor opening", why: "A worker carrying blocks can step straight into the hole.", fix: "Cover with a secured cover marked HOLE or COVER, strong enough for twice the load, or guardrail it.", ref: "OSHA 1926.501(b)(4); 1926.502(i)" } },
      { id: "cover", kind: "cover", box: [242, 232, 60, 18], safe: "Secured cover marked HOLE: correct." },
      { id: "rail", kind: "rail", box: [70, 200, 44, 50], safe: "Guardrail on this edge." },
      { id: "ok", kind: "worker", box: [170, 180, 30, 70], p: W({ hat: true, vest: true, harness: true, anchor: [140, 150] }), safe: "Tied off and wearing full PPE." },
    ] },
  { id: 5, top: 30, name: "Fit-out works", blurb: "Ceiling and wall works inside the finished shell.", ground: 400, wall: [0, 40, 800, 30],
    items: [
      { id: "topstep", kind: "stepladder", box: [120, 230, 60, 170], p: W({ top: true }),
        hazard: { name: "Standing on the stepladder's top step", why: "The top step has nothing to hold and the ladder tips easily.", fix: "Use a taller ladder or a mobile platform; never stand on the top or top step.", ref: "OSHA 1926.1053(b)(13)" } },
      { id: "grind", kind: "worker", box: [330, 330, 30, 70], p: W({ hat: true, vest: true, tool: "grinder", goggles: false }),
        hazard: { name: "Grinding without eye protection", why: "Grinding throws sparks and fragments straight at the face.", fix: "Safety glasses with a face shield for grinding.", ref: "OSHA 1926.102(a)(1)" } },
      { id: "okgrind", kind: "worker", box: [610, 330, 30, 70], p: W({ hat: true, vest: true, tool: "grinder", goggles: true }), safe: "Grinding with goggles on." },
      { id: "scrap", kind: "lumber", box: [430, 384, 120, 16], p: W({ nails: true }),
        hazard: { name: "Scrap timber with protruding nails", why: "Loose boards with nails up cause puncture wounds and trips.", fix: "Pull or bend the nails and clear scrap from work areas as you go.", ref: "OSHA 1926.25(a)" } },
      { id: "cord5", kind: "cord", box: [190, 386, 130, 14], p: W({ damaged: true }),
        hazard: { name: "Frayed extension cord", why: "Damaged insulation exposes live conductors.", fix: "Remove from service; use cords in good condition on a GFCI supply.", ref: "OSHA 1926.416(e)(1)" } },
      { id: "neat", kind: "stack", box: [690, 352, 60, 48], p: W({ boards: true }), safe: "Boards stacked low and stable, away from walkways." },
      { id: "ext5", kind: "extinguisher", box: [770, 360, 20, 40], safe: "Fire extinguisher where hot work is going on." },
    ] },
];

export const sceneById = (id: number) => SCENES.find((s) => s.id === id) ?? SCENES[0];
export const hazardsOf = (s: Scene) => s.items.filter((i) => i.hazard);

/** 3★ all hazards and ≤ 1 miss; 2★ at most one hazard missed and ≤ 3 misses; 1★ at least half found. */
export function stars(total: number, found: number, misses: number) {
  if (found >= total && misses <= 1) return 3;
  if (found >= total - 1 && misses <= 3) return 2;
  if (found * 2 >= total) return 1;
  return 0;
}
export const VERIFY_NOTE = "Limits quoted are US OSHA 29 CFR 1926. On PH sites follow RA 11058, its revised IRR (DOLE DO 252 s.2025) and the OSH Standards; check local limits in your Construction Safety and Health Program.";
