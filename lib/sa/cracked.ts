// v3.3.0 (SE audit item 17): cracked-section stiffness for RC members in seismic analysis.
// NSCP 2015 Sec. 208.6.2 item 1 (p. 2-220): "Stiffness properties of reinforced concrete and masonry elements shall
// consider the effects of cracked sections." The values are those of NSCP 406.6.3.1.1 (ACI 318-14 6.6.3.1.1):
// columns 0.70 Ig and beams 0.35 Ig, with A unchanged. Steel and custom sections are left as entered.
import { rcOf } from "./rc";
import { rcRole } from "./design";
import type { UModel } from "./ui";

export const CRACK_COL = 0.7, CRACK_BEAM = 0.35;
export function crackedRC(m: UModel): UModel {
  return { ...m, members: m.members.map((b) => (rcOf(b.sec) ? { ...b, I: b.I * (rcRole(m, b.id) === "column" ? CRACK_COL : CRACK_BEAM) } : b)) };
}
export const hasRC = (m: UModel) => m.members.some((b) => !!rcOf(b.sec));
