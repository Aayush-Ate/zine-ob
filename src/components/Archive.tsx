import React from "react";
import { Note, Vault, SidebarSection } from "../lib/types";
import {
  Plus,
  FileText,
  PenTool,
  Folder,
  Network,
  Share2,
  Archive as ArchiveIcon,
  Settings,
  HelpCircle,
  UserCircle,
  ChevronDown,
  Puzzle,
  Monitor,
  Trash2,
} from "lucide-react";

interface ArchiveProps {
  notes: Note[];
  vaults: Vault[];
  selectedVaultId: string;
  selectedNoteId: string;
  activeSection: SidebarSection;
  onSelectVault: (id: string) => void;
  onSelectNote: (id: string) => void;
  onSelectSection: (section: SidebarSection) => void;
  onNewNote: () => void;
  onDeleteNote?: (id: string) => void;
  onArchiveNote?: (id: string) => void;
  onDeleteVault?: (id: string) => void;
  onPreviewVault?: (id: string) => void;
}

export const Archive: React.FC<ArchiveProps> = ({
  notes,
  vaults,
  selectedVaultId,
  selectedNoteId,
  activeSection,
  onSelectVault,
  onSelectNote,
  onSelectSection,
  onNewNote,
  onDeleteNote,
  onArchiveNote,
  onDeleteVault,
  onPreviewVault,
}) => {
  const filteredNotes = notes.filter(
    (n) =>
      n.vaultId === selectedVaultId &&
      !n.archived &&
      (n.noteType ?? "note") !== "drawing",
  );
  const drawingNotes = notes.filter(
    (n) =>
      n.vaultId === selectedVaultId &&
      !n.archived &&
      (n.noteType ?? "note") === "drawing",
  );

  const navItems: {
    id: SidebarSection;
    icon: React.ReactNode;
    label: string;
  }[] = [
    { id: "all-notes", icon: <FileText size={18} />, label: "All Notes" },
    { id: "drawings", icon: <PenTool size={18} />, label: "Drawings" },
    { id: "folders", icon: <Folder size={18} />, label: "Folders" },
    { id: "graph", icon: <Network size={18} />, label: "Graph View" },
    { id: "plugins", icon: <Puzzle size={18} />, label: "Plugins" },
    { id: "shared", icon: <Share2 size={18} />, label: "Shared" },
    { id: "archived", icon: <ArchiveIcon size={18} />, label: "Archived" },
    { id: "settings", icon: <Settings size={18} />, label: "Settings" },
  ];

  const footerItems: {
    id: SidebarSection;
    icon: React.ReactNode;
    label: string;
  }[] = [
    { id: "support", icon: <HelpCircle size={18} />, label: "Support" },
    { id: "account", icon: <UserCircle size={18} />, label: "Account" },
  ];

  return (
    <div className="flex flex-col h-full p-4">
      {/* Header */}
      <div className="mb-6 px-2">
        <h1 className="text-lg font-bold text-ink">Aayush Ate</h1>
        <p className="text-[10px] uppercase tracking-wider text-muted font-bold">
          LIFE MANUALS
        </p>
      </div>

      {/* New Document Button */}
      <button onClick={onNewNote} className="w-full mb-6 py-3 bg-accent text-white rounded-lg hover:bg-accent-hover transition-colors font-medium flex items-center justify-center gap-2">
        <Plus size={16} /> New Document
      </button>

      {/* Navigation List */}
      <nav className="flex-1 space-y-1 overflow-y-auto no-scrollbar">
        {navItems.map((item) => (
          <div
            key={item.id}
            onClick={() => onSelectSection(item.id)}
            className={`sidebar-item ${activeSection === item.id ? "active" : ""}`}
          >
            {item.icon}
            <span>{item.label}</span>
          </div>
        ))}

        {/* Vaults / Collections */}
        <div className="mt-8 pt-4 border-t border-line">
          <div className="flex items-center justify-between px-4 mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
              VAULTS
            </span>
            <ChevronDown size={12} className="text-muted" />
          </div>
          {vaults.map((vault) => (
            <div
              key={vault.id}
              onClick={() => {
                onSelectVault(vault.id);
                onSelectSection("all-notes");
              }}
              className={`sidebar-item group ${selectedVaultId === vault.id && activeSection === "all-notes" ? "text-ink font-semibold" : ""}`}
            >
              <div
                className={`w-2 h-2 rounded-full ${selectedVaultId === vault.id && activeSection === "all-notes" ? "bg-accent" : "bg-muted/30"}`}
              />
              <span className="truncate flex-1">{vault.name}</span>
              <div className="flex items-center gap-1">
                {onPreviewVault && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onPreviewVault(vault.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 hover:bg-ink/5 rounded transition-all text-muted hover:text-accent"
                    title="System Preview"
                  >
                    <Monitor size={12} />
                  </button>
                )}
                {onDeleteVault && vault.id !== "vault-local" && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteVault(vault.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-50 rounded transition-all text-muted hover:text-red-500"
                    title="Delete vault"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Notes in Current Vault */}
        {activeSection === "all-notes" && (
          <div className="mt-6">
            <div className="px-4 mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
                RECENT
              </span>
            </div>
            {filteredNotes.map((note) => (
              <div
                key={note.id}
                onClick={() => onSelectNote(note.id)}
                className={`sidebar-item text-xs group ${selectedNoteId === note.id ? "bg-accent/10 text-accent" : ""}`}
              >
                <span className="truncate">{note.title}</span>
                <div className="ml-auto flex items-center gap-1">
                  {onArchiveNote && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onArchiveNote(note.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 hover:bg-ink/5 rounded transition-all text-muted hover:text-amber-600"
                      title="Archive file"
                    >
                      <ArchiveIcon size={12} />
                    </button>
                  )}
                  {onDeleteNote && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm("Delete this note file from vault?")) {
                          onDeleteNote(note.id);
                        }
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 hover:bg-ink/5 rounded transition-all text-muted hover:text-red-500"
                      title="Delete file"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeSection === "drawings" && (
          <div className="mt-6">
            <div className="px-4 mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
                Drawing Files
              </span>
            </div>
            {drawingNotes.map((note) => (
              <div
                key={note.id}
                onClick={() => onSelectNote(note.id)}
                className={`sidebar-item text-xs group ${selectedNoteId === note.id ? "bg-accent/10 text-accent" : ""}`}
              >
                <span className="truncate">{note.title}</span>
                <div className="ml-auto flex items-center gap-1">
                  {onArchiveNote && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onArchiveNote(note.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 hover:bg-ink/5 rounded transition-all text-muted hover:text-amber-600"
                      title="Archive file"
                    >
                      <ArchiveIcon size={12} />
                    </button>
                  )}
                  {onDeleteNote && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm("Delete this drawing file from vault?")) {
                          onDeleteNote(note.id);
                        }
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 hover:bg-ink/5 rounded transition-all text-muted hover:text-red-500"
                      title="Delete file"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {drawingNotes.length === 0 && (
              <div className="px-4 py-2 text-[11px] text-muted">
                No drawings in this vault.
              </div>
            )}
          </div>
        )}
      </nav>

      {/* Footer */}
      <div className="mt-auto pt-4 border-t border-line space-y-1">
        {footerItems.map((item) => (
          <div
            key={item.id}
            onClick={() => onSelectSection(item.id)}
            className={`sidebar-item ${activeSection === item.id ? "active" : ""}`}
          >
            {item.icon}
            <span>{item.label}</span>
          </div>
        ))}

        <div className="px-4 py-4 mt-2 bg-bg/50 rounded-xl border border-line/50">
          <p className="text-[9px] text-muted leading-relaxed">
            Inspired by <span className="text-ink font-bold">Dan Hollick</span>{" "}
            & <span className="text-ink font-bold">Obsidian</span>.
          </p>
          <p className="text-[9px] text-accent font-mono mt-1">
            aayushate@gmail.com
          </p>
        </div>
      </div>
    </div>
  );
};
