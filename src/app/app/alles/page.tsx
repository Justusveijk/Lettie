import { formOf, sayIn } from "@/lib/lang";
import { titled } from "@/lib/web/page-lang";
import { addressed } from "@/components/addressed";
import Link from "next/link";
import { requireUser } from "@/lib/web/session";
import { askTopics, keptPages } from "../_components/features";
import { IconCard, IconSettings } from "../_components/icons";

export const generateMetadata = titled("Alles van Lettie", "Everything Lettie does");

/** The one place that lists every feature, so the menu bar can stay short. */
export default async function Everything() {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const groups = [
    // First what has no button of its own in the menu bar.
    { title: say("Wat u bewaart", "What you keep"), rows: keptPages(user.lang) },
    { title: say("Vraag het Lettie", "Ask Lettie"), rows: askTopics(user.lang).map((t) => ({ href: `/app?doe=${t.key}`, label: t.label, Icon: t.Icon })) },
    {
      title: say("Uw account", "Your account"),
      rows: [
        { href: "/app/abonnement", label: say("Abonnement", "Plan"), Icon: IconCard },
        { href: "/app/instellingen", label: say("Instellingen", "Settings"), Icon: IconSettings },
      ],
    },
  ];
  return addressed(
    formOf(user),
    <>
      <h1>{say("Alles van Lettie", "Everything Lettie does")}</h1>
      {groups.map((g, i) => (
        <section key={g.title}>
          <h2 style={i === 0 ? { marginTop: "0.5rem" } : undefined}>{g.title}</h2>
          <ul className="llist features">
            {g.rows.map(({ href, label, Icon }) => (
              <li key={href}>
                <Link className="row" href={href}>
                  <Icon />
                  <span className="main">{label}</span>
                  <span className="chev" aria-hidden="true">
                    ›
                  </span>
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
