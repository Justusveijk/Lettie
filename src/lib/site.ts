import { config } from "./config";
import { eur } from "./i18n";

/**
 * Public business details. Meta and Mollie both check that the website shows the business
 * name, address, KvK number and VAT id, so these must be filled in before verification.
 */
export const site = {
  brandNl: "Vraag Lettie",
  brandEn: "Ask Lettie",
  company: "Numina Labs",
  kvk: process.env.NEXT_PUBLIC_KVK ?? "[KvK-nummer]",
  btw: process.env.NEXT_PUBLIC_BTW ?? "[btw-id]",
  address: process.env.NEXT_PUBLIC_ADDRESS ?? "[adres]",
  get email() {
    return config.supportEmail;
  },
  get waLink() {
    return `https://wa.me/${config.whatsappNumber}?text=${encodeURIComponent("Hallo Lettie")}`;
  },
  /** Where "start now" buttons go: WhatsApp once it works, the web app until then. */
  get startHref() {
    return config.whatsappReady ? this.waLink : "/app/inloggen";
  },
  get waDisplay() {
    const n = config.whatsappNumber;
    return n.startsWith("31") ? `+31 ${n.slice(2, 3)} ${n.slice(3, 7)} ${n.slice(7)}` : `+${n}`;
  },
  get priceNl() {
    return eur(config.priceEurCents);
  },
  get priceYearNl() {
    return eur(config.priceYearEurCents);
  },
  /** Everything the plan chooser shows. */
  get planPrices() {
    return {
      month: config.priceEurCents,
      year: config.priceYearEurCents,
      extraMonth: config.extraSeatEurCents,
      extraYear: config.extraSeatYearEurCents,
      included: config.familySeats,
      max: config.maxSeats,
    };
  },
  /** What each extra person costs, per month and on the yearly plan. */
  get extraNl() {
    return eur(config.extraSeatEurCents);
  },
  get extraYearNl() {
    return eur(config.extraSeatYearEurCents);
  },
  get packNl() {
    return eur(config.packEurCents);
  },
  /** "€1,66": what one question from a pack costs, to show next to the plan. */
  get packPerQuestionNl() {
    return eur(Math.round(config.packEurCents / config.packQuestions));
  },
  get priceUs() {
    return `$${(config.priceUsdCents / 100).toFixed(2)}`;
  },
};
