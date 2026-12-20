// v3.0.0 (SA-15): built-in 3D models for the preview on the Structural Analysis page. Each matches a closed-form or
// cross-checked case in scripts/sa-3d-check.ts. Units N, mm, MPa.
import type { Sa3Model } from "./frame3d";
import { member3Props } from "./design3d";
import { GRID_DEFAULT, gridFrame } from "./grid3d";

const E = 200000, G = 77000;
const fixed = { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true } as const;
// UB 406×178×60-like beam and UC 254×254×73-like column, rounded section properties
const beam = { E, G, A: 7650, Iz: 2.15e8, Iy: 1.2e7, J: 3.3e5 }, col = { E, G, A: 9310, Iz: 1.14e8, Iy: 3.9e7, J: 5.7e5 };

function spaceFrame(bays: number, storeys: number): Sa3Model {
  const sx = 6000, sz = 5000, h = 3500, m: Sa3Model = { nodes: [], members: [], supports: [], loads: [], memberLoads: [] };
  const id = (i: number, j: number, k: number) => `${String.fromCharCode(65 + i)}${j + 1}-${k}`;
  for (let k = 0; k <= storeys; k++) for (let i = 0; i <= bays; i++) for (let j = 0; j <= bays; j++) {
    m.nodes.push({ id: id(i, j, k), x: i * sx, y: k * h, z: j * sz });
    if (k === 0) { m.supports.push({ node: id(i, j, k), ...fixed }); continue; }
    m.members.push({ id: `C${id(i, j, k)}`, a: id(i, j, k - 1), b: id(i, j, k), ...col });
    if (i > 0) { m.members.push({ id: `BX${id(i, j, k)}`, a: id(i - 1, j, k), b: id(i, j, k), ...beam }); m.memberLoads!.push({ member: `BX${id(i, j, k)}`, axes: "global", wy: -18 }); }
    if (j > 0) { m.members.push({ id: `BZ${id(i, j, k)}`, a: id(i, j - 1, k), b: id(i, j, k), ...beam }); m.memberLoads!.push({ member: `BZ${id(i, j, k)}`, axes: "global", wy: -12 }); }
    m.loads.push({ node: id(i, j, k), Fx: 2500 * k, Fz: 1200 * k });
  }
  return m;
}

/** v3.2.0 (SA-17): a small steel building with load cases for the combinations and the design checks. Floors carry dead
 *  and live load, the roof dead and roof live; wind (W) acts in X and earthquake (E) in Z, so the columns bend about both
 *  axes. Beams are taken as braced by the deck every 1.5 m. */
function steelBuilding(): Sa3Model {
  const col = member3Props("W10x33")!, bm = member3Props("W12x35")!, sx = 6000, sz = 5000, h = 3500;
  const m: Sa3Model = { nodes: [], members: [], supports: [], loads: [], memberLoads: [] };
  const id = (i: number, j: number, k: number) => `${String.fromCharCode(65 + i)}${j + 1}-${k}`;
  for (let k = 0; k <= 2; k++) for (let i = 0; i <= 2; i++) for (let j = 0; j <= 1; j++) {
    m.nodes.push({ id: id(i, j, k), x: i * sx, y: k * h, z: j * sz });
    if (k === 0) { m.supports.push({ node: id(i, j, k), ...fixed }); continue; }
    m.members.push({ id: `C${id(i, j, k)}`, a: id(i, j, k - 1), b: id(i, j, k), ...col });
    const live = k === 2 ? "Lr" : "L";
    if (i > 0) {
      const b = `BX${id(i, j, k)}`;
      m.members.push({ id: b, a: id(i - 1, j, k), b: id(i, j, k), ...bm, lb: 1500 });
      m.memberLoads!.push({ member: b, axes: "global", wy: k === 2 ? -6 : -10, lc: "D" }, { member: b, axes: "global", wy: k === 2 ? -3 : -7.5, lc: live });
    }
    if (j > 0) {
      const b = `BZ${id(i, j, k)}`;
      m.members.push({ id: b, a: id(i, j - 1, k), b: id(i, j, k), ...bm, lb: 1500 });
      m.memberLoads!.push({ member: b, axes: "global", wy: -4, lc: "D" }, { member: b, axes: "global", wy: -2, lc: live });
    }
    m.loads.push({ node: id(i, j, k), Fx: 4000 * k, lc: "W" }, { node: id(i, j, k), Fz: 3000 * k, lc: "E" });
  }
  return m;
}

/** v3.12.0 (SA-24): a one-bay steel frame whose beams are pinned at both ends (simple beam-to-column connections),
 *  with self-weight, a point load, a partial load and a triangular load, so every new load and the pins show. The
 *  columns are fixed at the base and carry the sway. */
function pinnedFrame(): Sa3Model {
  const col = member3Props("W10x33")!, bm = member3Props("W12x35")!, h = 3500, sx = 6000, sz = 5000;
  const corners = [[0, 0], [sx, 0], [sx, sz], [0, sz]], m: Sa3Model = { nodes: [], members: [], supports: [], loads: [], memberLoads: [], selfWeight: true };
  corners.forEach(([x, z], i) => {
    m.nodes.push({ id: `B${i + 1}`, x, y: 0, z }, { id: `T${i + 1}`, x, y: h, z });
    m.supports.push({ node: `B${i + 1}`, ...fixed });
    m.members.push({ id: `C${i + 1}`, a: `B${i + 1}`, b: `T${i + 1}`, ...col, g: 77 });
  });
  [[1, 2], [2, 3], [4, 3], [1, 4]].forEach(([a, b], i) => m.members.push({ id: `G${i + 1}`, a: `T${a}`, b: `T${b}`, ...bm, g: 77, ra: true, rb: true, lb: 1500 }));
  m.memberLoads!.push(
    { member: "G1", axes: "global", kind: "point", at: 2000, Py: -40000, lc: "L" },
    { member: "G3", axes: "global", from: 1000, to: 4500, wy: -12, wy2: -12, lc: "D" },
    { member: "G2", axes: "global", from: 0, to: 5000, wy: 0, wy2: -15, lc: "L" },
  );
  m.loads.push({ node: "T1", Fx: 8000, lc: "W" }, { node: "T4", Fx: 8000, lc: "W" });
  return m;
}

/** v3.20.0 (SA-31): an RC building for the RC design in 3D: 400 × 400 columns and 300 × 600 beams (f'c 28), floors
 *  and roof as the grid-frame maker loads them, wind along X and earthquake along Z, so the columns bend both ways. */
function rcBuilding(): Sa3Model {
  const m = gridFrame({ ...GRID_DEFAULT, x: [6000, 6000], z: [5000], h: [3500, 3200], col: "RC400x400-28", beam: "RC300x600-28", floorD: 12, floorL: 4.8, roofD: 8, roofLr: 1, windX: 30, selfWeight: true });
  for (const n of m.nodes) if (n.y > 0) m.loads.push({ node: n.id, Fz: n.y > 4000 ? 9000 : 5000, lc: "E" });
  return m;
}

export const EXAMPLES_3D: { key: string; name: string; note: string; model: Sa3Model }[] = [
  { key: "grillage", name: "L-shaped balcony beam", note: "A cantilever bent in plan carries 8 kN at its tip: the first leg bends and twists.",
    model: { nodes: [{ id: "O", x: 0, y: 0, z: 0 }, { id: "C", x: 3000, y: 0, z: 0 }, { id: "T", x: 3000, y: 0, z: 2000 }],
      members: [{ id: "L1", a: "O", b: "C", ...beam }, { id: "L2", a: "C", b: "T", ...beam }], supports: [{ node: "O", ...fixed }], loads: [{ node: "T", Fy: -8000 }] } },
  { key: "tripod", name: "Tripod (space truss)", note: "Three pin-ended legs carry a sloping load at the apex.",
    model: { nodes: [{ id: "Top", x: 0, y: 4000, z: 0 }, ...[0, 1, 2].map((i) => ({ id: `B${i + 1}`, x: 3000 * Math.cos((2 * Math.PI * i) / 3), y: 0, z: 3000 * Math.sin((2 * Math.PI * i) / 3) }))],
      members: [0, 1, 2].map((i) => ({ id: `Leg${i + 1}`, a: `B${i + 1}`, b: "Top", E, G, A: 1200, Iy: 1, Iz: 1, J: 1, truss: true })),
      supports: [0, 1, 2].map((i) => ({ node: `B${i + 1}`, ux: true, uy: true, uz: true })), loads: [{ node: "Top", Fx: 3000, Fy: -20000, Fz: 1500 }] } },
  { key: "frame", name: "2 × 2 bay, 3-storey space frame", note: "Fixed bases, beams carrying uniform loads, wind in X and Z at each floor.", model: spaceFrame(2, 3) },
  { key: "pinned", name: "One-bay frame, pinned beams, point and partial loads", note: "Beams pinned at both ends (simple connections) with self-weight, a 40 kN point load, a partial load and a triangular load; fixed columns take the wind.", model: pinnedFrame() },
  { key: "steel", name: "Steel building, 2 × 1 bays, 2 storeys (design)", note: "W10x33 columns and W12x35 beams with dead, live, roof live, wind in X and earthquake in Z: pick a combination or the envelope, and see the steel checks about both axes.", model: steelBuilding() },
  { key: "rc", name: "RC building, 2 × 1 bays, 2 storeys (RC design)", note: "400 × 400 columns and 300 × 600 beams, f'c 28 MPa, with dead, live, roof live, wind in X and earthquake in Z: see the RC beam and column design, the columns bending about both axes.", model: rcBuilding() },
];
