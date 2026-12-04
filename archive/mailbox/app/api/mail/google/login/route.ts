import { randomBytes } from "node:crypto";
import { googleAuthUrl, googleConfigured, sessionCookie, sessionFrom } from "@/lib/mail/inbox";

/** Starts "Sign in with Google" (read-only Gmail access). */
export async function GET(request: Request) {
  if (!googleConfigured()) {
    return Response.json({ error: "Gmail isn't set up yet: add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local." }, { status: 503 });
  }
  const { id, session } = sessionFrom(request);
  session.oauthState = randomBytes(16).toString("hex"); // protects the callback against forged requests
  const origin = new URL(request.url).origin;
  return new Response(null, {
    status: 302,
    headers: { Location: googleAuthUrl(origin, session.oauthState), "Set-Cookie": sessionCookie(id) },
  });
}
