// Pipe Puzzle levels (v2.13.0). Schematic drawings on an 800-wide canvas: `pts` are the polylines drawn for each trap
// arm (first point = the fixture) and each drain; `at` anchors a drain's label (below a horizontal pipe, right of a
// stack). Lengths are developed lengths in metres. Optimum costs come from optimum() in index.ts and are cross-checked
// by scripts/pipe-check.py.
import type { PipeLevel } from "./index";

/** One floor of the walk-up, stack on x = 520: WC on the right into the stack, lav + shower + sink on a branch. */
const floor = (n: string, y: number, stack: string): PipeLevel["fixtures"] => [
  { id: `lav${n}`, kind: "lav", arm: 0.6, into: `b${n}`, pts: [[240, y], [240, y + 50]] },
  { id: `sh${n}`, kind: "shower", arm: 0.9, into: `b${n}`, pts: [[330, y], [330, y + 50]] },
  { id: `ks${n}`, kind: "sink", arm: 1.0, into: `b${n}`, pts: [[420, y], [420, y + 50]] },
  { id: `wc${n}`, kind: "wc", arm: 1.2, into: stack, pts: [[700, y], [700, y + 40], [520, y + 40]] },
];

export const RAW_LEVELS: PipeLevel[] = [
  {
    id: 1, name: "Toilet and bath", blurb: "A bungalow T&B: lavatory and shower on a branch, water closet straight into the house drain, out to the septic tank.",
    floors: [{ y: 120, label: "Ground floor" }],
    fixtures: [
      { id: "lav", kind: "lav", arm: 0.6, into: "b1", pts: [[110, 150], [110, 230]] },
      { id: "sh", kind: "shower", arm: 0.9, into: "b1", pts: [[210, 150], [210, 230]] },
      { id: "wc", kind: "wc", arm: 1.2, into: "d", pts: [[520, 150], [520, 320]] },
    ],
    segs: [
      { id: "b1", name: "Bathroom branch", dir: "h", len: 2.0, into: "d", at: [190, 230], pts: [[110, 230], [300, 230], [360, 320]] },
      { id: "d", name: "House drain", dir: "h", len: 9.0, at: [560, 320], pts: [[290, 320], [740, 320]], out: "Septic tank" },
    ],
  },
  {
    id: 2, name: "Kitchen and laundry", blurb: "Kitchen sink on its own branch; washer, laundry tub and floor drain on a laundry branch; both into the house drain.",
    floors: [{ y: 120, label: "Ground floor" }],
    fixtures: [
      { id: "ks", kind: "sink", arm: 1.0, into: "k1", pts: [[110, 150], [110, 240]] },
      { id: "cw", kind: "washer", arm: 0.8, into: "l1", pts: [[430, 150], [430, 230]] },
      { id: "lt", kind: "ltub", arm: 0.7, into: "l1", pts: [[520, 150], [520, 230]] },
      { id: "fd", kind: "fd", arm: 0.6, into: "l1", pts: [[610, 150], [610, 230]] },
    ],
    segs: [
      { id: "k1", name: "Kitchen branch", dir: "h", len: 3.0, into: "d", at: [185, 240], pts: [[110, 240], [260, 240], [320, 320]] },
      { id: "l1", name: "Laundry branch", dir: "h", len: 2.5, into: "d", at: [540, 230], pts: [[430, 230], [650, 230], [700, 320]] },
      { id: "d", name: "House drain", dir: "h", len: 6.0, at: [480, 320], pts: [[250, 320], [760, 320]], out: "Sewer" },
    ],
  },
  {
    id: 3, name: "Two-storey house", blurb: "A T&B on each floor. The upper one drops down a stack that joins the house drain under the ground floor.",
    floors: [{ y: 70, label: "2nd floor" }, { y: 230, label: "Ground floor" }],
    fixtures: [
      { id: "lav2", kind: "lav", arm: 0.7, into: "b2", pts: [[250, 95], [250, 170]] },
      { id: "sh2", kind: "shower", arm: 1.0, into: "b2", pts: [[340, 95], [340, 170]] },
      { id: "wc2", kind: "wc", arm: 1.0, into: "s", pts: [[580, 95], [580, 140], [470, 140]] },
      { id: "lav1", kind: "lav", arm: 0.6, into: "b1", pts: [[110, 255], [110, 290]] },
      { id: "sh1", kind: "shower", arm: 0.9, into: "b1", pts: [[190, 255], [190, 290]] },
      { id: "wc1", kind: "wc", arm: 1.5, into: "d", pts: [[640, 255], [640, 360]] },
    ],
    segs: [
      { id: "b2", name: "2nd floor branch", dir: "h", len: 1.8, into: "s", at: [360, 170], pts: [[250, 170], [470, 170]] },
      { id: "s", name: "Soil stack", dir: "v", len: 3.0, into: "d", at: [470, 255], pts: [[470, 120], [470, 360]] },
      { id: "b1", name: "Ground floor branch", dir: "h", len: 2.0, into: "d", at: [170, 290], pts: [[110, 290], [230, 290], [280, 360]] },
      { id: "d", name: "House drain", dir: "h", len: 10.0, at: [520, 360], pts: [[240, 360], [760, 360]], out: "Septic tank" },
    ],
  },
  {
    id: 4, name: "Duplex, long run to the sewer", blurb: "Two units share a 24 m drain to a shallow street sewer. The site levels leave only 0.30 m of fall.",
    floors: [{ y: 110, label: "Ground floor" }],
    fall: { segs: ["d"], max: 0.3, note: "Street sewer invert leaves 0.30 m between the drain's start and the connection." },
    fixtures: [
      { id: "wca", kind: "wc", arm: 1.0, into: "ba", pts: [[100, 140], [100, 230]] },
      { id: "lava", kind: "lav", arm: 0.6, into: "ba", pts: [[180, 140], [180, 230]] },
      { id: "sha", kind: "shower", arm: 0.9, into: "ba", pts: [[260, 140], [260, 230]] },
      { id: "wcb", kind: "wc", arm: 1.0, into: "bb", pts: [[440, 140], [440, 230]] },
      { id: "lavb", kind: "lav", arm: 0.6, into: "bb", pts: [[520, 140], [520, 230]] },
      { id: "shb", kind: "shower", arm: 0.9, into: "bb", pts: [[600, 140], [600, 230]] },
    ],
    segs: [
      { id: "ba", name: "Unit A branch", dir: "h", len: 3.0, into: "d", at: [200, 230], pts: [[100, 230], [300, 230], [350, 320]] },
      { id: "bb", name: "Unit B branch", dir: "h", len: 3.0, into: "d", at: [540, 230], pts: [[440, 230], [640, 230], [690, 320]] },
      { id: "d", name: "Shared drain", dir: "h", len: 24.0, at: [540, 320], pts: [[310, 320], [770, 320]], out: "Street sewer" },
    ],
  },
  {
    id: 5, name: "Walk-up stack", blurb: "Three upper floors share one stack (WC, lavatory, shower and kitchen sink per floor); a ground-floor WC joins the drain at the base.",
    floors: [{ y: 36, label: "4th floor" }, { y: 166, label: "3rd floor" }, { y: 296, label: "2nd floor" }, { y: 396, label: "Ground" }],
    fixtures: [
      ...floor("4", 50, "s4"), ...floor("3", 180, "s3"), ...floor("2", 310, "s2"),
      { id: "wc1", kind: "wc", arm: 1.2, into: "d", pts: [[720, 410], [720, 470]] },
    ],
    segs: [
      { id: "b4", name: "4F branch", dir: "h", len: 2.2, into: "s4", at: [330, 100], pts: [[240, 100], [520, 100]] },
      { id: "b3", name: "3F branch", dir: "h", len: 2.2, into: "s3", at: [330, 230], pts: [[240, 230], [520, 230]] },
      { id: "b2", name: "2F branch", dir: "h", len: 2.2, into: "s2", at: [330, 360], pts: [[240, 360], [520, 360]] },
      { id: "s4", name: "Stack, 4F to 3F", dir: "v", len: 3.0, into: "s3", at: [520, 145], pts: [[520, 70], [520, 215]] },
      { id: "s3", name: "Stack, 3F to 2F", dir: "v", len: 3.0, into: "s2", at: [520, 275], pts: [[520, 215], [520, 345]] },
      { id: "s2", name: "Stack, 2F to base", dir: "v", len: 3.5, into: "d", at: [520, 405], pts: [[520, 345], [520, 470]] },
      { id: "d", name: "Building drain", dir: "h", len: 8.0, at: [600, 470], pts: [[480, 470], [770, 470]], out: "Sewer" },
    ],
  },
];
