import { endSession, sessionFrom } from "@/lib/mail/inbox";

/** Disconnects the mailbox: forgets the Google tokens held for this browser. */
export async function POST(request: Request) {
  const { id } = sessionFrom(request);
  return Response.json({ ok: true }, { headers: { "Set-Cookie": endSession(id) } });
}
