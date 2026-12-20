// v3.11.0 (SA-23): sign-in helpers shared by the sign-in page and the auth callback, kept apart from React and Next so
// scripts/auth-check.ts can test them. Sign-ups stay invite-only: the Supabase project has "Allow new users to sign
// up" off, so a Google account whose email has no invited CEMP user is refused by Supabase itself; an invited user
// who signs in with Google using the same email is linked to their existing account by Supabase (same verified email).

/** Only same-site paths are followed after sign-in (no //host or full URLs), so a link can't send someone elsewhere. */
export const safeNext = (next: string | null | undefined) => (next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/");

/** Error code put on /login by the callback, from what Supabase or Google sent back. */
export type LoginError = "link" | "not-invited" | "google-cancelled" | "google";
export function callbackError(p: URLSearchParams): LoginError | null {
  const err = p.get("error"), desc = `${p.get("error_description") ?? ""} ${p.get("error_code") ?? ""}`.toLowerCase();
  if (!err && !p.get("error_code")) return null;
  if (/signups? not allowed|signup_disabled|user not found|not invited/.test(desc)) return "not-invited";
  // the person pressed Cancel on Google's screen: Google answers access_denied and Supabase passes it on
  if (err === "access_denied" && p.get("provider") === "google") return "google-cancelled";
  return p.get("provider") === "google" ? "google" : "link";
}

/** What the sign-in page says for each code. Unknown codes (older links used error=1) read as an expired link. */
export function loginMessage(code: string | null): string | null {
  if (!code) return null;
  switch (code) {
    case "not-invited": return "That Google account isn't invited to CEMP. Ask the admin for an invite, then sign in with Google using the invited email.";
    case "google-cancelled": return "Google sign-in was cancelled.";
    case "google": return "Google sign-in didn't work. Try again, or use your email and password.";
    default: return "Sign-in link was invalid or expired.";
  }
}

/** Google sign-in shows only when NEXT_PUBLIC_GOOGLE_SIGNIN is "on", so the button never appears before the provider
 *  is set up in Supabase (until then Supabase answers "provider is not enabled"). */
export const googleOn = (flag: string | undefined) => flag === "on";
