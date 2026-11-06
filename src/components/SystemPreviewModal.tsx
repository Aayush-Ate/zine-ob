import React from 'react';
import { X, Folder, File, ChevronRight, Monitor } from 'lucide-react';
import { motion } from 'motion/react';
import { Vault, Note } from '../lib/types';

interface SystemPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  vault: Vault;
  notes: Note[];
}

export const SystemPreviewModal: React.FC<SystemPreviewModalProps> = ({ isOpen, onClose, vault, notes }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-ink/60 backdrop-blur-md"
      />

      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="relative w-full max-w-2xl bg-[#1a1b1e] rounded-2xl shadow-2xl border border-white/10 overflow-hidden flex flex-col h-[60vh]"
      >
        {/* OS-style Header */}
        <div className="px-6 py-3 bg-[#2a2b2e] border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-[#ff5f56]" />
              <div className="w-3 h-3 rounded-full bg-[#ffbd2e]" />
              <div className="w-3 h-3 rounded-full bg-[#27c93f]" />
            </div>
            <div className="h-4 w-px bg-white/10 mx-2" />
            <div className="flex items-center gap-2 text-xs font-mono text-white/60">
              <Monitor size={14} />
              <span>System Preview: /Users/aayush/Vaults/{vault.name.replace(/\s+/g, '_')}</span>
            </div>
          </div>
          <button onClick={onClose} className="text-white/40 hover:text-white">
            <X size={18} />
          </button>
        </div>

        {/* File Explorer View */}
        <div className="flex-1 flex overflow-hidden">
          {/* Sidebar */}
          <div className="w-48 bg-[#212225] border-r border-white/5 p-4 space-y-4">
            <div className="space-y-1">
              <p className="text-[9px] font-bold uppercase tracking-widest text-white/30 px-2 mb-2">Favorites</p>
              <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-white/5 text-xs text-white">
                <Folder size={14} className="text-blue-400" />
                <span>Documents</span>
              </div>
              <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-white/60 hover:bg-white/5">
                <Folder size={14} className="text-blue-400" />
                <span>Downloads</span>
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="flex-1 p-6 overflow-y-auto no-scrollbar bg-[#1a1b1e]">
            <div className="grid grid-cols-4 gap-6">
              {/* The Vault Folder itself */}
              <div className="flex flex-col items-center gap-2 group cursor-pointer">
                <div className="w-16 h-16 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 group-hover:bg-blue-500/20 transition-all">
                  <Folder size={32} />
                </div>
                <span className="text-[10px] text-white/80 font-medium text-center truncate w-full">.config</span>
              </div>

              {/* Notes as Files */}
              {notes.map(note => (
                <div key={note.id} className="flex flex-col items-center gap-2 group cursor-pointer">
                  <div className="w-16 h-16 rounded-xl bg-white/5 flex items-center justify-center text-white/40 group-hover:bg-white/10 group-hover:text-white transition-all">
                    <File size={32} />
                  </div>
                  <span className="text-[10px] text-white/80 font-medium text-center truncate w-full">
                    {note.title.replace(/\s+/g, '_').toLowerCase()}.md
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Status Bar */}
        <div className="px-6 py-2 bg-[#2a2b2e] border-t border-white/10 flex items-center justify-between text-[9px] font-mono text-white/40">
          <div className="flex items-center gap-4">
            <span>{notes.length + 1} items</span>
            <span>4.2 GB available</span>
          </div>
          <div className="flex items-center gap-2">
            <ChevronRight size={10} />
            <span>Vault_ID: {vault.id}</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
