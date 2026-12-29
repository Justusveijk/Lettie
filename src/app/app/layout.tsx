import type { Metadata } from "next";
import Link from "next/link";
import { AddressProvider } from "@/components/address-context";
import { LettieLogo } from "@/components/logo";
import { LettieSplash } from "@/components/logo-fold";
import { inPhoneApp } from "@/lib/web/native";
import { formOf } from "@/lib/lang";
import { pageLang } from "@/lib/web/page-lang";
import { currentUser } from "@/lib/web/session";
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

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, phoneApp, lang] = await Promise.all([currentUser(), inPhoneApp(), pageLang()]);
  return (
    <div className="lapp" lang={lang}>
      <header className="lapp-top">
        <div className="in">
          <Link href="/app" className="lapp-logo">
            <LettieLogo size={36} />
          </Link>
        </div>
      </header>
      <main className="lapp-main">
        <AddressProvider form={formOf(user)} lang={lang}>{children}</AddressProvider>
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
