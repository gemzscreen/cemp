// v3.32.0: where every project stands: key figures, the one touched last with its cost build-up, and the register.
// It was the v3.29.0 dashboard; the dashboard is about learning now, so it sits on the Projects page.
import Link from "next/link";
import { day } from "@/lib/when";
import { STATUS, breakdown, byCurrency, short, type ProjectSummary } from "@/lib/dashboard";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const Status = ({ p }: { p: ProjectSummary }) => <span className={`ds-st is-${p.status}`}>{STATUS[p.status]}</span>;

/** The one thing to do next on a project. */
function nextStep(p: ProjectSummary) {
  const at = `/estimate/projects/${p.id}`, missing = p.materials - p.priced;
  switch (p.status) {
    case "empty": return { text: "Add a calculator result to start its bill of materials.", href: "/estimate", cta: "Add an item" };
    case "pricing": return { text: `${plural(missing, "material has", "materials have")} no price yet, so the real total is higher.`, href: at, cta: "Add prices" };
    case "ready": return { text: "Every material is priced. The quotation has not been issued.", href: `${at}/quote`, cta: "Prepare quotation" };
    case "changed": return { text: `Quoted at ${short(p.quoted!.total, p.cur)} on ${day(p.quoted!.at)}. The estimate has changed since.`, href: `${at}/quote`, cta: "Revise quotation" };
    default: return { text: `Quoted at ${short(p.quoted!.total, p.cur)} on ${day(p.quoted!.at)}.`, href: `${at}/quote`, cta: "Open quotation" };
  }
}

export default function ProjectsOverview({ list }: { list: ProjectSummary[] }) {
  const last = list[0];
  const value = byCurrency(list.filter((p) => p.items > 0).map((p) => ({ cur: p.cur, v: p.cost.total })));
  const quoted = byCurrency(list.filter((p) => p.quoted).map((p) => ({ cur: p.cur, v: p.quoted!.total })));
  const nQuoted = list.filter((p) => p.quoted).length, toQuote = list.filter((p) => p.items > 0 && !p.quoted).length;
  const materials = list.reduce((s, p) => s + p.materials, 0), priced = list.reduce((s, p) => s + p.priced, 0);
  const others = (c: typeof value) => c.slice(1).map((x) => `${short(x.v, x.cur)} in ${plural(x.n, "other project")}`).join(", ");
  return (
    <div className="ds">
      <section className="ds-kpis" aria-label="Key figures">
        <div><span>Estimated value</span><b>{value[0] ? short(value[0].v, value[0].cur) : "₱0"}</b><small>{others(value) || plural(list.length, "project")}</small></div>
        <div><span>Quoted</span><b>{quoted[0] ? short(quoted[0].v, quoted[0].cur) : "None yet"}</b><small>{quoted.length > 1 ? others(quoted) : nQuoted ? `${nQuoted} of ${plural(list.length, "project")}` : `${plural(toQuote, "project")} waiting`}</small></div>
        <div><span>Materials priced</span><b>{priced} <em>of {materials}</em></b><i className="ds-meter" aria-hidden><i style={{ width: `${materials ? (100 * priced) / materials : 0}%` }} /></i></div>
      </section>
      <LatestProject p={last} />
      {list.length > 1 && <Register list={list} />}
    </div>
  );
}

/** The project you last touched: what it comes to, what that is made of, and its items. */
function LatestProject({ p }: { p: ProjectSummary }) {
  const parts = breakdown(p.cost).filter((x) => x.v > 0), sum = parts.reduce((s, x) => s + x.v, 0), next = nextStep(p);
  const rows = [...p.cost.items].sort((a, b) => b.lump - a.lump), govt = p.cost.kind === "govt";
  return (
    <section className="panel ds-card ds-last">
      <div className="ds-ch">
        <div><h2><Link href={`/estimate/projects/${p.id}`}>{p.name}</Link></h2><p className="fine">{[p.client, p.location, `updated ${day(p.updated_at)}`].filter(Boolean).join(", ")}</p></div>
        <Status p={p} />
      </div>
      {sum > 0 && <>
        <div className="ds-total"><b>{short(p.cost.total, p.cur)}</b><span>{p.status === "pricing" ? "so far, " : ""}{p.cost.vat > 0 ? "VAT included" : "no VAT"}</span></div>
        <div className="ds-bar" aria-hidden>{parts.map((x) => <i key={x.key} className={`c-${x.key}`} style={{ flexGrow: x.v / sum }} title={`${x.name}: ${short(x.v, p.cur)}`} />)}</div>
        <dl className="ds-key">{parts.map((x) => <div key={x.key}><dt><i className={`c-${x.key}`} aria-hidden />{x.name}</dt><dd>{short(x.v, p.cur)} <small>{((100 * x.v) / sum).toFixed(0)}%</small></dd></div>)}</dl>
      </>}
      {rows.length > 0 && <table className="ds-tbl">
        <thead><tr><th>Item</th><th className="n opt">Direct cost</th><th className="n">{govt ? "Amount with VAT" : "Amount before VAT"}</th></tr></thead>
        <tbody>{rows.slice(0, 6).map((r) => <tr key={r.id}><td>{r.label}{r.unpriced > 0 && <small>{plural(r.unpriced, "price")} missing</small>}</td><td className="n opt">{r.direct > 0 ? short(r.direct, p.cur) : ""}</td><td className="n">{r.direct > 0 ? short(r.lump, p.cur) : "Not priced"}</td></tr>)}</tbody>
      </table>}
      {rows.length > 6 && <p className="fine">{plural(rows.length - 6, "more item")} in the project.</p>}
      <div className="ds-next"><p>{next.text}</p><Link href={next.href} className="btn">{next.cta}</Link></div>
    </section>
  );
}

function Register({ list }: { list: ProjectSummary[] }) {
  return (
    <section className="panel ds-card">
      <h2>All projects</h2>
      <table className="ds-tbl ds-reg">
        <thead><tr><th>Project</th><th className="opt">Status</th><th className="n opt">Priced</th><th className="n">Estimate</th><th className="n opt">Updated</th></tr></thead>
        <tbody>{list.map((p) => (
          <tr key={p.id}>
            <td><Link href={`/estimate/projects/${p.id}`}>{p.name}</Link>{(p.client || p.location) && <small>{[p.client, p.location].filter(Boolean).join(", ")}</small>}<span className="ds-sm"><Status p={p} /></span></td>
            <td className="opt"><Status p={p} /></td>
            <td className="n opt">{p.materials ? `${p.priced} of ${p.materials}` : ""}</td>
            <td className="n">{p.items ? short(p.cost.total, p.cur) : ""}</td>
            <td className="n opt">{day(p.updated_at)}</td>
          </tr>))}</tbody>
      </table>
    </section>
  );
}
