"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { LettieMark } from "./logo";
import "./logo-fold.css";

/** The logo folding itself once, ending on the still logo. Decorative, like LettieMark. */
export function LettieFold({ size = 40 }: { size?: number }) {
  return (
    <span className="lfold" aria-hidden="true" style={{ "--u": `${size / 64}px` } as CSSProperties}>
      <span className="lfold-stage">
        <span className="lfold-paper" />
        <span className="lfold-light" />
        <span className="lfold-lift-left" />
        <span className="lfold-bend" />
        <span className="lfold-corner" />
        <span className="lfold-cast-left" />
        <span className="lfold-gap-left" />
        <span className="lfold-gap-bottom" />
        <span className="lfold-left" />
        <span className="lfold-back-left" />
        <span className="lfold-lift-bottom" />
        <span className="lfold-cast-bottom" />
        <span className="lfold-bottom" />
        <span className="lfold-back-bottom" />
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

/**
 * Runs while the page is read, before anything shows. The phone app covers the page with its own
 * still screen until the page has loaded, so the folding starts then and not before. A page that
 * loads again later in the same visit (a tap on a reminder, back from a payment) skips it.
 */
const START_IN_PHONE_APP = `(function(){
  var c=document.documentElement.classList;
  try{if(sessionStorage.getItem("lettie-opened")){c.add("lsplash-skip");return}sessionStorage.setItem("lettie-opened","1")}catch(e){}
  addEventListener("load",function(){c.add("lsplash-go")});
})()`;

/** Opening screen of the installed app (home-screen icon) and the phone app. Hidden in a normal browser tab. */
export function LettieSplash({ phoneApp }: { phoneApp?: boolean }) {
  return useFirstOpen() ? (
    <>
      {phoneApp && <script dangerouslySetInnerHTML={{ __html: START_IN_PHONE_APP }} />}
      <div className={phoneApp ? "lsplash lsplash-phone" : "lsplash"} aria-hidden="true">
        <LettieFold size={128} />
      </div>
    </>
  ) : null;
}
