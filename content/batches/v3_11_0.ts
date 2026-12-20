// v3.11.0 (SA-23): Google sign-in, invite-only kept.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.11.0",
  batch_name: "Sign in with Google",
  notes: [
    "Continue with Google on the sign-in page, for invited users signing in with their invited email",
    "Sign-ups stay invite-only: a Google account with no invite is refused with a plain message",
    "Clear messages when Google sign-in is cancelled or fails; email, password and sign-in links work as before",
  ],
  clauses: [],
  entries: [],
};
export default batch;
