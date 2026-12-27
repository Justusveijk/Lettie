import { addressed } from "@/components/addressed";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getWebDeps } from "@/lib/web/deps";
import { planView } from "@/lib/web/plan-view";
import { inPhoneApp } from "@/lib/web/native";
import { requireUser } from "@/lib/web/session";
import { Composer } from "./_components/composer";
import { whenText } from "./_components/format";
import { ReminderSync } from "./_components/reminder-sync";
import { OutOfFreeCard } from "./_components/upgrade";

export const metadata = { title: "Vraag Lettie" };

export default async function Home({ searchParams }: { searchParams: Promise<{ nieuw?: string }> }) {
  const user = await requireUser();
  if (!user.addressForm) redirect("/app/begin"); // asked once, also people who signed up before we asked
  const { nieuw } = await searchParams;
  const app = await inPhoneApp();
  const deps = getWebDeps();
  const [plan, reminders] = await Promise.all([planView(user), deps.store.listReminders(user.id)]);
  const { paying, freeLeft: left } = plan;
  const credits = plan.creditsLeft;
  const blocked = !paying && left === 0 && credits === 0;
  const next = reminders[0];
  const when = next && whenText(next.deadline);

  return addressed(
    user.addressForm,
    <>
      <ReminderSync user={user} />
      {/* Help after a scam is always free, so asking stays possible, also when the free questions are used. */}
      {blocked && <OutOfFreeCard plan={plan} />}
      <Composer
        voiceAvailable={!!deps.transcriber}
        second={blocked}
        title={blocked ? "Bent u opgelicht?" : nieuw ? `Welkom${user.name ? `, ${user.name}` : ""}` : "Twijfelt u?"}
        lede={blocked ? "Daar helpt Lettie altijd gratis mee." : "Laat Lettie uw brief of bericht zien."}
      />

      <div className="home-rest">
        <p className="help-after">
          <strong>Al geld overgemaakt?</strong> Bel direct uw bank.
        </p>

        {next && when && (
          <>
            <h2>Binnenkort</h2>
            <ul className="llist">
              <li>
                <Link className="row" href="/app/herinneringen">
                  <span className="main">
                    <span className="title" data-verbatim>{next.what}</span>
                    <span className="meta" style={when.urgent ? { color: "var(--alert)", fontWeight: 700 } : undefined}>
                      {when.label}
                    </span>
                  </span>
                  <span className="chev">›</span>
                </Link>
              </li>
            </ul>
          </>
        )}

        {!paying && !blocked && (
          <p className="hint">
            {left > 0
              ? `U heeft nog ${left} gratis ${left === 1 ? "vraag" : "vragen"}${user.familyId ? ", samen met uw gezin" : ""}.`
              : `U heeft nog ${credits} losse ${credits === 1 ? "vraag" : "vragen"}.`}
          </p>
        )}

        <details className="kan-ook">
          <summary>Wat kan Lettie nog meer?</summary>
          <ul>
            <li>Een brief voor u schrijven</li>
            <li>Uw vaste lasten nakijken</li>
            <li>Uitleggen hoe uw telefoon werkt</li>
            <li>
              <Link href="/app/bonnetjes">Bonnen en garanties bewaren</Link>
            </li>
          </ul>
          <p>
            {app ? (
              "Een vreemd bericht op uw telefoon? Maak een schermafbeelding, tik op Deel en kies Lettie."
            ) : (
              <Link href="/app/instellingen#beginscherm">Zet Lettie op uw beginscherm</Link>
            )}
          </p>
        </details>
      </div>
    </>,
  );
}

export const instant = false;
