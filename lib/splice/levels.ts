import type { Joint, SpliceLevel, Span } from "./index";

/** Equal spans on columns or beams of width c; first and last supports sit at the ends of the member. End moments follow the ACI/NSCP coefficients:
 *  end span 1/16 and 1/10 (negative), +1/14; interior span 1/11 (negative), +1/16. */
function frame(n: number, L: number, c: number): { length: number; joints: Joint[]; spans: Span[] } {
  const at = (i: number) => c / 2 + i * L, length = n * L + c;
  const joints: Joint[] = Array.from({ length: n + 1 }, (_, i) => [at(i) - c / 2, at(i) + c / 2]);
  const spans: Span[] = Array.from({ length: n }, (_, i) => {
    const l = i === 0, r = i === n - 1;
    return { a: at(i), b: at(i + 1), neg: [l ? 1 / 16 : l || r ? 1 / 10 : 1 / 11, r ? 1 / 16 : l || r ? 1 / 10 : 1 / 11], pos: l || r ? [l ? 0.045 : 0.0625, r ? 0.045 : 0.0625] : [1 / 16, 1 / 16] };
  });
  return { length, joints, spans };
}

export const LEVELS: SpliceLevel[] = [
  { id: 1, name: "Two-span beam", kind: "beam", seismic: false, blurb: "An ordinary beam over three columns. The store only has 6 m bars.", tip: "Top bars pull hardest over the columns, bottom bars at midspan. Lap each one where it rests.",
    ...frame(2, 5000, 300), h: 400, b: 250, fc: 21, fy: 415, stock: 6000,
    runs: [{ id: "t", name: "Top bars", face: "top", db: 16, count: 2, cb: 58 }, { id: "b", name: "Bottom bars", face: "bottom", db: 16, count: 3, cb: 58 }] },
  { id: 2, name: "Slab strip", kind: "slab", seismic: false, blurb: "One meter of a one-way slab over four beams, with 12 mm bars and 6 m stock.", tip: "The slab is only 125 mm thick, so the top bars get no extra length for being on top.",
    ...frame(3, 3500, 250), h: 125, b: 1000, fc: 21, fy: 415, stock: 6000,
    runs: [{ id: "t", name: "Top bars", face: "top", db: 12, count: 5, cb: 26 }, { id: "b", name: "Bottom bars", face: "bottom", db: 12, count: 5, cb: 26 }] },
  { id: 3, name: "Seismic column", kind: "column", seismic: true, blurb: "Three storeys of a special moment frame column with 7.5 m bars.", tip: "In an earthquake the ends of each storey bend the most, and the middle almost not at all.",
    length: 9900, joints: [[2800, 3300], [6100, 6600], [9400, 9900]], spans: [], h: 400, b: 400, fc: 28, fy: 415, stock: 7500,
    runs: [{ id: "c", name: "Column bars", face: "column", db: 20, count: 8, cb: 60 }] },
  { id: 4, name: "Seismic beam", kind: "beam", seismic: true, blurb: "Three bays of a special moment frame beam. Hoops along each lap count too.", tip: "Stay 2h away from every column face. For the bottom bars that leaves only a narrow window in each bay.",
    ...frame(3, 7000, 500), h: 500, b: 300, fc: 28, fy: 415, stock: 9000,
    runs: [{ id: "t", name: "Top bars", face: "top", db: 20, count: 3, cb: 60 }, { id: "b", name: "Bottom bars", face: "bottom", db: 16, count: 3, cb: 58 }] },
  { id: 5, name: "Shallow beam, big bars", kind: "beam", seismic: true, blurb: "The architect wanted headroom: 400 mm deep, with 25 mm top bars.", tip: "Check d/4 before you choose the hoops: this beam is shallow.",
    ...frame(3, 7500, 500), h: 400, b: 350, fc: 28, fy: 415, stock: 12000,
    runs: [{ id: "t", name: "Top bars", face: "top", db: 25, count: 3, cb: 62 }, { id: "b", name: "Bottom bars", face: "bottom", db: 20, count: 3, cb: 60 }] },
  { id: 6, name: "Staggered tower column", kind: "column", seismic: true, blurb: "Four storeys, twelve bars in two groups. The plan says no more than half may lap at the same place.", tip: "The middle half of one storey is too short for both laps, so give each group its own storeys.",
    length: 13800, joints: [[2950, 3450], [6400, 6900], [9850, 10350], [13300, 13800]], spans: [], h: 600, b: 600, fc: 28, fy: 415, stock: 9000,
    runs: [{ id: "a", name: "Group A bars", face: "column", db: 25, count: 6, cb: 62, group: "g" }, { id: "b", name: "Group B bars", face: "column", db: 25, count: 6, cb: 62, group: "g" }] },
];
