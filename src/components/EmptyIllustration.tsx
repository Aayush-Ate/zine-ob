import React from "react";

/** Original flat-vector empty state in the unDraw spirit: editable, theme-aware, no asset files. */
export const EmptyIllustration: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg
    viewBox="0 0 240 170"
    role="img"
    aria-label="A stack of notes with a pencil"
    className={className}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <ellipse cx="120" cy="148" rx="84" ry="10" fill="var(--accent)" opacity=".1" />
    <rect x="52" y="34" width="112" height="104" rx="8" fill="var(--paper)" stroke="var(--line)" strokeWidth="2" />
    <rect x="64" y="24" width="112" height="104" rx="8" fill="var(--paper)" stroke="var(--accent)" strokeWidth="2" />
    <rect x="80" y="46" width="58" height="7" rx="3.5" fill="var(--accent)" opacity=".85" />
    <rect x="80" y="62" width="78" height="5" rx="2.5" fill="var(--muted)" opacity=".5" />
    <rect x="80" y="74" width="68" height="5" rx="2.5" fill="var(--muted)" opacity=".5" />
    <rect x="80" y="86" width="74" height="5" rx="2.5" fill="var(--muted)" opacity=".5" />
    <rect x="80" y="98" width="44" height="5" rx="2.5" fill="var(--muted)" opacity=".5" />
    <circle cx="168" cy="116" r="20" fill="var(--accent)" opacity=".14" />
    <path d="M162 122l2-9 12-12 7 7-12 12-9 2z" fill="var(--accent)" />
    <path d="M174 101l3-3a3 3 0 014 0l1 1a3 3 0 010 4l-3 3" fill="var(--ink)" opacity=".75" />
    <path d="M180 42v8M176 46h8" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" opacity=".7" />
    <circle cx="42" cy="70" r="4" fill="var(--accent)" opacity=".35" />
    <circle cx="200" cy="62" r="3" fill="var(--accent)" opacity=".35" />
  </svg>
);
