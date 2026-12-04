"use client";

// WhatsApp-style chat (Web layout) with one contact: the Stack AI Assistant.
// It opens with a time-of-day greeting and a tap-to-choose industry menu (see lib/waFlows.ts):
// each industry shows the project Stack AI built there plus a sample assistant with its own options.
// Anything typed goes to the real AI, which chats about anything and looks up live weather and news.

import { Fragment, type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DemoShell, useStatus } from "@/components/DemoShell";
import { DemoScripts } from "@/components/DemoScripts";
import { PhoneFrame } from "@/components/PhoneFrame";
import { QrShare } from "@/components/QrShare";
import { StackAvatar } from "@/components/Logo";
import { useDictation } from "@/components/useDictation";
import { parseReply, sendChat, timeNow } from "@/lib/client";
import { getScenario } from "@/lib/scenarios";
import { type FlowNode, type FlowOption, INDUSTRIES, flowNode, isGreetingReply, isMenuRequest, optionKey } from "@/lib/waFlows";
import { DEMO_SCRIPTS } from "@/lib/waScripts";

type Msg = {
  id: number;
  role: "user" | "assistant";
  text: string;
  options: string[];
  time: string;
  status?: "sent" | "delivered" | "read";
  tools?: string[];
  error?: boolean;
  /** The message this one replies to (shown as a quote inside the bubble). */
  replyTo?: { id: number; role: Msg["role"]; text: string };
  /** "Delete for everyone": the bubble stays with a placeholder text. */
  deleted?: boolean;
  /** A photo or document sent with the message. */
  attachment?: UiAttachment;
  /** Tap-to-choose buttons under an assistant message (menus). */
  buttons?: FlowOption[];
  /** What the AI sees instead of the text (a menu option that asks the AI a fuller question). */
  modelText?: string;
};

type UiAttachment = {
  kind: "image" | "document";
  name: string;
  size: number;
  url: string; // local object URL, for opening/previewing in the browser
  dataUrl?: string; // photos: resized JPEG sent to the AI
  text?: string; // documents: extracted text sent to the AI
  pages?: number;
  ready: boolean; // false while a document is still being read
};

const DELETED_TEXT = "🚫 You deleted this message";
const DOC_ACCEPT = ".pdf,.docx,.txt,.md,.csv,.tsv,.json,.log,.xml,.html,.yaml,.yml,application/pdf,text/*";

function formatBytes(n: number) {
  return n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function fileExt(name: string) {
  return (name.split(".").pop() ?? "").toUpperCase().slice(0, 4);
}

function docColor(name: string) {
  const ext = fileExt(name);
  return ext === "PDF" ? "bg-[#e5484d]" : ext === "DOCX" ? "bg-[#2b6cb0]" : ext === "CSV" ? "bg-[#2f855a]" : "bg-[#6b7280]";
}

/** Resizes a photo to at most 1280 px and returns a JPEG data URL (small enough to send to the AI). */
async function photoToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** Text shown for a message in previews and quotes, e.g. "📄 Report.pdf" when it has no caption. */
function messageLabel(m: Pick<Msg, "text" | "attachment">) {
  if (m.text) return m.text;
  if (m.attachment) return m.attachment.kind === "image" ? "📷 Photo" : `📄 ${m.attachment.name}`;
  return "";
}

function quoteAuthor(role: Msg["role"]) {
  return role === "user" ? "You" : ASSISTANT.business;
}

/** What the AI sees for a message: replies carry the quoted text so it knows the context. */
function forModel(m: Msg): string {
  if (m.modelText) return m.modelText;
  if (!m.replyTo) return m.text;
  const quoted = m.replyTo.text.length > 300 ? `${m.replyTo.text.slice(0, 300)}…` : m.replyTo.text;
  return `[Replying to ${m.replyTo.role === "user" ? "my earlier message" : "your earlier message"}: "${quoted}"]\n${m.text}`;
}

const ASSISTANT = getScenario("wa-general")!;
const EMOJIS = "😀 😂 😊 😍 🙏 👍 👋 🙌 🎉 ❤️ 🔥 😅 🤔 😢 😮 👏 ✅ ⭐ ☀️ 🌧️ 🍛 🛒 💳 📦".split(" ");
const VOICE_LANGS = [
  { code: "en-IN", short: "EN" },
  { code: "hi-IN", short: "हिं" },
  { code: "te-IN", short: "తె" },
];
const TOOL_LABEL: Record<string, string> = { get_weather: "🌤 Live weather", get_news: "📰 Live news" };

// ---- Time-of-day greeting, read from the visitor's clock once per page load (client only) ----
let openedAt: string | null = null;
function greetingSnapshot() {
  if (!openedAt) {
    const hour = new Date().getHours();
    const period = hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 17 ? "afternoon" : "evening";
    openedAt = `Hi, good ${period}! 👋 Welcome to *Stack AI Solutions*.|${timeNow()}`;
  }
  return openedAt;
}
const noopSubscribe = () => () => {};

/** Renders WhatsApp-style *bold* and _italic_ safely (no HTML injection). */
function waFormat(text: string): ReactNode[] {
  // Models sometimes answer in Markdown (**bold**, "- " bullets); show those the WhatsApp way too.
  const lines = text
    .trim()
    .split("\n")
    .map((l) => l.replace(/\s+$/, "").replace(/^\s*[-*]\s+/, "• "));
  return lines.map((line, li) => (
    <Fragment key={li}>
      {li > 0 && <br />}
      {line.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|_[^_\n]+_)/g).map((part, pi) =>
        /^\*\*[^*]+\*\*$/.test(part) ? (
          <strong key={pi}>{part.slice(2, -2)}</strong>
        ) : /^\*[^*]+\*$/.test(part) ? (
          <strong key={pi}>{part.slice(1, -1)}</strong>
        ) : /^_[^_]+_$/.test(part) ? (
          <em key={pi}>{part.slice(1, -1)}</em>
        ) : (
          <Fragment key={pi}>{part}</Fragment>
        ),
      )}
    </Fragment>
  ));
}

function preview(text: string) {
  return text.replace(/\*\*?|_/g, "").replace(/\s*\n\s*/g, " ").trim();
}

function Avatar({ size = 49 }: { size?: number }) {
  return <StackAvatar size={size} />;
}

function Ticks({ status }: { status?: Msg["status"] }) {
  if (!status) return null;
  if (status === "sent") return <span className="text-[#8696a0]">✓</span>;
  return <span className={status === "read" ? "text-[#53bdeb]" : "text-[#8696a0]"}>✓✓</span>;
}

export default function WhatsAppDemo() {
  const status = useStatus();
  // Industry picked with the buttons above the chat (null = all industries). Same ids as the demo scripts.
  const [focus, setFocus] = useState<string | null>(null);
  const focusIndustry = INDUSTRIES.find((i) => i.id === focus);
  const focusLabel = DEMO_SCRIPTS.find((s) => s.id === focus)?.label;
  /** Where "menu" goes: the chosen industry's menu, or the main menu. */
  const homeNode = focus && focus !== "chat" ? focus : "main";
  const [messages, setMessages] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [showInfo, setShowInfo] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [voiceLang, setVoiceLang] = useState("en-IN");
  // Attachments (＋ button): the file waiting to be sent, the menu, and hidden file pickers.
  const [pending, setPending] = useState<UiAttachment | null>(null);
  const [attachMenu, setAttachMenu] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const docInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [actionsFor, setActionsFor] = useState<number | null>(null); // message whose ⌄ menu is open
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Msg | null>(null);
  const [hiddenIntro, setHiddenIntro] = useState<number[]>([]); // greeting / first menu deleted "for me"
  const [highlight, setHighlight] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const idRef = useRef(0);
  // Voice typing: live words from the browser, final text refined by Groq Whisper when available.
  const dictation = useDictation({ lang: voiceLang, useWhisper: !!status?.serverSpeech });
  const listening = dictation.phase !== "idle";

  // null while prerendering on the server; filled in from the visitor's clock in the browser.
  const snapshot = useSyncExternalStore(noopSubscribe, greetingSnapshot, () => null);
  // Opening messages: the greeting, then "How can I help you today?" with the industry menu.
  // The chat opens with the greeting only; "How can I help you?" + options follow once the client replies.
  const intro: Msg[] = snapshot
    ? ([{ id: 0, role: "assistant", text: snapshot.split("|")[0], options: [], time: snapshot.split("|")[1] }] satisfies Msg[]).filter(
        (m) => !hiddenIntro.includes(m.id),
      )
    : [];
  const all = [...intro, ...messages];

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, typing]);

  // Latest messages, for code that runs across awaits (where `all` from this render could be stale).
  const allRef = useRef<Msg[]>([]);
  useEffect(() => {
    allRef.current = all;
  });

  async function send(raw: string, modelText?: string): Promise<void> {
    const text = raw.trim();
    const attachment = pending?.ready ? pending : undefined;
    if ((!text && !attachment) || typing || (pending && !pending.ready)) return;
    const current = allRef.current.length ? allRef.current : all;
    const latestButtons = [...current].reverse().find((m) => m.role === "assistant" && !m.error)?.buttons;
    // First reply to the greeting: a greeting back gets the next message ("How can I help you?" + options) at once;
    // anything else is answered by the AI first and then followed by that message.
    const firstReply = !current.some((m) => m.role === "user");
    if (firstReply && !attachment && !modelText && isGreetingReply(text)) return openNode("start", text);
    if (!attachment && !replyTo && !modelText) {
      // "menu" opens the main menu; "2" or "healthcare" picks a button of the latest menu, like WhatsApp bots.
      if (isMenuRequest(text)) return openNode(homeNode, text);
      const typed = optionKey(text);
      const byNumber = /^\d{1,2}$/.test(typed) ? latestButtons?.[Number(typed) - 1] : undefined;
      const byLabel = latestButtons?.find((o) => typed.length > 2 && optionKey(o.label) === typed);
      const picked = byNumber ?? byLabel;
      if (picked) return choose(picked, text);
    }
    const userMsg: Msg = {
      id: ++idRef.current,
      role: "user",
      text,
      options: [],
      time: timeNow(),
      status: "sent",
      ...(modelText ? { modelText } : {}),
      ...(attachment ? { attachment } : {}),
      ...(replyTo ? { replyTo: { id: replyTo.id, role: replyTo.role, text: messageLabel(replyTo) } } : {}),
    };
    // Errors and deleted messages are not part of the conversation the AI sees.
    // Documents are always sent (the AI picks the relevant parts); photos only with the newest message.
    const history = [...current.filter((m) => !m.error && !m.deleted), userMsg].map((m) => {
      const a = m.attachment;
      const attachments =
        a?.kind === "document" && a.text
          ? [{ kind: "document", name: a.name, text: a.text, pages: a.pages }]
          : a?.kind === "image" && a.dataUrl && m.id === userMsg.id
            ? [{ kind: "image", name: a.name, dataUrl: a.dataUrl }]
            : undefined;
      return {
        role: m.role,
        content: forModel(m) || (a?.kind === "image" ? (m.id === userMsg.id ? "" : "[I sent a photo earlier]") : ""),
        ...(attachments ? { attachments } : {}),
      };
    });
    setMessages((ms) => [...ms, userMsg]);
    setDraft("");
    setReplyTo(null);
    setPending(null);
    setAttachMenu(false);
    setTyping(true);
    setEmojiOpen(false);

    const setStatus = (s: Msg["status"]) => setMessages((ms) => ms.map((m) => (m.id === userMsg.id ? { ...m, status: s } : m)));
    setTimeout(() => setStatus("delivered"), 350);

    try {
      const [res] = await Promise.all([sendChat(ASSISTANT.id, history, focusIndustry ? { focus: focusIndustry.id } : {}), new Promise((r) => setTimeout(r, 700))]);
      const { text: reply, options } = parseReply(res.reply);
      const botMsg: Msg = { id: ++idRef.current, role: "assistant", text: reply, options, time: timeNow(), tools: res.toolsUsed ?? [] };
      setMessages((ms) => [...ms.map((m) => (m.role === "user" ? { ...m, status: "read" as const } : m)), botMsg]);
      if (firstReply && focus !== "chat") {
        await new Promise((r) => setTimeout(r, 900));
        const node = startNode(true);
        setMessages((ms) => [...ms, { id: ++idRef.current, role: "assistant", text: node.text, buttons: node.options, options: [], time: timeNow() }]);
      }
    } catch (err) {
      setMessages((ms) => [
        ...ms,
        { id: ++idRef.current, role: "assistant", text: `⚠️ ${(err as Error).message}`, options: [], time: timeNow(), error: true },
      ]);
    } finally {
      setTyping(false);
    }
  }

  // ---------- Menus (tap-to-choose buttons) ----------

  /** A button was tapped (or its number/name typed). */
  function choose(o: FlowOption, typedText?: string): void | Promise<void> {
    if (o.url) {
      window.open(o.url, "_blank", "noopener");
      return;
    }
    if (o.ask) return send(typedText ?? o.label, o.ask);
    if (o.next) return openNode(o.next, typedText ?? o.label);
  }

  /** Shows the user's choice, then the next menu after a short "typing…", all without the AI. */
  function openNode(next: string, label: string): Promise<void> {
    if (typing) return Promise.resolve();
    const userMsg: Msg = { id: ++idRef.current, role: "user", text: label, options: [], time: timeNow(), status: "sent" };
    setMessages((ms) => [...ms, userMsg]);
    setDraft("");
    setEmojiOpen(false);
    setAttachMenu(false);
    setTyping(true);
    setTimeout(() => setMessages((ms) => ms.map((m) => (m.id === userMsg.id ? { ...m, status: "delivered" } : m))), 250);
    return new Promise((resolve) =>
      setTimeout(() => {
        const node = next === "start" ? startNode() : menuNode(next);
        const botMsg: Msg = { id: ++idRef.current, role: "assistant", text: node.text, buttons: node.options, options: [], time: timeNow() };
        setMessages((ms) => [...ms.map((m) => (m.role === "user" ? { ...m, status: "read" as const } : m)), botMsg]);
        setTyping(false);
        resolve();
      }, 650),
    );
  }

  /** The message after the greeting: the picked industry's menu, the everyday-chat prompt, or the main menu. */
  function startNode(afterAnswer = false): FlowNode {
    // After the AI has answered a first question, ask "anything else?" instead of "how can I help?".
    const lead = afterAnswer ? "Anything else I can help you with? 😊" : "How can I help you today? 😊";
    if (focus === "chat") {
      return { text: `${lead}\n\nAsk me anything: live weather and news, recipes, studies, travel tips… just type your question.`, options: [] };
    }
    const node = menuNode(homeNode);
    const body = homeNode === "main" ? node.text.replace(/^How can I help you today\? 😊\n\n/, "") : node.text;
    return { ...node, text: `${lead}\n\n${body}` };
  }

  /** A menu screen; while an industry is picked, the "Main menu" button is hidden so the chat stays on it. */
  function menuNode(id: string): FlowNode {
    const node = flowNode(id);
    return focus && focus !== "chat" ? { ...node, options: node.options.filter((o) => o.next !== "main") } : node;
  }

  /** Industry button above the chat: start a fresh conversation about that industry. */
  function pickIndustry(id: string | null) {
    if (typing) return;
    setFocus(id);
    setMessages([]);
    setHiddenIntro([]);
    setReplyTo(null);
    setPending(null);
    setDraft("");
    setActionsFor(null);
  }

  // ---------- Attachments ----------

  /** Prepares a picked/dropped/pasted file: photos are resized, documents are read on the server. */
  async function attachFile(file: File) {
    setAttachMenu(false);
    setAttachError(null);
    if (file.size > 15 * 1024 * 1024) return setAttachError("That file is larger than 15 MB.");
    const url = URL.createObjectURL(file);
    const base = { name: file.name || "file", size: file.size, url };

    if (file.type.startsWith("image/")) {
      try {
        const dataUrl = await photoToDataUrl(file);
        setPending({ ...base, kind: "image", dataUrl, ready: true });
      } catch {
        setAttachError("Couldn't open that image. Try a JPG or PNG.");
      }
    } else {
      setPending({ ...base, kind: "document", ready: false });
      try {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch("/api/extract", { method: "POST", body: form });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || `Couldn't read the file (${res.status}).`);
        setPending((p) => (p && p.url === url ? { ...p, text: data.text, pages: data.pages, ready: true } : p));
      } catch (err) {
        setPending((p) => (p && p.url === url ? null : p));
        setAttachError((err as Error).message);
      }
    }
    setTimeout(() => inputRef.current?.focus(), 30);
  }

  function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again
    if (file) attachFile(file);
  }

  // ---------- Message actions (Reply / Copy / Delete) ----------

  function showToast(text: string) {
    setToast(text);
    setTimeout(() => setToast((t) => (t === text ? null : t)), 1800);
  }

  function startReply(m: Msg) {
    setReplyTo(m);
    setActionsFor(null);
    setTimeout(() => inputRef.current?.focus(), 30);
  }

  async function copyMessage(m: Msg) {
    setActionsFor(null);
    // 1) Copy synchronously inside the click (works in every browser, no permission prompt).
    const area = document.createElement("textarea");
    area.value = messageLabel(m);
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {}
    area.remove();
    // 2) Otherwise try the modern clipboard API, without waiting forever on a permission prompt.
    if (!ok && navigator.clipboard) {
      ok = await Promise.race([
        navigator.clipboard.writeText(m.text).then(
          () => true,
          () => false,
        ),
        new Promise<boolean>((r) => setTimeout(() => r(false), 1500)),
      ]);
    }
    showToast(ok ? "Message copied" : "Couldn't copy: clipboard access was blocked");
  }

  function deleteForMe(m: Msg) {
    if (m.id <= 0) setHiddenIntro((h) => [...h, m.id]);
    else setMessages((ms) => ms.filter((x) => x.id !== m.id));
    if (replyTo?.id === m.id) setReplyTo(null);
    setConfirmDelete(null);
    showToast("Message deleted");
  }

  function deleteForEveryone(m: Msg) {
    setMessages((ms) =>
      ms.map((x) => (x.id === m.id ? { ...x, deleted: true, text: DELETED_TEXT, replyTo: undefined, options: [], buttons: undefined } : x)),
    );
    if (replyTo?.id === m.id) setReplyTo(null);
    setConfirmDelete(null);
    showToast("Message deleted");
  }

  function jumpTo(id: number) {
    document.getElementById(`msg-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlight(id);
    setTimeout(() => setHighlight((h) => (h === id ? null : h)), 1500);
  }

  /** 🎤 = voice typing: words appear live in the message box; tap ■ (or pause) to finish, then edit and send. */
  async function voiceTyping() {
    if (dictation.phase === "listening") return dictation.stop();
    if (dictation.phase !== "idle") return;
    const before = draft.trim();
    setEmojiOpen(false);
    const text = await dictation.start();
    if (text) {
      setDraft(before ? `${before} ${text}` : text);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }


  return (
    <DemoShell
      title="WhatsApp AI Assistant"
      subtitle="A WhatsApp-style chat with the Stack AI Assistant. Tap an industry to see what we built and try a sample assistant for it."
      badges={<QrShare path="/demos/whatsapp" title="Try the assistant on your phone" />}
    >
      {/* Industry buttons: each starts a conversation about that industry only */}
      <div className="mb-5 flex flex-wrap justify-center gap-2">
        {DEMO_SCRIPTS.map((b) => (
          <button
            key={b.label}
            onClick={() => pickIndustry(b.id)}
            disabled={typing}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition disabled:opacity-60 ${
              focus === b.id ? "border-fg bg-fg font-medium text-night" : "border-mist bg-paper/70 text-fg-muted hover:border-graphite hover:text-fg"
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>
      <PhoneFrame>
      <div className="relative flex h-full overflow-hidden bg-[#0b141a] text-[#e9edef]">
        {/* ---------- Conversation ---------- */}
        <section className="flex min-w-0 flex-1 flex-col">
          <header className="relative flex h-[58px] shrink-0 items-center gap-1 bg-[#008069] pl-1 pr-2 text-white">
            <span className="flex h-9 w-7 items-center justify-center" aria-hidden>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 12H5M11 6l-6 6 6 6" />
              </svg>
            </span>
            <button onClick={() => setShowInfo((v) => !v)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
              <Avatar size={38} />
              <div className="min-w-0">
                <div className="truncate text-[16px] font-medium leading-tight">{ASSISTANT.business}</div>
                <div className="truncate text-[12.5px] leading-tight text-white/80">
                  {typing ? "typing…" : focusLabel ? `online · ${focusLabel.replace(/^\S+\s/, "")} demo` : "online"}
                </div>
              </div>
            </button>
            <div className="flex items-center gap-4 text-white">
              <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor" aria-hidden>
                <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h8A2.5 2.5 0 0 1 16 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-8A2.5 2.5 0 0 1 3 16.5v-9Zm14.5 2.3 3.3-2.2a.8.8 0 0 1 1.2.7v7.4a.8.8 0 0 1-1.2.7l-3.3-2.2V9.8Z" />
              </svg>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
                <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1l-2.22 2.23Z" />
              </svg>
              <button onClick={() => setMenuOpen((v) => !v)} aria-label="Menu" className="px-1 text-xl leading-none">
                ⋮
              </button>
            </div>
            {menuOpen && (
              <div className="absolute right-4 top-12 z-20 w-48 rounded-md bg-[#233138] py-2 text-sm text-[#d1d7db] shadow-xl">
                <button
                  onClick={() => {
                    setShowInfo(true);
                    setMenuOpen(false);
                  }}
                  className="block w-full px-5 py-2.5 text-left hover:bg-[#182229]"
                >
                  Contact info
                </button>
                <button
                  onClick={() => {
                    setMessages([]);
                    setHiddenIntro([]);
                    setPending(null);
                    setMenuOpen(false);
                  }}
                  className="block w-full px-5 py-2.5 text-left hover:bg-[#182229]"
                >
                  Clear chat
                </button>
              </div>
            )}
          </header>

          <div
            ref={scrollRef}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) attachFile(file);
            }}
            className={`wa-wallpaper relative flex-1 space-y-1.5 overflow-y-auto px-3 py-3 [scrollbar-width:none] ${dragOver ? "outline-dashed outline-2 -outline-offset-8 outline-[#00a884]" : ""}`}
          >
            {dragOver && (
              <div className="pointer-events-none sticky top-1/3 z-10 mx-auto w-fit rounded-lg bg-[#00a884] px-4 py-2 text-sm font-medium text-white shadow-lg">
                Drop a document or photo to attach
              </div>
            )}
            <div className="mx-auto mb-2 w-fit rounded-lg bg-[#182229] px-3 py-1 text-xs text-[#8696a0]">TODAY</div>
            {all.map((m, i) => {
              const prev = all[i - 1];
              const firstOfGroup = !prev || prev.role !== m.role;
              const bubbleBg = m.role === "user" ? "#005c4b" : m.error ? "#3b1f24" : "#202c33";
              const menuOpenHere = actionsFor === m.id;
              return (
                <div
                  key={m.id}
                  id={`msg-${m.id}`}
                  className={`flex ${m.role === "user" ? "justify-end" : "flex-col items-start"} ${firstOfGroup ? "pt-1.5" : ""}`}
                >
                  <div
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setActionsFor(m.id);
                    }}
                    style={{ backgroundColor: bubbleBg }}
                    className={`group relative max-w-[85%] rounded-lg px-2.5 pb-1 pt-1.5 text-[14.2px] leading-[19px] shadow transition-shadow ${
                      m.error ? "text-[#ffb4b4]" : ""
                    } ${firstOfGroup ? (m.role === "user" ? "rounded-tr-none" : "rounded-tl-none") : ""} ${
                      highlight === m.id ? "ring-2 ring-[#00a884]/70" : ""
                    }`}
                  >
                    {/* ⌄ menu button, like WhatsApp: on hover (always visible on touch screens) */}
                    <button
                      onClick={() => setActionsFor(menuOpenHere ? null : m.id)}
                      aria-label="Message options"
                      style={{ background: `radial-gradient(circle at 70% 30%, ${bubbleBg} 55%, transparent 75%)` }}
                      className={`absolute right-1 top-0.5 z-[5] flex h-6 w-7 items-start justify-end pr-1 text-[15px] text-[#aebac1] transition ${
                        menuOpenHere ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                      }`}
                    >
                      ⌄
                    </button>
                    {menuOpenHere && (
                      <div
                        // Open upwards for the last messages so the menu isn't cut off at the bottom.
                        className={`absolute z-30 w-44 rounded-md bg-[#233138] py-2 text-sm text-[#d1d7db] shadow-xl ${
                          m.role === "user" ? "right-0" : "left-0"
                        } ${i >= all.length - 2 && i > 1 ? "bottom-full mb-1" : "top-7"}`}
                      >
                        {!m.deleted && !m.error && (
                          <button onClick={() => startReply(m)} className="block w-full px-5 py-2 text-left hover:bg-[#182229]">
                            ↩ Reply
                          </button>
                        )}
                        {!m.deleted && (
                          <button onClick={() => copyMessage(m)} className="block w-full px-5 py-2 text-left hover:bg-[#182229]">
                            ⧉ Copy
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setConfirmDelete(m);
                            setActionsFor(null);
                          }}
                          className="block w-full px-5 py-2 text-left hover:bg-[#182229]"
                        >
                          🗑 Delete
                        </button>
                      </div>
                    )}

                    {m.replyTo && (
                      <button
                        onClick={() => jumpTo(m.replyTo!.id)}
                        className="mb-1 block w-full rounded-md border-l-4 border-[#06cf9c] bg-black/20 px-2 py-1 text-left"
                      >
                        <div className="text-[12.5px] font-medium text-[#06cf9c]">{quoteAuthor(m.replyTo.role)}</div>
                        <div className="line-clamp-2 text-[12.5px] text-[#d1d7db]/80">{preview(m.replyTo.text)}</div>
                      </button>
                    )}
                    {m.attachment && !m.deleted && m.attachment.kind === "image" && (
                      <a href={m.attachment.url} target="_blank" rel="noreferrer" className="mb-1 block" title="Open photo">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={m.attachment.url}
                          alt={m.attachment.name}
                          className="max-h-72 w-full max-w-[280px] rounded-md object-cover"
                        />
                      </a>
                    )}
                    {m.attachment && !m.deleted && m.attachment.kind === "document" && (
                      <a
                        href={m.attachment.url}
                        target="_blank"
                        rel="noreferrer"
                        title="Open document"
                        className="mb-1 flex w-[260px] max-w-full items-center gap-3 rounded-md bg-black/20 p-2.5 hover:bg-black/30"
                      >
                        <span
                          className={`flex h-10 w-9 shrink-0 items-center justify-center rounded text-[10px] font-bold text-white ${docColor(m.attachment.name)}`}
                        >
                          {fileExt(m.attachment.name)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[14px]">{m.attachment.name}</span>
                          <span className="block text-[11.5px] text-[#8696a0]">
                            {[m.attachment.pages ? `${m.attachment.pages} page${m.attachment.pages > 1 ? "s" : ""}` : null, fileExt(m.attachment.name), formatBytes(m.attachment.size)]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                      </a>
                    )}
                    {(m.text || m.deleted) && (
                      <div className={`whitespace-pre-wrap break-words pr-4 ${m.deleted ? "italic text-[#8696a0]" : ""}`}>
                        {m.deleted ? m.text : waFormat(m.text)}
                      </div>
                    )}
                    <div className="mt-0.5 flex items-center justify-end gap-2 text-[11px] text-[#8696a0]">
                      {m.tools?.filter((t) => TOOL_LABEL[t]).map((t) => (
                        <span key={t} className="rounded bg-black/20 px-1.5 py-px text-[10px] text-[#53bdeb]">
                          {TOOL_LABEL[t]}
                        </span>
                      ))}
                      <span>{m.time}</span>
                      {m.role === "user" && !m.deleted && <Ticks status={m.status} />}
                    </div>
                  </div>
                  {m.buttons && m.buttons.length > 0 && !m.deleted && (
                    <div className={`mt-1 grid w-full max-w-[85%] gap-1 ${m.buttons.length > 3 ? "grid-cols-2" : ""}`}>
                      {m.buttons.map((o) => (
                        <button
                          key={o.label}
                          onClick={() => choose(o)}
                          disabled={typing}
                          className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#202c33] px-3 py-2 text-center text-[13.5px] font-medium leading-tight text-[#00a884] shadow transition hover:bg-[#2a3942] disabled:opacity-60"
                        >
                          {o.label}
                          {o.url && <span className="text-[11px]">↗</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {typing && (
              <div className="flex justify-start pt-1.5">
                <div className="rounded-lg rounded-tl-none bg-[#202c33] px-3.5 py-3">
                  <span className="dot inline-block h-2 w-2 rounded-full bg-[#8696a0]" />{" "}
                  <span className="dot inline-block h-2 w-2 rounded-full bg-[#8696a0]" />{" "}
                  <span className="dot inline-block h-2 w-2 rounded-full bg-[#8696a0]" />
                </div>
              </div>
            )}
          </div>

          {replyTo && (
            <div className="flex items-center gap-3 border-t border-[#222d34] bg-[#202c33] px-4 pt-2">
              <div className="min-w-0 flex-1 rounded-md border-l-4 border-[#06cf9c] bg-[#111b21] px-3 py-1.5">
                <div className="text-[13px] font-medium text-[#06cf9c]">Replying to {quoteAuthor(replyTo.role)}</div>
                <div className="truncate text-[13px] text-[#8696a0]">{preview(replyTo.text)}</div>
              </div>
              <button onClick={() => setReplyTo(null)} className="text-lg text-[#8696a0] hover:text-white" aria-label="Cancel reply">
                ✕
              </button>
            </div>
          )}

          {/* File waiting to be sent: add a caption (optional) and press send */}
          {pending && (
            <div className="flex items-center gap-3 border-t border-[#222d34] bg-[#202c33] px-4 pt-2">
              <div className="flex min-w-0 flex-1 items-center gap-3 rounded-md bg-[#111b21] px-3 py-2">
                {pending.kind === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={pending.url} alt="" className="h-12 w-12 shrink-0 rounded object-cover" />
                ) : (
                  <span className={`flex h-12 w-10 shrink-0 items-center justify-center rounded text-[10px] font-bold text-white ${docColor(pending.name)}`}>
                    {fileExt(pending.name)}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="truncate text-[14px] text-[#e9edef]">{pending.name}</div>
                  <div className="text-[12px] text-[#8696a0]">
                    {!pending.ready
                      ? "Reading document…"
                      : pending.kind === "image"
                        ? `Photo · ${formatBytes(pending.size)} · add a question or press send`
                        : `${pending.pages ? `${pending.pages} pages · ` : ""}${formatBytes(pending.size)} · ready, ask anything about it`}
                  </div>
                </div>
                {!pending.ready && <span className="ml-auto h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#00a884] border-t-transparent" />}
              </div>
              <button onClick={() => setPending(null)} className="text-lg text-[#8696a0] hover:text-white" aria-label="Remove attachment">
                ✕
              </button>
            </div>
          )}

          {attachError && (
            <div className="flex items-center justify-between gap-3 bg-[#3b1f24] px-4 py-1.5 text-xs text-[#ffb4b4]">
              <span>⚠️ {attachError}</span>
              <button onClick={() => setAttachError(null)} aria-label="Dismiss">
                ✕
              </button>
            </div>
          )}

          {emojiOpen && (
            <div className="grid grid-cols-8 gap-1 border-t border-[#222d34] bg-[#202c33] p-3 text-2xl">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  onClick={() => {
                    setDraft((d) => d + e);
                    inputRef.current?.focus();
                  }}
                  className="rounded hover:bg-[#2a3942]"
                >
                  {e}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
            className="flex items-center gap-1.5 bg-[#0b141a] px-1.5 pb-2 pt-1.5"
          >
            <button
              type="button"
              onClick={() => openNode(homeNode, "Menu")}
              disabled={typing}
              className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-full bg-[#1f2c34] text-[#00a884] transition hover:bg-[#2a3942] disabled:opacity-50"
              title="Open the main menu"
              aria-label="Main menu"
            >
              <span className="text-[15px] leading-none">☰</span>
              <span className="text-[9px] font-medium leading-tight">Menu</span>
            </button>
            <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-[#1f2c34] pl-3 pr-2.5">
            <button
              type="button"
              onClick={() => setEmojiOpen((v) => !v)}
              className={`shrink-0 text-[22px] leading-none ${emojiOpen ? "text-[#00a884]" : "text-[#8696a0]"}`}
              aria-label="Emoji"
            >
              ☺
            </button>
            {listening ? (
              <div className="flex min-w-0 flex-1 items-center gap-2.5 text-[15px] text-[#e9edef]">
                {/* Red dot grows with your voice, so you can see the mic is hearing you */}
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-500 transition-transform duration-75"
                  style={{ transform: `scale(${1 + dictation.level * 1.6})` }}
                />
                <span className={`min-w-0 flex-1 truncate ${dictation.liveText ? "" : "text-[#8696a0]"}`} dir="auto">
                  {[draft.trim(), dictation.liveText].filter(Boolean).join(" ") ||
                    (dictation.phase === "finishing" ? "Finishing…" : "Listening… speak now")}
                </span>
                {dictation.phase === "finishing" && <span className="shrink-0 text-xs text-[#8696a0]">Finishing…</span>}
              </div>
            ) : (
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onPaste={(e) => {
                  const file = [...e.clipboardData.files][0];
                  if (file) {
                    e.preventDefault();
                    attachFile(file);
                  }
                }}
                placeholder={pending ? "Add a message or question (optional)" : "Type a message"}
                className="min-w-0 flex-1 bg-transparent py-2 text-[15px] text-[#e9edef] outline-none placeholder:text-[#8696a0]"
              />
            )}
            {!listening && (
              <select
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value)}
                title="Voice typing language"
                aria-label="Voice typing language"
                className="shrink-0 cursor-pointer rounded-md bg-transparent py-1 text-xs text-[#8696a0] outline-none hover:text-[#e9edef]"
              >
                {VOICE_LANGS.map((l) => (
                  <option key={l.code} value={l.code} className="bg-[#202c33] text-[#e9edef]">
                    {l.short}
                  </option>
                ))}
              </select>
            )}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setAttachMenu((v) => !v);
                  setEmojiOpen(false);
                }}
                className={`text-[22px] leading-none transition ${attachMenu ? "rotate-45 text-[#00a884]" : "text-[#8696a0] hover:text-[#e9edef]"}`}
                aria-label="Attach a file"
                title="Attach a document or photo"
              >
                ＋
              </button>
              {attachMenu && (
                <div className="absolute bottom-10 right-0 z-30 w-52 rounded-xl bg-[#233138] py-2 text-sm text-[#d1d7db] shadow-xl">
                  {(
                    [
                      ["📄", "Document", "PDF, Word, TXT, CSV", docInputRef, "bg-[#7f66ff]"],
                      ["🖼️", "Photos", "JPG, PNG, WebP", photoInputRef, "bg-[#007bfc]"],
                      ["📷", "Camera", "Take a photo", cameraInputRef, "bg-[#ff2e74]"],
                    ] as const
                  ).map(([icon, label, hint, ref, bg]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => ref.current?.click()}
                      className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-[#182229]"
                    >
                      <span className={`flex h-8 w-8 items-center justify-center rounded-full text-base ${bg}`}>{icon}</span>
                      <span>
                        <span className="block">{label}</span>
                        <span className="block text-[11px] text-[#8696a0]">{hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <input ref={docInputRef} type="file" accept={DOC_ACCEPT} className="hidden" onChange={onPickFile} />
              <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={onPickFile} />
              <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPickFile} />
            </div>
            </div>
            {(draft.trim() || pending) && !listening ? (
              <button
                type="submit"
                disabled={typing || (!!pending && !pending.ready)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-white transition hover:bg-[#008069] disabled:opacity-50"
                aria-label="Send"
              >
                ➤
              </button>
            ) : (
              <button
                type="button"
                onClick={voiceTyping}
                disabled={typing || dictation.phase === "finishing"}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg transition disabled:opacity-60 ${
                  listening ? "bg-red-500 text-white" : "bg-[#00a884] text-white hover:bg-[#008069]"
                }`}
                aria-label={dictation.phase === "listening" ? "Stop voice typing" : "Voice typing"}
                title={dictation.phase === "listening" ? "Stop" : "Voice typing: speak and your words appear here"}
              >
                {dictation.phase === "listening" ? "■" : dictation.phase === "finishing" ? "…" : "🎤"}
              </button>
            )}
          </form>
          {dictation.error && (
            <div className="flex items-center justify-between gap-3 bg-[#3b1f24] px-4 py-1.5 text-xs text-[#ffb4b4]">
              <span>⚠️ {dictation.error}</span>
              <button onClick={dictation.clearError} aria-label="Dismiss">
                ✕
              </button>
            </div>
          )}
        </section>

        {/* ---------- Contact info ---------- */}
        {showInfo && (
          <aside className="absolute inset-0 z-30 flex flex-col bg-[#111b21]">
            <div className="flex h-[58px] shrink-0 items-center gap-4 bg-[#008069] px-4 text-white">
              <button onClick={() => setShowInfo(false)} className="text-lg text-white" aria-label="Close">
                ✕
              </button>
              <span>Contact info</span>
            </div>
            <div className="flex-1 overflow-y-auto">
              <div className="flex flex-col items-center gap-2 px-6 py-6">
                <Avatar size={110} />
                <div className="mt-2 text-xl">{ASSISTANT.business}</div>
                <div className="text-sm text-[#8696a0]">AI assistant · any topic</div>
              </div>
              <div className="border-t-8 border-[#0c1317] px-6 py-4">
                <div className="text-sm text-[#00a884]">About</div>
                <div className="mt-1 text-[15px]">{ASSISTANT.blurb}</div>
              </div>
              <div className="border-t-8 border-[#0c1317] px-6 py-4">
                <div className="text-sm text-[#00a884]">How this assistant behaves</div>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-[#d1d7db]">{ASSISTANT.knowledge}</pre>
              </div>
            </div>
          </aside>
        )}

        {/* Click anywhere to close an open message menu */}
        {actionsFor !== null && <div className="fixed inset-0 z-20" onClick={() => setActionsFor(null)} />}

        {/* Delete confirmation, like WhatsApp */}
        {confirmDelete && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4" onClick={() => setConfirmDelete(null)}>
            <div className="w-full max-w-sm rounded-lg bg-[#3b4a54] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="text-[15px] text-[#e9edef]">Delete message?</div>
              <div className="mt-6 flex flex-col items-end gap-2 text-[14px] font-medium text-[#00a884]">
                {confirmDelete.role === "user" && !confirmDelete.deleted && (
                  <button onClick={() => deleteForEveryone(confirmDelete)} className="rounded-full px-4 py-2 hover:bg-[#00a884]/10">
                    Delete for everyone
                  </button>
                )}
                <button onClick={() => deleteForMe(confirmDelete)} className="rounded-full px-4 py-2 hover:bg-[#00a884]/10">
                  Delete for me
                </button>
                <button onClick={() => setConfirmDelete(null)} className="rounded-full px-4 py-2 hover:bg-[#00a884]/10">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {toast && (
          <div className="pointer-events-none absolute bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-md bg-[#e9edef] px-4 py-2 text-sm text-[#111b21] shadow-lg">
            {toast}
          </div>
        )}
      </div>
      </PhoneFrame>
      <div className="mt-8">
        <DemoScripts selected={focus} />
      </div>
    </DemoShell>
  );
}
