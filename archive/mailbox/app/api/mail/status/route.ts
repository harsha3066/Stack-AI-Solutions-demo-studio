import { connection } from "next/server";
import { googleConfigured, imapAccount, imapConfigured, sessionCookie, sessionFrom } from "@/lib/mail/inbox";

/** Which mailboxes can be connected, and which one is connected now. Never returns tokens or passwords. */
export async function GET(request: Request) {
  await connection();
  const { id, session, isNew } = sessionFrom(request);
  const body = {
    google: { configured: googleConfigured(), connected: !!session.google, email: session.google?.email ?? null },
    imap: { configured: imapConfigured(), account: imapConfigured() ? imapAccount() : null },
  };
  return Response.json(body, isNew ? { headers: { "Set-Cookie": sessionCookie(id) } } : undefined);
}
