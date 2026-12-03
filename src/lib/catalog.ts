export const LIVE_DEMOS = [
  {
    href: "/demos/whatsapp",
    icon: "💬",
    title: "WhatsApp Assistant",
    pitch: "A WhatsApp-style chat with an AI assistant that talks about anything, with live weather and news.",
    tags: ["Any topic", "Live weather", "Live news", "Multilingual"],
    accent: "from-brand-600/20 to-transparent",
  },
  {
    href: "/demos/voice-chat",
    icon: "🎙️",
    title: "AI Voice Chat",
    pitch: "Talk hands-free to a voice assistant for a hospital, bank, school, store, farm, property, travel or plant, in English, Hindi or Telugu.",
    tags: ["8 industries", "Websites & apps", "Multilingual"],
    accent: "from-brand-600/20 to-transparent",
  },
  {
    href: "/demos/voice-agent",
    icon: "📞",
    title: "AI Call Agents",
    pitch: "Inbound business lines and outbound reminder, sales and alert calls for our 8 industries, with automatic CRM notes.",
    tags: ["Inbound", "Outbound", "8 industries", "Call summaries"],
    accent: "from-brand-600/20 to-transparent",
  },
  {
    href: "/demos/email",
    icon: "📧",
    title: "Email Summarizer",
    pitch: "Long emails and whole inboxes turned into summaries, action items, deadlines and ready-to-send replies, with phishing checks.",
    tags: ["Inbox digest", "Action items", "Reply drafts", "Phishing check"],
    accent: "from-brand-600/20 to-transparent",
  },
  {
    href: "/demos/document",
    icon: "📄",
    title: "Document Extractor & Analyzer",
    pitch: "Invoices, contracts, resumes, statements and reports turned into clean data, with checks, red flags and Q&A.",
    tags: ["Invoices", "Contracts", "Resumes", "Photos & scans"],
    accent: "from-brand-600/20 to-transparent",
  },
] as const;

/** Candidate demos to add next, grouped by category (see RESEARCH.md for detail). */
export const NEXT_DEMOS: { group: string; items: { name: string; fit: string }[] }[] = [
  {
    group: "Conversational",
    items: [
      { name: "Instagram / Facebook DM bot", fit: "Retail, D2C" },
      { name: "Email auto-replies & ticket routing", fit: "Support teams" },
      { name: "Live interpreter (speech translation)", fit: "Travel, healthcare" },
    ],
  },
  {
    group: "Creative",
    items: [
      { name: "Image generation (ads, product shots)", fit: "Marketing, ecommerce" },
      { name: "Animated explainer videos", fit: "Training, marketing" },
      { name: "AI voiceover & voice cloning", fit: "Media, e-learning" },
      { name: "Product photo studio (background swap)", fit: "Ecommerce" },
      { name: "Ad copy & social post generator", fit: "Marketing" },
    ],
  },
  {
    group: "Documents & data",
    items: [
      { name: "Chat with data (text-to-SQL dashboards)", fit: "Analytics clients" },
      { name: "Meeting notes & action items", fit: "Any team" },
      { name: "Resume screening (TalentPool AI)", fit: "Staffing" },
    ],
  },
  {
    group: "Vision & agents",
    items: [
      { name: "Webcam object & defect detection", fit: "Manufacturing, retail" },
      { name: "Crop disease detection from photo", fit: "AgriTech" },
      { name: "Browser task agent (Stack Browser)", fit: "Operations" },
      { name: "Sales research & lead-gen agent", fit: "B2B sales" },
    ],
  },
];
