// v3.11.0 (SA-23): checks the sign-in helpers in lib/auth-messages.ts. Run: npx tsx scripts/auth-check.ts (must print ALL PASS)
import { callbackError, googleOn, loginMessage, safeNext } from "@/lib/auth-messages";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const q = (s: string) => new URLSearchParams(s);

// where to go after sign-in: same-site paths only
for (const [x, want] of [["/analysis", "/analysis"], ["/analysis?x=1", "/analysis?x=1"], [null, "/"], ["", "/"], ["//evil.example", "/"], ["https://evil.example", "/"], ["/\\evil.example", "/"], ["evil", "/"]] as const)
  ok(safeNext(x) === want, `next ${JSON.stringify(x)} → ${want}`);

// what came back from Supabase or Google
ok(callbackError(q("code=abc&provider=google")) === null, "a code with no error is not an error");
ok(callbackError(q("error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed+for+this+instance&provider=google")) === "not-invited", "Google account with no invite (sign-ups off) → not invited");
ok(callbackError(q("error=server_error&error_description=Signups+not+allowed+for+this+instance")) === "not-invited", "sign-ups off without the provider mark → not invited");
ok(callbackError(q("error=access_denied&error_description=The+user+denied+access&provider=google")) === "google-cancelled", "Cancel on Google's screen → cancelled");
ok(callbackError(q("error=server_error&error_description=Unable+to+exchange+external+code&provider=google")) === "google", "other Google failure → Google error");
ok(callbackError(q("error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired")) === "link", "expired email link → link error");
ok(callbackError(q("error=invalid+request:+both+auth+code+and+code+verifier+should+be+non-empty&provider=google")) === "google", "code exchange failure after Google → Google error");

// messages: every code has one, and the old ?error=1 still reads as an expired link
for (const c of ["link", "not-invited", "google-cancelled", "google"]) ok(!!loginMessage(c), `message for ${c}`);
ok(loginMessage("1") === loginMessage("link") && loginMessage(null) === null, "old error=1 reads as an expired link; no error, no message");
ok(/invite/i.test(loginMessage("not-invited")!) && !/error_description|signup/i.test(loginMessage("not-invited")!), "not-invited message is plain words, no raw error text");

// the button shows only when switched on
ok(googleOn("on") && !googleOn(undefined) && !googleOn("") && !googleOn("true"), "Google button only when NEXT_PUBLIC_GOOGLE_SIGNIN is exactly on");

console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
