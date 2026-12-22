// v3.29.0: figures for the Projects page (the dashboard until v3.32.0). Every amount comes from buildQuote (lib/quote.ts → lib/costing.ts), so the overview, the project
// page and the quotation always agree. Pure: no database access.
import { aggregate } from "@/lib/bom";
import { buildQuote } from "@/lib/quote";
import type { ProjectCost } from "@/lib/costing";
import type { Currency } from "@/lib/rates";
import type { EstItem } from "@/app/(app)/estimate/actions";

export type ProjectRow = { id: string; name: string; client: string | null; location: string | null; items: unknown; prices: unknown; costing: unknown; updated_at: string };
export type RevRow = { project_id: string; rev: number; created_at: string; total: number | string | null; cur: string | null };
export type Status = "empty" | "pricing" | "ready" | "quoted" | "changed";
export const STATUS: Record<Status, string> = { empty: "No items", pricing: "Pricing", ready: "Ready to quote", quoted: "Quoted", changed: "Changed since quote" };

export type ProjectSummary = Pick<ProjectRow, "id" | "name" | "client" | "location" | "updated_at"> & {
  items: number; materials: number; priced: number; cur: Currency; cost: ProjectCost; status: Status; quoted: { rev: number; at: string; total: number } | null;
};

export function summarise(p: ProjectRow, rates: unknown, revs: RevRow[]): ProjectSummary {
  const items = (p.items ?? []) as EstItem[], prices = (p.prices ?? {}) as Record<string, number>;
  const keys = aggregate(items).map((b) => b.key), priced = keys.filter((k) => prices[k] != null).length;
  const { full, set } = buildQuote(p, null, rates, null, 0);
  const last = revs.filter((r) => r.project_id === p.id).sort((a, b) => b.rev - a.rev)[0];
  const quoted = last ? { rev: last.rev, at: last.created_at, total: Number(last.total ?? 0) } : null;
  const status: Status = !items.length ? "empty"
    : quoted ? (Math.abs(quoted.total - full.total) >= 0.01 ? "changed" : "quoted")
    : priced < keys.length ? "pricing" : "ready";
  return { id: p.id, name: p.name, client: p.client, location: p.location, updated_at: p.updated_at,
    items: items.length, materials: keys.length, priced, cur: set.currency, cost: full, status, quoted };
}

/** What the total is made of. The parts add up to the total, give or take a centavo of rounding per item. */
export const breakdown = (c: ProjectCost) => [
  { key: "mat", name: "Materials", v: c.materials },
  { key: "lab", name: "Labour", v: c.labour },
  { key: "eqp", name: "Equipment and tools", v: c.equip },
  { key: "mark", name: "Overhead and profit", v: c.ocm + c.profit },
  { key: "vat", name: "VAT", v: c.vat },
];

/** Totals per currency: pesos and Brunei dollars are never added together. The currency with most projects comes first. */
export function byCurrency(list: { cur: Currency; v: number }[]) {
  const m = new Map<Currency, { cur: Currency; v: number; n: number }>();
  for (const x of list) { const y = m.get(x.cur) ?? { cur: x.cur, v: 0, n: 0 }; y.v += x.v; y.n++; m.set(x.cur, y); }
  return [...m.values()].sort((a, b) => b.n - a.n);
}

/** Whole pesos in full up to 9,999,999, then ₱12.35M: short enough for a phone. */
export const short = (x: number, cur: Currency = "PHP") => `${cur === "BND" ? "B$" : "₱"}${Math.abs(x) >= 1e7
  ? `${(x / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M` : Math.round(x).toLocaleString("en-US")}`;
