"use client";

import { useSay } from "@/components/address-context";
import Link from "next/link";

/** An answer that was deleted (or wiped after 24 hours), or a link that is wrong. */
export default function AppNotFound() {
  const say = useSay();
  return (
    <div className="lcard">
      <h1 style={{ marginTop: 0 }}>{say("Dit is er niet (meer)", "This isn’t here (any more)")}</h1>
      <p>
        {say("Misschien is dit antwoord gewist. Staat \"Antwoorden bewaren\" uit, dan wist Lettie antwoorden na een dag. Of de link klopt niet helemaal.", "This answer may have been deleted. If \"Keep answers\" is off, Lettie deletes answers after a day. Or the link isn’t quite right.")}
      </p>
      <div className="row-actions">
        <Link className="lbtn wide" href="/app">
          {say("Naar het beginscherm", "Go to the home screen")}
        </Link>
        <Link className="lbtn quiet wide" href="/app/geschiedenis">
          {say("Naar Geschiedenis", "See earlier questions")}
        </Link>
      </div>
    </div>
  );
}
