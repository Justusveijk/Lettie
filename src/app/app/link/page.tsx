import { sayIn } from "@/lib/lang";
import { pageLang, titled } from "@/lib/web/page-lang";
import Link from "next/link";
import { memberLinkLoginAction } from "../actions";

export const generateMetadata = titled("Inloggen", "Sign in");

/** A sign-in link made by family. Opening it changes nothing; the button signs in. */
export default async function SignInLink({ searchParams }: { searchParams: Promise<{ t?: string; fout?: string }> }) {
  const { t = "", fout } = await searchParams;
  const say = sayIn(await pageLang());
  if (fout || !t) {
    return (
      <div className="center-page">
        <h1>{say("Deze link werkt niet meer", "This link no longer works")}</h1>
        <p>{say("Een inloglink werkt 3 dagen en één keer. Vraag uw familie om een nieuwe.", "A sign-in link works once, for 3 days. Ask your family for a new one.")}</p>
        <Link className="lbtn quiet" href="/app/inloggen">
          {say("Naar inloggen", "Go to sign in")}
        </Link>
      </div>
    );
  }
  return (
    <div className="center-page">
      <h1>{say("Welkom terug", "Welcome back")}</h1>
      <p className="lapp-lede">{say("Tik op de knop om Lettie weer te openen op deze telefoon.", "Tap the button to open Lettie on this phone again.")}</p>
      <form action={memberLinkLoginAction}>
        <input type="hidden" name="t" value={t} />
        <button className="lbtn wide" type="submit">
          {say("Lettie openen", "Open Lettie")}
        </button>
      </form>
    </div>
  );
}

export const instant = false;
