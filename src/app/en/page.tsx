import { Footer, Header } from "@/components/chrome";
import { config } from "@/lib/config";
import { eur } from "@/lib/i18n";
import { site } from "@/lib/site";

export const metadata = {
  title: "Ask Lettie – understand your mail, spot scams",
  description: "Send a photo of a letter or a strange message. Lettie tells you in plain English what it is and what to do.",
  openGraph: { title: "Ask Lettie", description: "Not sure about a letter, message or bill? Let Lettie take a look.", locale: "en_GB" },
};

export default function English() {
  const free = config.freeChecks;
  const price = (cents: number) => eur(cents, "en");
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
              <p className="lede">Take a photo. Lettie tells you in plain English what to do.</p>
              <div className="actions">
                <a className="btn" href="/app/inloggen">
                  Try it for free
                </a>
              </div>
              <p className="small">
                {free} questions free. Then {price(config.priceEurCents)} a month, for {config.familySeats} people.
              </p>
            </div>

            <div className="demo" aria-label="Example: a letter and Lettie’s answer">
              <div className="letter" aria-hidden="true">
                <div className="head">Council · Notice of assessment</div>
                <p>
                  Pursuant to the applicable regulations you are hereby assessed for the sum of €389.00.{" "}
                  <mark>The amount due must be credited to our account no later than 28 February.</mark>
                </p>
              </div>
              <div className="bubble">
                <span className="who">Lettie</span>
                This is the bill for your rubbish collection. <strong>Pay €389 before 28 February.</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="band" id="how">
          <div className="wrap">
            <h2>How it works</h2>
            <ol className="steps">
              <li>
                <span>Take a photo of the letter or message.</span>
              </li>
              <li>
                <span>Lettie reads it.</span>
              </li>
              <li>
                <span>You read what it is and what to do.</span>
              </li>
            </ol>
          </div>
        </section>

        <section className="section">
          <div className="wrap">
            <h2>What Lettie helps with</h2>
            <div className="uses">
              <div>
                <h3>Explaining letters</h3>
                <p>From the tax office, the council or your insurer. Dutch letters too, in plain English.</p>
              </div>
              <div>
                <h3>Spotting scams</h3>
                <p>A strange text, email or web shop? Lettie takes a look with you.</p>
              </div>
              <div>
                <h3>Reminding you in time</h3>
                <p>So you don’t forget a date or a bill.</p>
              </div>
            </div>
            <details className="more">
              <summary>What else can Lettie do?</summary>
              <ul>
                <li>Write a letter for you</li>
                <li>Look at your regular bills</li>
                <li>Keep receipts and warranties</li>
                <li>Send a short overview every month</li>
                <li>Help with your phone</li>
                <li>Let your family know, if you want that</li>
              </ul>
            </details>
          </div>
        </section>

        <section className="band" id="price">
          <div className="wrap split">
            <div className="price">
              <h2>For the whole family</h2>
              <div className="amount">{price(config.priceEurCents)}</div>
              <div>a month, or {price(config.priceYearEurCents)} a year</div>
              <ul>
                <li>Ask as much as you like</li>
                <li>
                  For {config.familySeats} people. Extra person: {price(config.extraSeatEurCents)} a month
                </li>
                <li>Paying monthly? Cancel any month</li>
              </ul>
              <a className="btn" href="/app/inloggen">
                First {free} questions free
              </a>
            </div>
            <div className="trust">
              <h2>Your mail stays yours</h2>
              <ul>
                <li>We don’t keep photos.</li>
                <li>What Lettie keeps is stored in Europe. The AI that reads your message may be in the United States.</li>
                <li>We don’t train AI with it.</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="section">
          <div className="wrap">
            <h2>Questions</h2>
            <details>
              <summary>Is Lettie a person?</summary>
              <p>
                No, Lettie is a computer program (AI). She can make mistakes. Not sure? Call the sender yourself, on the number from their
                official website.
              </p>
            </details>
            <details>
              <summary>Does Lettie know for certain that something is safe?</summary>
              <p>
                No. Lettie only says whether she sees signs of a scam. If in doubt, call the number on your bank card or statement
                yourself.
              </p>
            </details>
            <details>
              <summary>Does Lettie give legal advice?</summary>
              <p>No, Lettie explains. For big matters she points you to help.</p>
            </details>
            <details>
              <summary>I’ve already been scammed. What now?</summary>
              <p>Call your bank right away. Then tell Lettie. That help is always free.</p>
            </details>
            <details>
              <summary>Does it work outside the Netherlands?</summary>
              <p>
                Yes. Tell Lettie which country you live in, and she points you to the help there. She knows Dutch letters best.
              </p>
            </details>
            <details>
              <summary>How do I cancel, or delete everything?</summary>
              <p>Sign in. You cancel under All, then Plan. You delete everything under Settings.</p>
            </details>
            <details>
              <summary>Who is behind it?</summary>
              <p>
                {site.company}, from the Netherlands. Feel free to email <a href={`mailto:${site.email}`}>{site.email}</a>.
              </p>
            </details>
          </div>
        </section>
      </main>
      <Footer lang="en" />
    </div>
  );
}
