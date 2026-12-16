/** Shown straight away when a screen of the app is opening, so a tap never looks like nothing happened. */
export default function AppLoading() {
  return (
    <div className="thinking" role="status" aria-live="polite">
      <span className="spinner" />
      <span>Even laden…</span>
    </div>
  );
}
