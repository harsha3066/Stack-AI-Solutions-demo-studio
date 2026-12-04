# Archived demos

Image Generation and Animated Video Generation were taken out of the app (replaced by Email Summarizer and
Document Extractor & Analyzer). Their code is kept here, outside `src`, so it is not built.

To bring one back, move the folders back to the same paths under `src/` (for example
`archive/image-video/app/demos/image` -> `src/app/demos/image`, plus its `api` routes and `lib`/`components` files),
re-add it to `src/lib/catalog.ts` and `src/components/SiteHeader.tsx`, and restore the `image` field in `/api/status`.

## Voice Chat (archive/voice-chat)

The hands-free AI Voice Chat page (`/demos/voice-chat`: Buddy and the 8 industry voice assistants). Everything it uses is still in the app (`useVoiceConversation`, `VoiceOrb`, `MuteButton`, `Transcript`, the `vc-*` scenarios in `src/lib/scenarios.ts`), so to bring it back:

1. Move `archive/voice-chat/app/demos/voice-chat` back to `src/app/demos/voice-chat`.
2. Add `{ href: "/demos/voice-chat", label: "Voice Chat" }` to `LINKS` in `src/components/SiteHeader.tsx`.
3. Add its card back to `LIVE_DEMOS` in `src/lib/catalog.ts` (href `/demos/voice-chat`, icon 🎙️, title "AI Voice Chat").

## Claude Voice Agent (archive/claude-voice)

The sandwich-model page (AssemblyAI -> Claude Haiku 5.5 -> voice) at `/demos/voice-sandwich`, its streaming route `/api/voice-llm` and `lib/claudeVoice.ts`. AssemblyAI listening itself is still used by the call agents (`/api/assemblyai-token`, `components/useAssemblyStream.ts`). To bring the page back, move the three paths back under `src/`, re-add it to `src/lib/catalog.ts` and `src/components/SiteHeader.tsx`, and set `ANTHROPIC_API_KEY`.

## Email Summarizer "My mailbox" (archive/mailbox)

The read-only mailbox connection (Sign in with Google / any IMAP mailbox) was taken out; the Email Summarizer now
uses the sample inbox plus paste and .eml upload. To bring it back:

1. Move `archive/mailbox/app/api/mail` -> `src/app/api/mail`, `archive/mailbox/lib/mail` -> `src/lib/mail` and
   `archive/mailbox/components/email/MailboxPanel.tsx` -> `src/components/email/MailboxPanel.tsx`.
2. `npm install imapflow mailparser` and `npm install -D @types/mailparser`.
3. In `src/app/demos/email/page.tsx`, re-add the "Sample inbox / My mailbox" switch that renders `<MailboxPanel>`
   (see git history before the mailbox removal).
4. Add `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (redirect URI `http://localhost:3000/api/mail/google/callback`)
   and/or `IMAP_HOST`, `IMAP_PORT`, `IMAP_USER`, `IMAP_PASSWORD` to `.env.local`.
