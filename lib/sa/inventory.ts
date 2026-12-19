// v3.6.0 (SA-18): the Materials and Sections tabs of the Model data panel list what the members use, grouped.
// A member with a library section (`sec`) takes the section's name and material; any other member is "custom",
// grouped by its own values (E and γ for the material, A and I for the section).
import { DEFAULT_GAMMA, type UModel } from "./ui";
import { materialBy, sectionBy, type LibSection } from "./library";

export type MaterialUse = { key: string; name: string; E: number; gamma: number; members: string[]; custom: boolean };
export type SectionUse = { key: string; name: string; group: LibSection["group"] | "Custom"; A: number; I: number; members: string[]; custom: boolean };

const r = (x: number, d = 6) => +x.toFixed(d);

export function materialsUsed(m: UModel): MaterialUse[] {
  const out = new Map<string, MaterialUse>();
  for (const b of m.members) {
    const s = sectionBy(b.sec), g = b.g ?? DEFAULT_GAMMA;
    const mat = s ? materialBy(s.mat) : null;
    const lib = !!mat && mat.E === b.E && Math.abs(mat.gamma - g) < 1e-9;
    const key = lib ? mat!.key : `E${r(b.E)}-g${r(g)}`;
    const name = lib ? mat!.name : `Custom: E ${b.E.toLocaleString("en-US")} MPa, γ ${g} kN/m³`;
    const u = out.get(key) ?? { key, name, E: b.E, gamma: g, members: [], custom: !lib };
    u.members.push(b.id); out.set(key, u);
  }
  return [...out.values()];
}

export function sectionsUsed(m: UModel): SectionUse[] {
  const out = new Map<string, SectionUse>();
  for (const b of m.members) {
    const s = sectionBy(b.sec);
    const key = s ? s.key : `A${r(b.A)}-I${r(b.I)}`;
    const u = out.get(key) ?? (s
      ? { key, name: s.name, group: s.group, A: b.A, I: b.I, members: [], custom: false }
      : { key, name: "Custom", group: "Custom" as const, A: b.A, I: b.I, members: [], custom: true });
    u.members.push(b.id); out.set(key, u);
  }
  return [...out.values()];
}
