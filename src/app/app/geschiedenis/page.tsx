import { formOf, sayIn } from "@/lib/lang";
import { titled } from "@/lib/web/page-lang";
import { addressed } from "@/components/addressed";
import Link from "next/link";
import { getWebDeps } from "@/lib/web/deps";
import { requireUser } from "@/lib/web/session";
import { kindLabel, shortDate } from "../_components/format";
import { IconChevron } from "../_components/icons";
import { KindBadge } from "../_components/kind-badge";

export const generateMetadata = titled("Eerder gevraagd", "Asked earlier");

export default async function History() {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const checks = await getWebDeps().store.listChecks(user.id, 200);
  return addressed(
    formOf(user),
    <>
      <h1>{say("Eerder gevraagd", "Asked earlier")}</h1>
      {checks.length === 0 ? (
        <p className="empty">
          {say("U heeft nog niets gevraagd.", "You haven’t asked anything yet.")} <Link href="/app">{say("Stel uw eerste vraag", "Ask your first question")}</Link>.
        </p>
      ) : (
        <ul className="llist">
          {checks.map((c) => (
            <li key={c.id}>
              <Link className="row" href={`/app/vraag/${c.id}`}>
                <KindBadge check={c} />
                <span className="main">
                  <span className="title" data-verbatim>{c.summary}</span>
                  <span className="meta">
                    {kindLabel(c, user.lang)} · {shortDate(c.createdAt, user)}
                    {c.channel === "whatsapp" ? " · via WhatsApp" : ""}
                  </span>
                </span>
                <IconChevron className="chev" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>,
  );
}

export const instant = false;
