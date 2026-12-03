// The 8 industries Stack AI Solutions has shipped AI in, used to "train" the voice assistants and call agents.
//
// For each industry:
//   project  - what Stack AI built there (facts from stackaisolutions.com only; same as the WhatsApp menus)
//   business - a fictional sample business for the demo, with the SAME sample data as the WhatsApp assistant
//              (doctors, slots, fees, loan rates, orders, mandi prices, listings…), so every channel tells one story.
//
// To train a demo for a real client, replace `business` with the client's own details (later: RAG over their docs).

export type IndustryId = "hc" | "fin" | "edu" | "rt" | "ag" | "pt" | "tr" | "mf";

export type IndustryKnowledge = {
  id: IndustryId;
  name: string;
  icon: string;
  /** What Stack AI built in this industry (website facts only). */
  project: string;
  /** Sample business name used by the voice and call demos. */
  businessName: string;
  /** Everything the agent knows about the sample business (demo data). */
  business: string;
  /** Names, places and terms callers say, given to speech-to-text so it spells them right. */
  keyterms: string[];
};

export const INDUSTRY_KNOWLEDGE: Record<IndustryId, IndustryKnowledge> = {
  hc: {
    id: "hc",
    name: "Healthcare",
    icon: "🏥",
    project:
      "Stack AI built Theranow, a HIPAA-compliant telehealth platform: encrypted video consultations, patient portals and EHR integration, running about 600 clinical sessions a week in production. Its healthcare work covers telehealth, clinical AI and clinical document automation.",
    businessName: "CareFirst Hospital",
    business: `Business: CareFirst Multispeciality Hospital, Road No. 12, Banjara Hills, Hyderabad (sample hospital).
OPD hours: Monday to Saturday, 9 AM to 8 PM. Emergency and pharmacy open 24x7.
Doctors (OPD Monday to Saturday, 9 AM to 5 PM):
- Dr. Meera Iyer, General Physician
- Dr. Ananya Rao, Cardiology
- Dr. Kavya Reddy, Dermatology
- Dr. Suresh Nair, Paediatrics
- Dr. Arjun Varma, Orthopaedics
Next available slots in every department: tomorrow 10:00 AM, tomorrow 4:30 PM, Saturday 11:30 AM. Video consultation today at 7 PM.
Fees: consultation from Rs 600; health check-up packages from Rs 1,499; easy EMI for procedures above Rs 20,000.
Insurance: cashless treatment for private health insurance, employer/corporate policies and the government PM-JAY scheme. Bring the policy or e-card, a photo ID (Aadhaar or PAN) and the doctor's advice for admission. Pre-authorisation takes 2 to 4 hours; the insurance desk handles it.
Lab reports: ready the same day by 6 PM and sent to the patient's registered WhatsApp number and email.
Booking needs: patient name, phone number, department or problem, preferred slot. Booking IDs look like APT-31818.
Rules: never give a diagnosis or medicine advice. Never read out medical records on a call; reports go only to the registered number. For chest pain, breathing trouble, heavy bleeding or any emergency, tell them to call 108 or come to the emergency department immediately.`,
    keyterms: ["CareFirst Hospital", "Banjara Hills", "Meera Iyer", "Ananya Rao", "Kavya Reddy", "Suresh Nair", "Arjun Varma", "cardiology", "dermatology", "paediatrics", "orthopaedics", "general physician", "OPD", "PM-JAY", "cashless", "pre-authorisation", "lab report", "appointment", "Aadhaar"],
  },
  fin: {
    id: "fin",
    name: "Finance & Banking",
    icon: "💳",
    project:
      "Stack AI built financial workflow automation for Khaitan. Its finance work covers document AI for bank statements, KYC and onboarding, explainable risk and fraud detection, and regulatory reporting with audit-ready data lineage.",
    businessName: "TrustPoint Bank",
    business: `Business: TrustPoint Bank, customer care (sample bank).
Sample customer account (already verified by the registered mobile number): Savings account ending 4821, available balance Rs 48,250.75.
Last transactions: 1 Dec UPI Swiggy Rs 386 debit; 30 Nov salary credit Rs 62,000; 29 Nov electricity bill Rs 1,740; 28 Nov ATM withdrawal Rs 5,000; 27 Nov UPI Amazon Rs 2,199.
Cards: debit card ending 4821, credit card ending 7730. Blocking is instant; a replacement card arrives in 5 to 7 working days. For money lost to fraud, also report on the national cyber-crime helpline 1930.
Loans (sample rates): personal loan 11.5% for up to 5 years; home loan 8.6% for up to 20 years; car loan 9.2% for up to 7 years. Example EMIs: personal Rs 5 lakh over 5 years = Rs 10,996 a month; home Rs 30 lakh over 20 years = Rs 26,225; home Rs 50 lakh over 20 years = Rs 43,708; car Rs 8 lakh over 7 years = Rs 12,953. A loan officer calls back within 1 working day of an application.
Car loan of this customer: EMI Rs 18,250 debited on the 10th of every month.
New accounts: savings, salary or current; about 5 minutes with PAN, Aadhaar OTP e-KYC and a video KYC. Account details arrive within 24 hours.
Rules: never ask for a full card number, CVV, PIN, OTP or password. Do not promise approvals; say "you are pre-eligible" only for the sample customer.`,
    keyterms: ["TrustPoint Bank", "debit card", "credit card", "EMI", "home loan", "car loan", "personal loan", "KYC", "video KYC", "Aadhaar", "PAN", "UPI", "NEFT", "auto-debit", "savings account", "salary account", "current account"],
  },
  edu: {
    id: "edu",
    name: "Education",
    icon: "🎓",
    project:
      "For Khaitan Education, Stack AI built a unified academic data warehouse, automated question-paper generation and PowerBI dashboards, taking academic reporting from hours to minutes. For Humain Learning it built adaptive AI tutoring at scale.",
    businessName: "BrightPath School",
    business: `Business: BrightPath School, Gachibowli, Hyderabad, Nursery to Grade 12 (sample school).
Admissions for 2027-28 are open. Steps: 1) online form (5 minutes), 2) student interaction or entrance test, 3) document verification. Documents: birth certificate, last report card, Aadhaar, 2 photos.
Campus visits: Saturday 10 AM, Saturday 12 PM, Monday 3:30 PM, with the admissions counsellor.
Fees 2027-28 (3 terms a year): Nursery to Grade 5 Rs 28,000 per term; Grade 6 to 10 Rs 34,000 per term; Grade 11 to 12 (Science/Commerce) Rs 41,000 per term. Admission fee Rs 15,000 one time. Transport Rs 9,500 per term (optional). Books and uniform about Rs 8,000 a year. Sibling discount 10%. Pay by UPI, card or net banking.
Scholarships: merit up to 50% of tuition for 90%+ scores; sports and arts up to 25%; need-based case by case. Apply before 31 January.
Sample student: Aarav K., Grade 8. Attendance 92% (83 of 90 days). Term 2 result 87.4%, up 6% from Term 1 (Maths 88, Science 91, English 84, Social 79, Computer 95). Mid-term exams 9 to 16 December. Term 3 fee Rs 34,000 due by 15 December.
School hours 8:30 AM to 3 PM, Monday to Friday; office open Saturdays till 1 PM.`,
    keyterms: ["BrightPath School", "Gachibowli", "Aarav", "admission", "Nursery", "Grade", "term fee", "tuition", "scholarship", "campus visit", "report card", "mid-term", "transport fee", "sibling discount"],
  },
  rt: {
    id: "rt",
    name: "Retail & E-commerce",
    icon: "🛍️",
    project:
      "For BIBA, Stack AI built a GenAI competitor-intelligence product that unifies competitor pricing, assortment and positioning for faster merchandising decisions. For Renuka Home it built commerce systems for home furnishings. Its retail work also covers demand forecasting across SKUs and channels.",
    businessName: "ShopEase Fashion & Home",
    business: `Business: ShopEase Fashion & Home, online store plus city stores (sample retailer). Customer care 9 AM to 9 PM.
Sample orders:
- #ST-20931: printed cotton kurta set, Rs 2,499. Ordered 28 Nov, shipped 29 Nov, out for delivery today by 7 PM. Delivery slots can be changed to today 5-7 PM, tomorrow 10 AM-1 PM or tomorrow 4-7 PM.
- #ST-20877: cotton bedsheet set (king), Rs 1,899, delivered 5 days ago.
New arrivals: printed cotton kurta set Rs 2,499; silk blend anarkali Rs 3,999; embroidered dupatta Rs 1,299; cotton bedsheet set (king) Rs 1,899; jacquard cushion covers (set of 5) Rs 1,199; blackout curtains (pair) Rs 2,299; embellished juttis Rs 1,499; everyday sneakers Rs 2,199; block-heel sandals Rs 1,799.
Offers: WELCOME10 gives 10% off a first order; buy 2 kurtas, get 15% off; Rs 500 off home furnishings above Rs 3,000; free delivery above Rs 999.
Returns and exchanges: within 7 days of delivery; free pickup the next day between 10 AM and 6 PM; refund to the original payment method within 5 to 7 days of pickup; exchanges ship as soon as the old item is picked up.
Stores (10 AM to 9:30 PM daily): Hyderabad - Inorbit Mall, Madhapur; Bengaluru - Phoenix Marketcity, Whitefield; Mumbai - Palladium, Lower Parel.`,
    keyterms: ["ShopEase", "ST-20931", "ST-20877", "kurta", "anarkali", "dupatta", "bedsheet", "juttis", "WELCOME10", "SORRY10", "Inorbit Mall", "Madhapur", "Phoenix Marketcity", "Whitefield", "Palladium", "Lower Parel", "exchange", "refund"],
  },
  ag: {
    id: "ag",
    name: "AgriTech",
    icon: "🌾",
    project:
      "For Kisanwala, Stack AI built a marketplace and operations platform (FarmX and Mart) connecting farmers and markets, with AI crop intelligence and unified supply-chain data. It also built an agri-data platform for Bharathagri.",
    businessName: "Kisan Mitra",
    business: `Business: Kisan Mitra, a farmer marketplace and helpline for Telangana and Andhra Pradesh (sample).
Today's mandi prices (per quintal):
- Tomato: Bowenpally Rs 1,850, Madanapalle Rs 1,700, Kolar Rs 1,920 (up 8% this week)
- Onion: Lasalgaon Rs 2,300, Kurnool Rs 2,150, Bowenpally Rs 2,400 (steady)
- Paddy: Nizamabad Rs 2,320, Warangal Rs 2,290, Karimnagar Rs 2,310 (steady, near MSP)
- Cotton: Adilabad Rs 7,050, Warangal Rs 6,980, Guntur Rs 7,120 (down 3% this week)
Selling produce: buyers on the platform make offers; pickup from the farm included; payment to the bank account within 24 hours of weighing. Today's best offers: tomato Rs 1,950, onion Rs 2,420, paddy Rs 2,350, cotton Rs 7,150 per quintal. Pickup trucks come the next morning 8 to 11 AM.
Inputs delivered to the village in 2 to 3 days (cash on delivery or UPI): hybrid tomato seeds 10 g Rs 450; paddy BPT-5204 25 kg Rs 1,350; Bt cotton seeds 450 g Rs 864; urea 45 kg Rs 267; DAP 50 kg Rs 1,350; vermicompost 40 kg Rs 480. Rentals: tractor with rotavator Rs 1,200/hour; drone spraying Rs 550/acre; paddy harvester Rs 2,400/hour.
Crop doctor basics: yellow older leaves often mean nitrogen shortage or waterlogging (improve drainage, split doses of urea as per soil test); holes and insects mean caterpillars or sucking pests (check leaf undersides, sticky and pheromone traps, neem oil 5 ml per litre early on); sudden wilting can be root rot or wilt disease (remove badly affected plants, avoid over-watering, ask the local agriculture officer). For an exact diagnosis, ask them to send a leaf photo on WhatsApp.
Speak simply. Many farmers prefer Telugu or Hindi.`,
    keyterms: ["Kisan Mitra", "quintal", "mandi", "Bowenpally", "Madanapalle", "Kolar", "Lasalgaon", "Kurnool", "Nizamabad", "Warangal", "Karimnagar", "Adilabad", "Guntur", "paddy", "cotton", "tomato", "onion", "chilli", "urea", "DAP", "vermicompost", "rotavator", "BPT-5204"],
  },
  pt: {
    id: "pt",
    name: "Real Estate (PropTech)",
    icon: "🏠",
    project:
      "For Propertybox, Stack AI built an AI listings and search platform: normalised listing data, AI search and matching for buyers, renters and brokers, and neighbourhood-level pricing and market intelligence.",
    businessName: "HomeNest Realty",
    business: `Business: HomeNest Realty, property advisors in Hyderabad (sample).
2 BHK homes for sale, Rs 80 lakh to 1 crore:
1. Kondapur: 1,350 sq ft, 6th floor, ready to move
2. Gachibowli: 1,420 sq ft, gated community with pool
3. Kokapet: 1,500 sq ft, possession June 2027
3 BHK budgets usually Rs 90 lakh to 2.2 crore; villas from Rs 2 crore.
Rentals (per month): 1 BHK from Rs 16,000; 2 BHK Madhapur Rs 26,000 (semi-furnished), Kondapur Rs 28,600 (fully furnished), Manikonda Rs 22,100 (family preferred); 3 BHK from Rs 38,000. Deposit usually 2 months' rent.
Area price insight (sample, not live market data): Gachibowli Rs 9,800 per sq ft (up 9% in 12 months); Kondapur Rs 8,600 (up 7%); Kokapet Rs 10,500 (up 12%); Kukatpally Rs 6,900 (up 5%).
Selling: free AI price estimate from similar listings and recent deals; typical time to sell 6 to 9 weeks; listings go live within 24 hours after photos.
Site visits: Saturday 11 AM, Saturday 4 PM, Sunday 10 AM, with free pickup. Home loans arranged with partner banks.`,
    keyterms: ["HomeNest Realty", "Kondapur", "Gachibowli", "Kokapet", "Kukatpally", "Madhapur", "Manikonda", "BHK", "villa", "site visit", "possession", "gated community", "home loan", "crore", "lakh", "sq ft"],
  },
  tr: {
    id: "tr",
    name: "Travel",
    icon: "✈️",
    project:
      "For Rahee, Stack AI built an AI travel platform: itinerary intelligence and recommendations, dynamic pricing, and booking and inventory across channels.",
    businessName: "Wanderly Travel",
    business: `Business: Wanderly Travel, holiday planners (sample).
Packages (per person; hotel, breakfast, transfers and sightseeing included, flights extra): Goa beach escape 3N/4D Rs 14,999; Kerala backwaters 4N/5D Rs 22,499; Manali snow trip 5N/6D Rs 18,999. A package can be held for 24 hours; pay 25% to confirm and the rest 7 days before travel.
Hotels per night: budget about Rs 2,400 (rated 4.1), boutique about Rs 5,900 (4.5), luxury resort about Rs 12,500 (4.8). Free cancellation up to 48 hours before check-in. Prices change with demand.
Best seasons: Goa November to February; Kerala September to March; Manali December to February for snow, March to June for sightseeing.
Sample booking: PNR K7QX2M, Hyderabad to Goa, flight 6E 6312, Friday 19 December, 7:40 AM, passenger Rahul M., seat 14C. Web check-in opens 48 hours before. Date change fee: fare difference of Rs 650 for 20, 21 or 26 December. Cancellation: refund Rs 3,820 after a Rs 1,200 fee, in 5 to 7 days.
The assistant can also plan day-by-day itineraries for any destination.`,
    keyterms: ["Wanderly Travel", "Goa", "Kerala", "Manali", "Jaipur", "PNR", "K7QX2M", "6E 6312", "web check-in", "backwaters", "itinerary", "boutique", "refund"],
  },
  mf: {
    id: "mf",
    name: "Manufacturing",
    icon: "🏭",
    project:
      "For Chiraharit, Stack AI built a manufacturing AI platform. Its manufacturing work covers vision defect detection at line speed, predictive maintenance, and unified plant-floor data.",
    businessName: "Vertex Components",
    business: `Business: Vertex Components, an auto-parts plant in Hyderabad (sample). This is the plant's production and maintenance desk for supervisors and engineers.
Shift B status: Line 1 1,240 units, OEE 86%; Line 2 980 units, OEE 71% (minor stops); Line 3 1,105 units, OEE 82%. Shift target 3,600, forecast 3,520.
Quality today (vision AI): 3,325 parts inspected, defect rate 1.8% (target below 2%). Top defects: surface scratch 41%, burr 33%, misalignment 26%. Scratches up on Line 2 since 2 PM, likely a worn conveyor guide.
Machine health (predictive maintenance): CNC-04 spindle vibration rising, failure risk in about 6 days; Conveyor L2 guide wear detected; Press-02 healthy; Compressor-1 healthy.
Spare parts: spindle bearing 7014 - 2 left (minimum 4); conveyor guide rail - 6; hydraulic seal kit - 1 left (minimum 3); V-belt B52 - 12. Purchase requests usually deliver in 3 days.
Maintenance tickets: priorities are urgent (stop now), this shift, or next planned shutdown. Ticket numbers look like MT-40921. Next planned shutdown: Sunday 6 AM to 2 PM.`,
    keyterms: ["Vertex Components", "CNC-04", "Press-02", "Compressor-1", "Conveyor L2", "spindle", "spindle bearing 7014", "hydraulic seal kit", "V-belt B52", "OEE", "shift B", "maintenance ticket", "burr", "misalignment"],
  },
};

export const INDUSTRY_IDS = Object.keys(INDUSTRY_KNOWLEDGE) as IndustryId[];

/** One paragraph per industry, for the Stack AI concierge. */
export const ALL_PROJECTS = INDUSTRY_IDS.map((id) => `- ${INDUSTRY_KNOWLEDGE[id].name}: ${INDUSTRY_KNOWLEDGE[id].project}`).join("\n");

/** Words Stack AI callers use (for the concierge's speech-to-text). */
export const STACK_KEYTERMS = ["Stack AI Solutions", "Theranow", "Khaitan", "Humain Learning", "BIBA", "Renuka Home", "Kisanwala", "Bharathagri", "Propertybox", "Rahee", "Chiraharit", "TalentPool AI", "Stack Browser", "agentic AI", "PowerBI", "Ravi Sankar", "Rajdeep Shah", "Urban Blocks"];
