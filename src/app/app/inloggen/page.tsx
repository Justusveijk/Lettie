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
      <p className="lapp-lede">Vul uw e-mailadres in. U krijgt een code. Een wachtwoord is niet nodig.</p>
      <ReminderSync user={null} />
      <LoginForm />
      <p className="hint">
        Kreeg u een link van uw familie? Tik dan op die link.
      </p>
    </div>
  );
}

export const instant = false;
