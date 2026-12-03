// Tap-to-choose menus for the WhatsApp assistant (like WhatsApp Business list and reply buttons).
//
// Main menu -> an industry -> the project Stack AI built there (from stackaisolutions.com) + a sample
// assistant for that industry with its own options (appointments, fees, orders, mandi prices…).
// Every step is instant and needs no AI. Options with `ask` send a question to the real AI instead
// (live weather, trip plans, company questions), so the menus and free typing work together.
//
// Project facts come only from the company website. Everything inside the sample assistants
// (names, prices, slots, balances, IDs) is clearly marked demo data.

export type FlowOption = {
  label: string;
  /** Next menu node, e.g. "hc.appt" or "hc.appt.dept|Cardiology". */
  next?: string;
  /** Send this question to the AI (shown in the chat as the option label). */
  ask?: string;
  /** Open a link in a new tab (like a WhatsApp URL button). */
  url?: string;
};
export type FlowNode = { text: string; options: FlowOption[] };

export const BOOKING_URL = "https://www.stackaisolutions.com/appointment";

const go = (label: string, next: string): FlowOption => ({ label, next });
const ask = (label: string, question: string): FlowOption => ({ label, ask: question });
const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
/** Booking/reference numbers. Derived from the screen being built, so the same step always shows the same number
 *  (the demo scripts under the chat and the live chat then match, and server and browser render alike). */
let refSeed = "";
const refNo = (prefix: string) => {
  let h = 7;
  for (const ch of prefix + refSeed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `${prefix}-${10000 + (h % 89999)}`;
};
const DEMO = "_Sample assistant with demo data_";

/** Industry roots, in main-menu order. */
export const INDUSTRIES: { id: string; label: string; name: string; serves: string }[] = [
  { id: "hc", label: "🏥 Healthcare", name: "Healthcare", serves: "a hospital or clinic (appointments, specialists, insurance, records, lab reports)" },
  { id: "fin", label: "💳 Finance & Banking", name: "Finance", serves: "a bank or lender (balance, transactions, accounts and KYC, loans and EMIs, cards and fraud)" },
  { id: "edu", label: "🎓 Education", name: "Education", serves: "a school or college (admissions, academics, fees, results, AI tutoring)" },
  { id: "rt", label: "🛍️ Retail & E-commerce", name: "Retail", serves: "a retail store or online shop (orders, shopping, returns, offers, stores)" },
  { id: "ag", label: "🌾 AgriTech", name: "AgriTech", serves: "farmers and an agri marketplace (mandi prices, crop advice, weather, inputs, selling produce)" },
  { id: "pt", label: "🏠 Real Estate (PropTech)", name: "Real Estate", serves: "a property portal or developer (buying, renting, selling, area prices, site visits)" },
  { id: "tr", label: "✈️ Travel", name: "Travel", serves: "a travel company (trip planning, packages, hotels, bookings)" },
  { id: "mf", label: "🏭 Manufacturing", name: "Manufacturing", serves: "a factory or plant (production status, quality, machine health, maintenance, spare parts)" },
];

export const MAIN_MENU_TEXT =
  "How can I help you today? 😊\n\nWe've shipped AI into production across *8 industries*. Pick one to see what we built and try a sample assistant for it, or just type your question.";

const bookCall = (label = "📅 Book a 30-min call"): FlowOption => ({ label, url: BOOKING_URL });

type Builder = (args: string[]) => FlowNode;

const NODES: Record<string, Builder> = {
  // ------------------------------------------------------------------ main menu
  main: () => ({
    text: MAIN_MENU_TEXT,
    options: [
      ...INDUSTRIES.map((i) => go(i.label, i.id)),
      go("ℹ️ About Stack AI", "about"),
      go("📅 Talk to our team", "book"),
    ],
  }),

  about: () => ({
    text:
      "*Stack AI Solutions* is an AI engineering company from Hyderabad, founded in 2018. 🚀\n\nWe design, build and run generative AI, AI agents, computer vision and voice AI for 14 clients across 8 industries, and we run 2 products of our own: *Stack Browser* and *TalentPool AI*.\n\nWhat would you like to know?",
    options: [
      ask("🧩 Our services", "What services does Stack AI Solutions offer?"),
      ask("📦 Our products", "Tell me about Stack AI's own products, Stack Browser and TalentPool AI."),
      ask("🤝 Our clients", "Who are Stack AI Solutions' clients?"),
      ask("🛠️ How we work", "How does Stack AI Solutions run a project, from first call to production?"),
      ask("💼 Careers", "Is Stack AI Solutions hiring? What roles are open?"),
      go("📍 Contact & address", "contact"),
    ],
  }),

  contact: () => ({
    text:
      "📍 *Stack AI Solutions*\nOffice 4th Floor, Urban Blocks Business Center, Hyderabad\n\n📧 support@stackaisolutions.com\n📞 +91 6300252761\n🌐 www.stackaisolutions.com",
    options: [bookCall(), go("ℹ️ About Stack AI", "about")],
  }),

  book: () => ({
    text:
      "We'd love to hear what you're building! 🙌\n\nBook a free *30-minute call* with our engineers: we'll look at your use case and suggest where AI can help.\n\n📧 support@stackaisolutions.com\n📞 +91 6300252761",
    options: [bookCall("📅 Book the call now"), ask("💬 Ask a question first", "I'm thinking about working with Stack AI. What should I prepare before the first call?")],
  }),

  // ------------------------------------------------------------------ healthcare
  hc: () => ({
    text:
      "🏥 *Healthcare*\n\nWe built *Theranow*, a HIPAA-compliant telehealth platform: encrypted video consultations, patient portals and EHR integration, running about *600 clinical sessions a week* in production.\n\nWould you like to know more? Or try a hospital assistant like the ones we build 👇\n" +
      DEMO,
    options: [
      go("📖 More about Theranow", "hc.project"),
      go("📅 Book a doctor appointment", "hc.appt"),
      go("🩺 Find a specialist", "hc.spec"),
      go("🛡️ Check insurance", "hc.ins"),
      go("📋 View medical history", "hc.hist"),
      go("🧪 Lab reports", "hc.lab"),
    ],
  }),
  "hc.project": () => ({
    text:
      "📖 *Theranow: telehealth platform*\n\n*Challenge:* run real clinical consultations online with encrypted video, protected patient data and clean EHR integration.\n*What we built:* a compliance-first architecture (HIPAA from the first line of code), encrypted video consultations, patient portals and EHR integration.\n*Result:* HIPAA compliant by design, about 600 clinical sessions a week.\n*Stack:* React/Next.js, encrypted video, EHR integration, HIPAA controls.",
    options: [bookCall("📅 Discuss a healthcare project"), go("🏥 Try the hospital assistant", "hc")],
  }),
  "hc.appt": () => ({
    text: "Sure! 😊 Which department would you like to visit?",
    options: ["General Physician", "Cardiology", "Dermatology", "Paediatrics", "Orthopaedics"].map((d) => go(d, `hc.appt.dept|${d}`)),
  }),
  "hc.appt.dept": ([dept]) => ({
    text: `Next available slots in *${dept}* 👨‍⚕️\n\nDr. ${DOCTORS[dept] ?? "Meera Iyer"} (sample doctor)\nPick a time:`,
    options: ["Tomorrow 10:00 AM", "Tomorrow 4:30 PM", "Saturday 11:30 AM", "📹 Video consult today 7 PM"].map((s) =>
      go(s, `hc.appt.book|${dept}|${s}`),
    ),
  }),
  "hc.appt.book": ([dept, slot]) => ({
    text: `✅ *Appointment confirmed*\n\nDepartment: ${dept}\nDoctor: Dr. ${DOCTORS[dept] ?? "Meera Iyer"}\nTime: ${slot.replace(/^📹 /, "")}\nBooking ID: ${refNo("APT")}\n\nYou'll get a reminder 2 hours before. Please bring a photo ID and any previous reports.`,
    options: [go("🔁 Reschedule", `hc.appt.dept|${dept}`), go("🛡️ Check insurance", "hc.ins")],
  }),
  "hc.spec": () => ({
    text: "Tell me what you need help with and I'll suggest the right specialist 🩺",
    options: [
      go("❤️ Chest pain / BP", "hc.spec.res|Cardiology"),
      go("🧴 Skin or hair", "hc.spec.res|Dermatology"),
      go("🦴 Joint or back pain", "hc.spec.res|Orthopaedics"),
      go("👶 Child health", "hc.spec.res|Paediatrics"),
      go("🤒 Fever or general", "hc.spec.res|General Physician"),
    ],
  }),
  "hc.spec.res": ([dept]) => ({
    text:
      `For that, our *${dept}* team is the right fit 👍\n\nDr. ${DOCTORS[dept]} (sample) · ${dept}\n🕘 Mon–Sat, 9 AM – 5 PM` +
      (dept === "Cardiology" ? "\n\n⚠️ If you have chest pain *right now*, please call *108* or go to the nearest emergency room immediately." : ""),
    options: [go("📅 Book with this doctor", `hc.appt.dept|${dept}`), go("🩺 Choose another", "hc.spec")],
  }),
  "hc.ins": () => ({
    text: "Which cover do you have? 🛡️",
    options: [
      go("Private health insurance", "hc.ins.res|Private health insurance"),
      go("Employer / corporate policy", "hc.ins.res|Corporate policy"),
      go("Government scheme (PM-JAY)", "hc.ins.res|Government scheme (PM-JAY)"),
      go("I don't have insurance", "hc.ins.none"),
    ],
  }),
  "hc.ins.res": ([kind]) => ({
    text: `✅ *Cashless treatment is available* for ${kind} at this hospital.\n\nPlease carry:\n• Policy / e-card\n• Photo ID (Aadhaar or PAN)\n• Doctor's advice for admission\n\nPre-authorisation usually takes 2–4 hours. Our desk handles it for you.`,
    options: [go("📅 Book an appointment", "hc.appt")],
  }),
  "hc.ins.none": () => ({
    text: "No problem 🙂 We offer:\n• Consultation from ₹600\n• Health check-up packages from ₹1,499\n• Easy EMI for procedures above ₹20,000",
    options: [go("📅 Book an appointment", "hc.appt")],
  }),
  "hc.hist": () => ({
    text:
      "🔒 Verified with your registered number.\n\n*Sample patient:* Priya S., 34\n\n*Recent visits*\n• 12 Nov: General Physician (viral fever)\n• 02 Aug: Dermatology (follow-up)\n\n*Allergies:* Penicillin\n*Current medicines:* none\n*Blood group:* B+",
    options: [go("🧪 Latest lab reports", "hc.lab"), go("📄 Send me a PDF summary", "hc.hist.pdf")],
  }),
  "hc.hist.pdf": () => ({
    text: "📄 Your health summary PDF has been sent to your registered email. In a live deployment it would arrive here as a WhatsApp document too.",
    options: [go("📅 Book a follow-up", "hc.appt")],
  }),
  "hc.lab": () => ({
    text:
      "🧪 *Latest report (sample), 14 Nov*\n\n• Haemoglobin: 13.1 g/dL ✅ normal\n• Blood sugar (fasting): 96 mg/dL ✅ normal\n• Vitamin D: 18 ng/mL ⚠️ low\n\nYour doctor has added a note on Vitamin D. Please discuss it at your next visit.",
    options: [go("📅 Book a follow-up", "hc.appt"), go("📋 Medical history", "hc.hist")],
  }),

  // ------------------------------------------------------------------ finance
  fin: () => ({
    text:
      "💳 *Finance & Banking*\n\nWe've built financial workflow automation for *Khaitan*. Our finance work covers document AI for statements, KYC and onboarding, explainable risk and fraud detection, and audit-ready regulatory reporting.\n\nWould you like to know more? Or try a banking assistant like the ones we build 👇\n" +
      DEMO,
    options: [
      go("📖 What we build for finance", "fin.project"),
      go("💰 Check balance", "fin.bal"),
      go("🧾 Recent transactions", "fin.txn"),
      go("🏦 Open an account", "fin.kyc"),
      go("📊 Loan & EMI check", "fin.loan"),
      go("🚫 Block card / report fraud", "fin.card"),
    ],
  }),
  "fin.project": () => ({
    text:
      "📖 *AI for finance teams*\n\n• *Document AI*: reads bank statements, KYC documents and onboarding forms automatically.\n• *Risk & fraud*: explainable models that flag unusual activity, with reasons a reviewer can check.\n• *Regulatory reporting*: reports with audit-ready data lineage.\n\nFor *Khaitan* we automated financial workflows end to end.",
    options: [bookCall("📅 Discuss a finance project"), go("💳 Try the banking assistant", "fin")],
  }),
  "fin.bal": () => ({
    text: "🔒 Verified with your registered number.\n\n*Savings account* XXXX4821\nAvailable balance: *₹48,250.75*\nAs of today, 10:42 AM",
    options: [go("🧾 Mini statement", "fin.txn"), go("📊 Loan & EMI check", "fin.loan")],
  }),
  "fin.txn": () => ({
    text:
      "🧾 *Last 5 transactions* (XXXX4821)\n\n• 01 Dec  UPI Swiggy  −₹386\n• 30 Nov  Salary credit  +₹62,000\n• 29 Nov  Electricity bill  −₹1,740\n• 28 Nov  ATM withdrawal  −₹5,000\n• 27 Nov  UPI Amazon  −₹2,199",
    options: [go("⚠️ I don't recognise one", "fin.fraud"), go("💰 Check balance", "fin.bal")],
  }),
  "fin.fraud": () => ({
    text: "I'm sorry about that 😟 Let's secure your account first. Shall I block your debit card ending 4821 now?",
    options: [go("🚫 Yes, block it", "fin.card.done|Debit card XXXX4821"), go("Not now", "fin")],
  }),
  "fin.card": () => ({
    text: "Which card would you like to block? 🔒",
    options: [go("Debit card XXXX4821", "fin.card.done|Debit card XXXX4821"), go("Credit card XXXX7730", "fin.card.done|Credit card XXXX7730")],
  }),
  "fin.card.done": ([card]) => ({
    text: `🔒 *${card} is blocked.*\nReference: ${refNo("BLK")}\n\nA replacement card will reach you in 5–7 working days. If money was taken, also report it on the national cyber-crime helpline *1930*.`,
    options: [go("🧾 Recent transactions", "fin.txn")],
  }),
  "fin.kyc": () => ({
    text: "Happy to help you open an account 🏦 It takes about 5 minutes on WhatsApp. Which one?",
    options: ["Savings account", "Salary account", "Current account (business)"].map((a) => go(a, `fin.kyc.docs|${a}`)),
  }),
  "fin.kyc.docs": ([acct]) => ({
    text: `Great choice! For a *${acct}* please keep ready:\n\n• PAN card\n• Aadhaar (for OTP e-KYC)\n• A selfie for video KYC\n\nOur document AI reads them automatically, no forms to type.`,
    options: [go("📹 Start video KYC", `fin.kyc.done|${acct}`)],
  }),
  "fin.kyc.done": ([acct]) => ({
    text: `✅ *Application submitted*\n${acct} · Ref ${refNo("ACC")}\n\nKYC verified. Your account number and debit card details will arrive here within 24 hours.`,
    options: [go("📊 Check loan eligibility", "fin.loan")],
  }),
  "fin.loan": () => ({
    text: "Which loan are you looking for? 📊",
    options: [go("👤 Personal loan", "fin.loan.amt|Personal"), go("🏠 Home loan", "fin.loan.amt|Home"), go("🚗 Car loan", "fin.loan.amt|Car")],
  }),
  "fin.loan.amt": ([kind]) => ({
    text: `How much would you like to borrow for your ${kind.toLowerCase()} loan?`,
    options: (LOAN_AMOUNTS[kind] ?? [200000, 500000, 1000000]).map((a) => go(rupees(a), `fin.loan.emi|${kind}|${a}`)),
  }),
  "fin.loan.emi": ([kind, amt]) => {
    const { rate, years } = LOAN_TERMS[kind] ?? LOAN_TERMS.Personal;
    const p = Number(amt);
    const r = rate / 12 / 100;
    const n = years * 12;
    const emi = (p * r * (1 + r) ** n) / ((1 + r) ** n - 1);
    return {
      text: `📊 *${kind} loan estimate*\n\nAmount: ${rupees(p)}\nInterest: ${rate}% p.a.\nTenure: ${years} years\nEMI: *${rupees(emi)} / month*\nTotal interest: ${rupees(emi * n - p)}\n\n✅ You're pre-eligible based on your account history.`,
      options: [go("📝 Apply now", `fin.loan.apply|${kind}|${amt}`), go("🔁 Try another amount", `fin.loan.amt|${kind}`)],
    };
  },
  "fin.loan.apply": ([kind, amt]) => ({
    text: `✅ *Loan application received*\n${kind} loan · ${rupees(Number(amt))} · Ref ${refNo("LN")}\n\nOur document AI is checking your statements now. A loan officer will call you within 1 working day.`,
    options: [go("💰 Check balance", "fin.bal")],
  }),

  // ------------------------------------------------------------------ education
  edu: () => ({
    text:
      "🎓 *Education*\n\nFor *Khaitan Education* we built a unified academic data warehouse, automated question-paper generation and PowerBI dashboards, taking academic reporting *from hours to minutes*. For *Humain Learning* we built AI tutoring at scale.\n\nWould you like to know more? Or try a school assistant like the ones we build 👇\n" +
      DEMO,
    options: [
      go("📖 More about these projects", "edu.project"),
      go("📝 Admissions", "edu.adm"),
      go("📚 Academics", "edu.acad"),
      go("💰 Fee structure", "edu.fee"),
      go("🏆 Results & report card", "edu.result"),
      go("🤖 Practice with AI tutor", "edu.tutor"),
    ],
  }),
  "edu.project": () => ({
    text:
      "📖 *Khaitan Education: academic operations*\n\n*Challenge:* academic data spread across systems, slow reporting and manual question-paper preparation.\n*What we built:* one academic data warehouse, automated question-paper generation and PowerBI dashboards.\n*Result:* one source of truth, automated question papers, reporting from hours to minutes.\n\n*Humain Learning:* adaptive AI tutoring across thousands of learners.",
    options: [bookCall("📅 Discuss an education project"), go("🎓 Try the school assistant", "edu")],
  }),
  "edu.adm": () => ({
    text: "Admissions for *2027–28* are open 🎉 Which class are you applying for?",
    options: ["Nursery – Grade 5", "Grade 6 – 10", "Grade 11 – 12 (Science / Commerce)"].map((c) => go(c, `edu.adm.cls|${c}`)),
  }),
  "edu.adm.cls": ([cls]) => ({
    text: `📝 *Admission steps for ${cls}*\n\n1. Fill the online form (5 minutes)\n2. Student interaction / entrance test\n3. Document verification\n\n*Documents:* birth certificate, last report card, Aadhaar, 2 photos.`,
    options: [go("🏫 Book a campus visit", "edu.visit"), go("💰 See fees", `edu.fee.cls|${cls}`)],
  }),
  "edu.visit": () => ({
    text: "When would you like to visit the campus? 🏫",
    options: ["Saturday 10:00 AM", "Saturday 12:00 PM", "Monday 3:30 PM"].map((s) => go(s, `edu.visit.done|${s}`)),
  }),
  "edu.visit.done": ([slot]) => ({
    text: `✅ *Campus visit booked* for ${slot}\nRef: ${refNo("VIS")}\n\nOur admissions counsellor will meet you at the main reception. See you soon! 😊`,
    options: [go("📝 Admissions", "edu.adm")],
  }),
  "edu.fee": () => ({
    text: "Which class would you like the fee structure for? 💰",
    options: ["Nursery – Grade 5", "Grade 6 – 10", "Grade 11 – 12 (Science / Commerce)"].map((c) => go(c, `edu.fee.cls|${c}`)),
  }),
  "edu.fee.cls": ([cls]) => {
    const tuition = cls.startsWith("Nursery") ? 28000 : cls.startsWith("Grade 6") ? 34000 : 41000;
    return {
      text: `💰 *Fees 2027–28: ${cls}*\n\n• Tuition: ${rupees(tuition)} per term (3 terms)\n• Admission fee: ₹15,000 (one time)\n• Transport: ₹9,500 per term (optional)\n• Books & uniform: ~₹8,000 per year\n\nPay by UPI, card or net banking. Sibling discount: 10%.`,
      options: [go("💳 Pay fees online", "edu.pay"), go("🎓 Scholarships", "edu.scholar")],
    };
  },
  "edu.pay": () => ({
    text: `💳 *Fee payment*\nStudent: Aarav K. (Grade 8, sample)\nDue: Term 3 · ₹34,000 · by 15 Dec\n\n🔗 Secure payment link sent. You'll get the receipt here on WhatsApp.\nRef: ${refNo("FEE")}`,
    options: [go("🏆 View report card", "edu.result")],
  }),
  "edu.scholar": () => ({
    text: "🎓 *Scholarships*\n\n• Merit: up to 50% tuition for 90%+ scores\n• Sports & arts: up to 25%\n• Need-based: case by case\n\nApply before 31 January with the last report card.",
    options: [go("📝 Admissions", "edu.adm")],
  }),
  "edu.acad": () => ({
    text: "What would you like to check? 📚 (Student: Aarav K., Grade 8, sample)",
    options: [go("🕘 Today's timetable", "edu.acad.tt"), go("📅 Upcoming exams", "edu.acad.exam"), go("📒 Homework", "edu.acad.hw"), go("✅ Attendance", "edu.acad.att")],
  }),
  "edu.acad.tt": () => ({
    text: "🕘 *Today's timetable*\n\n• 8:30 Maths\n• 9:20 Science\n• 10:10 English\n• 11:15 Social Studies\n• 12:05 Computer lab\n• 1:30 Sports",
    options: [go("📒 Homework", "edu.acad.hw")],
  }),
  "edu.acad.exam": () => ({
    text: "📅 *Mid-term exams*\n\n• 9 Dec  Maths\n• 11 Dec  Science\n• 13 Dec  English\n• 16 Dec  Social Studies\n\nSyllabus PDFs are on the parent portal.",
    options: [go("🤖 Practise with the AI tutor", "edu.tutor")],
  }),
  "edu.acad.hw": () => ({
    text: "📒 *Homework due tomorrow*\n\n• Maths: Exercise 7.2, Q1–10\n• Science: diagram of the human heart\n• English: 150-word essay, \"My favourite festival\"",
    options: [go("🤖 Get help from the AI tutor", "edu.tutor")],
  }),
  "edu.acad.att": () => ({
    text: "✅ *Attendance (this term)*\n\n92% · 83 of 90 days\nLast absence: 21 Nov (sick leave)\n\nMinimum required: 75% 👍",
    options: [go("🏆 Report card", "edu.result")],
  }),
  "edu.result": () => ({
    text: "🏆 *Report card, Term 2* (Aarav K., Grade 8, sample)\n\n• Maths: 88\n• Science: 91\n• English: 84\n• Social Studies: 79\n• Computer: 95\n\nOverall: *87.4%* · up 6% since Term 1 📈",
    options: [go("🤖 Practise weak topics", "edu.tutor")],
  }),
  "edu.tutor": () => ({
    text: "🤖 *AI tutor*\nThis is how our automated question generation and AI tutoring work. Pick a subject for a practice question:",
    options: [go("➗ Maths", "edu.q|maths"), go("🔬 Science", "edu.q|science"), go("📖 English", "edu.q|english")],
  }),
  "edu.q": ([subject]) => {
    const q = QUIZ[subject] ?? QUIZ.maths;
    return { text: `📝 *${q.title}*\n\n${q.question}`, options: q.choices.map((c, i) => go(c, `edu.ans|${subject}|${i}`)) };
  },
  "edu.ans": ([subject, pick]) => {
    const q = QUIZ[subject] ?? QUIZ.maths;
    const right = Number(pick) === q.answer;
    return {
      text: `${right ? "✅ *Correct!* Well done 🎉" : `❌ Not quite. The answer is *${q.choices[q.answer]}*.`}\n\n💡 ${q.explain}`,
      options: [
        ask("🧠 Explain it more simply", `Explain this to a Grade 8 student in simple words: ${q.question} The answer is ${q.choices[q.answer]}.`),
        go("➕ Another subject", "edu.tutor"),
      ],
    };
  },

  // ------------------------------------------------------------------ retail
  rt: () => ({
    text:
      "🛍️ *Retail & E-commerce*\n\nFor *BIBA* we built a GenAI competitor-intelligence product that unifies competitor pricing, assortment and positioning into one view for faster merchandising decisions. For *Renuka Home* we built commerce systems for home furnishings.\n\nWould you like to know more? Or try a shopping assistant like the ones we build 👇\n" +
      DEMO,
    options: [
      go("📖 More about BIBA", "rt.project"),
      go("📦 Track my order", "rt.track"),
      go("🛒 Shop new arrivals", "rt.shop"),
      go("↩️ Return or exchange", "rt.return"),
      go("🏷️ Offers & coupons", "rt.offers"),
      go("📍 Store locator", "rt.store"),
    ],
  }),
  "rt.project": () => ({
    text:
      "📖 *BIBA: GenAI competitor analysis*\n\n*Challenge:* merchandising needed a live read on competitor pricing, assortment and positioning across channels, impossible to track by hand.\n*What we built:* data ingestion from many sources plus a GenAI layer that turns it into decisions, not dashboards.\n*Result:* one unified view of competitors and faster merchandising decisions.\n*Stack:* GenAI/LLMs, multi-source ingestion, RAG.",
    options: [bookCall("📅 Discuss a retail project"), go("🛍️ Try the shopping assistant", "rt")],
  }),
  "rt.track": () => ({
    text: "📦 *Order #ST-20931* (sample)\nCotton kurta set · ₹2,499\n\n✅ Ordered: 28 Nov\n✅ Shipped: 29 Nov\n🚚 *Out for delivery today*, by 7 PM\n\nDelivery partner: Ravi · +91 98XXX XXX10",
    options: [go("🕘 Change delivery time", "rt.track.slot"), go("↩️ Return an order", "rt.return")],
  }),
  "rt.track.slot": () => ({
    text: "When would you like it delivered?",
    options: ["Today 5–7 PM", "Tomorrow 10 AM–1 PM", "Tomorrow 4–7 PM"].map((s) => go(s, `rt.track.done|${s}`)),
  }),
  "rt.track.done": ([slot]) => ({ text: `✅ Done! Your order will now arrive *${slot}*. We'll message you when it's nearby 🚚`, options: [go("🛒 Keep shopping", "rt.shop")] }),
  "rt.shop": () => ({
    text: "What are you shopping for today? 🛒",
    options: [go("👗 Ethnic wear", "rt.cat|ethnic"), go("🛋️ Home furnishings", "rt.cat|home"), go("👟 Footwear", "rt.cat|shoes")],
  }),
  "rt.cat": ([cat]) => ({
    text: `✨ *New arrivals*\n\n${(PRODUCTS[cat] ?? PRODUCTS.ethnic).map((p, i) => `${i + 1}. ${p.name}: *${rupees(p.price)}*`).join("\n")}\n\nTap one to add it to your cart.`,
    options: (PRODUCTS[cat] ?? PRODUCTS.ethnic).map((p) => go(`🛒 ${p.name}`, `rt.cart|${p.name}|${p.price}`)),
  }),
  "rt.cart": ([name, price]) => ({
    text: `🛒 *Added to cart:* ${name}, ${rupees(Number(price))}\n\nUse code *WELCOME10* for 10% off your first order. Free delivery above ₹999.`,
    options: [go("💳 Checkout", `rt.pay|${name}|${price}`), go("🛍️ Keep shopping", "rt.shop")],
  }),
  "rt.pay": ([name, price]) => ({
    text: `✅ *Order placed!* #${refNo("ST")}\n${name}\nPaid: ${rupees(Number(price) * 0.9)} (10% off)\n\nExpected delivery: in 3–4 days. You'll get live tracking right here 📦`,
    options: [go("📦 Track order", "rt.track")],
  }),
  "rt.return": () => ({
    text: "Which item would you like to return or exchange?",
    options: [go("Cotton kurta set (delivered 2 days ago)", "rt.ret.why|Cotton kurta set"), go("Bedsheet set (delivered 5 days ago)", "rt.ret.why|Bedsheet set")],
  }),
  "rt.ret.why": ([item]) => ({
    text: `Sorry it didn't work out 🙏 What's the issue with the *${item}*?`,
    options: ["Size doesn't fit", "Damaged or defective", "Didn't like it"].map((r) => go(r, `rt.ret.kind|${item}|${r}`)),
  }),
  "rt.ret.kind": ([item, why]) => ({
    text: `Got it: ${why.toLowerCase()}. Would you prefer an exchange or a refund?`,
    options: [go("🔁 Exchange", `rt.ret.done|${item}|exchange`), go("💸 Refund", `rt.ret.done|${item}|refund`)],
  }),
  "rt.ret.done": ([item, kind]) => ({
    text:
      `✅ *${kind === "exchange" ? "Exchange" : "Return"} booked* for ${item}\nRef: ${refNo("RET")}\n\n🚚 Free pickup tomorrow between 10 AM and 6 PM.` +
      (kind === "refund" ? "\n💸 Refund to your original payment method within 5–7 days of pickup." : "\n📦 The new piece ships as soon as we pick up the old one."),
    options: [go("🛒 Keep shopping", "rt.shop")],
  }),
  "rt.offers": () => ({
    text: "🏷️ *Today's offers*\n\n• *WELCOME10*: 10% off your first order\n• Buy 2 kurtas, get 15% off\n• Home furnishings: flat ₹500 off above ₹3,000\n• Free delivery above ₹999",
    options: [go("🛒 Shop now", "rt.shop")],
  }),
  "rt.store": () => ({
    text: "Which city are you in? 📍",
    options: ["Hyderabad", "Bengaluru", "Mumbai"].map((c) => go(c, `rt.store.city|${c}`)),
  }),
  "rt.store.city": ([city]) => ({
    text: `📍 *Our ${city} store* (sample)\n${STORES[city] ?? STORES.Hyderabad}\n🕙 10 AM – 9:30 PM, all days\n🅿️ Parking available`,
    options: [go("🏷️ Offers", "rt.offers")],
  }),

  // ------------------------------------------------------------------ agritech
  ag: () => ({
    text:
      "🌾 *AgriTech*\n\nFor *Kisanwala* we built a marketplace and operations platform (FarmX and Mart) connecting farmers and markets, with AI crop intelligence and unified supply-chain data. We also built an agri-data platform for *Bharathagri*.\n\nWould you like to know more? Or try a farmer assistant like the ones we build 👇\n" +
      DEMO,
    options: [
      go("📖 More about Kisanwala", "ag.project"),
      go("📈 Today's mandi prices", "ag.price"),
      go("🩺 Crop doctor", "ag.adv"),
      ask("🌦️ Weather for my farm", "What's the weather in Hyderabad for the next 3 days, and is it a good time to spray pesticide on my crops?"),
      go("🛒 Buy seeds & fertiliser", "ag.buy"),
      go("🚜 Sell my produce", "ag.sell"),
    ],
  }),
  "ag.project": () => ({
    text:
      "📖 *Kisanwala: farmer platform and agri-data*\n\n*Challenge:* farmers, markets and crop data sat in separate silos.\n*What we built:* a marketplace and operations platform linking farmers and markets, AI crop intelligence and connected supply-chain data.\n*Result:* a marketplace connecting farmers and markets, crop intelligence inside the platform, unified supply-chain data.\n*Stack:* React/Next.js, AI/ML, supply-chain data.",
    options: [bookCall("📅 Discuss an agri project"), go("🌾 Try the farmer assistant", "ag")],
  }),
  "ag.price": () => ({
    text: "Which crop? 📈",
    options: Object.keys(MANDI).map((c) => go(c, `ag.price.crop|${c}`)),
  }),
  "ag.price.crop": ([crop]) => {
    const m = MANDI[crop] ?? MANDI.Tomato;
    return {
      text: `📈 *${crop}: mandi prices today* (sample)\n\n${m.rows.join("\n")}\n\nTrend: ${m.trend}`,
      options: [go("🚜 Sell my produce", "ag.sell"), go("📈 Another crop", "ag.price")],
    };
  },
  "ag.adv": () => ({
    text: "Which crop needs help? 🌱",
    options: ["Paddy", "Cotton", "Tomato", "Chilli"].map((c) => go(c, `ag.adv.crop|${c}`)),
  }),
  "ag.adv.crop": ([crop]) => ({
    text: `What do you see on your *${crop}* plants?`,
    options: [go("🟡 Yellow leaves", `ag.adv.res|${crop}|yellow`), go("🐛 Insects / holes in leaves", `ag.adv.res|${crop}|pests`), go("🥀 Wilting plants", `ag.adv.res|${crop}|wilt`)],
  }),
  "ag.adv.res": ([crop, issue]) => ({
    text: `🩺 *Crop doctor: ${crop}*\n\n${ADVICE[issue] ?? ADVICE.yellow}\n\n📷 For an exact diagnosis, send a clear photo of the leaf using the ＋ button and I'll take a look.\n_Always follow the label and your local agriculture officer's advice._`,
    options: [go("🛒 Buy recommended inputs", "ag.buy"), go("🌱 Another crop", "ag.adv")],
  }),
  "ag.buy": () => ({
    text: "What do you need? 🛒 Delivered to your village in 2–3 days.",
    options: [go("🌱 Seeds", "ag.buy.cat|seeds"), go("🧪 Fertiliser", "ag.buy.cat|fert"), go("🚜 Rent equipment", "ag.buy.cat|rent")],
  }),
  "ag.buy.cat": ([cat]) => ({
    text: `🛒 *Available now* (sample)\n\n${(AGRI_ITEMS[cat] ?? AGRI_ITEMS.seeds).map((p) => `• ${p.name}: *${rupees(p.price)}* ${p.unit}`).join("\n")}`,
    options: (AGRI_ITEMS[cat] ?? AGRI_ITEMS.seeds).map((p) => go(`🛒 ${p.name}`, `ag.buy.done|${p.name}`)),
  }),
  "ag.buy.done": ([name]) => ({
    text: `✅ *Order placed:* ${name}\nRef: ${refNo("KM")}\n\n🚚 Delivery to your village in 2–3 days. Pay cash on delivery or by UPI.`,
    options: [go("📈 Mandi prices", "ag.price")],
  }),
  "ag.sell": () => ({
    text: "What would you like to sell? 🚜",
    options: Object.keys(MANDI).map((c) => go(c, `ag.sell.qty|${c}`)),
  }),
  "ag.sell.qty": ([crop]) => ({
    text: `How much *${crop}* do you have?`,
    options: ["10 quintals", "25 quintals", "50+ quintals"].map((q) => go(q, `ag.sell.offer|${crop}|${q}`)),
  }),
  "ag.sell.offer": ([crop, qty]) => {
    const best = (MANDI[crop] ?? MANDI.Tomato).best;
    return {
      text: `🤝 *3 buyers are interested* in ${qty} of ${crop}\n\nBest offer: *${rupees(best)} per quintal*\n(₹${Math.round(best * 0.04)} above today's mandi average)\n\nPickup from your farm included.`,
      options: [go("✅ Accept best offer", `ag.sell.done|${crop}|${qty}`), go("📈 Check mandi prices", `ag.price.crop|${crop}`)],
    };
  },
  "ag.sell.done": ([crop, qty]) => ({
    text: `✅ *Deal confirmed*: ${qty} of ${crop}\nRef: ${refNo("SELL")}\n\n🚛 Pickup truck arrives tomorrow 8–11 AM. Payment to your bank account within 24 hours of weighing.`,
    options: [go("🌾 Farmer menu", "ag")],
  }),

  // ------------------------------------------------------------------ proptech
  pt: () => ({
    text:
      "🏠 *Real Estate (PropTech)*\n\nFor *Propertybox* we built an AI listings and search platform: clean, normalised listing data, AI search and matching for buyers, renters and brokers, and neighbourhood-level pricing intelligence.\n\nWould you like to know more? Or try a property assistant like the ones we build 👇\n" +
      DEMO,
    options: [
      go("📖 More about Propertybox", "pt.project"),
      go("🔑 Buy a home", "pt.buy"),
      go("🏢 Rent a home", "pt.rent"),
      go("💰 Sell / list my property", "pt.sell"),
      go("📊 Area price check", "pt.price"),
      go("📅 Book a site visit", "pt.visit"),
    ],
  }),
  "pt.project": () => ({
    text:
      "📖 *Propertybox: AI listings & search*\n\n• *Listing data:* listings from many sources cleaned and normalised into one format.\n• *AI search & matching:* buyers, renters and brokers describe what they want and get the best matches.\n• *Market intelligence:* neighbourhood-level pricing and trends.",
    options: [bookCall("📅 Discuss a PropTech project"), go("🏠 Try the property assistant", "pt")],
  }),
  "pt.buy": () => ({
    text: "Lovely! 🏡 What size are you looking for?",
    options: ["2 BHK", "3 BHK", "Villa"].map((b) => go(b, `pt.buy.budget|${b}`)),
  }),
  "pt.buy.budget": ([bhk]) => ({
    text: `And your budget for a *${bhk}*?`,
    options: (BUDGETS[bhk] ?? BUDGETS["2 BHK"]).map((b) => go(b, `pt.buy.list|${bhk}|${b}`)),
  }),
  "pt.buy.list": ([bhk, budget]) => ({
    text: `🏡 *Top matches: ${bhk}, ${budget}* (sample listings)\n\n1. Kondapur · 1,350 sq ft · 6th floor · ready to move\n2. Gachibowli · 1,420 sq ft · gated community · pool\n3. Kokapet · 1,500 sq ft · possession Jun 2027\n\nMatched on budget, size and commute to the IT corridor.`,
    options: [go("📅 Visit #1 Kondapur", "pt.visit"), go("📊 Kondapur prices", "pt.price.area|Kondapur")],
  }),
  "pt.rent": () => ({
    text: "What are you looking to rent? 🏢",
    options: ["1 BHK", "2 BHK", "3 BHK"].map((b) => go(b, `pt.rent.list|${b}`)),
  }),
  "pt.rent.list": ([bhk]) => {
    const base = bhk === "1 BHK" ? 16000 : bhk === "2 BHK" ? 26000 : 38000;
    return {
      text: `🏢 *${bhk} for rent* (sample listings)\n\n1. Madhapur · ${rupees(base)}/month · semi-furnished\n2. Kondapur · ${rupees(base * 1.1)}/month · fully furnished\n3. Manikonda · ${rupees(base * 0.85)}/month · family preferred\n\nDeposit: usually 2 months' rent.`,
      options: [go("📅 Book a visit", "pt.visit")],
    };
  },
  "pt.sell": () => ({
    text: "What kind of property would you like to sell? 💰",
    options: ["Apartment", "Independent house", "Plot"].map((t) => go(t, `pt.sell.est|${t}`)),
  }),
  "pt.sell.est": ([type]) => ({
    text: `📊 *AI price estimate: ${type}* (sample)\n\nBased on 240 similar listings and recent deals nearby:\n• Estimated value: *₹92 L – ₹1.04 Cr*\n• Typical time to sell: 6–9 weeks\n\nList it now and we'll match it with active buyers.`,
    options: [go("✅ List my property", "pt.sell.done")],
  }),
  "pt.sell.done": () => ({
    text: `✅ *Listing created* · Ref ${refNo("PB")}\n\nOur team will call you to schedule photos. Your listing goes live in 24 hours and is shown to matched buyers first 📈`,
    options: [go("📊 Area price check", "pt.price")],
  }),
  "pt.price": () => ({
    text: "Which area? 📊",
    options: Object.keys(AREA_PRICES).map((a) => go(a, `pt.price.area|${a}`)),
  }),
  "pt.price.area": ([area]) => {
    const p = AREA_PRICES[area] ?? AREA_PRICES.Kondapur;
    return {
      text: `📊 *${area}: price insight* (sample data, not live market prices)\n\n• Average: *₹${p.rate.toLocaleString("en-IN")} per sq ft*\n• 12-month trend: ${p.trend}\n• 2 BHK rent: ${p.rent}\n\nBased on listings and recent deals in the neighbourhood.`,
      options: [go("🔑 Homes in this budget", "pt.buy"), go("📊 Another area", "pt.price")],
    };
  },
  "pt.visit": () => ({
    text: "When would you like to visit? 📅",
    options: ["Saturday 11 AM", "Saturday 4 PM", "Sunday 10 AM"].map((s) => go(s, `pt.visit.done|${s}`)),
  }),
  "pt.visit.done": ([slot]) => ({
    text: `✅ *Site visit booked* for ${slot}\nRef: ${refNo("VIS")}\n\nOur agent will share the live location an hour before. 🏡`,
    options: [go("🔑 See more homes", "pt.buy")],
  }),

  // ------------------------------------------------------------------ travel
  tr: () => ({
    text:
      "✈️ *Travel*\n\nFor *Rahee* we built an AI travel platform: itinerary intelligence and recommendations, dynamic pricing, and booking and inventory across channels.\n\nWould you like to know more? Or try a travel assistant like the ones we build 👇\n" +
      DEMO,
    options: [
      go("📖 More about Rahee", "tr.project"),
      go("🗺️ Plan a trip with AI", "tr.plan"),
      go("🏝️ Holiday packages", "tr.pkg"),
      go("🏨 Find a hotel", "tr.hotel"),
      go("🎫 My booking", "tr.booking"),
    ],
  }),
  "tr.project": () => ({
    text:
      "📖 *Rahee: AI travel platform*\n\n• *Itinerary intelligence:* personalised day-by-day plans and recommendations.\n• *Dynamic pricing:* prices that follow demand and season.\n• *Booking & inventory:* one system across all sales channels.",
    options: [bookCall("📅 Discuss a travel project"), go("✈️ Try the travel assistant", "tr")],
  }),
  "tr.plan": () => ({
    text: "Where would you like to go? 🗺️ Our AI will plan it day by day.",
    options: ["Goa", "Kerala", "Manali", "Dubai"].map((d) => go(d, `tr.plan.days|${d}`)),
  }),
  "tr.plan.days": ([dest]) => ({
    text: `${dest}, great pick! 😍 How many days?`,
    options: [3, 5, 7].map((d) => ask(`${d} days`, `Plan a ${d}-day trip to ${dest} for 2 people: a short day-by-day itinerary, where to stay, and a rough budget in rupees.`)),
  }),
  "tr.pkg": () => ({
    text:
      "🏝️ *Popular packages* (sample, per person)\n\n1. Goa beach escape · 3N/4D · *₹14,999*\n2. Kerala backwaters · 4N/5D · *₹22,499*\n3. Manali snow trip · 5N/6D · *₹18,999*\n\nIncludes hotel, breakfast, transfers and sightseeing.",
    options: [go("Book Goa", "tr.pkg.done|Goa beach escape"), go("Book Kerala", "tr.pkg.done|Kerala backwaters"), go("Book Manali", "tr.pkg.done|Manali snow trip")],
  }),
  "tr.pkg.done": ([pkg]) => ({
    text: `✅ *${pkg}: on hold for you* for 24 hours\nRef: ${refNo("RH")}\n\nPay 25% to confirm; the rest is due 7 days before travel. Your itinerary PDF will arrive here.`,
    options: [go("🗺️ Customise with AI", "tr.plan")],
  }),
  "tr.hotel": () => ({
    text: "Which city? 🏨",
    options: ["Goa", "Jaipur", "Bengaluru"].map((c) => go(c, `tr.hotel.city|${c}`)),
  }),
  "tr.hotel.city": ([city]) => ({
    text: `🏨 *Hotels in ${city}* (sample, per night)\n\n1. Budget · ⭐ 4.1 · *₹2,400*\n2. Boutique · ⭐ 4.5 · *₹5,900*\n3. Luxury resort · ⭐ 4.8 · *₹12,500*\n\nPrices update with demand. Book early for the best rates.`,
    options: [go("Book boutique stay", `tr.hotel.done|${city}`)],
  }),
  "tr.hotel.done": ([city]) => ({
    text: `✅ *Booked:* boutique stay in ${city}\nRef: ${refNo("HTL")}\nFree cancellation up to 48 hours before check-in.`,
    options: [go("🎫 My booking", "tr.booking")],
  }),
  "tr.booking": () => ({
    text: "🎫 *Your booking* (sample)\nHyderabad → Goa · 6E 6312\nFri 19 Dec · 7:40 AM\nPassenger: Rahul M. · Seat 14C\nPNR: K7QX2M",
    options: [go("✅ Web check-in", "tr.checkin"), go("📅 Change date", "tr.change"), go("❌ Cancel", "tr.cancel")],
  }),
  "tr.checkin": () => ({ text: "✅ *Checked in!* Seat 14C (aisle).\nYour boarding pass has been sent here as a PDF. Gate closes 25 minutes before departure. Have a great trip! ✈️", options: [] }),
  "tr.change": () => ({
    text: "Which date would you like instead?",
    options: ["Sat 20 Dec", "Sun 21 Dec", "Fri 26 Dec"].map((d) => go(d, `tr.change.done|${d}`)),
  }),
  "tr.change.done": ([d]) => ({ text: `✅ Changed to *${d}*, same time. Fare difference: ₹650 (payment link sent).`, options: [go("🎫 My booking", "tr.booking")] }),
  "tr.cancel": () => ({
    text: "Are you sure you want to cancel? Refund: *₹3,820* (fare minus ₹1,200 cancellation fee) to your original payment method in 5–7 days.",
    options: [go("Yes, cancel it", "tr.cancel.done"), go("No, keep it", "tr.booking")],
  }),
  "tr.cancel.done": () => ({ text: `❌ *Booking cancelled.* Ref ${refNo("CXL")}\nYour refund of ₹3,820 is on its way.`, options: [go("🏝️ See packages", "tr.pkg")] }),

  // ------------------------------------------------------------------ manufacturing
  mf: () => ({
    text:
      "🏭 *Manufacturing*\n\nFor *Chiraharit* we built a manufacturing AI platform. Our manufacturing work covers vision defect detection at line speed, predictive maintenance and unified plant-floor data.\n\nWould you like to know more? Or try a plant assistant like the ones we build 👇\n" +
      DEMO,
    options: [
      go("📖 What we build for plants", "mf.project"),
      go("📊 Live production status", "mf.status"),
      go("🔍 Quality & defects", "mf.qc"),
      go("⚙️ Machine health", "mf.health"),
      go("🛠️ Raise maintenance ticket", "mf.ticket"),
      go("📦 Spare parts stock", "mf.parts"),
    ],
  }),
  "mf.project": () => ({
    text:
      "📖 *AI for manufacturing*\n\n• *Vision defect detection:* cameras check every part at line speed.\n• *Predictive maintenance:* sensor data warns about failures days before they happen.\n• *Unified plant-floor data:* every machine and line in one live view.\n\nFor *Chiraharit* we built a manufacturing AI platform.",
    options: [bookCall("📅 Discuss a manufacturing project"), go("🏭 Try the plant assistant", "mf")],
  }),
  "mf.status": () => ({
    text: "📊 *Plant status, shift B* (sample)\n\n• Line 1: 1,240 units · OEE 86% ✅\n• Line 2: 980 units · OEE 71% ⚠️ (minor stops)\n• Line 3: 1,105 units · OEE 82% ✅\n\nShift target: 3,600 · on track for *3,520*",
    options: [go("🔍 Why is Line 2 slow?", "mf.qc"), go("⚙️ Machine health", "mf.health")],
  }),
  "mf.qc": () => ({
    text: "🔍 *Quality today* (vision AI, sample)\n\n• Parts inspected: 3,325\n• Defect rate: *1.8%* (target < 2%)\n• Top defects: surface scratch (41%), burr (33%), misalignment (26%)\n\n⚠️ Scratches up on Line 2 since 2 PM, likely a worn conveyor guide.",
    options: [go("🛠️ Raise a ticket for Line 2", "mf.ticket.pri|Line 2 conveyor")],
  }),
  "mf.health": () => ({
    text: "⚙️ *Machine health* (predictive maintenance, sample)\n\n• CNC-04: ⚠️ spindle vibration rising, *failure risk in ~6 days*\n• Press-02: ✅ healthy\n• Compressor-1: ✅ healthy\n• Conveyor L2: ⚠️ guide wear detected",
    options: [go("🛠️ Schedule CNC-04 service", "mf.ticket.pri|CNC-04 spindle"), go("📦 Check spares", "mf.parts")],
  }),
  "mf.ticket": () => ({
    text: "Which machine needs attention? 🛠️",
    options: ["CNC-04 spindle", "Line 2 conveyor", "Press-02", "Compressor-1"].map((m) => go(m, `mf.ticket.pri|${m}`)),
  }),
  "mf.ticket.pri": ([machine]) => ({
    text: `Priority for *${machine}*?`,
    options: ["🔴 Urgent (stop now)", "🟠 This shift", "🟢 Next planned shutdown"].map((p) => go(p, `mf.ticket.done|${machine}|${p}`)),
  }),
  "mf.ticket.done": ([machine, pri]) => ({
    text: `✅ *Ticket ${refNo("MT")} raised*\nMachine: ${machine}\nPriority: ${pri.replace(/^\S+ /, "")}\nAssigned to: maintenance team, shift B\n\nSpare parts reserved from stock. You'll get updates here.`,
    options: [go("📦 Spare parts stock", "mf.parts")],
  }),
  "mf.parts": () => ({
    text: "📦 *Spare parts* (sample)\n\n• Spindle bearing 7014: 2 left ⚠️ (min 4)\n• Conveyor guide rail: 6 ✅\n• Hydraulic seal kit: 1 left ⚠️ (min 3)\n• V-belt B52: 12 ✅",
    options: [go("🛒 Reorder low stock", "mf.parts.done")],
  }),
  "mf.parts.done": () => ({
    text: `✅ *Purchase request ${refNo("PR")} created*\n• Spindle bearing 7014 × 6\n• Hydraulic seal kit × 4\n\nSent to purchase for approval. Usual delivery: 3 days.`,
    options: [go("⚙️ Machine health", "mf.health")],
  }),
};

// ---------------- sample data used above ----------------

const DOCTORS: Record<string, string> = {
  "General Physician": "Meera Iyer",
  Cardiology: "Ananya Rao",
  Dermatology: "Kavya Reddy",
  Paediatrics: "Suresh Nair",
  Orthopaedics: "Arjun Varma",
};

const LOAN_TERMS: Record<string, { rate: number; years: number }> = {
  Personal: { rate: 11.5, years: 5 },
  Home: { rate: 8.6, years: 20 },
  Car: { rate: 9.2, years: 7 },
};
const LOAN_AMOUNTS: Record<string, number[]> = {
  Personal: [200000, 500000, 1000000],
  Home: [3000000, 5000000, 8000000],
  Car: [500000, 800000, 1200000],
};

const QUIZ: Record<string, { title: string; question: string; choices: string[]; answer: number; explain: string }> = {
  maths: {
    title: "Maths · Grade 8 · Linear equations",
    question: "Solve: 3x + 7 = 22. What is x?",
    choices: ["x = 3", "x = 5", "x = 7"],
    answer: 1,
    explain: "Subtract 7 from both sides: 3x = 15. Divide by 3: x = 5.",
  },
  science: {
    title: "Science · Grade 8 · Cells",
    question: "Which part of the cell is called its 'powerhouse'?",
    choices: ["Nucleus", "Mitochondria", "Cell wall"],
    answer: 1,
    explain: "Mitochondria release energy from food, which the cell uses to do its work.",
  },
  english: {
    title: "English · Grade 8 · Grammar",
    question: "Choose the correct sentence:",
    choices: ["She don't like tea.", "She doesn't likes tea.", "She doesn't like tea."],
    answer: 2,
    explain: "With 'she', use 'doesn't' followed by the base verb 'like'.",
  },
};

const PRODUCTS: Record<string, { name: string; price: number }[]> = {
  ethnic: [
    { name: "Printed cotton kurta set", price: 2499 },
    { name: "Silk blend anarkali", price: 3999 },
    { name: "Embroidered dupatta", price: 1299 },
  ],
  home: [
    { name: "Cotton bedsheet set (king)", price: 1899 },
    { name: "Jacquard cushion covers ×5", price: 1199 },
    { name: "Blackout curtains ×2", price: 2299 },
  ],
  shoes: [
    { name: "Embellished juttis", price: 1499 },
    { name: "Everyday sneakers", price: 2199 },
    { name: "Block-heel sandals", price: 1799 },
  ],
};

const STORES: Record<string, string> = {
  Hyderabad: "Ground floor, Inorbit Mall, Madhapur",
  Bengaluru: "2nd floor, Phoenix Marketcity, Whitefield",
  Mumbai: "1st floor, Palladium, Lower Parel",
};

const MANDI: Record<string, { rows: string[]; trend: string; best: number }> = {
  Tomato: { rows: ["• Bowenpally: ₹1,850 / quintal", "• Madanapalle: ₹1,700 / quintal", "• Kolar: ₹1,920 / quintal"], trend: "📈 up 8% this week", best: 1950 },
  Onion: { rows: ["• Lasalgaon: ₹2,300 / quintal", "• Kurnool: ₹2,150 / quintal", "• Bowenpally: ₹2,400 / quintal"], trend: "➖ steady", best: 2420 },
  Paddy: { rows: ["• Nizamabad: ₹2,320 / quintal", "• Warangal: ₹2,290 / quintal", "• Karimnagar: ₹2,310 / quintal"], trend: "➖ steady, near MSP", best: 2350 },
  Cotton: { rows: ["• Adilabad: ₹7,050 / quintal", "• Warangal: ₹6,980 / quintal", "• Guntur: ₹7,120 / quintal"], trend: "📉 down 3% this week", best: 7150 },
};

const ADVICE: Record<string, string> = {
  yellow:
    "Yellowing of older leaves is often *nitrogen deficiency* or waterlogging.\n• Check that the field drains well\n• Apply urea in split doses as per soil test\n• If the yellow is between the veins, it may be zinc or iron deficiency",
  pests:
    "Holes and insects usually mean *leaf-eating caterpillars or sucking pests*.\n• Check the underside of leaves in the morning\n• Set up yellow sticky traps and pheromone traps\n• Neem oil spray (5 ml/litre) for early stages",
  wilt:
    "Sudden wilting can be *root rot or a wilt disease* (fungal or bacterial).\n• Remove and destroy badly affected plants\n• Avoid over-watering and improve drainage\n• Ask your local agriculture officer about a soil drench",
};

const AGRI_ITEMS: Record<string, { name: string; price: number; unit: string }[]> = {
  seeds: [
    { name: "Hybrid tomato seeds (10 g)", price: 450, unit: "per pack" },
    { name: "Paddy BPT-5204 (25 kg)", price: 1350, unit: "per bag" },
    { name: "Bt cotton seeds (450 g)", price: 864, unit: "per pack" },
  ],
  fert: [
    { name: "Urea (45 kg)", price: 267, unit: "per bag" },
    { name: "DAP (50 kg)", price: 1350, unit: "per bag" },
    { name: "Organic vermicompost (40 kg)", price: 480, unit: "per bag" },
  ],
  rent: [
    { name: "Tractor with rotavator", price: 1200, unit: "per hour" },
    { name: "Drone spraying", price: 550, unit: "per acre" },
    { name: "Paddy harvester", price: 2400, unit: "per hour" },
  ],
};

const BUDGETS: Record<string, string[]> = {
  "2 BHK": ["₹60–80 L", "₹80 L – 1 Cr", "₹1–1.3 Cr"],
  "3 BHK": ["₹90 L – 1.2 Cr", "₹1.2–1.6 Cr", "₹1.6–2.2 Cr"],
  Villa: ["₹2–3 Cr", "₹3–5 Cr", "₹5 Cr+"],
};

const AREA_PRICES: Record<string, { rate: number; trend: string; rent: string }> = {
  Gachibowli: { rate: 9800, trend: "📈 +9%", rent: "₹32,000–40,000" },
  Kondapur: { rate: 8600, trend: "📈 +7%", rent: "₹28,000–35,000" },
  Kokapet: { rate: 10500, trend: "📈 +12%", rent: "₹35,000–45,000" },
  Kukatpally: { rate: 6900, trend: "📈 +5%", rent: "₹20,000–26,000" },
};

// ---------------- resolver ----------------

const INDUSTRY_BY_ID = Object.fromEntries(INDUSTRIES.map((i) => [i.id, i]));

/**
 * Builds a menu node from its id ("key|arg|arg"). Inner steps get "⬅ <industry> menu" and "🏠 Main menu"
 * buttons automatically, so the user can always go back.
 */
export function flowNode(id: string): FlowNode {
  const [key, ...args] = id.split("|");
  const build = NODES[key] ?? NODES.main;
  refSeed = id;
  const node = build(args);
  if (key === "main") return node;
  const industry = INDUSTRY_BY_ID[key.split(".")[0]];
  const extra: FlowOption[] = [];
  if (industry && key.includes(".")) extra.push(go(`⬅ ${industry.name} menu`, industry.id));
  extra.push(go("🏠 Main menu", "main"));
  return { ...node, options: [...node.options, ...extra] };
}

/** A short reply to the opening greeting ("hi", "good evening", "I'm fine, thanks", "namaste"…). */
export function isGreetingReply(text: string) {
  const t = text.trim().toLowerCase().replace(/[!.,?🙂😊👋🙏]+/gu, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length > 60) return false;
  return /^(hi+|hello+|hey+|hai|helo|hlo|namaste|namaskar|namaskaram|vanakkam|salaam|hola|yo|gm|good (morning|afternoon|evening|day|night)|morning|evening|thanks?|thank you|thx|ok(ay)?|k|fine|good|great|nice|cool|i'?m (good|fine|great|ok(ay)?)|i am (good|fine|great|ok(ay)?)|doing (good|great|well|fine)|same to you|you too|नमस्ते|नमस्कार|నమస్తే|నమస్కారం|வணக்கம்)( .*)?$/u.test(t);
}

/** Typed words that open the main menu. */
export function isMenuRequest(text: string) {
  return /^(menu|main menu|options|start|home|0)$/i.test(text.trim().replace(/[.!]+$/, ""));
}

/** Strips emojis/punctuation so a typed "healthcare" matches the "🏥 Healthcare" button. */
export function optionKey(label: string) {
  return label
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
