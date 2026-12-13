// Structural Analysis module (SA): model and result types. Units inside the engine: N, mm, N·mm, MPa.
// Global axes: X right, Y up, rotation Z counterclockwise positive. Member local x runs from node a to node b.

/** true = fixed, a positive number = spring (N/mm for ux/uy, N·mm/rad for rz), false/undefined = free. */
export type Fix = boolean | number;

export type SaNode = { id: string; x: number; y: number };                        // mm
export type SaMember = { id: string; a: string; b: string; E: number; A: number; I: number }; // MPa, mm², mm⁴
export type SaSupport = { node: string; ux?: Fix; uy?: Fix; rz?: Fix };
export type SaJointLoad = { node: string; Fx?: number; Fy?: number; Mz?: number }; // N, N·mm (global)
export type SaModel = { nodes: SaNode[]; members: SaMember[]; supports: SaSupport[]; loads: SaJointLoad[] };

export type Vec3 = [number, number, number];
export type Mat = number[][];

export type NodeDisp = { ux: number; uy: number; rz: number };          // mm, mm, rad
export type NodeReaction = { Rx: number; Ry: number; Mz: number };      // N, N, N·mm (global, on the structure)
/** Member end forces in local axes, acting ON the member: [Na, Va, Ma, Nb, Vb, Mb] (stiffness sign convention).
 *  N = axial force, tension positive (= Nb = −Na). */
export type MemberForces = { end: number[]; N: number; L: number };

/** Working kept for the step-by-step view (SA-04): per member local k, transformation T, global k and its dof numbers. */
export type MemberStep = { id: string; L: number; c: number; s: number; k: Mat; T: Mat; kg: Mat; dofs: number[] };

export type SaOk = {
  ok: true;
  dof: number; free: number[]; fixed: number[];
  disp: Record<string, NodeDisp>;
  reactions: Record<string, NodeReaction>;
  members: Record<string, MemberForces>;
  /** Σ loads + Σ reactions about the origin; ≈ 0 when the solve is right (N, N, N·mm). */
  residual: Vec3;
  steps?: MemberStep[];
};
export type SaFail = { ok: false; code: "input" | "mechanism"; reason: string };
export type SaResult = SaOk | SaFail;
