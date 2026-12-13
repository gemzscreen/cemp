// Structural Analysis (SA) module: public entry point. See lib/sa/frame.ts for the method and sign conventions.
export * from "./types";
export { analyse, geoK, localK, transform, type AnalyseOpts } from "./frame";
export { cholSolve } from "./linalg";
export { stationAt, diagram, equivalentLoads, condense, shape, toLocal } from "./member";
export { SA_CASES, pick, type SaCase, type SaExpect } from "./cases";
export { analyse3, localK3, memberAxes, equivalent3, DOF3, FORCE3, type Sa3Model, type Sa3Node, type Sa3Member, type Sa3Support, type Sa3Load, type Sa3MemberLoad, type Sa3Result, type Sa3Ok, type Sa3Disp, type Sa3Reaction, type Sa3MemberForces, type Sa3Station } from "./frame3d";
export { bandSolve, rcm } from "./linalg";
// v3.2.0 (SA-17): load cases, combinations, envelopes and steel checks in 3D
export { stationAt3 } from "./frame3d";
export { cases3, combos3, factor3, solveCombos3, envelope3, demandOf3, checkSteel3, lengths3, steelChecks3, member3Props, from2d, accTorsion3 } from "./design3d";
export type { Run3, Env3, Demand3, Part3, Steel3Check, MemberDesign3 } from "./design3d";
