// Demo scripts shown under the WhatsApp chat: one sample conversation per industry, so a client
// can see what to ask and how the assistant answers. (`shows` and `tryAsking` are kept for a "play in chat" mode, currently not shown.)
//
// Two kinds of steps:
//   { tap: "label" }            the user taps a menu button. The reply is the real menu screen from
//                                waFlows.ts, so the script always matches the chat exactly.
//   { say: "text", reply: "…" } the user types. The live AI writes its own answer each time, so `reply`
//                                is a typical answer and the panel says the wording may vary.
// A tapped button that asks the AI (an `ask` option) also needs a `reply`.

import { type FlowOption, flowNode } from "./waFlows";

type ScriptStep = { tap: string; reply?: string } | { say: string; reply: string };

export type DemoScript = {
  id: string;
  label: string;
  title: string;
  /** What the client should notice, shown next to the conversation. */
  shows: string[];
  steps: ScriptStep[];
  /** More things to type, sent to the live chat on click. */
  tryAsking: string[];
};

export type ResolvedStep = {
  kind: "tap" | "type";
  user: string;
  option?: FlowOption;
  reply: string;
  buttons: FlowOption[];
  /** true when the live AI writes this reply (wording varies). */
  ai: boolean;
};

export const DEMO_SCRIPTS: DemoScript[] = [
  {
    id: "hc",
    label: "🏥 Healthcare",
    title: "Patient books a cardiology appointment",
    shows: [
      "Booking in 4 taps: department, doctor, time slot, confirmation with a booking ID",
      "Back and main-menu buttons on every step",
      "Free-typed questions answered by the AI, with our Theranow (HIPAA) experience",
    ],
    steps: [
      { tap: "🏥 Healthcare" },
      { tap: "📅 Book a doctor appointment" },
      { tap: "Cardiology" },
      { tap: "Tomorrow 4:30 PM" },
      {
        say: "Is patient data safe with an assistant like this?",
        reply:
          "Yes 🔒 We build healthcare assistants compliance-first. For *Theranow* we followed HIPAA from the first line of code: encrypted consultations and patient data, role-based access and audit trails.\n\nWe can do the same for your hospital. Would you like to book a call with our team?",
      },
    ],
    tryAsking: [
      "I have fever and a headache since yesterday, which doctor should I see?",
      "Can this assistant send appointment reminders to patients?",
      "What did Stack AI build for Theranow?",
    ],
  },
  {
    id: "fin",
    label: "💳 Finance",
    title: "Customer checks a home-loan EMI",
    shows: [
      "Instant calculations: EMI, interest and tenure from two taps",
      "Banking actions like balance, statements, KYC and card blocking",
      "The AI explains how document AI speeds up KYC",
    ],
    steps: [
      { tap: "💳 Finance & Banking" },
      { tap: "📊 Loan & EMI check" },
      { tap: "🏠 Home loan" },
      { tap: "₹50,00,000" },
      {
        say: "How can AI help my bank with KYC?",
        reply:
          "Our document AI reads PAN, Aadhaar and bank statements automatically, checks them and fills the onboarding forms, so customers open accounts in minutes 🏦\n\nRisk and fraud models flag unusual activity with clear reasons, and every report keeps an audit trail. Want to see how this fits your bank?",
      },
    ],
    tryAsking: [
      "I lost my debit card, what should I do?",
      "What is the difference between a fixed and floating interest rate?",
      "What has Stack AI built for finance companies?",
    ],
  },
  {
    id: "edu",
    label: "🎓 Education",
    title: "Student practises with the AI tutor",
    shows: [
      "Auto-generated practice questions with instant feedback",
      "\"Explain it more simply\" is answered live by the AI",
      "Parents can get attendance, fees and report cards on WhatsApp",
    ],
    steps: [
      { tap: "🎓 Education" },
      { tap: "🤖 Practice with AI tutor" },
      { tap: "➗ Maths" },
      { tap: "x = 5" },
      {
        tap: "🧠 Explain it more simply",
        reply:
          "Think of it like a balance ⚖️\n\n3x + 7 = 22\n• Take 7 away from both sides: 3x = 15\n• Three x's make 15, so one x is 15 ÷ 3 = *5* ✅\n\nWant to try another one?",
      },
      {
        say: "Can parents get these updates on WhatsApp automatically?",
        reply:
          "Yes 😊 Schools can send attendance alerts, homework, fee reminders and report cards straight to parents on WhatsApp, and parents can reply with questions any time.\n\nFor *Khaitan Education* we unified academic data so reports that took hours now take minutes.",
      },
    ],
    tryAsking: [
      "What documents do I need for Grade 6 admission?",
      "Give me 3 practice questions on fractions for Grade 6",
      "Explain photosynthesis in simple words",
    ],
  },
  {
    id: "rt",
    label: "🛍️ Retail",
    title: "Shopper tracks an order and changes the delivery time",
    shows: [
      "Order tracking with a live timeline",
      "Self-service changes (delivery slot, returns) without calling support",
      "The AI pitches what we'd build for the client's own store",
    ],
    steps: [
      { tap: "🛍️ Retail & E-commerce" },
      { tap: "📦 Track my order" },
      { tap: "🕘 Change delivery time" },
      { tap: "Tomorrow 4–7 PM" },
      {
        say: "Can you build something like this for my clothing store?",
        reply:
          "Absolutely! 🛍️ We'd connect the assistant to your catalogue, orders and delivery partner, so customers can shop, track and return right here on WhatsApp.\n\nFor *BIBA* we also built GenAI competitor intelligence for pricing and assortment. Shall I share the link to book a 30-minute call?",
      },
    ],
    tryAsking: [
      "Suggest a gift under ₹2,000 for my mother",
      "My parcel arrived damaged, what can I do?",
      "What did Stack AI build for BIBA?",
    ],
  },
  {
    id: "ag",
    label: "🌾 AgriTech",
    title: "Farmer checks prices, sells tomatoes and asks in Hinglish",
    shows: [
      "Mandi prices and a sell-my-produce flow with buyer offers",
      "Farmers can type in their own language (Hindi, Hinglish, Telugu…)",
      "Photo diagnosis: send a leaf photo with the ＋ button",
    ],
    steps: [
      { tap: "🌾 AgriTech" },
      { tap: "📈 Today's mandi prices" },
      { tap: "Tomato" },
      { tap: "🚜 Sell my produce" },
      { tap: "Tomato" },
      { tap: "25 quintals" },
      { tap: "✅ Accept best offer" },
      {
        say: "Tamatar ke patte peele ho rahe hain, kya karun?",
        reply:
          "Chinta mat kijiye 🙏 Peele patte aksar nitrogen ki kami ya zyada paani ki wajah se hote hain.\n• Khet mein paani jama na hone dein\n• Soil test ke hisaab se urea thoda-thoda daalein\n\nPatte ki ek saaf photo ＋ se bhejiye, phir sahi wajah bata sakte hain 📷",
      },
    ],
    tryAsking: [
      "Will it rain in Warangal this week?",
      "Which crop is best to grow in the rabi season in Telangana?",
      "What did Stack AI build for Kisanwala?",
    ],
  },
  {
    id: "pt",
    label: "🏠 Real Estate",
    title: "Home buyer finds a 2 BHK and books a site visit",
    shows: [
      "AI matching on size, budget and commute",
      "Site visit booked in the same chat",
      "Neighbourhood questions answered by the AI",
    ],
    steps: [
      { tap: "🏠 Real Estate (PropTech)" },
      { tap: "🔑 Buy a home" },
      { tap: "2 BHK" },
      { tap: "₹80 L – 1 Cr" },
      { tap: "📅 Visit #1 Kondapur" },
      { tap: "Saturday 11 AM" },
      {
        say: "Is Kondapur a good area for families?",
        reply:
          "Yes, Kondapur is popular with families 🏡 It's close to the IT corridor, with good schools, hospitals and many gated communities nearby. Traffic can be heavy at peak hours, so check your daily commute.\n\nWould you like to see more homes there?",
      },
    ],
    tryAsking: [
      "What should I check before buying a flat?",
      "What does RERA registration mean for a buyer?",
      "What did Stack AI build for Propertybox?",
    ],
  },
  {
    id: "tr",
    label: "✈️ Travel",
    title: "Traveller plans a Goa trip with AI",
    shows: [
      "A day-by-day itinerary written live by the AI",
      "Follow-up changes in plain words (budget, dates)",
      "Bookings, check-in, changes and cancellations in the same chat",
    ],
    steps: [
      { tap: "✈️ Travel" },
      { tap: "🗺️ Plan a trip with AI" },
      { tap: "Goa" },
      {
        tap: "3 days",
        reply:
          "🗓️ *3-day Goa trip for 2*\n\n*Day 1:* arrive, check in near Calangute, sunset at Fort Aguada\n*Day 2:* Old Goa churches, Panjim's Latin Quarter, dinner by the river\n*Day 3:* south Goa beaches (Palolem), then depart\n\n🏨 Stay: boutique hotel, about ₹5,000/night\n💰 Budget: about ₹30,000 for two",
      },
      {
        say: "Can you make it cheaper, under ₹20,000 for both of us?",
        reply:
          "Sure! 😊 To stay under ₹20,000:\n• Pick a guesthouse in Baga or Anjuna (about ₹2,000/night)\n• Rent a scooter instead of taxis (about ₹400/day)\n• Eat at beach shacks and local thali places\n\nThat brings it to roughly ₹17,000–19,000 for two.",
      },
    ],
    tryAsking: [
      "Best time to visit Kerala?",
      "Plan a 2-day weekend trip from Hyderabad",
      "What did Stack AI build for Rahee?",
    ],
  },
  {
    id: "mf",
    label: "🏭 Manufacturing",
    title: "Plant manager catches a failing machine early",
    shows: [
      "Predictive maintenance warns days before a breakdown",
      "Maintenance ticket raised from the chat, with spare parts reserved",
      "The AI explains the value in plain words",
    ],
    steps: [
      { tap: "🏭 Manufacturing" },
      { tap: "⚙️ Machine health" },
      { tap: "🛠️ Schedule CNC-04 service" },
      { tap: "🟠 This shift" },
      {
        say: "How is predictive maintenance better than regular servicing?",
        reply:
          "Regular servicing happens on a fixed calendar, even when a machine is fine, and can still miss sudden faults ⚙️\n\nPredictive maintenance watches sensor data (vibration, temperature, current) and warns you *days before* a failure, so you fix only what needs fixing and avoid unplanned downtime.",
      },
    ],
    tryAsking: [
      "What is OEE and how do I improve it?",
      "How can cameras detect defects on a production line?",
      "What has Stack AI built for manufacturing?",
    ],
  },
  {
    id: "chat",
    label: "💬 Everyday chat",
    title: "Small talk, live weather and news",
    shows: [
      "Polite, natural replies to everyday messages",
      "Live weather and news fetched at the moment you ask",
      "Typing *menu* brings the industry menu back any time",
    ],
    steps: [
      {
        say: "Good morning! How are you?",
        reply: "Good morning! 😊 I'm doing great, thank you for asking. How about you? How can I help you today?",
      },
      {
        say: "What's the weather in Hyderabad today?",
        reply:
          "🌤 *Hyderabad right now*: 27°C, partly cloudy, feels like 28°C\nToday: 19°C to 30°C, no rain expected\n\nA pleasant day to be out! (Live from Open-Meteo, so the numbers change.)",
      },
      { say: "menu", reply: "" },
    ],
    tryAsking: ["Any big cricket news today?", "Suggest a quick healthy breakfast", "Translate 'thank you for visiting' into Hindi"],
  },
  {
    id: "about",
    label: "ℹ️ About Stack AI",
    title: "Prospect learns about Stack AI Solutions",
    shows: [
      "Company answers come from our website, never invented",
      "Contact details and booking link in one tap",
    ],
    steps: [
      { tap: "ℹ️ About Stack AI" },
      {
        tap: "🧩 Our services",
        reply:
          "We offer six capabilities with one delivery team 🚀\n• Agentic AI\n• Voice agents & chatbots\n• Computer vision\n• Web & mobile apps\n• Data warehousing & pipelines\n• PowerBI, Fabric & analytics\n\nWhich one fits what you have in mind?",
      },
      {
        say: "Where is your office and how do I contact you?",
        reply:
          "📍 Office 4th Floor, Urban Blocks Business Center, Hyderabad\n📧 support@stackaisolutions.com\n📞 +91 6300252761\n\nYou can also book a free 30-minute call on our website 😊",
      },
    ],
    tryAsking: ["Who is the CEO of Stack AI Solutions?", "What is TalentPool AI?", "How does a project with you start?"],
  },
];

/**
 * Turns a script into the messages to show: each tap is looked up in the menu it was tapped on,
 * so a renamed or missing button is caught (see `problems`).
 */
export function resolveScript(script: DemoScript): { steps: ResolvedStep[]; problems: string[] } {
  const steps: ResolvedStep[] = [];
  const problems: string[] = [];
  let current: FlowOption[] | undefined = flowNode("main").options;
  for (const step of script.steps) {
    if ("tap" in step) {
      const option: FlowOption | undefined = current?.find((o) => o.label === step.tap);
      if (!option) {
        problems.push(`${script.id}: no "${step.tap}" button at this point`);
        current = undefined;
        continue;
      }
      if (option.next) {
        const node = flowNode(option.next);
        steps.push({ kind: "tap", user: step.tap, option, reply: node.text, buttons: node.options, ai: false });
        current = node.options;
      } else {
        if (!step.reply) problems.push(`${script.id}: "${step.tap}" asks the AI but has no sample reply`);
        steps.push({ kind: "tap", user: step.tap, option, reply: step.reply ?? "", buttons: [], ai: true });
        current = undefined;
      }
    } else if (/^menu$/i.test(step.say.trim())) {
      const node = flowNode("main");
      steps.push({ kind: "type", user: step.say, reply: node.text, buttons: node.options, ai: false });
      current = node.options;
    } else {
      steps.push({ kind: "type", user: step.say, reply: step.reply, buttons: [], ai: true });
      current = undefined;
    }
  }
  return { steps, problems };
}
