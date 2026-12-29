import { Footer, Header } from "@/components/chrome";
import { config } from "@/lib/config";
import { site } from "@/lib/site";
import { REPORT_DAYS, WAITLIST_DAYS } from "@/lib/store/types";

export const metadata = { title: "Privacy statement – Ask Lettie" };

/** The English version of /privacy. Change both together. */
export default function PrivacyEnglish() {
  return (
    <div lang="en">
      <Header lang="en" plain />
      <main className="page">
        <div className="wrap prose">
          <h1>Privacy statement</h1>
          <p>Version December 2026. This is a translation of our Dutch statement. If the two differ, the Dutch version counts.</p>

          <p>
            Lettie is a service of {site.company}, {site.address}, the Netherlands, Dutch Chamber of Commerce (KvK) {site.kvk}. We are
            the controller of your data. Questions? Email <a href={`mailto:${site.email}`}>{site.email}</a>.
          </p>

          <h2>In short</h2>
          <ul>
            <li>We read your message only to answer you, and only after you have agreed.</li>
            <li>
              We do not keep photos, PDFs or voice messages. Anthropic’s AI reads photos and PDFs, and normally deletes them within 30
              days.
            </li>
            <li>We keep a short summary of each question (without your Dutch citizen number, BSN), any reminders, and your phone number.</li>
            <li>
              If you send a receipt or warranty to keep, we only keep the shop, the product, the date, the amount and the warranty date,
              not the photo. If you delete everything, this is gone too.
            </li>
            <li>
              If you turn on family sharing, the others in your family plan get a short notice when you sent a message with scam signs.
              We do not share what it said. You can turn this off at any time.
            </li>
            <li>
              In the Lettie app we also keep Lettie’s answer and your follow-up questions (without BSN), so you can read them again. We
              do not keep your photo there either. If you do not want this, turn off ‘Keep answers’: we then delete the answer after a
              day.
            </li>
            <li>Lettie is a computer helper that uses AI (artificial intelligence), not a person. Your data is not used to train AI.</li>
            <li>Choose ‘Delete everything’ in the app, or send WIS ALLES on WhatsApp, and we delete everything right away.</li>
          </ul>

          <h2>Which data, and why</h2>
          <ul>
            <li>
              <strong>Phone number and WhatsApp name</strong>: to be able to answer you. Legal basis: performing the contract.
            </li>
            <li>
              <strong>What is in your message</strong> (photo, text, speech): only to make the answer. This can include sensitive
              information, such as health data or a BSN. That is why we ask for your explicit consent first. We do not store a BSN and
              do not repeat it in answers.
            </li>
            <li>
              <strong>Summary, date and reminder</strong>: so Lettie can remind you in time.
            </li>
            <li>
              <strong>In the Lettie app: the answer and your follow-up questions</strong> (BSN and account number hidden): so you can
              read them later and ask more. Also your email address (to sign in and for reminders) and your first name. Legal basis:
              performing the contract, and your consent.
            </li>
            <li>
              <strong>Your language, country and time zone</strong>: so Lettie speaks your language, points you to the right help, and
              sends reminders at the right hour. We suggest the country based on your internet connection; you can change it. Legal
              basis: performing the contract.
            </li>
            <li>
              <strong>Counts to improve Lettie</strong>: we count how often each kind of question is asked (letter, scam, web shop,
              ordinary question) and which parts of the app are used. These are only numbers, without names, phone numbers or content.
              We do not read your messages for this and do not use them to train AI. Legal basis: legitimate interest.
            </li>
            <li>
              <strong>Counter of free questions, and the plan</strong>: to provide the service and take payment for it.
            </li>
            <li>
              <strong>Your report that an answer is wrong</strong>: what you type, the kind of question and your email address, to
              improve Lettie and to be able to reply. Your letter and the answer are not included. Legal basis: legitimate interest.
            </li>
            <li>
              <strong>The waiting list</strong>: your email address, the language and, if you fill it in, your first name. Only to
              confirm your sign-up by email and to email you once when Lettie is here. Legal basis: your consent. Do you want to be
              taken off the list sooner? Email us and we delete your data.
            </li>
            <li>
              <strong>Payment details</strong>: these are processed by Mollie (or by Apple or Google if you pay in the phone app, and by
              Stripe for payments from the US). They are responsible for this themselves. We only see whether you have paid.
            </li>
          </ul>

          <h2>How long</h2>
          <ul>
            <li>
              Photos, PDFs and speech: not kept by us. Photos and PDFs at Anthropic, which reads them: normally 30 days at most, longer
              only in case of abuse or if the law requires it.
            </li>
            <li>Technical message data (such as message numbers): {config.retentionDays} days at most.</li>
            <li>
              Summaries, answers in the app, reminders, your number, email address, language, country and time zone: as long as you use
              Lettie, or until you delete everything.
            </li>
            <li>Sign-in codes: 15 minutes. Sign-in links from family: 3 days. Being signed in on a phone: 180 days at most.</li>
            <li>Did you start but not (yet) say yes? Then we delete your number and message after 7 days.</li>
            <li>
              Against abuse we keep counters, for example how many free questions belong to a number or email address, and how many
              questions come in per day. Those counters contain no number, email address or IP address, only an unreadable code (hash)
              made from it. The counter of free questions stays for 2 years after you delete everything, so that deleting and starting
              again does not give new free questions. Other counters disappear after an hour or a day.
            </li>
            <li>Reports about an answer: {REPORT_DAYS} days at most, including the email we get about it.</li>
            <li>The waiting list: until we have emailed you that Lettie is here, and never longer than {WAITLIST_DAYS} days.</li>
            <li>Invoices: 7 years, because the law requires it.</li>
          </ul>

          <h2>Who helps us (processors)</h2>
          <ul>
            <li>Meta (WhatsApp Business Platform): sending and receiving messages.</li>
            <li>
              Anthropic (Claude): reading and explaining your message. Anthropic does not train on this data and normally deletes it
              within 30 days.
            </li>
            <li>Supabase (database, servers in Frankfurt) and Vercel (website and server, Frankfurt region).</li>
            <li>A speech-to-text service, if you send voice messages or speak a question.</li>
            <li>
              An email service, for the waiting list, sign-in codes, reminders, the monthly overview, messages about your family,
              confirmations of payments and withdrawals, your report about an answer, and to send whoever pays the link for the family
              and tell them when someone has started (only the last two digits of the number).
            </li>
          </ul>
          <p>
            Meta and Anthropic may process data in the United States. This happens under the EU-US Data Privacy Framework or the standard
            contractual clauses of the European Commission. We have a data processing agreement with all processors.
          </p>

          <h2>Family</h2>
          <p>
            If someone else pays for your plan, that person only sees the payment. Nobody else sees your letters, questions and answers.
          </p>
          <p>
            In the Lettie app you choose whether your family may look along. If you turn that on, your family sees your reminders and
            your warnings about scams or fake shops, and gets an email about a reminder or a message that looks like a scam (not what it
            said). Even then your family does not see your letters and answers. You can always turn this off again.
          </p>
          <p>
            If a family member invited you without an email address, that family member can make a new sign-in link for you (for example
            when you have a new phone). That link opens your account. If you do not want this, turn it off under Settings in the app.
          </p>

          <h2>Your rights</h2>
          <p>
            You may see your data, have it corrected or deleted, object, and take your data with you. Choose ‘Delete everything’ in the
            app, or email us. You can also complain to the Dutch data protection authority (Autoriteit Persoonsgegevens), or to the one
            in your own country.
          </p>
        </div>
      </main>
      <Footer lang="en" />
    </div>
  );
}
