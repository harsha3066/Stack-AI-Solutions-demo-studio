# Archived demos

Image Generation and Animated Video Generation were taken out of the app (replaced by Email Summarizer and
Document Extractor & Analyzer). Their code is kept here, outside `src`, so it is not built.

To bring one back, move the folders back to the same paths under `src/` (for example
`archive/image-video/app/demos/image` -> `src/app/demos/image`, plus its `api` routes and `lib`/`components` files),
re-add it to `src/lib/catalog.ts` and `src/components/SiteHeader.tsx`, and restore the `image` field in `/api/status`.

## Claude Voice Agent (archive/claude-voice)

The sandwich-model page (AssemblyAI -> Claude Haiku 5.5 -> voice) at `/demos/voice-sandwich`, its streaming route `/api/voice-llm` and `lib/claudeVoice.ts`. AssemblyAI listening itself is still used by the call agents (`/api/assemblyai-token`, `components/useAssemblyStream.ts`). To bring the page back, move the three paths back under `src/`, re-add it to `src/lib/catalog.ts` and `src/components/SiteHeader.tsx`, and set `ANTHROPIC_API_KEY`.
