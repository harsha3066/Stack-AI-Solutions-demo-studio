# AI agents we can add to the Demos section

Research notes for the Stack AI demo studio. ✅ = built in this prototype. Effort is for a demo-quality prototype: S ≈ 1–2 days, M ≈ 3–5 days, L ≈ 1–2 weeks.

Selection rule: a good demo is **visual, finishes in under 2 minutes, and maps to something a client would pay for**. Prefer demos that reuse what's already built (the agent brain, voice loop and image pipeline).

## 1. Conversational agents

| # | Agent | What the client sees | Best-fit industries | Effort | Free prototype stack |
|---|---|---|---|---|---|
| 1 | ✅ WhatsApp assistant | Bot answers, books and sells in WhatsApp | Retail, clinics, restaurants, education | — | Groq/Gemini + mock UI; Twilio sandbox |
| 2 | ✅ AI voice chat | Talk to the website hands-free | Any website, kiosks | — | Browser STT/TTS + Groq |
| 3 | ✅ Inbound call agent | AI receptionist answers calls | Clinics, restaurants, support desks | — | Same voice loop + call summary |
| 4 | ✅ Outbound call agent | AI calls leads, reminders, payments, surveys | Real estate, finance, healthcare, retail | — | Same, with campaign scripts |
| 5 | Chat with your documents (RAG) | Upload a PDF/policy → ask questions with cited answers | Every industry; strongest B2B demo | M | Gemini/Groq + local embeddings (e.g. transformers.js) |
| 6 | Instagram / Facebook DM bot | Replies to DMs and comments, captures leads | D2C brands, salons, real estate | S (mock UI) | Reuse WhatsApp page with Instagram skin |
| 7 | Email triage & reply drafting | Inbox sorted by intent, AI-drafted replies | Support teams, staffing | M | LLM classification + drafted replies |
| 8 | Live interpreter | Speak Telugu → hear English (and back) | Hospitals, travel, government | S | Browser STT/TTS + LLM translation |
| 9 | Website lead-qualification chatbot | Chat widget that scores leads and books calls | B2B services, real estate | S | Reuse agent brain + summary JSON |
| 10 | AI tutor | Explains topics, quizzes the student, adapts level | Education | S | LLM + quiz UI |

## 2. Creative / generative agents

| # | Agent | What the client sees | Best-fit industries | Effort | Free prototype stack |
|---|---|---|---|---|---|
| 11 | ✅ Image generation | Product shots, ads, banners from a sentence | Marketing, ecommerce, real estate | — | Pollinations FLUX |
| 12 | ✅ Animated video generation | Topic → narrated explainer video | Marketing, training | — | LLM storyboard + canvas animation |
| 13 | Talking AI avatar video | A presenter avatar reads a script | Training, HR, marketing | M | Paid APIs (HeyGen, D-ID); open-source SadTalker is heavy |
| 14 | AI voiceover & voice cloning | Script → studio voice in many languages | Media, e-learning, IVR | S | Browser TTS for demo; ElevenLabs/Azure for quality |
| 15 | Product photo studio | Upload a product photo → new background/scene | Ecommerce, D2C | M | Background removal (in-browser) + image generation |
| 16 | Marketing copy & social post generator | One brief → captions, ads, hashtags, images | Every SMB | S | LLM + image pipeline |
| 17 | Text-to-video (generated footage) | Prompt → short realistic clip | Ads, social | S to wire up | Paid only: Veo, Kling, Runway, Luma |

## 3. Document & data agents

| # | Agent | What the client sees | Best-fit industries | Effort | Free prototype stack |
|---|---|---|---|---|---|
| 18 | Invoice / ID / form extraction | Upload a scan → structured fields + JSON | Finance, logistics, insurance | M | Gemini vision (free tier) |
| 19 | Chat with data (text-to-SQL) | Ask "sales by region last month?" → chart | Analytics / Power BI clients | M | LLM → SQL on a sample SQLite DB + charts |
| 20 | Meeting notes & action items | Upload/record audio → summary, tasks, owners | Every team | S | Browser recording + Whisper (Groq free) + LLM |
| 21 | Resume screening & ranking | Upload resumes → ranked shortlist with reasons | Staffing (fits TalentPool AI) | M | LLM scoring |
| 22 | Contract / policy reviewer | Upload a contract → risky clauses highlighted | Legal, real estate, finance | M | LLM + PDF parsing |

## 4. Vision & autonomous agents

| # | Agent | What the client sees | Best-fit industries | Effort | Free prototype stack |
|---|---|---|---|---|---|
| 23 | Webcam object / defect detection | Live boxes on camera feed, pass/fail | Manufacturing, retail | M | In-browser YOLO (onnxruntime-web / TF.js) |
| 24 | Crop / plant disease detection | Photo of a leaf → disease + advice | AgriTech | S | Gemini vision |
| 25 | Browser task agent | Agent fills forms and navigates sites on its own | Operations (fits Stack Browser) | L | Playwright + LLM tool use |
| 26 | Sales research agent | Company name → research brief + outreach draft | B2B sales | M | Web search API + LLM |
| 27 | Multi-step planner agent | Already on the website as "Try the live agent" | All | — | Existing |

## Recommended order for the next round

1. **Chat with your documents (RAG)**: the most requested enterprise use case, and it is what "training on the client's data" means to a client.
2. **Invoice / document extraction**: very visual, strong ROI story for finance and logistics clients.
3. **Live interpreter (Telugu/Hindi ↔ English)**: reuses the voice loop; striking for local clients.
4. **Meeting notes & action items**: universal and quick to build.
5. **Talking avatar video**: the most impressive creative demo, but it needs a paid API.

## Notes on cost for the live website version

- LLM: Groq / Gemini free tiers are fine for internal demos; budget a paid tier before putting demos on the public site (and add per-IP rate limiting).
- Voice: browser speech is free but varies by device. A paid streaming stack (Deepgram + ElevenLabs, or Vapi/Retell) costs roughly cents per minute and sounds much better.
- Images: Pollinations free is slow; a key with credits or a paid FLUX/Imagen API is needed for a smooth public demo.
- Video: text-to-video models are the most expensive item; keep the canvas-animation demo as the free default.
