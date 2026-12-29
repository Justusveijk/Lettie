import Link from "next/link";
import { legalPages } from "@/lib/lang";
import { site } from "@/lib/site";
import { LettieLogo } from "./logo";

/** `plain`: only the logo. The phone app opens the terms and privacy pages, and Apple wants no way to pay elsewhere there. */
export function Header({ lang = "nl", plain = false }: { lang?: "nl" | "en"; plain?: boolean }) {
  const nl = lang === "nl";
  return (
    <header className="top">
      <div className="wrap">
        <Link href={nl ? "/" : "/en"} className="logo">
          <LettieLogo pre={nl ? "Vraag " : "Ask "} />
        </Link>
        {!plain && <nav aria-label={nl ? "Hoofdmenu" : "Main menu"}>
          {nl ? (
            <>
              <Link href="/#hoe">Hoe werkt het</Link>
              <Link href="/#prijs">Prijs</Link>
              <Link href="/betalen">Betalen voor uw ouder</Link>
              <Link href="/app">Inloggen</Link>
            </>
          ) : (
            <>
              <Link href="/en#how">How it works</Link>
              <Link href="/en#price">Price</Link>
              <Link href="/app">Sign in</Link>
            </>
          )}
        </nav>}
      </div>
    </header>
  );
}

export function Footer({ lang = "nl" }: { lang?: "nl" | "en" }) {
  const nl = lang === "nl";
  const legal = legalPages(lang);
  return (
    <footer>
      <div className="wrap">
        <div>
          {nl ? site.brandNl : site.brandEn} is {nl ? "een product van" : "a product of"} {site.company}
          <br />
          {site.address} · KvK {site.kvk} · {nl ? "btw" : "VAT"} {site.btw}
          <br />
          <a href={`mailto:${site.email}`}>{site.email}</a>
        </div>
        <div>
          <Link href={legal.privacy}>Privacy</Link> ·{" "}
          <Link href={legal.terms}>{nl ? "Voorwaarden" : "Terms"}</Link> ·{" "}
          {nl ? <Link href="/en">English</Link> : <Link href="/">Nederlands</Link>}
        </div>
      </div>
    </footer>
  );
}
