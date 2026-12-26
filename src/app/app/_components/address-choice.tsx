import type { AddressForm } from "@/lib/address";

/** "u" or "je". Each choice shows a sentence, so nobody needs to know what "aanspreekvorm" means. */
export function AddressChoice({ value }: { value?: AddressForm }) {
  return (
    <fieldset className="address-choice" data-verbatim>
      <legend>Hoe zal Lettie praten?</legend>
      <label className="toggle">
        <input type="radio" name="address" value="u" required defaultChecked={value === "u"} />
        <span>
          <strong>Zeg maar u</strong>
          Waar kan ik u mee helpen?
        </span>
      </label>
      <label className="toggle">
        <input type="radio" name="address" value="je" defaultChecked={value === "je"} />
        <span>
          <strong>Zeg maar je</strong>
          Waar kan ik je mee helpen?
        </span>
      </label>
    </fieldset>
  );
}
