import { headers } from "next/headers";
import { countryOf, isCountry } from "@/lib/countries";
import { sayIn } from "@/lib/lang";
import { titled } from "@/lib/web/page-lang";
import { requireUser } from "@/lib/web/session";
import { beginAction } from "../actions";
import { AddressChoice } from "../_components/address-choice";
import { CountryField } from "../_components/country-field";
import { LangSwitch } from "../_components/lang-switch";
import { TimeZoneField } from "../_components/time-zone-field";

export const generateMetadata = titled("Welkom", "Welcome");

/**
 * The first screen after signing up: what Lettie is, your name, and "u" or "je". Asked once. In English,
 * and for who seems to be abroad, also the country, because that decides which help Lettie points to.
 */
export default async function Begin() {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const here = (await headers()).get("x-vercel-ip-country");
  const country = user.country ?? (isCountry(here) ? here : user.lang === "en" ? undefined : countryOf(user));
  return (
    <div className="center-page">
      <h1>{say("Fijn dat u er bent", "Good to have you here")}</h1>
      <p className="lapp-lede">
        {say(
          "Lettie is een computerhulp met AI (kunstmatige intelligentie), geen mens. Ze kan zich vergissen. Bel bij twijfel zelf het bedrijf of uw bank.",
          "Lettie is a computer helper that uses AI (artificial intelligence), not a person. She can make mistakes. If in doubt, call the company or your bank yourself.",
        )}
      </p>
      <form action={beginAction} className="lcard">
        <div className="field">
          <label htmlFor="name">{say("Uw voornaam", "Your first name")}</label>
          <input id="name" name="name" type="text" maxLength={40} defaultValue={user.name ?? ""} autoComplete="given-name" />
        </div>
        {user.lang === "nl" && <AddressChoice value={user.addressForm ?? undefined} />}
        {(user.lang === "en" || country !== "NL") && <CountryField lang={user.lang} value={country} />}
        <TimeZoneField />
        <button className="lbtn wide" type="submit">
          {say("Beginnen", "Start")}
        </button>
      </form>
      <LangSwitch lang={user.lang} />
    </div>
  );
}

export const instant = false;
