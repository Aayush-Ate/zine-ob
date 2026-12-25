import React, { useEffect, useState } from "react";
import { FolderOpen, PenLine } from "lucide-react";
import { errorText, obsidianVaults, pickFolder } from "../lib/desktop";

interface OnboardingModalProps {
  onOpenFolder: (dir: string) => Promise<void>;
  onDone: () => void;
}

/** First run: the one decision that matters is where the notes are. */
export const OnboardingModal: React.FC<OnboardingModalProps> = ({ onOpenFolder, onDone }) => {
  const [found, setFound] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    obsidianVaults().then(setFound, () => {});
  }, []);

  const open = async (dir: string | null) => {
    if (!dir) return;
    setBusy(true);
    setError("");
    try {
      await onOpenFolder(dir);
      onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  const option = "flex w-full items-center gap-4 rounded-xl border border-line bg-bg px-4 py-3.5 text-left transition-colors hover:border-accent disabled:opacity-50";

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <section role="dialog" aria-labelledby="welcome-title" className="w-full max-w-lg rounded-2xl border border-line bg-paper p-9 shadow-2xl">
        <h2 id="welcome-title" className="font-serif text-4xl leading-tight">Where are your notes?</h2>
        <p className="mt-3 mb-7 text-sm leading-relaxed text-muted">
          Zine works on ordinary folders of Markdown files. It opens them in place, so Obsidian and Zine can share a vault.
        </p>
        <div className="space-y-2.5">
          {found.map((dir) => (
            <button key={dir} type="button" disabled={busy} className={option} onClick={() => void open(dir)}>
              <FolderOpen size={20} className="shrink-0 text-accent" />
              <span className="min-w-0">
                <b className="block truncate text-sm">Open {dir.split("/").pop()}</b>
                <small className="block truncate text-xs text-muted">Obsidian vault in {dir}</small>
              </span>
            </button>
          ))}
          <button type="button" disabled={busy} className={option} onClick={async () => void open(await pickFolder())}>
            <FolderOpen size={20} className="shrink-0 text-muted" />
            <b className="text-sm">Choose a folder</b>
          </button>
          <button type="button" disabled={busy} className={option} onClick={onDone}>
            <PenLine size={20} className="shrink-0 text-muted" />
            <b className="text-sm">Start writing in a new vault</b>
          </button>
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-red-400">{error}</p>}
      </section>
    </div>
  );
};
