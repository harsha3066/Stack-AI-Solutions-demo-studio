// Sample inbox for the Email Summarizer demo. All people, companies and numbers are fictional.

import type { Email } from "./emailAi";

export const SAMPLE_EMAILS: (Email & { preview: string; time: string; unread?: boolean })[] = [
  {
    id: "e1",
    from: "Anita Desai <anita.desai@sunbeam-retail.example>",
    to: "support@yourcompany.example",
    subject: "Order #SR-88213 still not delivered – very disappointed",
    time: "9:12 AM",
    date: "Today, 9:12 AM",
    unread: true,
    preview: "I placed this order 12 days ago and it still hasn't arrived…",
    body: `Hello,

I placed order #SR-88213 (2 office chairs, ₹18,400) twelve days ago and paid in full. The website promised delivery in 5 days. Since then the tracking page has said "in transit" and nobody answers the helpline – I have called four times and waited 20+ minutes each time.

We are opening our new office on Monday and need the chairs before then. If they cannot be delivered by this Saturday, please cancel the order and refund the full amount to my card. Otherwise I will raise a chargeback with my bank and post a review about this experience.

Please reply today with a clear answer.

Anita Desai
Operations Manager, Sunbeam Retail`,
  },
  {
    id: "e2",
    from: "Accounts – Apex Office Supplies <accounts@apex-supplies.example>",
    to: "finance@yourcompany.example",
    subject: "Payment reminder: Invoice INV-2041 overdue",
    time: "8:40 AM",
    date: "Today, 8:40 AM",
    unread: true,
    preview: "Our invoice INV-2041 for ₹1,12,100 was due on 25 November…",
    body: `Dear Finance Team,

This is a friendly reminder that invoice INV-2041 for ₹1,12,100 (including 18% GST), raised on 10 November, was due on 25 November and is now overdue.

As per our agreement, a late fee of 1.5% per month applies on overdue amounts after 15 days. To avoid the late fee, please clear the payment by this Friday.

Bank: HDFC Bank, A/c 50200012345678, IFSC HDFC0001234 (sample details)

If payment has already been made, please share the UTR number so we can reconcile it. For any queries, contact Rakesh on +91 90000 00000.

Regards,
Accounts Team, Apex Office Supplies`,
  },
  {
    id: "e3",
    from: "Dr. Kiran Rao <kiran.rao@citycare-hospital.example>",
    to: "sales@yourcompany.example",
    subject: "WhatsApp appointment bot for our hospital – demo next week?",
    time: "Yesterday",
    date: "Yesterday, 6:05 PM",
    preview: "We are a 120-bed hospital and get 400+ appointment calls a day…",
    body: `Hi team,

I'm the Medical Director at CityCare Hospital, a 120-bed multispeciality hospital in Hyderabad. Our front desk gets 400+ calls a day for appointments, reports and insurance questions, and patients often wait on hold.

We'd like a WhatsApp assistant that can book and reschedule appointments, share lab reports securely, and answer insurance (cashless) questions in English, Telugu and Hindi. It must integrate with our HIS and keep patient data secure.

Could you show us a demo next week? Tuesday or Wednesday afternoon works for me and our IT head, Mr. Suresh. Please also share a rough timeline and what you'd need from our side.

Best regards,
Dr. Kiran Rao
Medical Director, CityCare Hospital`,
  },
  {
    id: "e4",
    from: "Priya Nair <priya.nair@yourcompany.example>",
    to: "launch-team@yourcompany.example",
    subject: "Re: Re: Re: Q1 product launch – decisions and next steps",
    time: "Yesterday",
    date: "Yesterday, 4:30 PM",
    preview: "Summarising where we landed after today's call…",
    body: `Hi all,

Summarising where we landed after today's call (thread below for reference).

Decisions:
1. Launch date moves from 15 Jan to 29 Jan so QA can finish the payments flow.
2. We launch in Hyderabad and Bengaluru first; Pune and Chennai in March.
3. Pricing stays at ₹499/month; the annual plan gets 2 months free.

Open items:
- Rahul: share the final QA report by 12 Jan.
- Meera: book the launch event venue by Friday (budget ₹3 lakh, approved).
- Arjun: update the website and app store screenshots by 20 Jan.
- Me: send the press note draft to the founders by 15 Jan.

Risk: the payment gateway's new API is still in sandbox. If it isn't live by 20 Jan, we launch with the old checkout.

Thanks,
Priya

---- Earlier messages ----
Rahul: QA needs at least two more weeks for payments; we found 6 critical bugs in refunds.
Meera: Venue options are Novotel (₹2.6 lakh) and HICC (₹3.4 lakh). Need a decision this week.
Arjun: Design for new screenshots is ready, waiting for final copy.`,
  },
  {
    id: "e5",
    from: "IT Security Desk <it-desk@secure-mailbox-verify.example>",
    to: "you@yourcompany.example",
    subject: "URGENT: Your mailbox will be suspended in 24 hours",
    time: "7:02 AM",
    date: "Today, 7:02 AM",
    unread: true,
    preview: "We detected unusual sign-in activity. Verify your password now…",
    body: `Dear User,

We detected unusual sign-in activity on your mailbox. To avoid permanent suspension within 24 hours, you must verify your account immediately.

Click here to verify: http://secure-mailbox-verify.example/login

You will be asked to confirm your email password and the OTP sent to your phone.

Failure to verify will result in loss of all emails.

IT Security Desk`,
  },
  {
    id: "e6",
    from: "HR Team <hr@yourcompany.example>",
    to: "all-staff@yourcompany.example",
    subject: "Updated leave policy from 1 January",
    time: "Mon",
    date: "Monday, 11:00 AM",
    preview: "Annual leave goes up to 20 days, and a new work-from-home policy…",
    body: `Hello everyone,

We're happy to share updates to our leave policy, effective 1 January:

• Annual leave increases from 18 to 20 days per year.
• Up to 10 unused days can be carried forward (earlier 8).
• New: 2 days of work-from-home per week for all teams, with manager approval.
• Sick leave stays at 10 days; a doctor's note is needed for more than 2 consecutive days.

Please read the full policy on the HR portal and acknowledge it by 31 December. Reach out to hr@yourcompany.example with any questions.

Thanks,
HR Team`,
  },
  {
    id: "e7",
    from: "Vikram Shah <vikram@brightpath-partners.example>",
    to: "you@yourcompany.example",
    subject: "Can we move Thursday's review to Friday?",
    time: "Mon",
    date: "Monday, 9:20 AM",
    preview: "Something urgent came up on Thursday. Could we do Friday 3 PM?",
    body: `Hi,

Something urgent came up on my side for Thursday. Could we move our quarterly partnership review to Friday at 3 PM instead? Same Google Meet link.

I'll also bring the updated referral numbers – we closed 4 new accounts through the partnership this quarter (₹14 lakh in annual contracts).

Let me know if Friday works, otherwise Monday morning is fine too.

Cheers,
Vikram`,
  },
  {
    id: "e8",
    from: "The AI Weekly <newsletter@aiweekly.example>",
    to: "you@yourcompany.example",
    subject: "This week in AI: smaller models, bigger results",
    time: "Sun",
    date: "Sunday, 8:00 AM",
    preview: "Top stories: on-device models, AI agents in finance, and more…",
    body: `This week in AI

1. Smaller models are catching up: several new open models now run on a laptop and match last year's large models on common benchmarks.
2. AI agents in finance: banks are piloting agents for KYC document checks and loan pre-approvals.
3. Voice AI everywhere: call centres report shorter wait times after adding AI receptionists.

Read more on our website. You are receiving this because you subscribed to The AI Weekly. Unsubscribe any time.`,
  },
];
