// Everything the assistant knows about Stack AI Solutions, taken from:
//  - all 29 pages of https://www.stackaisolutions.com (sitemap read on 2 Dec 2026), and
//  - the public LinkedIn company page https://www.linkedin.com/company/stack-ai-solutions/ (read on 2 Dec 2026).
// Update this file when either changes.
//
// COMPANY_OVERVIEW goes into every prompt. The detailed sections are served on demand by the
// get_company_info tool, which keeps each request small enough for free-tier rate limits.

export const COMPANY_OVERVIEW = `About Stack AI Solutions (the company behind you):
- An AI engineering company founded in 2018 in Hyderabad, India, serving clients around the world. Tagline: "The full stack of AI, shipped into production." (LinkedIn tagline: "Transforming Tomorrow!")
- One engineering team that designs, builds and runs generative AI, agentic AI, computer vision and voice AI products, plus the web/mobile apps and data/analytics around them. "Not a demo shop, and not a body shop": they scope the work, build it and stay with it in production.
- Leadership: Ravi Sankar - CEO (Chief Executive Officer); Rajdeep Shah - CTO (Chief Technology Officer). (Confirmed by the Stack AI team. Don't call them founders or share other details about them unless stated here; for contact, use support@stackaisolutions.com or the 30-minute call.)
- 14 clients, work in production in 8 industries, 2 products of their own (Stack Browser, TalentPool AI). LinkedIn: privately held, 11-50 employees (about 30 on LinkedIn), 3,421 followers.
- Recent solutions shown on LinkedIn: a GenAI product-photo tool (from ONE existing product image plus a described setting, it generates on-brand visuals for apparel, electronics, home goods and packaged goods, with no new photo shoot per variation) and retail analytics that turn store camera footage into insights on customer movement and traffic.
- Contact: support@stackaisolutions.com, +91 6300252761. Office: 4th Floor, Urban Blocks Business Center, Hyderabad. Book a free 30-minute call at stackaisolutions.com/appointment. LinkedIn: linkedin.com/company/stack-ai-solutions.`;

export const COMPANY_SECTIONS: Record<string, string> = {
  overview: `${COMPANY_OVERVIEW}
- The name: "Stack" means the full stack of AI - one team covers generative AI, agentic systems, computer vision and voice AI, so a project is not handed between vendors.
- Three things they never compromise on: (1) evaluation as a first-class practice - every AI system ships with an evaluation harness on day one (golden sets, regression tests, drift monitors); (2) compliance is a constraint, not an afterthought - HIPAA, SOC 2, GDPR, ISO 27001 planned at design time with evidence built as they go; (3) production from week one - observability, error handling, cost controls and deploy pipelines from the first sprint.
- Website sections: Products, Services, Our Work (case studies), How it works (process), Clients, Industries, Research, About, Careers, Privacy, Terms. There is no separate /contact page; use the home-page form, email, phone or the booking page.
- The website has "Buddy", an AI chatbot (one of their own chatbots), and a live "Planner agent" demo where you describe a workflow and an agent shows its plan, tools and outcome (a demo of how they scope agentic builds, not a substitute for a discovery call).`,

  contact: `Contact and booking:
- Email: support@stackaisolutions.com (projects, general questions, TalentPool AI). Privacy requests: privacy@stackaisolutions.com.
- Phone: +91 6300252761.
- Office: 4th Floor, Urban Blocks Business Center, Hyderabad, India (Google Maps link on the website). For visits, suggest emailing or calling ahead to set a time.
- LinkedIn: https://www.linkedin.com/company/stack-ai-solutions/ (follow for updates and the "Technology Decoded" posts).
- Book a call: "Book a 30-minute call" at https://www.stackaisolutions.com/appointment (scheduling via Calendly).
- Contact form on the home page ("Let's talk"): name, work email, company, "Where are you in your AI journey?", and what you're working on. They route it to the right person, usually within one business day.
- Every project starts with a real conversation; whether you have a brief or just an idea, they help scope a path from concept to production with compliance built in.`,

  services: `Services - "Six capabilities, one delivery team." (No prices or fixed timelines are published; each project is scoped on a call.)
AI on top:
1) Agentic AI - autonomous, tool-using agents that reason, plan and execute multi-step business workflows, with guardrails, memory and human-in-the-loop checkpoints. Includes: tool-using agents with policies (call your APIs, search knowledge, act inside permission boundaries you define); long-horizon planning and memory; guardrails, approval checkpoints, content filters and fallbacks; evaluation and audit trails (every decision logged and scored). Typical stack: OpenAI, Anthropic, LangGraph/orchestration, RAG, vector stores, eval harnesses. How an agent differs from a chatbot: it takes a goal, breaks it into steps and calls tools. First project: pick one high-value workflow, build it on your data with an eval harness, then expand. Related work: BIBA.
2) Voice Agents & Chatbots - real-time voice agents and RAG-grounded chatbots with persona, tone, evaluation and guardrails for customer-facing production. Includes: low-latency real-time voice that feels like a real conversation; RAG-grounded chat with citations; persona, tone and guardrails (you control refusal behaviour); smart escalation to a person with full context. Typical stack: realtime voice APIs, RAG, vector stores, eval harnesses, telephony / web embed. Hallucinations are controlled with retrieval, citations and guardrails. Example: a knowledge-grounded support assistant that handles routine questions 24/7 and escalates with context.
3) Computer Vision - production vision pipelines (medical imaging, quality QA, retail analytics) trained on your data, deployed at edge or cloud, monitored for drift. Includes: custom model training on your imagery (they can design a labelling strategy and estimate data needs); real-time edge or cloud inference; drift and regression monitoring shipped with every pipeline; compliance-aware pipelines for regulated domains. Typical stack: PyTorch/TensorFlow, ONNX/TensorRT, edge inference, AWS/GCP/Azure, MLOps monitoring. Example: a medical imaging & diagnostics system supporting radiologists with AI-assisted detection and classification.
The product around it:
4) Web & Mobile Applications - modern web on React and Next.js, cross-platform iOS and Android apps, APIs and backends, with AI built in as a native feature. They can take over and extend an existing codebase. Typical stack: React, Next.js, React Native, Node.js, PostgreSQL, AWS/GCP/Azure. Related work: Theranow.
Data underneath:
5) Data Warehousing & Pipelines - multi-source ingest, change-data-capture for near-real-time freshness, transformation and lineage, warehouse design and governance, AI-ready data. Works with Microsoft Fabric, Snowflake, BigQuery and others (recommendation depends on your stack, scale and budget). Typical stack: Microsoft Fabric, dbt, Airflow, Snowflake/BigQuery, CDC tooling. Messy data is the normal starting point. Related work: Khaitan Education.
6) PowerBI, Fabric & Analytics - Microsoft PowerBI and Fabric implementations (semantic model to governed reports), custom analytics engines, executive dashboards that refresh automatically, and AI-written plain-language summaries of what changed. Typical stack: PowerBI, Microsoft Fabric, Tableau, SQL, DAX. Related work: Khaitan Education.`,

  entry_points: `Ways to start ("Pick the path that fits you"):
1) You have an AI idea -> working prototype in weeks: discovery workshop on data, metric and constraints; architecture decision doc (model, infra, eval strategy); working prototype on real data measured against your metric; roadmap to production with defensible timelines.
2) Your model works but won't scale -> harden it for real traffic and predictable cost: performance and cost audit; observability and eval harness; inference optimisation (caching, batching, routing); operational runbook and on-call patterns.
3) You're adding AI to an existing product -> fit it to your stack without breaking the UX: stack and UX audit; feature prototypes on your real data; phased rollout with feature flags, A/B tests and success metrics; cost and latency budgets.
4) Your AI build is stuck -> find the real blocker and ship it: honest diagnostic (model, system or process); a 30-day plan of the smallest moves that close the gap; eval, retrieval, deployment or compliance work as needed; hand-off plan so your team owns it.
Common gaps they find (figures are REPRESENTATIVE outcomes from past engagements and vary by data, scope and starting point): manual data entry from PDFs/invoices/forms -> ~70% less manual entry (document-automation pipelines); the same support questions every day -> ~60% of tickets deflected (knowledge-grounded support assistants); reports stitched together by hand -> hours to minutes (PowerBI/Fabric, e.g. Khaitan Education); routine first drafts (job descriptions, proposals, follow-ups) -> ~80% off first-draft time (content-drafting assistants). There is also a "Get a second opinion" option: describe your team and they'll look at your gaps.`,

  process: `How they work - five phases, refined across dozens of production AI engagements:
01 Discovery & audit: stakeholder interviews, architecture audit, data and source-system map, compliance gap analysis, scoped problem definition.
02 Architecture & planning: system design doc, tech-stack rationale, evaluation plan, milestones, estimates and success metrics.
03 Development & testing: agile sprints with CI from day one, working software every Friday, weekly demos with real data, automated test and eval coverage, code review trail, iteration on user feedback.
04 Deployment & compliance: shipped behind feature flags; infrastructure-as-code environments; observability and alerting baseline; compliance evidence pack (HIPAA / SOC 2 / GDPR audit prep when needed); production readiness review and sign-off.
05 Ongoing support & scale: SLO/SLA monitoring, quarterly health reviews, on-call incident response, continuous retraining and evaluation.
Security & compliance: HIPAA (PHI with encryption, role-based access and audit trails, as in their HIPAA-certified telehealth build), SOC 2 (security practices and evidence packs for audit readiness), GDPR (privacy by design: consent, retention, erasure), ISO 27001 (controls aligned when the engagement demands it). These describe how they build and prepare evidence; the website does not claim the company itself holds SOC 2 or ISO 27001 certification.`,

  products: `Their own products ("Products we build and run ourselves"):
1) Stack Browser (status: private preview) - browser agents that do a team's web work: portals, forms and data with no API. It navigates, types and clicks like a person, with review checkpoints and a full audit trail; no brittle scripts or per-site integrations, so it keeps working when websites change. Features: portal logins and sessions; form filling at scale (applications, filings, order entries); data extraction from any site (invoices, listings, statuses); multi-step workflows across pages and tabs; human-in-the-loop approval before committing; every step recorded and replayable with scoped permissions. How it works: describe the task in plain language -> the agent works the browser -> review the run (outcomes, screenshots, step-by-step trail). Example run: downloading 14 March invoices from a vendor portal. There is a Login link and you can book a 30-minute call.
2) TalentPool AI - for staffing and consulting firms in the US and India. Turns resumes in recruiters' Gmail and Outlook inboxes into one de-duplicated talent pool, ranks candidates for each new requirement, and screens them with an AI voice interview. Features: read-only Gmail/Outlook connection (resumes parsed and de-duplicated across the team); search by skills, experience, location, work authorisation or notice period, and who sourced each candidate; paste a job description to get a ranked, explained shortlist (must-have coverage, strengths, gaps, evidence); consented AI voice screening with transcript and scorecard. Privacy: read-only, never sends, modifies or deletes email; stores only resume-like attachments and job-requirement emails; tokens encrypted per workspace; Google data is never sold, used for ads or used to train AI models; interview audio deleted after 90 days and transcripts after one year by default; US workspaces stored in the US, India workspaces in Singapore. "Request a demo" via support@stackaisolutions.com or book a 30-minute call. Pricing is not published (paid plans billed per order form/checkout).`,

  clients: `Clients (14 on the clients wall): Theranow, BIBA, Chiraharit, Khaitan Education, Andhra Prabha, Intalent, Acrodocz, The Grovel, Property Box, Humain Learning, Renuka Home, Rahee AI, Quellr, Kisanwala. From early-stage startups to scaling enterprises.
Industries (8, with named clients in every one):
- Healthcare (telehealth, clinical AI, document automation; PHI under HIPAA, legacy EHR/FHIR integration, clinical document workflows) - Theranow.
- Education (question-paper generation, unified academic data with PowerBI, adaptive AI tutoring across thousands of learners) - Khaitan Education; Humain Learning (AI tutoring at scale).
- Finance (document AI for statements, KYC and onboarding; explainable risk and fraud detection; regulatory reporting with audit-ready lineage) - Khaitan (financial workflow automation).
- AgriTech (farmer marketplace and ops platforms, crop intelligence from satellite/sensor/field data, supply-chain visibility) - Kisanwala (FarmX and Mart platform); Bharathagri (agri-data platform).
- PropTech (listing data normalisation, AI search and matching for buyers/renters/brokers, neighbourhood-level pricing and market intelligence) - Propertybox (AI listings & search platform).
- Travel (itinerary intelligence and recommendations, dynamic pricing, booking and inventory across channels) - Rahee (AI travel platform).
- Manufacturing (vision defect detection at line speed, predictive maintenance, unified plant-floor data) - Chiraharit (manufacturing AI platform).
- Retail & Ecommerce (competitor pricing/assortment tracking, demand forecasting across SKUs and channels, merchandising from customer signals) - BIBA (AI competitor-intelligence product); Renuka Home (commerce systems for home furnishings).`,

  case_studies: `Case studies ("Stories of impact"):
1) Theranow - HIPAA-compliant telehealth platform (Healthcare). Challenge: run real clinical consultations online with encrypted video, protected data and clean EHR integration. Approach: compliance-first architecture (HIPAA from the first line of code), encrypted video consultations and patient portals, EHR integration. Outcomes: HIPAA compliant by design; encrypted consultations and patient data; about 600 clinical sessions per week in production (some pages say "real clinical sessions every month"). Stack: React/Next.js, encrypted video, EHR integration, HIPAA controls.
2) BIBA - GenAI competitor-analysis product (Retail). Challenge: merchandising needed a live read on competitor pricing, assortment and positioning across channels, impossible to track by hand. Approach: map the signals, build ingestion and a GenAI synthesis layer, deliver decisions not dashboards. Outcomes: multi-source competitor data unified into one view; GenAI synthesis of pricing and positioning; faster merchandising decisions than manual tracking. Stack: GenAI/LLMs, multi-source ingestion, RAG.
3) Khaitan Education - academic operations stack (Education). Challenge: academic data in disconnected systems, slow reporting, manual question-paper preparation. Approach: unified academic data warehouse, automated question-paper generation, PowerBI dashboards. Outcomes: one source of truth; automated question papers; academic reporting from hours to minutes. Stack: Microsoft PowerBI, data warehouse, automated generation.
4) Kisanwala - farmer platform and agri-data systems (AgriTech). Challenge: farmers, markets and crop data in silos. Approach: marketplace and operations platform linking farmers and markets, AI crop intelligence, connected supply-chain data. Outcomes: a marketplace connecting farmers and markets; crop intelligence in the platform; unified supply-chain data. Stack: React/Next.js, AI/ML, supply-chain data.`,

  research: `Research & development - a portion of engineering capacity goes to internal R&D so they're "already most of the way there" when clients need something new.
Current focus: multimodal agents (see a document, read it, decide and act); edge and on-device inference (sub-50ms inference on constrained hardware via quantisation and distillation); continual learning (improve from production feedback, with eval harnesses).
Spatial computing / wearable AI: active R&D on Meta Glasses and Apple Vision Pro - spatial, always-on AI experiences; immersive multimodal workflows; ambient health sensing (vitals, sleep, recovery); low-latency private on-device voice interfaces; models for milliwatt power budgets. This is R&D, not a shipped product.
Why it matters for clients: faster prototyping, pre-vetted architectures, production-ready patterns (eval harnesses, deployment scaffolds, observability reused everywhere).`,

  careers: `Careers - "Build production AI that actually ships."
Culture: engineers own work end-to-end ("no body-shop ladder"); real AI in production serving thousands of users a day in regulated industries; AI-assisted engineering (Claude, Cursor and modern tooling, to move about 3x faster); small team covering 8 industries; Hyderabad-first and async-friendly, hybrid, office at Urban Blocks Business Center. Principles: ship the smaller working version first; write the doc before the feature; eval is a first-class practice; when in doubt, talk to the customer.
Open roles (all full-time, Hyderabad, hybrid, competitive pay):
1) AI Engineer - lead agentic AI, RAG and generative systems: architecture end-to-end, model and orchestration choice (including when not to use an LLM), eval harnesses and observability, client workshops, mentoring. Looking for people who have shipped LLM systems to real users.
2) Full-Stack Engineer - React/Next.js frontend, Node and Python backend; APIs and data models for real traffic; integrate LLM/ML features with eval and feature flags; HIPAA/SOC 2/GDPR-ready patterns.
3) Mobile Engineer (iOS/Android) - React Native, Flutter or native; on-device AI within battery/network/latency budgets; accessibility; store releases and crash monitoring.
4) Data Engineer (Warehousing, PowerBI, Fabric) - multi-source pipelines with CDC and lineage; warehouses for AI workloads; PowerBI/Fabric dashboards; data-quality monitoring. Postgres/Snowflake/BigQuery/Fabric, DAX, Power Query.
5) DevOps / Platform Engineer - CI/CD, Terraform/Pulumi, containers, observability and on-call, compliance posture (HIPAA, SOC 2, ISO 27001), cloud cost optimisation on AWS/GCP/Azure.
Don't see a fit? Send your resume anyway - they hire on shape, not title. Applications are made on the careers page (name, email, role, message, optional LinkedIn, resume).`,

  linkedin: `LinkedIn company page (https://www.linkedin.com/company/stack-ai-solutions/, public view read on 2 Dec 2026):
Profile:
- Name: Stack AI Solutions. Tagline: "Transforming Tomorrow!" Industry: Software Development. Type: privately held.
- Company size: 11-50 employees; about 30 employees list it on LinkedIn. Followers: 3,421.
- Headquarters: Hyderabad, Telangana.
- Official founding year and office: use the website's details (founded 2018; 4th Floor, Urban Blocks Business Center, Hyderabad). The LinkedIn profile shows older/different values for these, so don't quote LinkedIn's founding year or address.
- Website: stackaisolutions.com.
- About (paraphrased): expertise in Generative AI, Computer Vision, and mobile and web app development; combining advanced AI with robust software development to deliver transformative products and services that move businesses forward - "not just keeping pace with technology, helping to define it."
Recent posts (newest first; ages as shown on 2 Dec 2026):
- ~1 month ago: retail analytics with computer vision - turning everyday store camera footage into insights on customer movement and store traffic ("Don't just watch. Understand.").
- ~2 months ago: "Technology Decoded" explainer on how AI finds answers in thousands of pages (document AI / RAG: split documents into sections, search by meaning, retrieve the relevant parts, then generate the answer).
- ~2 months ago: "You have the business. We make it easier" - AI solutions built around the way a business already works.
- ~2 months ago: "Keep your workflow, lose the busywork" - understand existing processes, find where time is lost, automate around how the team already operates.
- ~2 months ago: "Technology Decoded" explainer on how Google Maps predicts traffic with machine learning.
- ~2 months ago: Ganesh Chaturthi wishes from the team.
- ~2 months ago: "Your next breakthrough could start with one conversation" - invitation to bring a challenge.
- ~2 months ago: why automation is only as good as the process behind it - connect systems, move information between stages, remove manual hand-offs, apply AI where it adds value, keep humans in the loop, and scale as needs change.
- ~3 months ago: a Generative AI product-photo solution they built - from one product image plus a described setting, generate professional, on-brand product visuals for apparel, electronics, home goods and packaged goods, without a new photo shoot for every variation.
- ~3 months ago: explainer on why UPI payments show "pending" and auto-reverse (NPCI as referee; correctness over speed) - the same engineering rule of deciding what happens when things go wrong.
Only the public part of LinkedIn was read; older posts, comments and employee details need a LinkedIn login.`,

  privacy_terms: `Privacy & terms (effective 23 October 2026):
- Website data collected: contact-form details, careers applications, messages typed into the AI features, bookings via Calendly, optional Microsoft Clarity analytics only if accepted in the cookie banner, IP address for rate-limiting/spam, hosting logs, and local storage for cookie choice and theme.
- Providers: Google Workspace, Vercel (AI Gateway), OpenAI, Calendly, Microsoft Clarity (if accepted), hosting provider.
- Personal data is not sold or used for advertising. Access/deletion requests: privacy@stackaisolutions.com. References India's DPDP Act, EU/UK GDPR and CCPA. Not intended for under-18s.
- AI features on the site (Buddy, the live agent demo, the AI Gaps Finder) can be wrong or incomplete and are not professional advice or a proposal; don't enter sensitive personal data.
- Client projects are governed by the agreement signed for each one. Site content and code belong to Stack AI. TalentPool AI fees are exclusive of taxes.`,
};

export const COMPANY_TOPICS = Object.keys(COMPANY_SECTIONS);
