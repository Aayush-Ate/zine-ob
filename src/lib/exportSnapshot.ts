import type { Note } from "./types";

export type ExportTheme = "light" | "dark";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function collectDocumentStyles() {
  return Array.from(document.styleSheets)
    .map((sheet) => {
      try {
        return Array.from(sheet.cssRules).map((rule) => rule.cssText).join("\n");
      } catch {
        return "";
      }
    })
    .filter(Boolean)
    .join("\n");
}

function sanitizeRenderedBody(root: Element, note: Note) {
  const body = root.querySelector(".zine-body");
  if (!body) return fallbackBody(note);

  const clone = body.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("script, iframe, object, embed, form, input, button, video, audio, link, meta").forEach((node) => node.remove());
  clone.querySelectorAll<HTMLElement>("*").forEach((element) => {
    Array.from(element.attributes).forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim().toLowerCase();
      if (name.startsWith("on") || name === "srcdoc") element.removeAttribute(attribute.name);
      if ((name === "href" || name === "src" || name === "xlink:href") && /^(javascript:|data:text\/html|vbscript:)/.test(value)) {
        element.removeAttribute(attribute.name);
      }
      // Block CSS url() exfiltration + scriptable SVG data-URIs in style/src
      if (name === "style" && /url\s*\(|expression\s*\(|behaviour\s*:/.test(value)) {
        element.removeAttribute(attribute.name);
      }
      if (name === "src" && /^data:image\/svg\+xml/i.test(attribute.value.trim())) {
        element.removeAttribute(attribute.name);
      }
    });
  });
  return clone.innerHTML.trim() || fallbackBody(note);
}

function fallbackBody(note: Note) {
  return `<pre class="fallback-markdown">${escapeHtml(note.content || "No note content to export.")}</pre>`;
}

export function buildObsidianExportHtml(opts: {
  elementId: string;
  note: Note;
  vaultName: string;
  theme: ExportTheme;
  /** Opt-in: include full app stylesheet. Default false — curated export CSS only. */
  includeAppStyles?: boolean;
}) {
  const root = document.getElementById(opts.elementId);
  const dark = opts.theme === "dark";
  const body = root ? sanitizeRenderedBody(root, opts.note) : fallbackBody(opts.note);
  // Physics/UX unchanged: previously inlined the entire app stylesheet here,
  // which inverted specificity, bloated exports to MBs, and crashed
  // html2canvas on Tailwind v4 oklch()/color-mix. Curated CSS below is enough
  // for printToPDF; opt-in only when caller explicitly needs app rules.
  const styles = opts.includeAppStyles ? collectDocumentStyles() : "";
  const tags = (opts.note.tags || []).filter((tag) => tag && tag !== "Draft").map((tag) => `<span class="tag">#${escapeHtml(tag)}</span>`).join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="generator" content="Zine export" />
  <title>${escapeHtml(opts.note.title || "Untitled Note")}</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.css" />
  <style>
    :root { color-scheme: ${dark ? "dark" : "light"}; --bg: ${dark ? "#161616" : "#e7e4dd"}; --paper: ${dark ? "#1e1e1e" : "#f4f1ea"}; --ink: ${dark ? "#dcddde" : "#22201d"}; --muted: ${dark ? "#999999" : "#6f6b65"}; --accent: ${dark ? "#7f6df2" : "#2c55d4"}; --line: ${dark ? "#333333" : "#aaa7a0"}; }
    @page { size: A4; margin: 18mm 16mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; min-height: 100%; background: var(--bg); color: var(--ink); }
    body { font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; line-height: 1.7; }
    .export-page { max-width: 860px; margin: 0 auto; padding: 72px 56px; background: var(--paper); min-height: 100vh; }
    .export-kicker { display: flex; gap: 10px; align-items: center; color: var(--accent); font-size: 11px; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; }
    .export-kicker .dot { width: 4px; height: 4px; border-radius: 50%; background: var(--accent); opacity: .45; }
    .export-title { margin: 24px 0 10px; color: var(--ink); font: 700 clamp(36px, 6vw, 64px)/1.08 Newsreader, Georgia, serif; letter-spacing: -.025em; }
    .export-meta { margin: 0; color: var(--muted); font-size: 12px; }
    .export-tags { display: flex; flex-wrap: wrap; gap: 7px; margin: 22px 0 48px; }
    .tag { border: 1px solid ${dark ? "rgba(127,109,242,0.35)" : "rgba(44,85,212,0.35)"}; border-radius: 0; padding: 4px 9px; color: var(--accent); font-size: 11px; font-family: 'JetBrains Mono', monospace; letter-spacing: .08em; }
    .zine-body { color: var(--ink); font-size: 16px; }
    .zine-body h1, .zine-body h2, .zine-body h3, .zine-body h4 { color: var(--ink); font-family: Newsreader, Georgia, serif; line-height: 1.2; break-after: avoid; }
    .zine-body h1 { margin: 2.2em 0 .7em; font-size: 2.2em; }
    .zine-body h2 { margin: 1.9em 0 .6em; font-size: 1.7em; }
    .zine-body h3 { margin: 1.6em 0 .5em; font-size: 1.35em; }
    .zine-body p { margin: 0 0 1.1em; }
    .zine-body ul, .zine-body ol { padding-left: 1.5em; margin: 0 0 1.1em; }
    .zine-body li { margin: .25em 0; }
    .zine-body a { color: var(--accent); }
    .zine-body blockquote { margin: 1.5em 0; padding: .7em 1em; border-left: 3px solid var(--accent); border-radius: 0; background: ${dark ? "rgba(127,109,242,0.08)" : "rgba(44,85,212,0.07)"}; color: var(--muted); }
    .zine-body pre { overflow-x: auto; padding: 16px; border: 1px solid var(--line); border-radius: 10px; background: ${dark ? "#161616" : "#f3f3f1"}; color: var(--ink); font: 13px/1.6 "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace; break-inside: avoid; }
    .zine-body :not(pre) > code { padding: .15em .35em; border-radius: 4px; background: ${dark ? "#383838" : "#eeeeeb"}; font: .9em "JetBrains Mono", ui-monospace, monospace; }
    .zine-body img { display: block; max-width: 100%; height: auto; margin: 1.5em auto; border-radius: 10px; }
    .zine-body table { width: 100%; border-collapse: collapse; margin: 1.5em 0; break-inside: avoid; }
    .zine-body th, .zine-body td { padding: 8px 10px; border: 1px solid var(--line); text-align: left; }
    .zine-body th { background: ${dark ? "rgba(127,109,242,0.10)" : "rgba(44,85,212,0.08)"}; }
    .zine-body hr { margin: 2.5em 0; border: 0; border-top: 1px solid var(--line); }
    .fallback-markdown { white-space: pre-wrap; }
    ${styles}
    @media print { body { background: var(--paper); } .export-page { max-width: none; min-height: auto; padding: 0; } .no-print, footer { display: none !important; } }
  </style>
</head>
<body>
  <article class="export-page">
    <header>
      <div class="export-kicker"><span>${escapeHtml(opts.note.date || "")}</span><span class="dot"></span><span>${escapeHtml(opts.vaultName)}</span></div>
      <h1 class="export-title">${escapeHtml(opts.note.title || "Untitled Note")}</h1>
      <p class="export-meta">${Math.max(1, Math.ceil((opts.note.content || "").split(/\s+/).filter(Boolean).length / 200))} min read</p>
      <div class="export-tags">${tags}</div>
    </header>
    <main class="zine-body">${body}</main>
  </article>
</body>
</html>`;
}
