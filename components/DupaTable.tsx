// v3.5.0: DPWH-style detailed unit price analysis for one project item (government mode). Pure markup.
// Letters follow the DUPA sheets in Gemz's workbooks, without the hourly output rows:
//   A labour · B equipment (incl. minor tools) · C = A + B · D materials · E direct cost = C + D
//   F OCM % of E · G profit % of E · H VAT % of (E + F + G) · I total = E + F + G + H · J unit cost = I ÷ quantity
import { money, type ItemCost } from "@/lib/costing";

export default function DupaTable({ it, ocm, profit, vat, tools, cur = "PHP" }: { it: ItemCost; ocm: number; profit: number; vat: number; tools: number; cur?: "PHP" | "BND" }) {
  const m = (x: number) => money(x, cur);
  const qty = it.trade && it.trade.qty > 0 ? it.trade : null; // the trade preset knows the work quantity; otherwise 1 lot
  const rows: [string, string, number, boolean?][] = [
    ["A", "Labour", it.labour],
    ["B", `Equipment${tools > 0 ? `, incl. minor tools ${tools}% of A` : ""}`, it.equip],
    ["C", "Total (A + B)", it.labour + it.equip, true],
    ["D", "Materials", it.materials],
    ["E", "Direct cost (C + D)", it.direct, true],
    ["F", `OCM ${ocm}% of E`, it.ocm],
    ["G", `Profit ${profit}% of E`, it.profit],
    ["H", `VAT ${vat}% of (E + F + G)`, it.vatAmt],
    ["I", "Total cost (E + F + G + H)", it.lump, true],
  ];
  return (
    <div className="dupa">
      <div className="dupa-head"><b>{it.no}. {it.label}</b><span className="fine">{qty ? `${qty.qty.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${qty.unit}` : "1 lot"}</span></div>
      <table className="tbl compact">
        <tbody>
          {rows.map(([k, label, v, hl]) => <tr key={k} className={hl ? "hl" : undefined}><td className="dupa-k">{k}</td><td>{label}</td><td className="num">{m(v)}</td></tr>)}
          <tr className="grand"><td className="dupa-k">J</td><td>Unit cost (I ÷ {qty ? `${qty.qty.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${qty.unit}` : "1 lot"})</td><td className="num"><strong>{m(qty ? it.lump / qty.qty : it.lump)}{qty ? ` /${qty.unit}` : ""}</strong></td></tr>
        </tbody>
      </table>
    </div>
  );
}
