import { googleExchangeCode, sessionFrom } from "@/lib/mail/inbox";

/** Google sends the user back here after sign-in; we swap the one-time code for tokens (kept on the server). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (q: string) => new Response(null, { status: 302, headers: { Location: `/demos/email?${q}` } });
  const { session } = sessionFrom(request);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (url.searchParams.get("error")) return back(`mail_error=${encodeURIComponent("Google sign-in was cancelled.")}`);
  if (!code || !state || state !== session.oauthState) return back(`mail_error=${encodeURIComponent("Sign-in didn't match. Please try again.")}`);
  session.oauthState = undefined;
  try {
    await googleExchangeCode(session, code, url.origin);
    return back("connected=google");
  } catch (err) {
    return back(`mail_error=${encodeURIComponent((err as Error).message)}`);
  }
}
