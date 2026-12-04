# Stack AI Demo Studio (prototype)

Live demos the sales team can show to clients:

| Demo | Page | What it shows |
|---|---|---|
| WhatsApp Assistant | `/demos/whatsapp` | WhatsApp-Web-style chat with one contact, the **Stack AI Assistant**: opens with a time-of-day greeting and a **tap-to-choose industry menu** (8 industries: the project we built there + a sample assistant with its own options, e.g. appointments, loans, admissions, orders, mandi prices; type *menu*, a number or an option name too) and talks about anything (everyday chat, shopping, banking, food, health, studies), with **live weather** (Open-Meteo), **live news** (Google News) and **full knowledge of Stack AI Solutions** (all 29 website pages, in `src/lib/companyKnowledge.ts`). Replies in the user's language, read ticks, quick replies, **message actions (⌄ or right-click: Reply with quote, Copy, Delete for me / for everyone)**, **attachments** (＋: documents (PDF, Word, TXT, CSV…) are read and answered with page references; photos are understood by a vision model; drag-and-drop and paste also work; sample files in `samples/`), **voice typing** (🎤: words appear live in the message box, then refined by Whisper; pick EN / हिं / తె / த next to the mic), contact info panel |
| AI Voice Agent | `/demos/voice-agent` | **Inbound** (AI receptionist answers your call) and **outbound** (AI calls the customer: reminders, lead qualification, payment reminders, feedback) with ringing, call timer and an automatic **AI call summary / CRM notes** |
| Email Summarizer | `/demos/email` | **Sample inbox**, paste or upload `.eml`. Summary, key points, action items, deadlines, priority, category, **phishing check**; **3 reply suggestions** per email; **write an email or a reply from your notes**; tone (formal, friendly, informal, polite but firm, apologetic, enthusiastic) and length (short, medium, detailed); drafts open in Gmail or your mail app (nothing is sent automatically). **Summarize whole inbox** gives a daily digest. Runs on Claude Haiku 5.5 when `ANTHROPIC_API_KEY` is set |
| Document Extractor & Analyzer | `/demos/document` | Upload PDF / Word / TXT or a photo. With `ANTHROPIC_API_KEY`, **Claude Haiku 5.5 reads the whole document** (every page of a PDF, tables, layout and scanned pages; structured output). You get: what it is about, what is inside section by section (with pages), the key points to pay attention to, key fields, tables, arithmetic checks and insights, Q&A over the full text (prompt-cached) with page citations, JSON / CSV export, and ✕ to remove the file. Without a Claude key it falls back to Groq, which reads only the first part of long files. Five fictional samples in `public/samples/` |

All businesses in the scenarios are fictional sample data.

## Run it

Requires Node.js 20+.

```bash
npm install
cp .env.example .env.local   # then add a free key (see below)
npm run dev
```

Open http://localhost:3000 in **Microsoft Edge** (best voices). Chrome also works.

### Free AI keys

| Need | Free option | Where |
|---|---|---|
| Chat / voice brain (LLM) | **Claude Haiku 5.5** (WhatsApp, Voice Agent, call summaries, greetings) | https://console.anthropic.com → `ANTHROPIC_API_KEY`; optional `CLAUDE_CHAT_MODEL`. If Claude is busy or unreachable, the app falls back to Groq (`GROQ_API_KEY`) automatically |
| | Google Gemini | https://aistudio.google.com/apikey → `GEMINI_API_KEY` |
| | Ollama (offline, no key) | `LLM_BASE_URL=http://localhost:11434/v1`, `LLM_MODEL=llama3.2` |
| Speech-to-text | Groq Whisper (same Groq key) | automatic with `GROQ_API_KEY`; falls back to the browser's speech recognition |
| Spoken replies | **Microsoft Edge** "Natural" voices (default) | free and built in; open the demos in Edge. Chrome works but sounds robotic and has no Telugu/Tamil voices |
| | Groq Orpheus (optional, English) | Groq org admin accepts the terms at https://console.groq.com/playground?model=canopylabs%2Forpheus-v1-english, then set `GROQ_TTS=on`. Also puts voice-over into exported videos |

An LLM key is **required**: every chat, call and summary is generated live by the model, so it understands free-form messages, not just button choices. Without a key the badge at the top turns red and the demos say "AI is not connected".

Save `.env.local` and the running dev server picks up the key automatically (restart it if the badge stays red). On Windows, if PowerShell blocks `npm`, use `npm.cmd run dev`.

## Customising a demo for a client ("training")

Every persona lives in [`src/lib/scenarios.ts`](src/lib/scenarios.ts). For a client pitch, copy a scenario and change:

- `business`, `agentName`, `greeting`
- `knowledge`: the facts the agent may use (menu, prices, timings, policies)
- `goal`: what the agent should achieve on the chat or call
- `summaryFields`: which CRM fields to extract after a call

This is prompt-grounding, which is enough for demos. For production, replace `knowledge` with retrieval (RAG) over the client's documents, and add tool calls (booking APIs, order lookup, CRM writes).

## Project structure

```
src/
  app/
    page.tsx                    Demo hub
    demos/<demo>/page.tsx       One page per demo
    api/chat                    Agent reply for any scenario
    api/call-summary            Post-call CRM notes (JSON)
    api/image                   Image generation proxy (keeps keys server-side)
    api/enhance-prompt          LLM prompt enhancer for images
    api/storyboard              LLM video script / scenes
    api/whatsapp/webhook        Twilio WhatsApp webhook (for a real number later)
    api/status                  Which providers are configured
  components/                   Shell, voice orb, speech + voice-loop hooks, video renderer, tones
  lib/
    llm.ts                      Chat helpers: Claude first (claudeLlm.ts), Groq / Gemini / custom as backup
    claudeLlm.ts                Claude chat engine (tools, photos) used by WhatsApp, voice and calls
    aiEngine.ts                 Which engine is live (status badge)
    emailAi.ts                  email summary + inbox digest (JSON from the LLM)
    docAi.ts                    document extraction, checks, insights and Q&A
    agent.ts                    System prompts, demo-mode replies, call summaries
    scenarios.ts                All personas and their knowledge
```

## Going from prototype to production

| Demo | Prototype (free) | Production upgrade |
|---|---|---|
| WhatsApp | Browser mock UI | Twilio WhatsApp sandbox → Meta WhatsApp Business API; point it at `/api/whatsapp/webhook` |
| Voice agent | Simulated phone in browser | Real number on Twilio / Exotel / Plivo with Vapi, Retell, LiveKit Agents or Pipecat |
| Email | Sample inbox, paste or .eml upload | Gmail / Outlook (Microsoft Graph) connection, auto-labels, drafts saved to the mailbox |
| Documents | unpdf / mammoth text, Groq vision for photos | OCR for scanned PDFs, ERP / accounting export (Tally, Zoho, SAP), approval workflows |
| Video | Canvas animation + browser recording | Remotion/FFmpeg server render with TTS voice-over, or text-to-video (Veo, Kling, Runway, Luma) |

### Connecting a real WhatsApp number (Twilio sandbox, free to test)

1. Create a Twilio account → Messaging → Try WhatsApp → join the sandbox from your phone.
2. Expose your local app: `npx ngrok http 3000` (or deploy to Vercel).
3. Set the sandbox "When a message comes in" URL to `https://<your-host>/api/whatsapp/webhook` (POST).
4. Message the sandbox number; the same agent replies. Choose the persona with `WHATSAPP_SCENARIO`.

Before going live: verify the `X-Twilio-Signature` header and store conversations in a database instead of memory.

## Merging into the main website

The site is Next.js, so the demos can move in as a `/demos` section: copy `src/app/demos`, `src/app/api/*`, `src/components` and `src/lib`, plus the `@layer components` block from `globals.css`, and add the env vars to the site's hosting. Add rate limiting (e.g. per IP) before exposing the API routes publicly.

## Known limits of the prototype

- Without a Groq key, speech recognition only works in Chrome / Edge (others can type instead).
- The natural voice is English-only; Hindi, Telugu use the browser's voices, which vary by machine.
- Free image tier is slow (~45 s per image). The video demo's motion-graphics mode needs no images.
- The exported video includes the voice-over only with `GROQ_TTS=on`; browser voices can't be recorded.
- Free LLM tiers have rate limits; fine for demos, not for production traffic.

## Call accuracy

- **Listening:** the voice agent uses AssemblyAI streaming for English and Hindi (Groq Whisper for Telugu). Both get the business's own vocabulary (`keyterms` per industry in `src/lib/industryKnowledge.ts`), so names like "Ananya Rao", "Warangal" or "Kondapur" come through right. If the caller pauses mid-sentence or mid-number, the pieces are joined into one turn.
- **Phone numbers:** `src/lib/callChecks.ts` counts the digits of any number the caller gives (digits, spoken words like "double four", +91, Hindi digits). A number that isn't a valid 10-digit Indian number is never accepted: the agent says how many digits it caught and asks again. Valid numbers are read back digit by digit for confirmation. Call summaries flag an incomplete number instead of saving it.
- **Call rules:** one detail at a time, ask again when unclear, read back key details before confirming, never invent details, and stop after a question (the server also trims any reply that runs past its first question).
- **Telugu and Hindi transcripts stay in their own script:** for these languages Whisper uses the full `whisper-large-v3` model (override with `GROQ_STT_MODEL_REGIONAL`) with a hint written in Telugu / Devanagari script. If a transcript still comes back in English or Latin letters, it is rewritten in the right script before it is shown or answered (`src/lib/nativeScript.ts`).
- **Hearing the caller reliably:** a finished turn is only ignored when it is far quieter than the caller's usual voice (a TV across the room), a filler sound, or very unsure words. The caller's usual level is the median of their last few turns, so one loud laugh or shout can't make their normal speech look like background, and anything at mic-level loudness always counts. Short answers that reuse the agent's words ("Cardiology", "Tomorrow works") are not mistaken for the agent's echo, and the agent never declares silence while words are still arriving. AssemblyAI's "voice focus" is off: in testing it silently dropped softer replies after a loud moment, while music, taps and door sounds gave no words even without it (`src/components/turnGate.ts`).
- **Mute:** the Voice Agent has a Mute button. While muted the agent hears nothing (no listening, no barge-in, no "I couldn't hear you"), and the call stays open. Stop, End call and Reset turn mute off.
- **Barge-in, every language:** the agent stops as soon as the caller starts talking and answers what they said. English and Hindi use AssemblyAI's live words; Telugu uses a watcher (`src/components/bargeWatch.ts`: browser speech recognition where available, otherwise a voice detector tuned to the caller's own voice level). The agent's own voice coming back through the speakers is ignored.
- Tested with scripted calls for all 8 inbound lines and 8 outbound campaigns (each giving a 9-digit number first), plus recorded speech through the real call page.

## Voices in every browser

Spoken replies work in any browser. Each browser's best voice is picked automatically: Edge's natural neural voices, Chrome's Google voices (English, Hindi), or the system voices in Firefox and Safari. Chrome and Safari have no Telugu voice, so those replies are shown as text there.

For the same natural voice in every browser and every language, set one server voice in `.env.local`:

| Option | Languages | Free allowance | Setup |
|---|---|---|---|
| Sarvam AI | English (India), Hindi, Telugu + 7 more Indian languages | Rs 100 credit on signup | `SARVAM_API_KEY` from https://indus.sarvam.ai/key-management |
| Azure Speech | English, Hindi, Telugu (the same neural voices as Edge) | 0.5 million characters a month | `AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION` from a Speech resource in the Azure portal |
| Groq Orpheus | English only | free with the Groq key | `GROQ_TTS=on` after accepting its terms |

Speech-to-text already works in every browser through Groq Whisper (`GROQ_API_KEY`).

## Industry training (voice agent)

The voice agent covers the same 8 industries as the WhatsApp assistant. `src/lib/industryKnowledge.ts` holds, per industry, what Stack AI built there (website facts only) and a sample business with the same demo data as the WhatsApp menus (CareFirst Hospital, TrustPoint Bank, BrightPath School, ShopEase Fashion & Home, Kisan Mitra, HomeNest Realty, Wanderly Travel, Vertex Components). `src/lib/scenarios.ts` builds 8 voice assistants, 8 inbound lines and 8 outbound campaigns from it, plus Buddy, the Stack AI concierge. Agents stay in role and mention Stack AI's project only when asked who built them. To train a demo for a real client, replace that industry's `business` text.

## Branding and WhatsApp menus

- The look follows stackaisolutions.com: near-black background, white pill buttons, azure accents (`brand-*` colours and `.btn`/`.card` in `src/app/globals.css`). The logo is `src/components/Logo.tsx` (`StackLogo`, `StackMark`, `StackAvatar`, `PoweredBy`) and the favicon is `src/app/icon.svg`. The header and footer on every page are in `src/components/SiteHeader.tsx`.
- WhatsApp menus live in `src/lib/waFlows.ts`. Each industry's intro uses only facts from the website; everything inside the sample assistants (doctors, balances, prices, IDs) is demo data and is labelled as such. Add a screen by adding a node (`"hc.newthing": () => ({ text, options })`); "back" and "main menu" buttons are added automatically. An option with `ask` sends a question to the real AI instead.
- Demo scripts under the chat (one sample conversation per industry) live in `src/lib/waScripts.ts`. Tapped steps show the real menu screen, so they always match the chat; typed steps carry a typical AI reply. `resolveScript` reports any step whose button no longer exists.

## Updating what the assistant knows about Stack AI

`src/lib/companyKnowledge.ts` holds everything from stackaisolutions.com (overview, contact, services, entry points, process, products, clients, case studies, research, careers, privacy/terms). A short overview goes into every prompt; the rest is fetched by the `get_company_info` tool only when someone asks about the company, which keeps requests small for Groq's free per-minute limits. When the website changes, edit that file.

## "Scan QR" (try the WhatsApp assistant on a phone)

The **Scan QR** button on the WhatsApp assistant shows a QR code that opens the assistant in the visitor's own phone browser (`src/components/QrShare.tsx`, `/api/share-link`).

- **Running on this computer:** the QR opens this computer's Wi-Fi address, e.g. `http://192.168.1.25:3000/demos/whatsapp`, so the phone must be on the **same Wi-Fi**. `next.config.ts` allows that address in development. If the phone can't open it, allow Node.js on *Private networks* in Windows Firewall (Windows asks the first time). Chat, menus and attachments work; voice typing needs https, so it works on the live site only.
- **Live site:** set `DEMO_PUBLIC_URL` (e.g. `https://demos.stackaisolutions.com`) and the QR opens that address from anywhere. A deployed site with no setting uses its own address automatically.

## Archived demos

Voice Chat is archived for now (see `archive/README.md` to bring it back).

Image Generation and Animated Video were replaced by the Email Summarizer and Document Extractor; their code is kept in `archive/image-video/`. The Claude Voice Agent (AssemblyAI + Claude Haiku "sandwich" page) is kept in `archive/claude-voice/`. Archived code is not built; see `archive/README.md` to bring it back.
