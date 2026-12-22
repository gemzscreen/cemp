import type { Card, Problem, Section } from "./types";
import { CALCS, defaults, type Inputs } from "../lib/calc";
import { runCalc } from "../lib/calc/core";

/** A worked problem whose steps and answer come from the shared calculators, so they always match the tool. */
export function calcProblem(heading: string, statement: string, calcKey: string, inputs: Inputs, tool: string, find: string): Section {
  const c = CALCS[calcKey];
  if (!c) throw new Error(`calcProblem: unknown calc ${calcKey}`);
  const all = { ...defaults(c), ...inputs }, { out, problem } = runCalc(c, all);
  if (!out) throw new Error(`calcProblem ${calcKey}: ${problem}`);
  const given = c.fields.filter((f) => f.type !== "text" && f.key in inputs).map((f) => {
    const v = all[f.key];
    return `${f.label} = ${f.type === "select" ? f.options.find((o) => o.value === String(v))?.label ?? String(v) : `${v}${f.unit ? ` ${f.unit}` : ""}`}`;
  });
  return { kind: "problem", heading, problem: { statement, given, find, steps: out.steps, tool,
    answer: out.results.filter((x) => x.main).map((x) => `${x.label} = ${x.value}${x.unit ? ` ${x.unit}` : ""}`) } };
}
/** A worked problem written by hand (check the numbers separately: scripts/learn-check.py). */
export const handProblem = (heading: string, p: Problem): Section => ({ kind: "problem", heading, problem: p });
export const deck = (heading: string, cards: [string, string][], verified?: boolean): Section =>
  ({ kind: "cards", heading, cards: cards.map(([q, a]): Card => ({ q, a })), ...(verified === false ? { verified } : {}) });
