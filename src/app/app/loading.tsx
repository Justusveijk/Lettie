import { LettieFold } from "@/components/logo-fold";

/** Shown straight away when a screen of the app is opening, so a tap never looks like nothing happened. */
export default function AppLoading() {
  return (
    <div className="app-loading" role="status" aria-live="polite">
      <LettieFold size={96} loop />
      <span>Even laden…</span>
    </div>
  );
}
