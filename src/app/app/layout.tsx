import type { Metadata } from "next";
import Link from "next/link";
import { AddressProvider } from "@/components/address-context";
import { LettieLogo } from "@/components/logo";
import { LettieSplash } from "@/components/logo-fold";
import { inPhoneApp } from "@/lib/web/native";
import { formOf } from "@/lib/lang";
import { pageLang } from "@/lib/web/page-lang";
import { currentUser } from "@/lib/web/session";
import { counterOf, planView } from "@/lib/web/plan-view";
import type { User } from "@/lib/types";
import { Suspense } from "react";
import { QuestionCounter } from "./_components/counter";
import { Going } from "./_components/going";
import { BottomNav } from "./_components/nav";
import { PendingPurchases } from "./_components/pending-purchases";
import { RegisterServiceWorker } from "./_components/sw";
import "./app.css";

export const metadata: Metadata = {
  title: { default: "Lettie", template: "%s – Lettie" },
  appleWebApp: { capable: true, title: "Lettie", statusBarStyle: "default" },
  robots: { index: false },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

async function CounterFor({ user }: { user: User }) {
  return <QuestionCounter start={counterOf(await planView(user))} />;
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, phoneApp, lang] = await Promise.all([currentUser(), inPhoneApp(), pageLang()]);
  const form = formOf(user);
  return (
    <div className="lapp" lang={lang}>
      <header className="lapp-top">
        <div className="in">
          <Link href="/app" className="lapp-logo">
            <LettieLogo size={36} />
          </Link>
          {user && (
            <AddressProvider form={form} lang={lang}>
              <Suspense fallback={null}>
                <CounterFor user={user} />
              </Suspense>
            </AddressProvider>
          )}
        </div>
        <Suspense fallback={null}>
          <AddressProvider form={form} lang={lang}>
            <Going />
          </AddressProvider>
        </Suspense>
      </header>
      <main className="lapp-main">
        <AddressProvider form={form} lang={lang}>{children}</AddressProvider>
      </main>
      {user && <BottomNav lang={lang} />}
      <LettieSplash phoneApp={!!phoneApp} />
      <RegisterServiceWorker />
      {user && <PendingPurchases />}
    </div>
  );
}

// Reads the session cookie on every request.
export const instant = false;
