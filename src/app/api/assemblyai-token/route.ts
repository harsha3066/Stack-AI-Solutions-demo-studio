import { errorResponse } from "@/lib/validate";

/**
 * Sandwich voice agent, first layer: a short-lived AssemblyAI streaming token for the browser.
 * The real ASSEMBLYAI_API_KEY never leaves the server; the browser opens the WebSocket with this token.
 */
export async function POST() {
  const key = process.env.ASSEMBLYAI_API_KEY?.trim();
  if (!key) return Response.json({ error: "AssemblyAI is not connected. Add ASSEMBLYAI_API_KEY to .env.local and restart the dev server." }, { status: 503 });
  try {
    // Current endpoint (docs: POST https://token.assemblyai.com/v1/token).
    const res = await fetch("https://token.assemblyai.com/v1/token", {
      method: "POST",
      headers: { authorization: key, "content-type": "application/json" },
      body: JSON.stringify({ product: "streaming", expires_in_seconds: 60, max_session_duration_seconds: 1800 }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.token) return Response.json({ token: data.token });
    }
    // Older v3 endpoint, in case the account is on it.
    const legacy = await fetch("https://streaming.assemblyai.com/v3/token?expires_in_seconds=60", {
      headers: { Authorization: key },
      signal: AbortSignal.timeout(10_000),
    });
    if (legacy.ok) {
      const data = await legacy.json();
      if (data?.token) return Response.json({ token: data.token });
    }
    const detail = (await res.text().catch(() => "")).slice(0, 200);
    return Response.json(
      { error: res.status === 401 ? "AssemblyAI rejected the API key. Check ASSEMBLYAI_API_KEY." : `AssemblyAI token request failed (${res.status}) ${detail}` },
      { status: res.status === 401 ? 401 : 502 },
    );
  } catch (err) {
    return errorResponse(err, 502);
  }
}
