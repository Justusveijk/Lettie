/**
 * Lettie's mark (logo C, "brief met markeerstift"): a letter with a folded corner and one line
 * highlighted in lime. Says: we read your post and mark what matters. Decorative next to the
 * word "Lettie", so it is hidden from screen readers.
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
      <path d="M19 12h19l9 9v31a2 2 0 0 1-2 2H19a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2z" fill="#fff" />
      <path d="M38 12v7a2 2 0 0 0 2 2h7z" fill="#c9cfe0" />
      <rect x="22" y="26" width="17" height="3.2" rx="1.6" fill="#c9cfe0" />
      <rect x="20" y="33" width="26" height="7" rx="1.5" fill="#e4ff3a" />
      <rect x="22.5" y="35.3" width="19" height="2.6" rx="1.3" fill="#16214f" />
      <rect x="22" y="45" width="14" height="3.2" rx="1.6" fill="#c9cfe0" />
    </svg>
  );
}

/** Mark plus the word. `pre` is "Vraag " / "Ask " on the website, left out in the app. */
export function LettieLogo({ pre, size = 40 }: { pre?: string; size?: number }) {
  return (
    <>
      <LettieMark size={size} />
      <span className="logo-word">
        {pre && <span className="logo-pre">{pre}</span>}
        Lettie
      </span>
    </>
  );
}
