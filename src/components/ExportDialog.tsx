import React, { useEffect, useRef } from "react";
import type { ExportOptions } from "../lib/exportNote";

interface ExportDialogProps {
  format: "pdf" | "html";
  title: string;
  layout: ExportOptions["layout"];
  onClose: () => void;
  onExport: (options: ExportOptions) => void;
}

/** Paper size and scale are remembered; the style starts as the note's own. */
const remembered = (): Partial<ExportOptions> => {
  try {
    return JSON.parse(localStorage.getItem("zine-export") ?? "{}");
  } catch {
    return {};
  }
};

const field = "mt-1.5 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink";

export const ExportDialog: React.FC<ExportDialogProps> = ({ format, title, layout, onClose, onExport }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const saved = remembered();

  useEffect(() => dialog.current?.showModal(), []);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const options: ExportOptions = {
      layout: data.get("layout") as ExportOptions["layout"],
      paper: (data.get("paper") as ExportOptions["paper"] | null) ?? saved.paper ?? "a4",
      scale: Number(data.get("scale") ?? saved.scale ?? 100),
    };
    localStorage.setItem("zine-export", JSON.stringify({ paper: options.paper, scale: options.scale }));
    onExport(options);
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="export-title"
      className="m-auto w-[360px] rounded-2xl border border-line bg-paper p-6 text-ink shadow-2xl backdrop:bg-black/40"
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <h2 id="export-title" className="text-lg font-semibold">Export {format.toUpperCase()}</h2>
          <p className="truncate text-sm text-muted">{title}</p>
          <p className="mt-1 text-xs text-muted">You'll choose where to save; the dialog starts in Downloads.</p>
        </div>
        <label className="block text-sm font-medium">
          Style
          <select name="layout" defaultValue={layout} className={field}>
            <option value="editorial">Editorial: centred zine</option>
            <option value="minimal">Normal: plain document</option>
          </select>
        </label>
        {format === "pdf" && (
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-medium">
              Paper
              <select name="paper" defaultValue={saved.paper ?? "a4"} className={field}>
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
              </select>
            </label>
            <label className="block text-sm font-medium">
              Scale
              <select name="scale" defaultValue={saved.scale ?? 100} className={field}>
                {[80, 90, 100, 110, 125].map((value) => <option key={value} value={value}>{value}%</option>)}
              </select>
            </label>
          </div>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={() => dialog.current?.close()} className="min-h-[38px] rounded-lg px-4 text-sm text-muted hover:text-ink">Cancel</button>
          <button type="submit" autoFocus className="min-h-[38px] rounded-lg bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover">Export…</button>
        </div>
      </form>
    </dialog>
  );
};
