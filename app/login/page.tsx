"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { APP_VERSION } from "@/lib/modules";
import { googleOn, loginMessage, safeNext } from "@/lib/auth-messages";

// v3.11.0 (SA-23): Continue with Google (shown once NEXT_PUBLIC_GOOGLE_SIGNIN is "on"); sign-ups stay invite-only.
const GOOGLE = googleOn(process.env.NEXT_PUBLIC_GOOGLE_SIGNIN);

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(
    params.get("error") ? { kind: "err", text: loginMessage(params.get("error"))! } : null
  );
  const supabase = createClient();

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setMsg({ kind: "err", text: error.message });
    router.replace(next);
    router.refresh();
  }

  async function magicLink() {
    if (!email) return setMsg({ kind: "err", text: "Enter your email first." });
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false, // invite-only
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    setBusy(false);
    setMsg(error ? { kind: "err", text: error.message } : { kind: "ok", text: "Check your email for the sign-in link." });
  }

  async function google() {
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?provider=google&next=${encodeURIComponent(next)}`,
        queryParams: { prompt: "select_account" }, // let someone with several Google accounts pick the invited one
      },
    });
    if (error) { setBusy(false); setMsg({ kind: "err", text: loginMessage("google")! }); }
  }

  return (
    <form className="login-card" onSubmit={signIn}>
      <div className="brand"><img src="/icons/logo.svg" alt="" className="logo" width={40} height={40} /> CEMP <span className="ver">{APP_VERSION}</span></div>
      <p className="login-about"><b>Construction Estimating and Management Platform.</b> Quantity estimates and project BOMs, design checks with step-by-step working, site practice cards and an engineering reference library, in one place.</p>
      <h1>Sign in</h1>
      {GOOGLE && (<>
        <button type="button" className="btn google" disabled={busy} onClick={google}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/></svg>
          Continue with Google
        </button>
        <p className="login-or"><span>or with your email</span></p>
      </>)}
      <label htmlFor="email">Email</label>
      <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="password">Password</label>
      <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <button className="btn" disabled={busy || !password}>{busy ? "Signing in…" : "Sign in"}</button>
      <button type="button" className="btn ghost" disabled={busy} onClick={magicLink}>Email me a sign-in link</button>
      {msg && <div className={`msg ${msg.kind}`}>{msg.text}</div>}
      <p className="fine">Invite-only. Ask the admin for access.{GOOGLE ? " With Google, use the email you were invited with." : ""}</p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className="login">
      <Suspense><LoginForm /></Suspense>
      <footer className="login-foot">Powered by <a href="https://darkwizlab.com" target="_blank" rel="noopener">Darkwiz Lab</a></footer>
    </main>
  );
}
