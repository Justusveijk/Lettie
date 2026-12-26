"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { LettieMark } from "./logo";
import "./logo-fold.css";

/** The logo folding itself once, ending on the still logo. Decorative, like LettieMark. */
export function LettieFold({ size = 40 }: { size?: number }) {
  return (
    <span className="lfold" aria-hidden="true" style={{ "--u": `${size / 64}px` } as CSSProperties}>
      <span className="lfold-stage">
        <span className="lfold-sheet" />
        <span className="lfold-corner" />
        <span className="lfold-left-out" />
        <span className="lfold-bottom-out">
          <i />
        </span>
        <span className="lfold-left-in" />
        <span className="lfold-bottom-in" />
        <span className="lfold-gap-left" />
        <span className="lfold-gap-bottom" />
      </span>
      <LettieMark size={size} />
    </span>
  );
}

let opened = false;

/** True on the first page someone opens, false when they click on to the next page. */
function useFirstOpen() {
  const [first] = useState(() => !opened);
  useEffect(() => {
    opened = true;
  }, []);
  return first;
}

/** The logo in a header: folds itself when the site is opened, then stays still. */
export function LettieMarkOnOpen({ size }: { size?: number }) {
  return useFirstOpen() ? <LettieFold size={size} /> : <LettieMark size={size} />;
}

/** Opening screen of the installed app (home-screen icon). Hidden in a normal browser tab. */
export function LettieSplash() {
  return useFirstOpen() ? (
    <div className="lsplash" aria-hidden="true">
      <LettieFold size={128} />
    </div>
  ) : null;
}
