import { formOf, sayIn } from "@/lib/lang";
import { titled } from "@/lib/web/page-lang";
import { addressed } from "@/components/addressed";
import Link from "next/link";
import { counterOf, planView } from "@/lib/web/plan-view";
import { requireUser } from "@/lib/web/session";
import { askTopics, keptPages } from "../_components/features";
import { IconChevron, IconSettings } from "../_components/icons";

export const generateMetadata = titled("Alles van Lettie", "Everything Lettie does");

/** The one place that lists every feature, so the menu bar can stay short. */
export default async function Everything() {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const plan = await planView(user);
  const { unlimited, left } = counterOf(plan);
  // One bar per free question, as long as that is the whole story (nothing bought, a number you can take in).
  const bars = !unlimited && plan.creditsLeft === 0 && plan.freeLimit <= 5 ? plan.freeLimit : 0;
  const status = unlimited
    ? say("Onbeperkt vragen stellen", "Ask as much as you like")
    : left === 0
      ? say("De gratis vragen zijn op", "The free questions are used up")
      : plan.creditsLeft > 0
        ? say(`Nog ${left} ${left === 1 ? "vraag" : "vragen"}`, `${left} ${left === 1 ? "question" : "questions"} left`)
        : say(`Nog ${left} gratis ${left === 1 ? "vraag" : "vragen"}`, `${left} free ${left === 1 ? "question" : "questions"} left`);
  const groups = [
    // First what has no button of its own in the menu bar.
    { title: say("Wat u bewaart", "What you keep"), rows: keptPages(user.lang) },
    { title: say("Vraag het Lettie", "Ask Lettie"), rows: askTopics(user.lang).map((t) => ({ href: `/app?doe=${t.key}`, label: t.label, Icon: t.Icon })) },
    {
      title: say("Uw account", "Your account"),
      rows: [{ href: "/app/instellingen", label: say("Instellingen", "Settings"), Icon: IconSettings }],
    },
  ];
  return addressed(
    formOf(user),
    <>
      <h1>{say("Alles van Lettie", "Everything Lettie does")}</h1>
      <Link className="plan-card" href="/app/abonnement">
        <span className="main">
          <span className="title">{say("Abonnement", "Plan")}</span>
          <span>{status}</span>
          {bars > 0 && (
            <span className="bars" aria-hidden="true">
              {Array.from({ length: bars }, (_, i) => (
                <i key={i} data-left={i < left ? "" : undefined} />
              ))}
            </span>
          )}
        </span>
        <IconChevron className="chev" />
      </Link>
      {groups.map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          <ul className="llist features">
            {g.rows.map(({ href, label, Icon }) => (
              <li key={href}>
                <Link className="row" href={href}>
                  <Icon />
                  <span className="main">{label}</span>
                  <IconChevron className="chev" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>,
  );
}

export const instant = false;
