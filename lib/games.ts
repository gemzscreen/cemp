// Games registry (v2.1.0): the /games hub and the dashboard card read from here. Add a game = add a row (+ its route).
export type Game = { slug: string; name: string; blurb: string; href?: string; live: boolean; icon: "truss" | "splice" | "pipe" | "qty" | "cpm" | "hazard" | "beam" };

export const GAMES: Game[] = [
  { slug: "truss", name: "Truss Builder", icon: "truss", live: true, href: "/games/truss",
    blurb: "Span the gap with steel angles, tubes and pipes. AISC 360-10 / NSCP 2015 member checks, ₱ budget, stars." },
  { slug: "cpm", name: "Critical Path Rush", icon: "cpm", live: true, href: "/games/cpm",
    blurb: "Find the critical path against the clock, then crash a programme to the deadline at the lowest cost." },
  { slug: "beam", name: "Beam Optimizer", icon: "beam", live: true, href: "/games/beam",
    blurb: "Size the cheapest RC beam that passes NSCP 2015 bending, shear, bar fit and deflection. Six levels, ₱ budget, stars." },
  { slug: "qty", name: "Guess the Quantity", icon: "qty", live: true, href: "/games/qty",
    blurb: "Guess the cement, CHB, rebar, tiles or boards for a real job, then see CEMP's estimator working. Ten levels, stars for closeness." },
  { slug: "hazard", name: "Spot the Hazard", icon: "hazard", live: true, href: "/games/hazard",
    blurb: "Tap the unsafe acts and conditions in five site scenes: ladders, trenches, scaffolds, slab edges, fit-out. Each hazard explained with the fix." },
  { slug: "pipe", name: "Pipe Puzzle", icon: "pipe", live: true, href: "/games/pipe",
    blurb: "Size the trap arms, branches, stacks and house drain, pick slopes and fittings: pass the plumbing-code sizing rules at the lowest ₱. Five drainage levels and four water-supply levels." },
  { slug: "splice", name: "Splice Zone", icon: "splice", live: true, href: "/games/splice",
    blurb: "Slide each lap to where the code allows it, in beams, a slab and seismic columns. Shortest laps and fewest hoops win. Six levels." },
];
