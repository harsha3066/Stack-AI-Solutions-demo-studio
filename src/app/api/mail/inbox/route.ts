import { imapConfigured, listGmail, listImap, sessionFrom } from "@/lib/mail/inbox";

/** Latest emails from the connected mailbox: ?source=google|imap&max=20&unread=1. Read-only, nothing stored. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const source = url.searchParams.get("source");
  const max = Math.min(50, Math.max(1, Number(url.searchParams.get("max")) || 20));
  const unread = url.searchParams.get("unread") === "1";
  const { session } = sessionFrom(request);
  try {
    if (source === "google") {
      if (!session.google) return Response.json({ error: "Sign in with Google first." }, { status: 401 });
      return Response.json({ emails: await listGmail(session, max, unread), account: session.google.email ?? null });
    }
    if (source === "imap") {
      if (!imapConfigured()) return Response.json({ error: "IMAP isn't set up yet: add IMAP_HOST, IMAP_USER and IMAP_PASSWORD to .env.local." }, { status: 503 });
      return Response.json({ emails: await listImap(max, unread), account: process.env.IMAP_USER?.trim() ?? null });
    }
    return Response.json({ error: "Unknown mailbox" }, { status: 400 });
  } catch (err) {
    const e = err as Error & { status?: number; authenticationFailed?: boolean; responseText?: string };
    const message = e.authenticationFailed
      ? "The mail server rejected the login. Check IMAP_USER and IMAP_PASSWORD (use an app password)."
      : e.responseText || e.message;
    console.error("[mail/inbox]", message);
    return Response.json({ error: message }, { status: e.status === 401 ? 401 : 502 });
  }
}
