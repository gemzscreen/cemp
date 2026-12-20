import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { callbackError, safeNext } from "@/lib/auth-messages";

// v3.11.0 (SA-23): also the return point for Google sign-in (?provider=google). Errors from Supabase or Google come back
// as query parameters; they are turned into a short code for the sign-in page, never shown raw.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));
  const bad = callbackError(searchParams);
  if (!bad && code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    const p = new URLSearchParams({ error: error.message, ...(searchParams.get("provider") ? { provider: searchParams.get("provider")! } : {}) });
    return NextResponse.redirect(`${origin}/login?error=${callbackError(p) ?? "link"}`);
  }
  return NextResponse.redirect(`${origin}/login?error=${bad ?? "link"}`);
}
