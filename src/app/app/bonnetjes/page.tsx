import { addressed } from "@/components/addressed";
import Link from "next/link";
import { formatDate } from "@/lib/i18n";
import { todayIn } from "@/lib/time";
import { getWebDeps } from "@/lib/web/deps";
import { planView } from "@/lib/web/plan-view";
import { requireUser } from "@/lib/web/session";
import { FeatureUpsell } from "../_components/upgrade";

export const metadata = { title: "Bonnetjes en garanties" };

const nice = (d: string) => formatDate(d, "nl", { year: true });

export default async function Receipts() {
  const user = await requireUser();
  const deps = getWebDeps();
  const [items, plan] = await Promise.all([deps.store.listVaultItems(user.id), planView(user)]);
  const today = todayIn(deps.now?.() ?? new Date());

  return addressed(
    user.addressForm,
    <>
      <p className="hint" style={{ marginTop: 0 }}>
        <Link href="/app/geschiedenis">‹ Eerder gevraagd</Link>
      </p>
      <h1>Bonnetjes en garanties</h1>
      <p className="lapp-lede">
        Maak een foto van een kassabon of garantiebewijs en stuur die naar Lettie. Zij bewaart de gegevens en herinnert u een maand
        voordat de garantie afloopt.
      </p>

      {!plan.paying &&
        (plan.tasteLeft.vault ? (
          <p className="hint">Bonnetjes bewaren hoort bij het abonnement. De eerste bon is gratis, om het te proberen.</p>
        ) : (
          <FeatureUpsell>Met het gezinsabonnement bewaart Lettie al uw bonnen en garanties, en waarschuwt ze op tijd.</FeatureUpsell>
        ))}

      {items.length === 0 ? (
        <p className="empty">
          Nog geen bonnen bewaard. <Link href="/app">Stuur een foto van een bon</Link>.
        </p>
      ) : (
        <ul className="llist">
          {items.map((v) => {
            const expired = v.warrantyUntil ? v.warrantyUntil < today : false;
            return (
              <li key={v.id}>
                <div className="row">
                  <span className="main">
                    <span className="title" data-verbatim>{v.item}</span>
                    <span className="meta">
                      {[v.shop, v.purchaseDate && `gekocht ${nice(v.purchaseDate)}`, v.amount].filter(Boolean).join(" · ")}
                    </span>
                    {v.warrantyUntil && (
                      <span className="meta" style={expired ? undefined : { fontWeight: 700 }}>
                        {expired ? "Garantie verlopen op" : "Garantie tot"} {nice(v.warrantyUntil)}
                      </span>
                    )}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="hint">Alleen de gegevens staan bij Lettie, niet de foto. Bewaar de bon zelf ook.</p>
    </>,
  );
}

export const instant = false;
