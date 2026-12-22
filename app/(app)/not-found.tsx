import Link from "next/link";

/** v3.25.0: a wrong address inside the app keeps the header and menu, and offers somewhere to go. */
export default function NotFound() {
  return (
    <div className="empty">
      <strong>Page not found.</strong>
      <p>The address may be mistyped, or the item was archived or deleted.</p>
      <p><Link href="/">Dashboard</Link> · <Link href="/estimate">Estimate</Link> · <Link href="/tools">Tools</Link> · <Link href="/search">Search</Link></p>
    </div>
  );
}
