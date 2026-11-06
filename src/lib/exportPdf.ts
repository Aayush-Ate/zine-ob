import type { Note } from "./types";
import { buildObsidianExportHtml, collectDocumentStyles } from "./exportSnapshot";

const THEME_STYLES = {
  light: {
    bg: "#f4f1ea",
    text: "#22201d",
    muted: "#6f6b65",
    codeBg: "#e7e4dd",
    border: "#aaa7a0",
  },
  dark: {
    bg: "#1e1e1e",
    text: "#dcddde",
    muted: "#999999",
    codeBg: "#161616",
    border: "#333333",
  },
} as const;

export function collectPageStyles(): string {
  return collectDocumentStyles();
}

/** Build a print-ready HTML document from the hidden export container (KaTeX already rendered). */
export function buildExportHtmlFromElement(
  elementId: string,
  opts: {
    note: Note;
    title: string;
    date: string;
    vaultName: string;
    theme: "light" | "dark";
  },
): string {
  return buildObsidianExportHtml({
    elementId,
    note: opts.note,
    vaultName: opts.vaultName,
    theme: opts.theme,
  });
}

async function waitForExportAssets(elementId: string, timeoutMs = 8000) {
  const root = document.getElementById(elementId);
  if (!root) return;

  const timeout = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  // Bound fonts.ready — never hang export on a stalled font
  await Promise.race([document.fonts.ready, timeout(timeoutMs)]);

  const images = Array.from(root.querySelectorAll("img"));
  await Promise.race([
    Promise.all(
      images.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete && img.naturalWidth > 0) {
              resolve();
              return;
            }
            const done = () => resolve();
            const timer = window.setTimeout(done, 3000);
            const clear = () => window.clearTimeout(timer);
            img.addEventListener("load", () => { clear(); done(); }, { once: true });
            img.addEventListener("error", () => { clear(); done(); }, { once: true });
            // Prefer decode() when available; never reject
            try {
              const d = (img as HTMLImageElement).decode?.();
              if (d && typeof (d as Promise<void>).then === "function") {
                (d as Promise<void>).then(() => { clear(); done(); }).catch(() => {});
              }
            } catch { /* ignore */ }
          }),
      ),
    ),
    timeout(timeoutMs),
  ]);

  // Allow KaTeX / layout to settle after images decode
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

function cleanupBrowserPdfArtifacts() {
  document
    .querySelectorAll(".html2pdf__overlay, .html2canvas-container")
    .forEach((node) => node.remove());
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Fast PDF: Chromium printToPDF (Electron) or print dialog (browser). */
export async function exportNoteToPdfFast(opts: {
  elementId: string;
  note: Note;
  vaultName: string;
  filename: string;
  theme: "light" | "dark";
}): Promise<{ path?: string; cancelled?: boolean }> {
  await waitForExportAssets(opts.elementId);

  const html = buildExportHtmlFromElement(opts.elementId, {
    note: opts.note,
    title: opts.note.title || "Untitled Note",
    date: opts.note.date || "",
    vaultName: opts.vaultName,
    theme: opts.theme,
  });

  const isElectron = !!(window as Window & { electron?: { invoke: (c: string, p: unknown) => Promise<unknown> } }).electron?.invoke;

  if (isElectron) {
    const result = (await (window as Window & { electron: { invoke: (c: string, p: unknown) => Promise<unknown> } }).electron.invoke(
      "export-pdf",
      {
        html,
        // The export document already contains its own scoped styles. Avoid
        // injecting the whole app stylesheet a second time, which can hide
        // the document with print-only app selectors.
        css: "",
        filename: opts.filename,
        theme: opts.theme,
        title: opts.note.title,
        date: opts.note.date,
        vaultName: opts.vaultName,
      },
    )) as { success?: boolean; cancelled?: boolean; path?: string; error?: string };

    if (result?.cancelled) return { cancelled: true };
    if (!result?.success) throw new Error(result?.error || "PDF export failed");
    return { path: result.path };
  }

  // Browser: single-pass html2pdf (much faster than multi-slice screenshots for math notes)
  const container = document.createElement("div");
  container.style.position = "fixed";
  container.style.left = "-10000px";
  container.style.top = "0";
  container.style.width = "794px";
  container.innerHTML = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
  document.body.appendChild(container);

  try {
    await document.fonts.ready;
    await new Promise((r) => setTimeout(r, 200));

    const html2pdf = (await import("html2pdf.js")).default;
    const worker = html2pdf()
      .set({
        margin: [10, 10, 10, 10],
        filename: opts.filename,
        image: { type: "jpeg", quality: 0.82 },
        html2canvas: {
          scale: 1.25,
          useCORS: true,
          backgroundColor: THEME_STYLES[opts.theme].bg,
          logging: false,
        },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      })
      .from(container)
      .toPdf();

    const blob = (await worker.outputPdf("blob")) as Blob;
    downloadBlob(blob, opts.filename);
  } finally {
    container.remove();
    cleanupBrowserPdfArtifacts();
  }

  return {};
}
