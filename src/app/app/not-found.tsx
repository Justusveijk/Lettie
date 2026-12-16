import Link from "next/link";

/** An answer that was deleted (or wiped after 24 hours), or a link that is wrong. */
export default function AppNotFound() {
  return (
    <div className="lcard">
      <h1 style={{ marginTop: 0 }}>Dit is er niet (meer)</h1>
      <p>
        Misschien is dit antwoord gewist. Staat &quot;Antwoorden bewaren&quot; uit, dan wist Lettie antwoorden na een dag. Of de link
        klopt niet helemaal.
      </p>
      <div className="row-actions">
        <Link className="lbtn wide" href="/app">
          Naar het beginscherm
        </Link>
        <Link className="lbtn quiet wide" href="/app/geschiedenis">
          Naar Geschiedenis
        </Link>
      </div>
    </div>
  );
}
