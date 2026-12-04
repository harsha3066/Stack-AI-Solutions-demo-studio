import { shareLink } from "@/lib/shareLink";
import { errorResponse } from "@/lib/validate";

/** GET /api/share-link?path=/demos/whatsapp -> { url, kind, svg }: a link (and QR code) a phone can open. */
export async function GET(request: Request) {
  const path = new URL(request.url).searchParams.get("path") ?? "/";
  // Only pages of this site.
  if (!/^\/[a-z0-9/_-]*$/i.test(path)) return Response.json({ error: "Invalid path" }, { status: 400 });
  // Behind a proxy (or opened over Wi-Fi), the Host header says how the visitor reached the site.
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  const requestUrl = host ? `${proto}://${host}/` : request.url;
  try {
    return Response.json(await shareLink(path, requestUrl), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, 500);
  }
}
