// Structural Analysis module (SA): model and result types. Units inside the engine: N, mm, N·mm, MPa.
// Global axes: X right, Y up, rotation Z counterclockwise positive. Member local x runs from node a to node b.

/** true = fixed, a positive number = spring (N/mm for ux/uy, N·mm/rad for rz), false/undefined = free. */
export type Fix = boolean | number;

export type SaNode = { id: string; x: number; y: number };                        // mm
/** releaseA / releaseB = moment hinge at that end (the member cannot carry moment there). */
export type SaMember = { id: string; a: string; b: string; E: number; A: number; I: number; releaseA?: boolean; releaseB?: boolean }; // MPa, mm², mm⁴
export type SaSupport = { node: string; ux?: Fix; uy?: Fix; rz?: Fix };
export type SaJointLoad = { node: string; Fx?: number; Fy?: number; Mz?: number }; // N, N·mm (global)
/** Loads on a member. axes "local": x along the member (a → b), y to its left; "global": X right, Y up.
 *  "dist" is per mm of member length, varying linearly from (wx1, wy1) at `from` to (wx2, wy2) at `to`
 *  (mm from end a; default the whole member; wx2/wy2 default to wx1/wy1). "point" acts `at` mm from end a. */
export type SaMemberLoad =
  | { member: string; kind: "dist"; axes?: "local" | "global"; wx1?: number; wy1?: number; wx2?: number; wy2?: number; from?: number; to?: number }
  | { member: string; kind: "point"; axes?: "local" | "global"; Px?: number; Py?: number; at: number };
export type SaModel = { nodes: SaNode[]; members: SaMember[]; supports: SaSupport[]; loads: SaJointLoad[]; memberLoads?: SaMemberLoad[] };

/** A member load resolved to local axes: linear distributed load on [s, e] or a point load at s (= e). */
export type LocalLoad = { s: number; e: number; qx1: number; qy1: number; qx2: number; qy2: number; point: boolean };
/** Internal forces at a section x from end a: N tension +, V = dM/dx, M sagging + (tension on the local −y face). */
export type Station = { x: number; N: number; V: number; M: number };
export type Diagram = {
  x: number[]; N: number[]; V: number[]; M: number[];
  /** Deflection perpendicular to the member in local y (mm), from end translations and ∫∫M/EI. */
  v: number[];
  max: { N: [number, number]; V: [number, number]; M: [number, number]; v: [number, number] }; // [min, max]
  at: { Mmin: number; Mmax: number; vmin: number; vmax: number }; // x where they occur
};

export type Vec3 = [number, number, number];
export type Mat = number[][];

export type NodeDisp = { ux: number; uy: number; rz: number };          // mm, mm, rad
export type NodeReaction = { Rx: number; Ry: number; Mz: number };      // N, N, N·mm (global, on the structure)
/** Member end forces in local axes, acting ON the member: [Na, Va, Ma, Nb, Vb, Mb] (stiffness sign convention).
 *  N = axial force, tension positive (= Nb = −Na). */
export type MemberForces = {
  end: number[]; N: number; L: number;
  /** Local end displacements [ua, va, θa, ub, vb, θb]; θ at a released end is the member's own end rotation. */
  dl: number[];
  loads: LocalLoad[]; diagram: Diagram;
};

/** Working kept for the step-by-step view (SA-04): per member local k, transformation T, global k and its dof numbers. */
export type MemberStep = { id: string; L: number; c: number; s: number; k: Mat; T: Mat; kg: Mat; dofs: number[]; fef: number[]; released: number[] };

export type SaOk = {
  ok: true;
  dof: number; free: number[]; fixed: number[];
  disp: Record<string, NodeDisp>;
  reactions: Record<string, NodeReaction>;
  members: Record<string, MemberForces>;
  /** Rotations restrained automatically because every member at that node is pinned there (no stiffness, no moment load). */
  hinged: string[];
  /** Σ loads + Σ reactions about the origin; ≈ 0 when the solve is right (N, N, N·mm). */
  residual: Vec3;
  steps?: MemberStep[];
  /** With `steps`: the assembled global stiffness (springs included, N·mm units by DOF), load vector F (joint loads + Tᵀp),
   *  and the rotation DOFs restrained automatically at all-pinned nodes. */
  system?: { K: Mat; F: number[]; auto: number[] };
};
export type SaFail = { ok: false; code: "input" | "mechanism" | "buckling"; reason: string };
export type SaResult = SaOk | SaFail;
