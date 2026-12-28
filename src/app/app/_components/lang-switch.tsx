import type { Lang } from "@/lib/config";
import { setLangAction } from "../actions";

/** "English" on a Dutch screen and the other way round, always in the language it leads to. */
export function LangSwitch({ lang }: { lang: Lang }) {
  const other = lang === "en" ? { code: "nl", name: "Nederlands" } : { code: "en", name: "English" };
  return (
    <form action={setLangAction} className="lang-switch">
      <button className="linkbtn" type="submit" name="lang" value={other.code} lang={other.code}>
        {other.name}
      </button>
    </form>
  );
}
