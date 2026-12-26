import { addressed } from "@/components/addressed";
import Link from "next/link";
import { getWebDeps } from "@/lib/web/deps";
import { requireUser } from "@/lib/web/session";
import { kindLabel, shortDate } from "../_components/format";
import { KindBadge } from "../_components/kind-badge";

export const metadata = { title: "Eerder gevraagd" };

export default async function History() {
  const user = await requireUser();
  const checks = await getWebDeps().store.listChecks(user.id, 200);
  return addressed(
    user.addressForm,
    <>
      <h1>Eerder gevraagd</h1>
      <p className="lapp-lede">Alles wat u Lettie vroeg. Foto&apos;s bewaren we niet, de uitleg wel, zodat u die kunt teruglezen.</p>
      <p>
        <Link href="/app/bonnetjes">Bonnetjes en garanties</Link>
      </p>
      {checks.length === 0 ? (
        <p className="empty">
          U heeft nog niets gevraagd. <Link href="/app">Stel uw eerste vraag</Link>.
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
                    {kindLabel(c)} · {shortDate(c.createdAt)}
                    {c.channel === "whatsapp" ? " · via WhatsApp" : ""}
                  </span>
                </span>
                <span className="chev">›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>,
  );
}

export const instant = false;
