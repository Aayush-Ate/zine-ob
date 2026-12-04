import { useEffect, useState } from "react";

/** Theme classes that paint a dark surface, in the order `App` applies them. */
const DARK_CLASSES = ["dark", "catppuccin", "carbon", "vercel", "ghosty"] as const;

function parseColor(value: string): [number, number, number] | null {
  const hex = value.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const full =
      hex[1].length === 3
        ? hex[1]
            .split("")
            .map((part) => part + part)
            .join("")
        : hex[1];
    const int = Number.parseInt(full, 16);
    return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
  }

  const rgb = value.trim().match(/rgba?\(([^)]+)\)/i);
  if (rgb) {
    const [r, g, b] = rgb[1].split(/[\s,/]+/).map((part) => Number.parseFloat(part));
    if ([r, g, b].every((channel) => Number.isFinite(channel))) return [r, g, b];
  }

  return null;
}

function isDarkColor(value: string) {
  const rgb = parseColor(value);
  if (!rgb) return false;
  const [r, g, b] = rgb.map((channel) => {
    const ratio = channel / 255;
    return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.4;
}

/**
 * Whether the surface behind a note is dark. The theme is applied as a class on
 * `<html>`, so this must read that element — reading `<body>` always answered
 * "light" and left the backdrop and diagrams in light colours on dark themes.
 */
export function readIsDark(): boolean {
  if (typeof document === "undefined") return false;
  const root = document.documentElement;
  if (DARK_CLASSES.some((name) => root.classList.contains(name))) return true;
  if (root.classList.contains("custom")) {
    return isDarkColor(getComputedStyle(root).getPropertyValue("--bg"));
  }
  return false;
}

/** Reactive form of {@link readIsDark}; re-reads when the theme changes. */
export function useIsDark(dependency?: unknown): boolean {
  const [isDark, setIsDark] = useState(readIsDark);

  useEffect(() => {
    setIsDark(readIsDark());
    const observer = new MutationObserver(() => setIsDark(readIsDark()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style"],
    });
    return () => observer.disconnect();
  }, [dependency]);

  return isDark;
}
