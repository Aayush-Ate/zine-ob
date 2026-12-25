import React, { useState } from "react";
import { X, Folder, Upload, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { errorText, pickFolder } from "../lib/desktop";

interface VaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string, description: string) => Promise<void>;
  onAddExisting: (dir: string, name: string, description: string) => Promise<void>;
}

export const VaultModal: React.FC<VaultModalProps> = ({
  isOpen,
  onClose,
  onCreate,
  onAddExisting,
}) => {
  const [mode, setMode] = useState<"create" | "add-existing">("create");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [folder, setFolder] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetState = () => {
    setName("");
    setDescription("");
    setFolder("");
    setIsSubmitting(false);
    setError(null);
    setMode("create");
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Vault name is required.");
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await onCreate(cleanName, description.trim());
      resetState();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePickFolder = async () => {
    const picked = await pickFolder();
    if (picked) {
      setFolder(picked);
      setError(null);
    }
  };

  const handleAddExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folder) {
      setError("Choose a folder first.");
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await onAddExisting(folder, name.trim(), description.trim());
      resetState();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={handleClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      />

      <motion.div 
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 20 }}
        className="relative w-full max-w-md bg-paper rounded-2xl shadow-2xl border border-line overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-line flex items-center justify-between">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Folder size={20} className="text-accent" />
            Vault Setup
          </h2>
          <button onClick={handleClose} className="text-muted hover:text-ink">
            <X size={20} />
          </button>
        </div>

        <div className="px-6 pt-4 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setMode("create");
              setError(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              mode === "create"
                ? "bg-accent text-white"
                : "bg-bg text-muted hover:text-ink"
            }`}
          >
            Create Vault
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("add-existing");
              setError(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              mode === "add-existing"
                ? "bg-accent text-white"
                : "bg-bg text-muted hover:text-ink"
            }`}
          >
            Add Existing
          </button>
        </div>

        <form
          onSubmit={mode === "create" ? handleCreate : handleAddExisting}
          className="p-6 space-y-4"
        >
          <div>
            <label className="block text-[11px] font-bold text-muted mb-1.5">
              Vault Name {mode === "create" ? "" : "(Optional)"}
            </label>
            <input
              autoFocus
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                mode === "create"
                  ? "e.g., Engineering Manuals"
                  : "Optional custom name"
              }
              className="w-full bg-bg border border-line rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none transition-all"
              required={mode === "create"}
            />
          </div>

          {mode === "add-existing" && (
            <div>
              <label className="block text-[11px] font-bold text-muted mb-1.5">
                Existing Vault Folder
              </label>
              <button
                type="button"
                onClick={handlePickFolder}
                className="w-full flex items-center justify-center gap-2 p-4 border-2 border-dashed border-line rounded-xl hover:border-accent hover:text-accent transition-all group"
              >
                <Upload size={18} className="text-muted group-hover:text-accent" />
                <span className="text-xs font-bold">
                  {folder ? "Choose a different folder" : "Choose folder"}
                </span>
              </button>
              <p className="text-[10px] text-muted mt-1">
                {folder || "Choose a folder of Markdown files, such as an Obsidian vault."}
              </p>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-muted mb-1.5">
              Description (Optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                mode === "create"
                  ? "What's inside this vault?"
                  : "Optional description"
              }
              className="w-full bg-bg border border-line rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none transition-all h-24 resize-none"
            />
          </div>

          {mode === "add-existing" && (
            <div className="w-full flex items-center gap-2 p-3 border border-dashed border-line rounded-xl text-muted">
              <Upload size={16} />
              <p className="text-[11px] font-bold">
                Opens the folder in place. Nothing is copied.
              </p>
            </div>
          )}

          {error && (
            <p className="text-xs text-red-500 font-medium">{error}</p>
          )}

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 px-4 py-2.5 rounded-xl border border-line text-sm font-bold hover:bg-bg transition-colors"
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2.5 rounded-xl bg-accent text-white text-sm font-bold hover:bg-accent/90 transition-colors"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin" />
                  Saving
                </span>
              ) : mode === "create" ? (
                "Create Vault"
              ) : (
                "Open vault"
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
