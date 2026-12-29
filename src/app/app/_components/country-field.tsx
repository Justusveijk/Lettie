import { addressed } from "@/components/addressed";
import type { AddressForm } from "@/lib/address";
import { countryList } from "@/lib/countries";
import type { Lang } from "@/lib/config";
import { sayIn } from "@/lib/lang";

/** Where someone lives: Lettie then points to the police and helplines of that country. */
export function CountryField({ lang, value, form = "u" }: { lang: Lang; value?: string; form?: AddressForm }) {
  const say = sayIn(lang);
  const { near, all } = countryList(lang);
  const option = (c: { code: string; name: string }) => (
    <option key={c.code} value={c.code}>
      {c.name}
    </option>
  );
  // The countries on top aren't repeated below, so each choice exists once.
  const rest = all.filter((c) => !near.some((n) => n.code === c.code));
  return addressed(
    form,
    <div className="field">
      <label htmlFor="country">{say("In welk land woont u?", "Which country do you live in?")}</label>
      <select id="country" name="country" required defaultValue={value ?? ""} autoComplete="country">
        {!value && (
          <option value="" disabled>
            {say("Kies uw land", "Choose your country")}
          </option>
        )}
        <optgroup label={say("Vaak gekozen", "Often chosen")}>{near.map(option)}</optgroup>
        <optgroup label={say("Andere landen", "Other countries")}>{rest.map(option)}</optgroup>
      </select>
      <p className="hint">{say("Zo noemt Lettie de juiste hulp en nummers.", "So Lettie points you to the right help and phone numbers.")}</p>
    </div>,
  );
}
