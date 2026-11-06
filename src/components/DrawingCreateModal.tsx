import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Link2, PenTool } from "lucide-react";
import type { Note } from "../lib/types";

interface DrawingCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  notes: Note[];
  onConfirm: (opts: { title: string; linkToNoteId: string | null }) => void;
}

export const DrawingCreateModal: React.FC<DrawingCreateModalProps> = ({
  isOpen,
  onClose,
  notes,
  onConfirm,
}) => {
  const [title, setTitle] = useState("Untitled Drawing");
  const [wantsLink, setWantsLink] = useState<boolean | null>(null);
  const [linkedNoteId, setLinkedNoteId] = useState("");

  const linkableNotes = notes.filter(
    (n) => !n.archived && (n.noteType ?? "note") !== "drawing",
  );

  const handleCreate = () => {
    if (wantsLink === null) return;
    onConfirm({
      title: title.trim() || "Untitled Drawing",
      linkToNoteId: wantsLink ? linkedNoteId || null : null,
    });
    setTitle("Untitled Drawing");
    setWantsLink(null);
    setLinkedNoteId("");
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-paper border border-line rounded-2xl shadow-2xl w-full max-w-md p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-accent">
                <PenTool size={18} />
                <h2 className="text-lg font-serif font-bold text-ink">New Canvas</h2>
              </div>
              <button type="button" onClick={onClose} className="p-1 hover:bg-bg rounded-lg text-muted">
                <X size={18} />
              </button>
            </div>

            <p className="text-sm text-muted mb-4">
              Excalidraw toolbar will open on the infinite canvas. You can embed the drawing into a note for PDF export.
            </p>

            <label className="text-[10px] font-bold uppercase tracking-widest text-muted block mb-1">
              Canvas title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-bg border border-line rounded-xl px-3 py-2 text-sm outline-none focus:border-accent mb-5"
            />

            <p className="text-[10px] font-bold uppercase tracking-widest text-muted mb-2 flex items-center gap-1">
              <Link2 size={12} /> Link to a note?
            </p>
            <p className="text-xs text-muted mb-3">
              If yes, saves a PNG preview into that note&apos;s markdown so PDF export includes your drawing.
            </p>

            <div className="flex gap-2 mb-4">
              <button
                type="button"
                onClick={() => setWantsLink(true)}
                className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  wantsLink === true
                    ? "bg-accent text-white border-accent"
                    : "border-line text-muted hover:border-accent/50"
                }`}
              >
                Yes, link to note
              </button>
              <button
                type="button"
                onClick={() => {
                  setWantsLink(false);
                  setLinkedNoteId("");
                }}
                className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  wantsLink === false
                    ? "bg-accent text-white border-accent"
                    : "border-line text-muted hover:border-accent/50"
                }`}
              >
                Standalone canvas
              </button>
            </div>

            {wantsLink === true && (
              <select
                value={linkedNoteId}
                onChange={(e) => setLinkedNoteId(e.target.value)}
                className="w-full bg-bg border border-line rounded-xl px-3 py-2 text-sm outline-none focus:border-accent mb-4"
              >
                <option value="">Select a note…</option>
                {linkableNotes.map((note) => (
                  <option key={note.id} value={note.id}>
                    {note.title}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={handleCreate}
              disabled={wantsLink === null || (wantsLink === true && !linkedNoteId)}
              className="w-full primary-button py-2.5 disabled:opacity-50"
            >
              Create canvas
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
