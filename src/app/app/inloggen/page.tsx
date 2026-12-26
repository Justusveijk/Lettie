import { redirect } from "next/navigation";
import { currentUser } from "@/lib/web/session";
import { ReminderSync } from "../_components/reminder-sync";
import { LoginForm } from "./login-form";

export const metadata = { title: "Inloggen" };

export default async function Inloggen({ searchParams }: { searchParams: Promise<{ gewist?: string }> }) {
  if (await currentUser()) redirect("/app");
  const { gewist } = await searchParams;
  return (
    <div className="center-page">
      {gewist && <p className="ok">Al uw gegevens bij Lettie zijn gewist.</p>}
      <h1>Welkom bij Lettie</h1>
      <p className="lapp-lede">
        Stuur een foto van een brief of een vreemd bericht. Lettie legt in gewone taal uit wat het is en wat u moet doen.
      </p>
      <ReminderSync user={null} />
      <LoginForm />
      <p className="hint">
        Heeft uw zoon, dochter of kleinkind Lettie voor u geregeld? Gebruik dan de link die u van hen kreeg.
      </p>
    </div>
  );
}

export const instant = false;
