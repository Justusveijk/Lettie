import { requireUser } from "@/lib/web/session";
import { beginAction } from "../actions";
import { AddressChoice } from "../_components/address-choice";

export const metadata = { title: "Welkom" };

/** The first screen after signing up: what Lettie is, your name, and "u" or "je". Asked once. */
export default async function Begin() {
  const user = await requireUser();
  return (
    <div className="center-page">
      <h1>Fijn dat u er bent</h1>
      <p className="lapp-lede">
        Lettie is een computerhulp met AI (kunstmatige intelligentie), geen mens. Ze kan zich vergissen. Bel bij twijfel zelf het
        bedrijf of uw bank.
      </p>
      <form action={beginAction} className="lcard">
        <div className="field">
          <label htmlFor="name">Uw voornaam</label>
          <input id="name" name="name" type="text" maxLength={40} defaultValue={user.name ?? ""} autoComplete="given-name" />
        </div>
        <AddressChoice value={user.addressForm ?? undefined} />
        <button className="lbtn wide" type="submit">
          Beginnen
        </button>
      </form>
    </div>
  );
}

export const instant = false;
