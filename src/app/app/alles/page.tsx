import { addressed } from "@/components/addressed";
import Link from "next/link";
import { requireUser } from "@/lib/web/session";
import { ASK_TOPICS, KEPT } from "../_components/features";
import { IconCard, IconSettings } from "../_components/icons";

export const metadata = { title: "Alles van Lettie" };

/** The one place that lists every feature, so the menu bar can stay short. */
export default async function Everything() {
  const user = await requireUser();
  const groups = [
    // First what has no button of its own in the menu bar.
    { title: "Wat u bewaart", rows: KEPT },
    { title: "Vraag het Lettie", rows: Object.entries(ASK_TOPICS).map(([key, t]) => ({ href: `/app?doe=${key}`, label: t.label, Icon: t.Icon })) },
    {
      title: "Uw account",
      rows: [
        { href: "/app/abonnement", label: "Abonnement", Icon: IconCard },
        { href: "/app/instellingen", label: "Instellingen", Icon: IconSettings },
      ],
    },
  ];
  return addressed(
    user.addressForm,
    <>
      <h1>Alles van Lettie</h1>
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
