import { connection } from "next/server";
import { chatEngine } from "@/lib/aiEngine";
import { groqKey, ttsProvider } from "@/lib/speech";

export async function GET() {
  await connection(); // read env at request time, not at build time
  const llm = chatEngine();
  return Response.json({
    llm, // { provider, model, backup? } of the chat engine (Claude when ANTHROPIC_API_KEY is set)
    // Whisper speech-to-text needs a Groq key; Groq's voice is opt-in. The browser handles the rest.
    serverSpeech: !!groqKey(),
    serverTts: !!ttsProvider(),
    tts: ttsProvider(), // { name, languages } of the server voice, or null for browser voices
    // Sandwich voice agent: AssemblyAI streaming speech-to-text + Claude.
    sandwich: { assemblyai: !!process.env.ASSEMBLYAI_API_KEY?.trim(), claude: !!process.env.ANTHROPIC_API_KEY?.trim(), model: process.env.CLAUDE_VOICE_MODEL?.trim() || "claude-haiku-5-5" },
  });
}
