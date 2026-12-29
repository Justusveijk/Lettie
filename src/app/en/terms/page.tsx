import { Footer, Header } from "@/components/chrome";
import { config } from "@/lib/config";
import { eur } from "@/lib/i18n";
import { site } from "@/lib/site";

export const metadata = { title: "Terms – Ask Lettie" };

/** The English version of /voorwaarden. Change both together. */
export default function Terms() {
  const price = (cents: number) => eur(cents, "en");
  return (
    <div lang="en">
      <Header lang="en" plain />
      <main className="page">
        <div className="wrap prose">
          <h1>Terms and conditions</h1>
          <p>Version December 2026. This is a translation of our Dutch terms. If the two differ, the Dutch version counts.</p>

          <h2>1. Who we are</h2>
          <p>
            Lettie (“Vraag Lettie” or “Ask Lettie”) is a service of {site.company}, {site.address}, the Netherlands. Dutch Chamber of
            Commerce (KvK) {site.kvk}, VAT {site.btw}.
          </p>

          <h2>2. What Lettie does</h2>
          <p>
            In the web app{config.whatsappReady ? " and on WhatsApp" : ""}, Lettie explains in plain words what letters and messages
            say, points out warning signs of scams, and sends reminders if you ask for them. Lettie uses artificial intelligence.
            Answers can contain mistakes.
          </p>

          <h2>3. No advice</h2>
          <p>
            Lettie explains. She does not give legal, financial, tax or medical advice. Always check important decisions with the
            sender of the letter or with an expert. Lettie never says that a message is safe. Even if Lettie finds no warning signs, a
            message can still be a scam.
          </p>

          <h2>4. Trying for free, and the plan</h2>
          <ul>
            <li>
              The first {config.freeChecks} questions are free. That is once, not every month. People in one family share those free
              questions. You can try each paid feature (reminders, shop check, letter writing, regular bills, receipts) once for free.
              Help after you have been scammed is always free.
            </li>
            <li>
              Instead of a plan you can also buy {config.packQuestions} single questions for {price(config.packEurCents)} (including
              VAT), with one payment. They are for questions, not for the extras of the plan, and your family can use them too. They do
              not expire. If you ask within 14 days of buying, we pay back the questions you have not used. We do not pay back a
              question you did use, because that service has been delivered.
            </li>
            <li>
              The family plan costs {price(config.priceEurCents)} a month or {price(config.priceYearEurCents)} a year (including VAT),
              for a family of up to {config.familySeats} people. Each extra person costs {price(config.extraSeatEurCents)} a month, or{" "}
              {price(config.extraSeatYearEurCents)} when you pay by the year. A family has at most {config.maxSeats} people. Someone who
              only pays and asks nothing does not count.
            </li>
            <li>
              On the website, the first payment goes through iDEAL. After that we collect the amount every month or every year by direct
              debit, automatically.
            </li>
            <li>
              If you buy in the phone app, you pay through Apple or Google. You see the price before you pay. A subscription renews
              automatically every month or every year, until you cancel it. You then cancel, or ask for your money back, at Apple or
              Google.
            </li>
            <li>
              If a payment does not go through, the person who pays gets an email. The plan keeps working for {config.graceDays} days,
              so you can pay again.
            </li>
            <li>
              You can cancel at any moment: in the app under All, then Plan, {config.whatsappReady && "by sending OPZEGGEN on WhatsApp, "}
              or by email. After that nothing more is charged, and Lettie keeps working until the end of the period you have paid for.
              If you pay by the year, you can also cancel part-way through after the first year, with one month’s notice. We pay back
              the amount for the months after that; email us for this.
            </li>
            <li>
              You have 14 days to change your mind. By using the service right away, you agree that we start immediately. Do you want to
              withdraw within 14 days? Choose <a href="/app/abonnement/herroepen">Withdraw from the contract</a> in the app, or email
              us. You get a confirmation by email, and your money back within 14 days.
            </li>
          </ul>

          <h2>5. Fair use</h2>
          <p>
            Lettie is for personal use within a family. We may limit use in case of abuse, such as automated messages or business use on
            a large scale. If a family asks many more than 100 questions a month, we may get in touch. We do not cut you off
            automatically, and help after a scam always stays available.
          </p>

          <h2>6. Liability</h2>
          <p>
            We do our best to explain things correctly, but we are not liable for damage caused by a wrong or incomplete answer, a
            missed reminder, or a scam that Lettie did not recognise, except in case of intent or gross negligence. In any case our
            liability is limited to the amount you paid in the last 12 months.
          </p>

          <h2>7. Privacy</h2>
          <p>
            How we handle your data is in our <a href="/en/privacy">privacy statement</a>.
          </p>

          <h2>8. Changes and complaints</h2>
          <p>
            We announce changes to these terms or the price at least 30 days ahead. You can email complaints to{" "}
            <a href={`mailto:${site.email}`}>{site.email}</a>. Dutch law applies to these terms.
          </p>
        </div>
      </main>
      <Footer lang="en" />
    </div>
  );
}
