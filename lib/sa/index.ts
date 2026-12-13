// Structural Analysis (SA) module: public entry point. See lib/sa/frame.ts for the method and sign conventions.
export * from "./types";
export { analyse, geoK, localK, transform, type AnalyseOpts } from "./frame";
export { cholSolve } from "./linalg";
export { stationAt, diagram, equivalentLoads, condense, shape, toLocal } from "./member";
export { SA_CASES, pick, type SaCase, type SaExpect } from "./cases";
export { analyse3, localK3, memberAxes, equivalent3, DOF3, FORCE3, type Sa3Model, type Sa3Node, type Sa3Member, type Sa3Support, type Sa3Load, type Sa3MemberLoad, type Sa3Result, type Sa3Ok, type Sa3Disp, type Sa3Reaction, type Sa3MemberForces, type Sa3Station } from "./frame3d";
export { bandSolve, rcm } from "./linalg";
