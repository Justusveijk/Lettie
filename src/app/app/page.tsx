import { addressed } from "@/components/addressed";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getWebDeps } from "@/lib/web/deps";
import { planView } from "@/lib/web/plan-view";
import { requireUser } from "@/lib/web/session";
import { Composer } from "./_components/composer";
import { askTopic } from "./_components/features";
import { whenText } from "./_components/format";
import { ReminderSync } from "./_components/reminder-sync";
import { OutOfFreeCard } from "./_components/upgrade";

export const metadata = { title: "Vraag Lettie" };

export default async function Home({ searchParams }: { searchParams: Promise<{ nieuw?: string; doe?: string }> }) {
  const user = await requireUser();
  if (!user.addressForm) redirect("/app/begin"); // asked once, also people who signed up before we asked
  const { nieuw, doe } = await searchParams;
  const topic = askTopic(doe); // came from the list under "Alles"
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
        key={doe ?? "start"}
        voiceAvailable={!!deps.transcriber}
        second={blocked}
        way={blocked ? "type" : topic?.way}
        title={blocked ? "Bent u opgelicht?" : topic ? topic.title : nieuw ? `Welkom${user.name ? `, ${user.name}` : ""}` : "Twijfelt u?"}
        lede={blocked ? "Daar helpt Lettie altijd gratis mee." : (topic?.lede ?? "Laat Lettie uw brief of bericht zien.")}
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
      </div>
    </>,
  );
}

export const instant = false;
