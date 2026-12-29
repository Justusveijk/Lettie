import Link from "next/link";
import { Footer, Header } from "@/components/chrome";
import { config } from "@/lib/config";
import { site } from "@/lib/site";

export const metadata = { title: "Delete your account – Ask Lettie" };

/** The English version of /account-verwijderen, for the Play Console. */
export default function DeleteAccountEnglish() {
  return (
    <div lang="en">
      <Header lang="en" />
      <main className="page">
        <div className="wrap">
          <h1>Delete your Lettie account</h1>
          <ol>
            <li>
              Open <Link href="/app/instellingen">Settings</Link> in the Lettie app or on this website, and sign in.
            </li>
            <li>Go to ‘Delete everything’ and type DELETE ALL.</li>
          </ol>
          <p>
            Can’t sign in? Email <a href={`mailto:${site.email}`}>{site.email}</a> from the email address of your account. Then we’ll do
            it for you.
          </p>
          <p>
            Deleted right away: your account, your questions and answers, your reminders and receipts. Technical message data disappears
            within {config.retentionDays} days. How long we keep things is in the <Link href="/en/privacy">privacy statement</Link>.
          </p>
          <p>
            Do you pay for a plan? Cancel that first. If you bought it in the app, you cancel it yourself at Apple or Google.{" "}
            <Link href="/opzeggen">How to cancel</Link>.
          </p>
        </div>
      </main>
      <Footer lang="en" />
    </div>
  );
}
