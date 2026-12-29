import { sayIn } from "@/lib/lang";
import { pageLang, titled } from "@/lib/web/page-lang";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/web/session";
import { ReminderSync } from "../_components/reminder-sync";
import { LangSwitch } from "../_components/lang-switch";
import { LoginForm } from "./login-form";

export const generateMetadata = titled("Inloggen", "Sign in");

export default async function Inloggen({ searchParams }: { searchParams: Promise<{ gewist?: string }> }) {
  if (await currentUser()) redirect("/app");
  const lang = await pageLang();
  const say = sayIn(lang);
  const { gewist } = await searchParams;
  return (
    <div className="center-page">
      {gewist && <p className="ok">{say("Al uw gegevens bij Lettie zijn gewist.", "Everything Lettie had about you is deleted.")}</p>}
      <h1>{say("Welkom bij Lettie", "Welcome to Lettie")}</h1>
      <p className="lapp-lede">{say("Vul uw e-mailadres in. U krijgt een code. Een wachtwoord is niet nodig.", "Enter your email address. You will get a code. You don’t need a password.")}</p>
      <ReminderSync user={null} />
      <LoginForm />
      <p className="hint">
        {say("Kreeg u een link van uw familie? Tik dan op die link.", "Did your family send you a link? Then tap that link.")}
      </p>
      <LangSwitch lang={lang} />
    </div>
  );
}

export const instant = false;
