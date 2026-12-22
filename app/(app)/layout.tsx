import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe, displayName, firstName, roleName } from "@/lib/auth";
import { Suspense } from "react";
import { APP_VERSION } from "@/lib/modules";
import NavMenu from "@/components/NavMenu";
import SideNav, { PageName } from "@/components/SideNav";
import Avatar from "@/components/Avatar";
import Clock from "@/components/Clock";
import FormNudge from "@/components/FormNudge";
import NavIcon from "@/components/NavIcon";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, role, fullName, avatar, jobTitle } = await getMe();
  if (!user) redirect("/login");
  const name = displayName(fullName, user.email);
  const canReview = role === "admin" || role === "editor";
  const { count: todo } = canReview ? await supabase.from("entries").select("id", { count: "exact", head: true }).eq("status", "review") : { count: 0 };

  return (
    <>
      <SideNav todo={todo ?? 0} />
      <header className="topbar">
        <Link href="/" className="brand" title="CEMP · Construction Estimating and Management Platform"><img src="/icons/logo.svg" alt="CEMP home" className="logo" width={34} height={34} /></Link>
        <PageName />
        <form action="/search" className="nav-search"><input name="q" placeholder="Search tools, codes, practices" aria-label="Search CEMP" /></form>
        <Link href="/search" className="top-search" aria-label="Search"><NavIcon name="search" size={22} /></Link>
        <Suspense fallback={<span className="navmenu-fallback">Account</span>}>
          <NavMenu className="me" align="right" label={<span className="acct"><Avatar name={name} src={avatar} /><span className="hi"><b>{firstName(name)}</b></span></span>}>
            <div className="menu-head">
              <Avatar name={name} src={avatar} size={42} />
              <div><b>{name}</b><small>{jobTitle ?? user.email}</small><small>{user.email} · {roleName(role)}</small></div>
            </div>
            <Link href="/account"><span className="ico">☺</span><span><strong>Profile &amp; password</strong><small>Name, title, photo, password</small></span></Link>
            <Link href="/saved"><span className="ico">★</span><span><strong>Saved &amp; notes</strong></span></Link>
            <Link href="/more"><span className="ico"><NavIcon name="more" size={16} /></span><span><strong>Display and all settings</strong></span></Link>
            <form action="/auth/signout" method="post"><button className="menu-btn"><span className="ico">⏻</span><span><strong>Sign out</strong></span></button></form>
          </NavMenu>
        </Suspense>
      </header>
      <main className="wrap">{children}</main>
      <FormNudge />
      <footer className="foot">
        <div className="fl"><Clock /></div>
        <div className="fc"><b>CEMP</b> · Construction Estimating and Management Platform · Powered by <a href="https://darkwizlab.com" target="_blank" rel="noopener">Darkwiz Lab</a> 2026</div>
        <div className="fr"><Link href="/releases" className="ver-pill">{APP_VERSION}</Link></div>
      </footer>
    </>
  );
}
