/** When the logo starts to build itself, and how long that takes (seconds). */
const EMPTY = 0.3;
const FOLD = 2.1;
/** Milliseconds from the first empty frame until the finished logo has been there for a moment. */
export const OPENING_TIME = (EMPTY + FOLD + 0.35) * 1000;

/** The same rules as src/components/logo-fold.css on the website; tests/opening.test.ts keeps them equal. */
export const FOLD_CSS = `.lfold {
  --fold-time: 1.7s;
  position: relative;
  display: inline-block;
  flex: none;
  overflow: hidden;
  width: calc(var(--u) * 64);
  height: calc(var(--u) * 64);
  border-radius: calc(var(--u) * 15);
  background: #16214f;
}

.lfold * {
  position: absolute;
  display: block;
  animation-duration: var(--fold-time);
  animation-delay: calc(var(--fold-at, 0) * -1s);
  animation-fill-mode: both;
}

.lfold-stage {
  inset: 0;
  transform-origin: calc(var(--u) * 26.5) calc(var(--u) * 37.5);
  animation-name: lfold-stage;
}

/*
  The sheet with every edge folded, and on top of it the sheet as it was before each fold. Each one
  leaves the moment its edge starts to fold, so no seams show beforehand. Only opacity and transform
  move in this file: Safari on the iPhone does not follow sizes and clip-paths that change halfway.
*/
.lfold-sheet {
  left: calc(var(--u) * 15);
  top: calc(var(--u) * 9);
  width: calc(var(--u) * 34);
  height: calc(var(--u) * 46);
  background: #fff;
  clip-path: polygon(0 0, calc(100% - var(--u) * 12) 0, 100% calc(var(--u) * 12), 100% 100%, 0 100%);
}

/* before the bottom folds */
.lfold-sheet-3 {
  height: calc(var(--u) * 57);
  animation-name: lfold-sheet-3;
}

/* before the left side folds */
.lfold-sheet-2 {
  left: calc(var(--u) * 4);
  width: calc(var(--u) * 45);
  height: calc(var(--u) * 57);
  animation-name: lfold-sheet-2;
}

/* before the corner folds: the whole sheet */
.lfold-sheet-1 {
  left: calc(var(--u) * 4);
  width: calc(var(--u) * 45);
  height: calc(var(--u) * 57);
  clip-path: none;
  animation-name: lfold-sheet-1;
}

.lfold-corner {
  left: calc(var(--u) * 37);
  top: calc(var(--u) * 9);
  width: calc(var(--u) * 12);
  height: calc(var(--u) * 12);
  background: #fff;
  clip-path: polygon(0 0, 100% 0, 100% 100%);
  animation-name: lfold-corner;
}

.lfold-left-out {
  left: calc(var(--u) * 4);
  top: calc(var(--u) * 9);
  width: calc(var(--u) * 11.1);
  height: calc(var(--u) * 57);
  background: #fff;
  transform-origin: 100% 50%;
  animation-name: lfold-left-out;
}

.lfold-left-in {
  left: calc(var(--u) * 15);
  top: calc(var(--u) * 9);
  width: calc(var(--u) * 11);
  height: calc(var(--u) * 57);
  background: #e4ff3a;
  transform-origin: 0 50%;
  animation-name: lfold-left-in;
}

/* The left fold without its bottom end, which from then on moves with the bottom edge. */
.lfold-left-done {
  left: calc(var(--u) * 15);
  top: calc(var(--u) * 9);
  width: calc(var(--u) * 11);
  height: calc(var(--u) * 46);
  background: #e4ff3a;
  animation-name: lfold-from-half;
}

.lfold-bottom-out {
  left: calc(var(--u) * 15);
  top: calc(var(--u) * 54.9);
  width: calc(var(--u) * 34);
  height: calc(var(--u) * 11.1);
  background: #fff;
  transform-origin: 50% 0;
  animation-name: lfold-bottom-out;
}

/* The bottom end of the left fold, which goes along when the bottom edge folds up. */
.lfold-bottom-out i {
  left: 0;
  top: 0;
  width: calc(var(--u) * 11);
  height: 100%;
  background: #e4ff3a;
  animation-name: lfold-from-half;
}

.lfold-bottom-in {
  left: calc(var(--u) * 15);
  top: calc(var(--u) * 44);
  width: calc(var(--u) * 34);
  height: calc(var(--u) * 11);
  background: #e4ff3a;
  transform-origin: 50% 100%;
  animation-name: lfold-bottom-in;
}

.lfold-gap-left,
.lfold-gap-bottom {
  background: #16214f;
}

.lfold-gap-left {
  left: calc(var(--u) * 26);
  top: calc(var(--u) * 8);
  width: calc(var(--u) * 3);
  height: calc(var(--u) * 36);
  transform-origin: 0 50%;
  animation-name: lfold-gap-left;
}

.lfold-gap-bottom {
  left: calc(var(--u) * 26);
  top: calc(var(--u) * 41);
  width: calc(var(--u) * 24);
  height: calc(var(--u) * 3);
  transform-origin: 50% 100%;
  animation-name: lfold-gap-bottom;
}

/* The real logo takes over at the end, so the last frame is exactly the logo. */
.lfold > svg {
  inset: 0;
  animation-name: lfold-final;
}

@keyframes lfold-stage {
  0% { opacity: 0; transform: translate(calc(var(--u) * 5.5), calc(var(--u) * 6)) scale(0.6); animation-timing-function: cubic-bezier(0.2, 0.9, 0.3, 1.2); }
  16%, 28% { opacity: 1; transform: translate(calc(var(--u) * 5.5), calc(var(--u) * -5.5)) scale(0.8); animation-timing-function: cubic-bezier(0.5, 0, 0.3, 1); }
  76%, 100% { opacity: 1; transform: none; }
}

@keyframes lfold-sheet-1 {
  0%, 16% { opacity: 1; }
  16.1%, 100% { opacity: 0; }
}

@keyframes lfold-sheet-2 {
  0%, 26% { opacity: 1; }
  26.1%, 100% { opacity: 0; }
}

@keyframes lfold-sheet-3 {
  0%, 50% { opacity: 1; }
  50.1%, 100% { opacity: 0; }
}

/* A part that stands on its edge is also made invisible: Safari still draws a thin line there. */
@keyframes lfold-corner {
  0%, 16% { opacity: 1; transform: perspective(calc(var(--u) * 90)) rotate3d(1, 1, 0, 0deg); filter: brightness(1); animation-timing-function: ease-in-out; }
  28% { opacity: 1; transform: perspective(calc(var(--u) * 90)) rotate3d(1, 1, 0, 90deg); filter: brightness(0.8); }
  28.1%, 100% { opacity: 0; transform: perspective(calc(var(--u) * 90)) rotate3d(1, 1, 0, 90deg); filter: brightness(0.8); }
}

@keyframes lfold-left-out {
  0%, 26% { opacity: 1; transform: perspective(calc(var(--u) * 60)) rotateY(0deg); filter: brightness(1); animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.6); }
  38% { opacity: 1; transform: perspective(calc(var(--u) * 60)) rotateY(90deg); filter: brightness(0.82); }
  38.1%, 100% { opacity: 0; transform: perspective(calc(var(--u) * 60)) rotateY(90deg); filter: brightness(0.82); }
}

@keyframes lfold-left-in {
  0%, 38% { opacity: 0; transform: perspective(calc(var(--u) * 60)) rotateY(-90deg); filter: brightness(0.8); }
  38.1% { opacity: 1; transform: perspective(calc(var(--u) * 60)) rotateY(-90deg); filter: brightness(0.8); animation-timing-function: cubic-bezier(0.1, 0.4, 0.4, 1); }
  50% { opacity: 1; transform: perspective(calc(var(--u) * 60)) rotateY(0deg); filter: brightness(1); }
  50.1%, 100% { opacity: 0; transform: perspective(calc(var(--u) * 60)) rotateY(0deg); filter: brightness(1); }
}

@keyframes lfold-from-half {
  0%, 50% { opacity: 0; }
  50.1%, 100% { opacity: 1; }
}

@keyframes lfold-bottom-out {
  0%, 50.1% { opacity: 1; transform: perspective(calc(var(--u) * 60)) rotateX(0deg); filter: brightness(1); animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.6); }
  62% { opacity: 1; transform: perspective(calc(var(--u) * 60)) rotateX(90deg); filter: brightness(0.82); }
  62.1%, 100% { opacity: 0; transform: perspective(calc(var(--u) * 60)) rotateX(90deg); filter: brightness(0.82); }
}

@keyframes lfold-bottom-in {
  0%, 62% { opacity: 0; transform: perspective(calc(var(--u) * 60)) rotateX(-90deg); filter: brightness(0.8); }
  62.1% { opacity: 1; transform: perspective(calc(var(--u) * 60)) rotateX(-90deg); filter: brightness(0.8); animation-timing-function: cubic-bezier(0.1, 0.4, 0.4, 1); }
  75%, 100% { opacity: 1; transform: perspective(calc(var(--u) * 60)) rotateX(0deg); filter: brightness(1); }
}

@keyframes lfold-gap-left {
  0%, 77% { transform: scaleX(0); animation-timing-function: cubic-bezier(0.2, 0.8, 0.3, 1); }
  90%, 100% { transform: scaleX(1); }
}

@keyframes lfold-gap-bottom {
  0%, 77% { transform: scaleY(0); animation-timing-function: cubic-bezier(0.2, 0.8, 0.3, 1); }
  90%, 100% { transform: scaleY(1); }
}

@keyframes lfold-final {
  0%, 90% { opacity: 0; }
  96%, 100% { opacity: 1; }
}`;

/** The parts of LettieFold (src/components/logo-fold.tsx), and the finished logo it ends on. */
const LOGO = `<span class="lfold"><span class="lfold-stage">
<span class="lfold-sheet"></span><span class="lfold-sheet lfold-sheet-3"></span><span class="lfold-sheet lfold-sheet-2"></span><span class="lfold-sheet lfold-sheet-1"></span>
<span class="lfold-corner"></span><span class="lfold-left-out"></span><span class="lfold-bottom-out"><i></i></span><span class="lfold-left-in"></span><span class="lfold-left-done"></span><span class="lfold-bottom-in"></span><span class="lfold-gap-left"></span><span class="lfold-gap-bottom"></span>
</span><svg width="100%" height="100%" viewBox="0 0 64 64"><rect width="64" height="64" fill="#16214f"/><path d="M18 9h8v35h23v8a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3V12a3 3 0 0 1 3-3z" fill="#e4ff3a"/><path d="M29 9h8l12 12v20H29z" fill="#fff"/></svg></span>`;

/**
 * The opening as a small page of its own, inside the app: it needs no internet, so it starts at once.
 * The whole screen is navy, like the launch screen before it, and holds nothing until the paper comes.
 * It stands still until the class "go" is set, when the launch screen is gone.
 */
export const OPENING_PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>
html,body{margin:0;height:100%;background:#16214f;overflow:hidden}
body{display:grid;place-items:center;-webkit-user-select:none;user-select:none}
${FOLD_CSS}
/* whole pixels, so the edges of the parts line up */
.lfold{--u:3px;--fold-time:${FOLD}s;overflow:visible;border-radius:0;background:none}
.lfold *{animation-delay:${EMPTY}s;animation-play-state:paused}
.go .lfold *{animation-play-state:running}
@media (min-width:600px){.lfold{--u:4px}}
@media (prefers-reduced-motion:reduce){.lfold-stage{display:none}.lfold>svg{animation:none}}
</style></head><body>${LOGO}</body></html>`;
