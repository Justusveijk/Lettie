import type { Metadata } from "next";
import { Waitlist } from "@/components/waitlist";

const title = "Lettie komt in januari";
const description = "Lettie legt brieven uit in gewone taal en herkent oplichting. Zet u op de wachtlijst en hoor het als een van de eersten.";

export const metadata: Metadata = {
  title: `${title} – wachtlijst`,
  description,
  // The site-wide "no-referrer" makes a form sent without JavaScript fail; this address holds no secrets.
  referrer: "same-origin",
  alternates: { canonical: "/wachtlijst", languages: { nl: "/wachtlijst", en: "/en/waitlist" } },
  openGraph: { title, description, url: "/wachtlijst", siteName: "Vraag Lettie", locale: "nl_NL", type: "website" },
};

export default function Page() {
  return <Waitlist lang="nl" />;
}
