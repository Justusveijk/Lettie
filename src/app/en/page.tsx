import { Footer, Header } from "@/components/chrome";
import { config } from "@/lib/config";
import { paymentsReady } from "@/lib/deps";
import { site } from "@/lib/site";

export const metadata = {
  title: "Ask Lettie – understand your mail, spot scams",
  description: "Lettie explains official letters in plain English and flags scam signs. Built in Europe, protected by GDPR.",
};

export default function English() {
  return (
    <div lang="en">
      <Header lang="en" />
      <main>
        <section className="hero">
          <div className="wrap">
            <div>
              <h1>
                Not sure about a letter or message? Let Lettie <mark>take a look.</mark>
              </h1>
              <p className="lede">
                Lettie explains official letters in plain English: what it is, what to do, and by when. Send a strange text or
                email and she points out the scam signs.
              </p>
              <p className="small">
                In the US, Lettie starts on the web and by text message in early 2027. In the Netherlands she starts
                as a web app first.
              </p>
            </div>
            <div className="trust">
              <h3>Built in Europe, protected by GDPR</h3>
              <p>
                Your letters are read only to answer you. Photos are not stored and nothing is used to train AI. Erase
                everything at any time.
              </p>
            </div>
          </div>
        </section>

        <section className="band" id="price">
          <div className="wrap split">
            <div id="how">
              <h2>A family plan for your parents</h2>
              <p>
                Pay once a month and {config.familySeats} family members can ask Lettie about any letter, bill or suspicious message.
                Your parent&rsquo;s letters stay private: you only see the billing.
              </p>
            </div>
            <form className="price" method="post" action="/api/checkout">
              <div className="amount">{site.priceUs}</div>
              <div>a month, cancel any time</div>
              <ul>
                <li>Unlimited letters and scam checks</li>
                <li>Deadline reminders</li>
                <li>{config.familySeats} family members</li>
              </ul>
              {paymentsReady("USD") ? (
                <>
              <input type="hidden" name="currency" value="USD" />
              <label htmlFor="email">Your email</label>
              <input id="email" name="email" type="email" autoComplete="email" required />
              <label className="check">
                <input type="checkbox" name="agree" value="1" required />
                <span>I agree to the terms and have read the privacy notice.</span>
              </label>
              <button className="btn" type="submit">
                Start the family plan
              </button>
              <p className="small">First {config.freeChecks} questions are free once you join.</p>
                </>
              ) : (
                <p>
                  Not open in the US yet. Want to know when it is? Mail <a href={`mailto:${site.email}`}>{site.email}</a>.
                </p>
              )}
            </form>
          </div>
        </section>
      </main>
      <Footer lang="en" />
    </div>
  );
}
