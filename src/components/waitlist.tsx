import Link from "next/link";
import { Footer } from "./chrome";
import { LettieLogo } from "./logo";
import { WaitlistForm } from "./waitlist-form";
import s from "./waitlist.module.css";

/**
 * The waiting list before the launch, for people who come from a post. No menu: the page asks one thing,
 * and the rest of the site is about a Lettie they can't use yet.
 */
export function Waitlist({ lang }: { lang: "nl" | "en" }) {
  const nl = lang === "nl";
  return (
    <div lang={lang}>
      <header className="top">
        <div className={`wrap ${s.top}`}>
          <span className="logo">
            <LettieLogo pre={nl ? "Vraag " : "Ask "} />
          </span>
          <Link href={nl ? "/en/waitlist" : "/wachtlijst"} lang={nl ? "en" : "nl"} hrefLang={nl ? "en" : "nl"}>
            {nl ? "English" : "Nederlands"}
          </Link>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="wrap">
            <div>
              <h1>
                {nl ? (
                  <>
                    Lettie komt <mark className={s.together}>in januari.</mark>
                  </>
                ) : (
                  <>
                    Lettie is coming <mark className={s.together}>in January.</mark>
                  </>
                )}
              </h1>
              <p className="lede">
                {nl
                  ? "Stuur een foto van een brief of een vreemd bericht. Lettie legt in gewone taal uit wat het is en wat u moet doen. Voor uzelf, of voor uw ouders."
                  : "Send a photo of a letter or a strange message. Lettie explains in plain words what it is and what to do. For your parents, or for yourself."}
              </p>
              <WaitlistForm lang={lang} />
            </div>
            {nl ? <DemoNl /> : <DemoEn />}
          </div>
        </section>
      </main>
      <Footer lang={lang} />
    </div>
  );
}

function DemoNl() {
  return (
    <div className="demo" role="group" aria-label="Voorbeeld: een brief en het antwoord van Lettie">
      <div className="letter" aria-hidden="true">
        <div className="head">Gemeente · Aanslagbiljet gemeentelijke belastingen</div>
        <p>Krachtens de Verordening afvalstoffenheffing wordt u hierbij een aanslag opgelegd ten bedrage van € 389,00.</p>
        <p>
          <mark>Het verschuldigde bedrag dient uiterlijk 28 februari te zijn bijgeschreven</mark>, tenzij u gebruikmaakt van
          automatische incasso.
        </p>
      </div>
      <div className="bubble">
        <span className="who">Lettie</span>
        Dit is de rekening van de gemeente voor het ophalen van uw afval: € 389. <strong>Betaal dit vóór 28 februari.</strong>
        <br />
        Zal ik u een paar dagen van tevoren herinneren?
      </div>
    </div>
  );
}

function DemoEn() {
  return (
    <div className="demo" role="group" aria-label="Example: a letter and Lettie's answer">
      <div className="letter" aria-hidden="true">
        <div className="head">Municipality · Notice of assessment, local taxes</div>
        <p>Pursuant to the Waste Collection Levy Ordinance, you are hereby served an assessment in the amount of € 389.00.</p>
        <p>
          <mark>The amount due must be credited no later than 28 February</mark>, unless you have authorised a direct debit.
        </p>
      </div>
      <div className="bubble">
        <span className="who">Lettie</span>
        This is the council&rsquo;s bill for collecting your rubbish: € 389. <strong>Pay it before 28 February.</strong>
        <br />
        Shall I remind you a few days before?
      </div>
    </div>
  );
}
