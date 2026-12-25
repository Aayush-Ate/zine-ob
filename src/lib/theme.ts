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

function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map((channel) => {
    const ratio = channel / 255;
    return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isDarkColor(value: string) {
  const rgb = parseColor(value);
  return rgb ? luminance(rgb) < 0.4 : false;
}

/** The chosen colour, shaded only as far as WCAG AA needs against `background`. */
export function readable(colour: string, background: string) {
  const from = parseColor(colour);
  const behind = parseColor(background);
  if (!from || !behind) return colour;
  const base = luminance(behind);
  const target = base < 0.18 ? 255 : 0;
  let rgb: number[] = from;
  for (let step = 1; step <= 20; step++) {
    const own = luminance(rgb);
    if ((Math.max(own, base) + 0.05) / (Math.min(own, base) + 0.05) >= 4.5) break;
    rgb = from.map((channel) => Math.round(channel + ((target - channel) * step) / 20));
  }
  return `#${rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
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
