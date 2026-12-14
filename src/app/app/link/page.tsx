import Link from "next/link";
import { memberLinkLoginAction } from "../actions";

export const metadata = { title: "Inloggen" };

/** A sign-in link made by family. Opening it changes nothing; the button signs in. */
export default async function SignInLink({ searchParams }: { searchParams: Promise<{ t?: string; fout?: string }> }) {
  const { t = "", fout } = await searchParams;
  if (fout || !t) {
    return (
      <div className="center-page">
        <h1>Deze link werkt niet meer</h1>
        <p>Een inloglink werkt 14 dagen en één keer. Vraag uw familie om een nieuwe.</p>
        <Link className="lbtn quiet" href="/app/inloggen">
          Naar inloggen
        </Link>
      </div>
    );
  }
  return (
    <div className="center-page">
      <h1>Welkom terug</h1>
      <p className="lapp-lede">Tik op de knop om Lettie weer te openen op deze telefoon.</p>
      <form action={memberLinkLoginAction}>
        <input type="hidden" name="t" value={t} />
        <button className="lbtn wide" type="submit">
          Lettie openen
        </button>
      </form>
    </div>
  );
}

export const instant = false;
