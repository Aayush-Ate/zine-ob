import React from 'react';
import { X, Folder, File, FolderOpen } from 'lucide-react';
import { motion } from 'motion/react';
import { Vault, Note } from '../lib/types';
import { reveal } from '../lib/desktop';

interface SystemPreviewModalProps {
  onClose: () => void;
  onSelectNote: (id: string) => void;
  vault: Vault;
  notes: Note[];
}

/** The vault as the real folder it is. */
export const SystemPreviewModal: React.FC<SystemPreviewModalProps> = ({ onClose, onSelectNote, vault, notes }) => {
  const [folder, setFolder] = React.useState('');
  const inside = notes.filter((note) => note.path.startsWith(folder));
  const names = inside.map((note) => note.path.slice(folder.length).split('/'));
  const folders = [...new Set(names.filter((parts) => parts.length > 1).map(([name]) => name))].sort();
  const files = inside.filter((note) => !note.path.slice(folder.length).includes('/'));

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      />
      <motion.section
        role="dialog"
        aria-label={`Files in ${vault.name}`}
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.97 }}
        className="relative w-full max-w-2xl bg-paper rounded-2xl shadow-2xl border border-line overflow-hidden flex flex-col h-[60vh]"
      >
        <header className="px-5 py-3 border-b border-line flex items-center gap-3">
          <p className="flex-1 truncate text-xs font-mono text-muted" title={vault.dir}>{vault.dir}/{folder}</p>
          <button type="button" onClick={() => void reveal(vault.id)} className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-xs font-medium hover:bg-bg">
            <FolderOpen size={14} /> Show in Finder
          </button>
          <button type="button" onClick={onClose} aria-label="Close" className="text-muted hover:text-ink"><X size={18} /></button>
        </header>

        <div className="flex-1 p-5 overflow-y-auto grid grid-cols-4 content-start gap-x-4 gap-y-6">
          {folder && (
            <button type="button" className="file-tile" onClick={() => setFolder(folder.replace(/[^/]+\/$/, ''))}>
              <span className="text-accent"><Folder size={30} /></span>Back
            </button>
          )}
          {folders.map((name) => (
            <button key={name} type="button" className="file-tile" title={name} onClick={() => setFolder(`${folder}${name}/`)}>
              <span className="text-accent"><Folder size={30} /></span>{name}
            </button>
          ))}
          {files.map((note) => (
            <button key={note.id} type="button" className="file-tile" title={note.path} onClick={() => { onSelectNote(note.id); onClose(); }}>
              <span><File size={30} /></span>{note.path.slice(folder.length)}
            </button>
          ))}
        </div>

        <footer className="px-5 py-2 border-t border-line text-[10px] font-mono text-muted">
          {files.length} notes, {folders.length} folders
        </footer>
      </motion.section>
    </div>
  );
};
