// Pipe Puzzle water-supply levels (v3.28.0), ids after the drainage levels. Schematic on an 800-wide canvas: `pts` of
// an outlet start at the fixture (drawn as a box centred there) and end on the pipe that feeds it; `at` anchors a pipe's
// label (below a horizontal pipe, above it with `up`, beside a vertical one). Lengths are developed lengths in metres. Optimum costs come from soptimum() in supply.ts and are cross-checked
// by scripts/pipe-supply-check.py.
import type { SupplyLevel } from "./supply";

export const RAW_SUPPLY: SupplyLevel[] = [
  {
    id: 6, kind: "supply", name: "Cold water: bungalow", kPa: 380, rise: 1.2,
    blurb: "Meter at the gate, 10 m of building supply, then the house line to a T&B and the kitchen sink. 380 kPa at the meter.",
    floors: [{ y: 120, label: "Ground floor" }],
    pipes: [
      { id: "m1", name: "Building supply", len: 10, supply: true, at: [205, 320], pts: [[50, 320], [360, 320]] },
      { id: "m2", name: "House line", len: 4, from: "m1", at: [560, 320], pts: [[360, 320], [740, 320]] },
      { id: "tb", name: "T&B branch", len: 3, from: "m2", at: [540, 240], pts: [[420, 320], [420, 240], [640, 240]] },
    ],
    outlets: [
      { id: "wc", kind: "wc", len: 0.8, from: "tb", pts: [[460, 160], [460, 240]] },
      { id: "lav", kind: "lav", len: 0.6, from: "tb", pts: [[540, 160], [540, 240]] },
      { id: "sh", kind: "shower", len: 1.0, from: "tb", pts: [[620, 160], [620, 240]] },
      { id: "ks", kind: "sink", len: 1.2, from: "m2", pts: [[720, 160], [720, 320]] },
    ],
  },
  {
    id: 7, kind: "supply", name: "Cold water: two baths, long service", kPa: 400, rise: 1.2,
    blurb: "A two-bath house set back 15 m from the meter, with a kitchen, a laundry and two hose bibbs. The longest run sets the column.",
    floors: [{ y: 190, label: "Ground floor" }],
    pipes: [
      { id: "m1", name: "Building supply", len: 15, supply: true, at: [120, 380], pts: [[40, 380], [300, 380]] },
      { id: "m2", name: "House main A", len: 4, from: "m1", at: [395, 380], pts: [[300, 380], [480, 380]] },
      { id: "tb1", name: "T&B 1 branch", len: 2.5, from: "m2", at: [400, 300], pts: [[340, 380], [340, 300], [470, 300]] },
      { id: "m3", name: "House main B", len: 5, from: "m2", at: [600, 380], pts: [[480, 380], [760, 380]] },
      { id: "tb2", name: "T&B 2 branch", len: 2.5, from: "m3", at: [575, 300], pts: [[510, 380], [510, 300], [650, 300]] },
      { id: "l1", name: "Laundry branch", len: 2, from: "m3", at: [600, 470], up: true, pts: [[750, 380], [750, 470], [500, 470]] },
    ],
    outlets: [
      { id: "hb1", kind: "hb", len: 1.5, from: "m1", pts: [[200, 300], [200, 380]] },
      { id: "wc1", kind: "wc", len: 0.8, from: "tb1", pts: [[360, 220], [360, 300]] },
      { id: "lav1", kind: "lav", len: 0.6, from: "tb1", pts: [[410, 220], [410, 300]] },
      { id: "sh1", kind: "shower", len: 1.0, from: "tb1", pts: [[460, 220], [460, 300]] },
      { id: "wc2", kind: "wc", len: 0.8, from: "tb2", pts: [[530, 220], [530, 300]] },
      { id: "lav2", kind: "lav", len: 0.6, from: "tb2", pts: [[585, 220], [585, 300]] },
      { id: "tub2", kind: "tub", len: 1.2, from: "tb2", pts: [[640, 220], [640, 300]] },
      { id: "ks", kind: "sink", len: 1.5, from: "m3", pts: [[705, 220], [705, 380]] },
      { id: "cw", kind: "washer", len: 1.0, from: "l1", pts: [[700, 545], [700, 470]] },
      { id: "ls", kind: "lsink", len: 0.8, from: "l1", pts: [[620, 545], [620, 470]] },
      { id: "hb2", kind: "hb", len: 3.0, from: "l1", pts: [[530, 545], [530, 470]] },
    ],
  },
  {
    id: 8, kind: "supply", name: "Cold water: upstairs bath, low pressure", kPa: 300, rise: 6.0,
    blurb: "300 kPa at the meter, but the 2nd-floor fixtures sit 6 m above it. Work out the pressure left before you read the table.",
    floors: [{ y: 60, label: "2nd floor" }, { y: 300, label: "Ground floor" }],
    pipes: [
      { id: "m1", name: "Building supply", len: 8, supply: true, at: [170, 440], pts: [[40, 440], [300, 440]] },
      { id: "m2", name: "Ground floor main", len: 6, from: "m1", at: [520, 440], pts: [[300, 440], [740, 440]] },
      { id: "tbg", name: "Ground T&B branch", len: 2.5, from: "m2", at: [420, 380], pts: [[330, 440], [330, 380], [500, 380]] },
      { id: "r", name: "Riser to 2nd floor", len: 3.5, from: "m2", vertical: true, at: [740, 300], pts: [[740, 440], [740, 160]] },
      { id: "tbu", name: "2nd floor T&B branch", len: 3, from: "r", at: [610, 160], pts: [[740, 160], [500, 160]] },
    ],
    outlets: [
      { id: "wcg", kind: "wc", len: 0.8, from: "tbg", pts: [[360, 320], [360, 380]] },
      { id: "lavg", kind: "lav", len: 0.6, from: "tbg", pts: [[420, 320], [420, 380]] },
      { id: "shg", kind: "shower", len: 1.0, from: "tbg", pts: [[480, 320], [480, 380]] },
      { id: "ks", kind: "sink", len: 1.2, from: "m2", pts: [[580, 340], [580, 440]] },
      { id: "cw", kind: "washer", len: 1.0, from: "m2", pts: [[660, 340], [660, 440]] },
      { id: "wcu", kind: "wc", len: 0.8, from: "tbu", pts: [[700, 90], [700, 160]] },
      { id: "lavu", kind: "lav", len: 0.6, from: "tbu", pts: [[620, 90], [620, 160]] },
      { id: "shu", kind: "shower", len: 1.0, from: "tbu", pts: [[530, 90], [530, 160]] },
    ],
  },
  {
    id: 9, kind: "supply", name: "Cold water: duplex on one meter", kPa: 380, rise: 1.2,
    blurb: "Two units, each with a bath (tub), kitchen sink and washer, share one ¾″ meter 30 m away, plus two hose bibbs.",
    floors: [{ y: 40, label: "Unit A" }, { y: 560, label: "Unit B" }],
    pipes: [
      { id: "m1", name: "Building supply", len: 30, supply: true, at: [215, 300], pts: [[30, 300], [330, 300]] },
      { id: "m2", name: "Shared main", len: 3, from: "m1", at: [405, 300], up: true, pts: [[330, 300], [470, 300]] },
      { id: "ua", name: "Unit A main", len: 4, from: "m2", at: [535, 200], pts: [[470, 300], [470, 200], [600, 200]] },
      { id: "ta", name: "Unit A T&B", len: 2, from: "ua", at: [690, 130], pts: [[600, 200], [600, 130], [770, 130]] },
      { id: "ub", name: "Unit B main", len: 4, from: "m2", at: [535, 400], up: true, pts: [[470, 300], [470, 400], [600, 400]] },
      { id: "tbb", name: "Unit B T&B", len: 2, from: "ub", at: [690, 470], up: true, pts: [[600, 400], [600, 470], [770, 470]] },
    ],
    outlets: [
      { id: "hb1", kind: "hb", len: 1.0, from: "m1", pts: [[100, 380], [100, 300]] },
      { id: "hb2", kind: "hb", len: 1.0, from: "m2", pts: [[355, 380], [355, 300]] },
      { id: "ksa", kind: "sink", len: 1.2, from: "ua", pts: [[505, 120], [505, 200]] },
      { id: "cwa", kind: "washer", len: 1.0, from: "ua", pts: [[565, 120], [565, 200]] },
      { id: "wca", kind: "wc", len: 0.8, from: "ta", pts: [[630, 60], [630, 130]] },
      { id: "lava", kind: "lav", len: 0.6, from: "ta", pts: [[690, 60], [690, 130]] },
      { id: "tuba", kind: "tub", len: 1.2, from: "ta", pts: [[750, 60], [750, 130]] },
      { id: "ksb", kind: "sink", len: 1.2, from: "ub", pts: [[505, 480], [505, 400]] },
      { id: "cwb", kind: "washer", len: 1.0, from: "ub", pts: [[565, 480], [565, 400]] },
      { id: "wcb", kind: "wc", len: 0.8, from: "tbb", pts: [[630, 540], [630, 470]] },
      { id: "lavb", kind: "lav", len: 0.6, from: "tbb", pts: [[690, 540], [690, 470]] },
      { id: "tubb", kind: "tub", len: 1.2, from: "tbb", pts: [[750, 540], [750, 470]] },
    ],
  },
];
