import React, { useRef, useState } from "react";
import { X, Folder, Upload, Loader2 } from "lucide-react";
import { motion } from "motion/react";

interface VaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string, description: string) => Promise<void> | void;
  onAddExisting: (payload: {
    folderPath?: string;
    name?: string;
    description?: string;
    files?: Array<{ path: string; content: string }>;
  }) => Promise<void> | void;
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
  const [selectedFiles, setSelectedFiles] = useState<
    Array<{ path: string; content: string }>
  >([]);
  const [pickedFolderName, setPickedFolderName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const resetState = () => {
    setName("");
    setDescription("");
    setSelectedFiles([]);
    setPickedFolderName("");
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
      await onCreate(cleanName, description || "A new collection of life manuals.");
      resetState();
    } catch {
      setError("Failed to create vault.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePickFolder = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputFiles = e.target.files;
    if (!inputFiles || inputFiles.length === 0) {
      setSelectedFiles([]);
      setPickedFolderName("");
      return;
    }

    const all = Array.from(inputFiles);
    const mdOnly = all.filter((f) => f.name.toLowerCase().endsWith(".md"));
    if (mdOnly.length === 0) {
      setSelectedFiles([]);
      setPickedFolderName("");
      setError("Selected folder has no .md files.");
      return;
    }

    const files = await Promise.all(
      mdOnly.map(
        (file) =>
          new Promise<{ path: string; content: string }>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve({
                path: (file as File & { webkitRelativePath?: string })
                  .webkitRelativePath || file.name,
                content: String(reader.result ?? ""),
              });
            reader.onerror = () => reject(new Error("Failed to read file"));
            reader.readAsText(file);
          }),
      ),
    );

    const firstPath =
      (mdOnly[0] as File & { webkitRelativePath?: string }).webkitRelativePath ||
      mdOnly[0].name;
    const folderName = firstPath.split("/")[0] || "Imported Vault";
    setPickedFolderName(folderName);
    if (!name.trim()) {
      setName(folderName);
    }
    setError(null);
    if (files.length > 400) {
      setError("Large folder selected. Import may fail; try a smaller batch.");
    }
    setSelectedFiles(files);
  };

  const handleAddExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFiles.length === 0) {
      setError("Please select a folder with markdown files.");
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await onAddExisting({
        name: name.trim() || undefined,
        description: description.trim() || undefined,
        files: selectedFiles,
      });
      resetState();
    } catch {
      setError("Failed to add existing vault folder.");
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
        className="absolute inset-0 bg-ink/40 backdrop-blur-sm"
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
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-widest transition-colors ${
              mode === "create"
                ? "bg-accent text-bg"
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
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-widest transition-colors ${
              mode === "add-existing"
                ? "bg-accent text-bg"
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
            <label className="block text-[10px] font-bold uppercase tracking-widest text-muted mb-1.5">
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
              <label className="block text-[10px] font-bold uppercase tracking-widest text-muted mb-1.5">
                Existing Vault Folder
              </label>
              <input
                ref={folderInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handlePickFolder}
                {...({ webkitdirectory: "true", directory: "true" } as any)}
              />
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 p-4 border-2 border-dashed border-line rounded-xl hover:border-accent hover:text-accent transition-all group"
              >
                <Upload size={18} className="text-muted group-hover:text-accent" />
                <span className="text-xs font-bold uppercase tracking-widest">
                  Add Existing Vault Folder
                </span>
              </button>
              <p className="text-[10px] text-muted mt-1">
                {selectedFiles.length > 0
                  ? `Selected: ${pickedFolderName || "folder"} (${selectedFiles.length} .md files)`
                  : "Choose folder containing markdown files (.md)."}
              </p>
            </div>
          )}

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-widest text-muted mb-1.5">
              Description (Optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                mode === "create"
                  ? "What's inside this vault?"
                  : "Optional description for this imported vault"
              }
              className="w-full bg-bg border border-line rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none transition-all h-24 resize-none"
            />
          </div>

          {mode === "add-existing" && (
            <div className="w-full flex items-center gap-2 p-3 border border-dashed border-line rounded-xl text-muted">
              <Upload size={16} />
              <p className="text-[10px] uppercase tracking-widest font-bold">
                Registers existing folder and loads its `.md` files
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
              className="flex-1 px-4 py-2.5 rounded-xl border border-line text-sm font-bold uppercase tracking-widest hover:bg-bg transition-colors"
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2.5 rounded-xl bg-accent text-bg text-sm font-bold uppercase tracking-widest hover:bg-accent/90 transition-colors"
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
                "Add Existing Folder"
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
