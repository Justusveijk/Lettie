/**
 * Shown while a screen of the app is opening: pale shapes where the title and the cards come. Only
 * after a moment (see app.css), so a screen that is there at once doesn't flicker.
 */
export default function AppLoading() {
  return (
    <div className="app-loading" role="status">
      <span className="app-loading-title" />
      <div className="lcard">
        <span />
        <span />
        <span />
      </div>
      <div className="lcard">
        <span />
        <span />
      </div>
      <p>Even laden…</p>
    </div>
  );
}
