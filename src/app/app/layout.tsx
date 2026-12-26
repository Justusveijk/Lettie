import type { Metadata } from "next";
import Link from "next/link";
import { AddressProvider } from "@/components/address-context";
import { LettieLogo } from "@/components/logo";
import { LettieSplash } from "@/components/logo-fold";
import { currentUser } from "@/lib/web/session";
import { BottomNav, TopLinks } from "./_components/nav";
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
  const user = await currentUser();
  return (
    <div className="lapp">
      <header className="lapp-top">
        <div className="in">
          <Link href="/app" className="lapp-logo">
            <LettieLogo size={36} />
          </Link>
          {user && <TopLinks />}
        </div>
      </header>
      <main className="lapp-main">
        <AddressProvider form={user?.addressForm}>{children}</AddressProvider>
      </main>
      {user && <BottomNav />}
      <LettieSplash />
      <RegisterServiceWorker />
      {user && <PendingPurchases />}
    </div>
  );
}

// Reads the session cookie on every request.
export const instant = false;
