import { LettieMarkOnOpen } from "./logo-fold";

/**
 * Lettie's mark: a letter with a cut corner, highlighted in lime along its left and bottom edge so
 * the highlighter forms the L of Lettie. Decorative next to the word "Lettie", so it is hidden
 * from screen readers. The PNG icons in public/icons and src/app/favicon.ico use the same shapes.
 */
export function LettieMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="64" height="64" rx="15" fill="#16214f" />
      <path d="M18 9h8v35h23v8a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3V12a3 3 0 0 1 3-3z" fill="#e4ff3a" />
      <path d="M29 9h8l12 12v20H29z" fill="#fff" />
    </svg>
  );
}

/** Mark plus the word. `pre` is "Vraag " / "Ask " on the website, left out in the app. */
export function LettieLogo({ pre, size = 40 }: { pre?: string; size?: number }) {
  return (
    <>
      <LettieMarkOnOpen size={size} />
      <span className="logo-word">
        {pre && <span className="logo-pre">{pre}</span>}
        Lettie
      </span>
    </>
  );
}
