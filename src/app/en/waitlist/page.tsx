import type { Metadata } from "next";
import { Waitlist } from "@/components/waitlist";

const title = "Lettie is coming in January";
const description = "Lettie explains official letters in plain words and spots scams. Join the waiting list and be one of the first to know.";

export const metadata: Metadata = {
  title: `${title} – waiting list`,
  description,
  // The site-wide "no-referrer" makes a form sent without JavaScript fail; this address holds no secrets.
  referrer: "same-origin",
  alternates: { canonical: "/en/waitlist", languages: { nl: "/wachtlijst", en: "/en/waitlist" } },
  openGraph: { title, description, url: "/en/waitlist", siteName: "Ask Lettie", locale: "en_GB", type: "website" },
};

export default function Page() {
  return <Waitlist lang="en" />;
}
