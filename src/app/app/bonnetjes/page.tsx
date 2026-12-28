import { zoneOf } from "@/lib/countries";
import { formOf, sayIn } from "@/lib/lang";
import { titled } from "@/lib/web/page-lang";
import { addressed } from "@/components/addressed";
import Link from "next/link";
import { formatDate } from "@/lib/i18n";
import { todayIn } from "@/lib/time";
import { getWebDeps } from "@/lib/web/deps";
import { planView } from "@/lib/web/plan-view";
import { requireUser } from "@/lib/web/session";
import { FeatureUpsell } from "../_components/upgrade";

export const generateMetadata = titled("Bonnetjes en garanties", "Receipts and warranties");

export default async function Receipts() {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const nice = (d: string) => formatDate(d, user.lang, { year: true });
  const deps = getWebDeps();
  const [items, plan] = await Promise.all([deps.store.listVaultItems(user.id), planView(user)]);
  const today = todayIn(deps.now?.() ?? new Date(), zoneOf(user));

  return addressed(
    formOf(user),
    <>
      <p className="hint" style={{ marginTop: 0 }}>
        <Link href="/app/geschiedenis">{say("‹ Eerder gevraagd", "‹ Asked earlier")}</Link>
      </p>
      <h1>{say("Bonnetjes en garanties", "Receipts and warranties")}</h1>
      <p className="lapp-lede">
        {say("Stuur Lettie een foto van de bon. U krijgt een seintje voordat de garantie afloopt.", "Send Lettie a photo of the receipt. You’ll hear from Lettie before the warranty ends.")}
      </p>

      {!plan.paying &&
        (plan.tasteLeft.vault ? (
          <p className="hint">{say("De eerste bon is gratis. Daarna hoort het bij het abonnement.", "The first receipt is free. After that it’s part of the plan.")}</p>
        ) : (
          <FeatureUpsell>{say("Met het gezinsabonnement bewaart Lettie al uw bonnen en garanties, en waarschuwt ze op tijd.", "With the family plan Lettie keeps all your receipts and warranties, and warns you in time.")}</FeatureUpsell>
        ))}

      {items.length === 0 ? (
        <p className="empty">
          {say("Nog geen bonnen bewaard.", "No receipts yet.")} <Link href="/app?doe=bon">{say("Stuur een foto van een bon", "Send a photo of a receipt")}</Link>.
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
                      {[v.shop, v.purchaseDate && `${say("gekocht", "bought")} ${nice(v.purchaseDate)}`, v.amount].filter(Boolean).join(" · ")}
                    </span>
                    {v.warrantyUntil && (
                      <span className="meta" style={expired ? undefined : { fontWeight: 700 }}>
                        {expired ? say("Garantie verlopen op", "Warranty ended on") : say("Garantie tot", "Warranty until")} {nice(v.warrantyUntil)}
                      </span>
                    )}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="hint">{say("Alleen de gegevens staan bij Lettie, niet de foto. Bewaar de bon zelf ook.", "Lettie only keeps the details, not the photo. Keep the receipt itself too.")}</p>
    </>,
  );
}

export const instant = false;
