// Structural Analysis (SA) module: public entry point. See lib/sa/frame.ts for the method and sign conventions.
export * from "./types";
export { analyse, geoK, localK, transform, type AnalyseOpts } from "./frame";
export { cholSolve } from "./linalg";
export { stationAt, diagram, equivalentLoads, condense, shape, toLocal } from "./member";
export { SA_CASES, pick, type SaCase, type SaExpect } from "./cases";
