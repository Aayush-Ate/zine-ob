import type { Note } from "./types";
import { buildObsidianExportHtml, type ExportTheme } from "./exportSnapshot";

function fileSafeName(name: string) {
  // Unicode-safe: keep letters/numbers (CJK, accents), strip only filesystem-hostile chars
  const base = (name || "Untitled Note").trim().replace(/\s+/g, "_").slice(0, 120);
  return base.replace(/[<>:"/\\|?*\x00-\x1F]/g, "").replace(/_+/g, "_").replace(/^[_.]+|[_.]+$/g, "") || "Untitled_Note";
}

export function downloadNoteAsHtml(opts: {
  elementId: string;
  note: Note;
  vaultName: string;
  exportTheme: ExportTheme;
}) {
  const html = buildObsidianExportHtml({ ...opts, theme: opts.exportTheme });
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileSafeName(opts.note.title)}_${opts.exportTheme}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
