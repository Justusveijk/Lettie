"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { LettieMark } from "./logo";
import "./logo-fold.css";

type Box = [left: number, top: number, width: number, height: number];

/** A length in units of the logo's 64-unit grid. */
const u = (n: number) => `calc(var(--u) * ${n})`;

/** One flat shape; `from` is the point on the logo's grid that stays put, `moves` are keyframes in logo-fold.css. */
function Piece({ color, box: [left, top, width, height], from, moves, turned }: { color: "paper" | "lime" | "navy" | "corner"; box: Box; from?: [number, number]; moves?: string[]; turned?: boolean }) {
  const style: CSSProperties = { left: u(left), top: u(top), width: u(width), height: u(height) };
  if (from) style.transformOrigin = `${u(from[0] - left)} ${u(from[1] - top)}`;
  if (moves) style.animationName = moves.map((name) => `lfold-${name}`).join(", ");
  if (turned) style.rotate = "45deg";
  return <span className={`lfold-${color}`} style={style} />;
}

/** Pieces that lie over each other but share one see-through colour, or come and go together. */
function Group({ moves, children }: { moves: string; children: ReactNode }) {
  return (
    <span className="lfold-group" style={{ animationName: `lfold-${moves}` }}>
      {children}
    </span>
  );
}

/** The logo folding itself once, ending on the still logo. Decorative, like LettieMark. */
export function LettieFold({ size = 40 }: { size?: number }) {
  return (
    <span className="lfold" aria-hidden="true" style={{ "--u": `${size / 64}px` } as CSSProperties}>
      <span className="lfold-stage">
        {/* The left edge, in two halves that overlap in the middle. It runs on under the paper, so the fold can't open. */}
        <Group moves="left-flap">
          <Piece color="paper" box={[4, 9, 13, 36]} from={[15, 9]} moves={["left-up", "left-spread"]} />
          <Piece color="paper" box={[4, 30, 13, 36]} from={[15, 66]} moves={["left-up", "left-back"]} />
          <Group moves="left-shade">
            <Piece color="navy" box={[2, 7, 15, 38]} from={[15, 9]} moves={["left-up", "left-spread"]} />
            <Piece color="navy" box={[2, 30, 15, 38]} from={[15, 66]} moves={["left-up", "left-back"]} />
          </Group>
          <Piece color="navy" box={[4, 54.75, 11, 0.5]} from={[15, 55]} moves={["left-up", "bottom-crease"]} />
        </Group>
        {/* The bottom edge, the same way: white, with the lime of the first fold at its left. */}
        <Group moves="strip-flap">
          <Piece color="paper" box={[17, 53, 23, 13]} from={[15, 55]} moves={["bottom-up", "bottom-back"]} />
          <Piece color="paper" box={[26, 53, 23, 13]} from={[49, 55]} moves={["bottom-up", "bottom-spread"]} />
          <Piece color="lime" box={[15, 53, 11, 13]} from={[15, 55]} moves={["bottom-up", "bottom-back"]} />
          <Group moves="bottom-shade">
            <Piece color="navy" box={[13, 53, 27, 15]} from={[15, 55]} moves={["bottom-up", "bottom-back"]} />
            <Piece color="navy" box={[26, 53, 25, 15]} from={[49, 55]} moves={["bottom-up", "bottom-spread"]} />
          </Group>
        </Group>
        <Piece color="paper" box={[15, 50, 34, 16]} from={[49, 50]} moves={["paper-x", "strip"]} />
        <Piece color="paper" box={[15, 9, 34, 46]} from={[49, 9]} moves={["paper-x", "paper-y"]} />
        {/* The corner turns away and is gone: navy that reaches well past the paper grows out of the paper's own corner. */}
        <Piece color="corner" box={[37, 9, 12, 12]} moves={["corner-shade"]} />
        <Piece color="corner" box={[33, 5, 20, 20]} from={[49, 9]} moves={["corner"]} />
        {/* The creases, there from the start. */}
        <Piece color="navy" box={[34.5, 14.75, 17, 0.5]} moves={["corner-crease"]} turned />
        <Piece color="navy" box={[14.75, 9, 0.5, 57]} moves={["left-crease"]} />
        <Piece color="navy" box={[15, 54.75, 34, 0.5]} moves={["bottom-crease"]} />
        {/* The gap of the logo itself lies under the lime, so no white shows between them. */}
        <Piece color="navy" box={[25, 8, 4, 37]} from={[25, 8]} moves={["gap-x"]} />
        <Piece color="navy" box={[25, 41, 25, 4]} from={[25, 45]} moves={["gap-y"]} />
        {/* The lime back of the left edge. */}
        <Piece color="lime" box={[15, 9, 11, 36]} from={[15, 9]} moves={["left-over", "left-back"]} />
        <Piece color="lime" box={[15, 30, 11, 25]} from={[15, 55]} moves={["left-over", "left-spread"]} />
        <Group moves="strip">
          <Piece color="lime" box={[15, 30, 11, 36]} from={[15, 66]} moves={["left-over", "left-spread"]} />
        </Group>
        <Group moves="left-shade">
          <Piece color="navy" box={[14, 7, 12.3, 38]} from={[15, 9]} moves={["left-over", "left-back"]} />
          <Piece color="navy" box={[14, 30, 12.3, 38]} from={[15, 66]} moves={["left-over", "left-spread"]} />
        </Group>
        <Piece color="navy" box={[15, 54.75, 11, 0.5]} moves={["lime-crease"]} />
        {/* The lime back of the bottom edge. */}
        <Piece color="lime" box={[15, 44, 22, 11]} from={[15, 55]} moves={["bottom-over", "bottom-spread"]} />
        <Piece color="lime" box={[27, 44, 22, 11]} from={[49, 55]} moves={["bottom-over", "bottom-back"]} />
        <Group moves="bottom-shade">
          <Piece color="navy" box={[13, 43.7, 24, 12.3]} from={[15, 55]} moves={["bottom-over", "bottom-spread"]} />
          <Piece color="navy" box={[27, 43.7, 24, 12.3]} from={[49, 55]} moves={["bottom-over", "bottom-back"]} />
        </Group>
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
