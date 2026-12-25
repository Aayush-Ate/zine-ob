import { invoke } from "@tauri-apps/api/core";
import type { Note } from "./types";
import { saveFile } from "./desktop";
import { isDarkColor, readable } from "./theme";
import { splitFrontmatter } from "./frontmatter";

export type ExportTheme = "light" | "dark" | "freehand";
export type ExportOptions = { layout: Note["layoutType"]; paper: "a4" | "letter"; scale: number };

const PALETTE = {
  // Paper Light and Ink Dark keep their original palette; FreeHand uses Wada's Asagi & Shu.
  light: { paper: "#f9f9f9", ink: "#1a1a1a", muted: "#5f5e66", accent: "#4f46e5", link: "#4f46e5", line: "#e4e4e9", code: "#f1f0f8" },
  dark: { paper: "#1b1e27", ink: "#e4e4e7", muted: "#8a90a4", accent: "#5b58d6", link: "#9593f7", line: "#2b3141", code: "#11151e" },
  freehand: { paper: "#fffcf7", ink: "#2b2b2b", muted: "#5e5955", accent: "#b7282e", link: "#9a2a2a", line: "#d6cfc2", code: "#f1ece1" },
};

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** KaTeX and the app's three text faces, without formats modern browsers do not need. */
function exportCss(includeFonts = true) {
  return Array.from(document.styleSheets)
    .flatMap((sheet) => {
      try {
        return Array.from(sheet.cssRules);
      } catch {
        return [];
      }
    })
    .filter((rule) => {
      const css = rule.cssText;
      return css.startsWith(".katex") ||
        (includeFonts && css.startsWith("@font-face") && /KaTeX_|font-family:\s*"?(Inter|Newsreader|JetBrains Mono|Caveat)"?/.test(css));
    })
    .map((rule) => rule.cssText.replace(/,\s*url\([^)]*\.(?:woff|ttf)['"]?\)\s*format\([^)]+\)/g, ""))
    .join("\n");
}

const lines = (colour: string) =>
  `linear-gradient(${colour} 1px, transparent 1px), linear-gradient(90deg, ${colour} 1px, transparent 1px)`;

/** The paper behind an editorial page: graph paper, or a dotted night sky. */
const TEXTURE = {
  light: { image: lines("#1a1a1a0a"), size: "80px 80px" },
  dark: { image: "radial-gradient(#e4e4e722 1px, transparent 1.5px)", size: "46px 46px" },
  freehand: { image: lines("#dce4e8"), size: "26px 26px" },
};

/** Export the colours and fonts that are actually on screen, including custom themes. */
function livePalette(theme: ExportTheme) {
  const live = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) => live.getPropertyValue(name).trim() || fallback;
  const base = PALETTE[theme];
  const paper = token("--paper", base.paper);
  const ink = token("--ink", base.ink);
  const muted = token("--muted", base.muted);
  const accent = token("--accent", base.accent);
  const line = token("--line", base.line);
  const code = token("--code", base.code);
  return {
    paper, ink, muted, accent, line, code,
    link: readable(accent, paper),
    sans: `${token("--font-sans-var", "Inter")}, system-ui, sans-serif`,
    serif: `${token("--font-serif-var", "Newsreader")}, Georgia, serif`,
    mono: `${token("--font-mono-var", '"JetBrains Mono"')}, ui-monospace, Menlo, monospace`,
  };
}

const styles = (theme: ExportTheme, { layout, scale }: ExportOptions) => {
  const c = livePalette(theme);
  return `
.doc { --accent: ${c.accent}; --accent-link: ${c.link}; --code: ${c.code}; --font-mono: ${c.mono};
  --pele-bg: transparent; --pele-fg: ${c.ink}; --pele-line: ${c.muted}; --pele-muted: ${c.muted}; --pele-border: ${c.muted};
  --pele-surface: ${c.code}; --pele-surface-alt: ${c.code}; --pele-accent: ${c.accent}; --pele-font: ${c.sans}; --pele-font-mono: var(--font-mono);
  box-sizing: border-box; max-width: 860px; margin: 0 auto; padding: 18mm 17mm; background: ${c.paper}; color: ${c.ink};
  font: 15px/1.65 ${c.sans}; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.doc * { box-sizing: border-box; }
.doc h1, .doc h2, .doc h3, .doc h4, .doc h5, .doc h6 { font-family: ${c.serif}; font-weight: 700; line-height: 1.2; letter-spacing: -.015em; margin: 1.6em 0 .5em; break-after: avoid; }
.doc h1 { font-size: 2em; } .doc h2 { font-size: 1.55em; } .doc h3 { font-size: 1.28em; } .doc h4, .doc h5, .doc h6 { font-size: 1.08em; }
${theme === "freehand" ? '.doc :is(h1, h2) { font-family: Caveat, "Bradley Hand", cursive; }' : ""}
.doc header { margin-bottom: 2.2em; break-inside: avoid; } .doc header h1 { font-size: 2.6em; margin: .25em 0; } .doc header p { margin: 0; color: ${c.muted}; font-size: 12px; }
.doc p, .doc ul, .doc ol { margin: 0 0 1em; } .doc ul, .doc ol { padding-left: 1.5em; } .doc li { margin: .2em 0; }
.doc a { color: var(--accent-link); } .doc mark { background: color-mix(in srgb, #facc15 40%, transparent); color: inherit; }
.doc blockquote, .doc .callout { margin: 1.3em 0; padding: .8em 1.1em; border: 0; border-left: 1px solid var(--accent-link); border-radius: 6px; background: color-mix(in srgb, var(--accent) 8%, transparent); }
.doc .callout-title { font-weight: 700; margin-bottom: .3em; } .doc blockquote > :last-child, .doc .callout > :last-child { margin-bottom: 0; }
.doc code { font: .88em var(--font-mono); } .doc :not(pre) > code { background: var(--code); padding: .1em .35em; border-radius: 4px; }
.doc pre { margin: 1.2em 0 !important; border: 1px solid ${c.line}; border-radius: 8px; white-space: pre-wrap !important; overflow-wrap: anywhere; } .doc pre code { white-space: pre-wrap !important; }
.doc table { width: 100%; margin: 1.3em 0; border-collapse: collapse; font-size: .92em; } .doc th, .doc td { padding: 7px 10px; border: 1px solid ${c.line}; text-align: left; vertical-align: top; } .doc th { background: var(--code); }
.doc img, .doc svg:not(.katex svg) { max-width: 100%; height: auto; } .doc img { display: block; margin: 1.3em auto; border-radius: 6px; } .doc .pele { text-align: center; margin: 1.5em 0; }
.doc figure { margin: 1.6em 0; } .doc figure img { margin: 0 auto 1em; } .doc figcaption { color: ${c.muted}; font-size: 12px; line-height: 1.55; }
${isDarkColor(c.paper) ? `.doc img[src$=".svg"], .doc img[src^="data:image/svg+xml"] { padding: 14px; background: #f4f1ea; border: 1px solid ${c.line}; border-radius: 8px; }` : ""}
.doc hr { margin: 2.2em 0; border: 0; border-top: 1px solid ${c.line}; }
.doc img, .doc tr, .doc .pele, .doc .katex-display { break-inside: avoid; }
.doc .task-list-item { list-style: none; }
.doc .kanban { display: flex; gap: 12px; margin: 1.3em 0; } .doc .kanban section { flex: 1; padding: 0 12px; border: 1px solid ${c.line}; border-radius: 8px; }
.doc { position: relative; zoom: ${scale / 100}; }
.doc > :not(.motifs) { position: relative; }
${layout === "editorial" ? editorial(theme, c) : ""}`;
};

const editorial = (theme: ExportTheme, c: ReturnType<typeof livePalette>) => `
.doc { font: 16px/1.75 ${c.serif}; background-image: ${TEXTURE[theme].image}; background-size: ${TEXTURE[theme].size}; }
.doc header, .doc > :is(h1, h2) { text-align: center; }
.doc header { margin: 1em 0 3em; } .doc header h1 { font-size: 3.1em; margin: .35em 0 0; text-wrap: balance; }
.doc header p { color: var(--accent-link); font: 600 12px/1.5 ${c.sans}; }
.doc h2 { margin-top: 2em; font-size: 2em; }
.doc blockquote, .doc .callout { margin: 2em 0; padding: 1.6em 1.8em; text-align: center; font-style: italic; border: 0; border-block: 1px solid color-mix(in srgb, var(--accent) 65%, transparent); border-radius: 8px; background: color-mix(in srgb, var(--accent) 5%, transparent); }
.doc :is(blockquote, .callout) :is(ul, ol, pre, table) { text-align: left; }
.doc footer { display: flex; justify-content: center; align-items: center; gap: 14px; margin-top: 4em; padding-top: 2.4em; border-top: 1px solid ${c.line}; font-size: 12px; line-height: 1.5; color: ${c.muted}; break-inside: avoid; }
.doc footer i { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: color-mix(in srgb, var(--accent) 12%, transparent); color: var(--accent-link); font-size: 17px; }
.doc footer b { display: block; color: ${c.ink}; }`;

/** The rendered note, with folded callouts opened so nothing is missing on paper. */
function renderedBody() {
  const body = document.querySelector("#zine-preview-container .zine-body");
  if (!body) throw new Error("Open a note first.");
  const copy = body.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("details").forEach((item) => item.setAttribute("open", ""));
  copy.querySelectorAll("img").forEach((item) => item.removeAttribute("loading"));
  return copy;
}

function page(note: Note, body: HTMLElement, layout: ExportOptions["layout"]) {
  const first = body.firstElementChild;
  if (first?.tagName === "H1" && first.textContent?.trim().toLowerCase() === note.title.trim().toLowerCase()) first.remove();
  const minutes = Math.max(1, Math.ceil(splitFrontmatter(note.content).body.split(/\s+/).length / 200));
  const editorial = layout === "editorial";
  const kicker = editorial ? `${note.date}, ${minutes} min read` : note.date;
  return `<article class="doc"><header><p>${escapeHtml(kicker)}</p><h1>${escapeHtml(note.title)}</h1></header>${body.innerHTML}${
    editorial ? "<footer><i>Z</i><span><b>zine-ob</b></span></footer>" : ""
  }</article>`;
}

async function asDataUrl(src: string) {
  const blob = await (await fetch(src)).blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function inlineExportCss() {
  let css = exportCss();
  const urls = [...new Set(Array.from(css.matchAll(/url\(([^)]+)\)/g), (match) => match[1].replace(/^['"]|['"]$/g, "")))];
  await Promise.all(urls.map(async (url) => {
    const data = await asDataUrl(new URL(url, document.baseURI).href);
    css = css.split(url).join(data);
  }));
  return css;
}

/** One self-contained file: local images, maths styles and fonts are embedded. */
export async function exportHtml(note: Note, theme: ExportTheme, options: ExportOptions) {
  const body = renderedBody();
  await Promise.all(
    Array.from(body.querySelectorAll<HTMLImageElement>('img[src^="asset:"], img[src^="http://asset."]'), async (image) => {
      image.src = await asDataUrl(image.src);
    }),
  );
  body.querySelectorAll("a.wikilink").forEach((link) => link.removeAttribute("href"));
  const assets = `<style>${await inlineExportCss()}</style>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(note.title)}</title>${assets}<style>body{margin:0;background:${livePalette(theme).paper}}${styles(theme, options)}</style></head><body>${page(note, body, options.layout)}</body></html>`;
  return saveFile(`${note.title}.html`, html);
}

/** Put the note where the print stylesheet looks, styled apart from the app. */
async function preparePrint(note: Note, appTheme: ExportTheme, options: ExportOptions) {
  // Normal PDFs print on white, as Obsidian's do: WebKit cannot fill the last sheet with a dark colour.
  const plain = options.layout === "minimal";
  const theme = plain ? "light" : appTheme;
  const white = `.doc { background: #fff; }${appTheme === "dark" ? ` .doc pre, .doc pre * { color: ${PALETTE.light.ink} !important; }` : ""}`;
  let host = document.getElementById("print-root");
  if (!host) {
    host = document.body.appendChild(document.createElement("div"));
    host.id = "print-root";
    host.attachShadow({ mode: "open" });
  }
  // Shadow roots do not see the page's KaTeX rules, so bring them along.
  host.shadowRoot!.innerHTML = `<style>${exportCss(false)}${styles(theme, options)}.doc { background: none; }${plain ? white : ""}</style>${page(note, renderedBody(), options.layout)}`;
  const root = document.documentElement.style;
  const texture = options.layout === "editorial" ? TEXTURE[theme] : null;
  root.setProperty("--print-paper", plain ? "#fff" : PALETTE[theme].paper);
  root.setProperty("--print-texture", texture?.image ?? "none");
  root.setProperty("--print-texture-size", texture?.size ?? "auto");
  await Promise.all(Array.from(host.shadowRoot!.querySelectorAll("img"), (image) => image.decode().catch(() => {})));
  await document.fonts.ready;
}

export async function exportPdf(note: Note, theme: ExportTheme, options: ExportOptions) {
  const previousTitle = document.title;
  document.title = note.title;
  try {
    await preparePrint(note, theme, options);
    return await invoke<string | null>("export_pdf", { name: `${note.title}.pdf`, letter: options.paper === "letter" });
  } finally {
    document.title = previousTitle;
  }
}

export async function printNote(note: Note, theme: ExportTheme = "light") {
  const previousTitle = document.title;
  document.title = note.title;
  try {
    await preparePrint(note, theme, { layout: note.layoutType, paper: "a4", scale: 100 });
    await invoke("print");
  } finally {
    document.title = previousTitle;
  }
}
