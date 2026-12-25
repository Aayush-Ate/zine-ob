import React, { useEffect, useMemo, useRef, useState } from "react";
import { Note, Vault, SidebarSection } from "../lib/types";
import {
  Plus,
  FileText,
  PenTool,
  Folder as FolderIcon,
  Network,
  FolderInput,
  Archive as ArchiveIcon,
  Settings,
  HelpCircle,
  UserCircle,
  ChevronRight,
  Puzzle,
  Trash2,
  X,
} from "lucide-react";

interface ArchiveProps {
  userName: string;
  notes: Note[];
  vaults: Vault[];
  selectedVaultId: string;
  selectedNoteId: string;
  activeSection: SidebarSection;
  onSelectVault: (id: string) => void;
  onSelectNote: (id: string) => void;
  onSelectSection: (section: SidebarSection) => void;
  onNewNote: () => void;
  onDeleteNote: (id: string) => void;
  onArchiveNote: (id: string) => void;
  onCloseVault: (id: string) => void;
}

const NAV: { id: SidebarSection; icon: React.ReactNode; label: string }[] = [
  { id: "all-notes", icon: <FileText size={17} />, label: "All Notes" },
  { id: "drawings", icon: <PenTool size={17} />, label: "Drawings" },
  { id: "folders", icon: <FolderIcon size={17} />, label: "Folders" },
  { id: "graph", icon: <Network size={17} />, label: "Graph View" },
  { id: "plugins", icon: <Puzzle size={17} />, label: "Plugins" },
  { id: "shared", icon: <FolderInput size={17} />, label: "Import" },
  { id: "archived", icon: <ArchiveIcon size={17} />, label: "Archived" },
  { id: "settings", icon: <Settings size={17} />, label: "Settings" },
];

const FOOTER: typeof NAV = [
  { id: "support", icon: <HelpCircle size={17} />, label: "Support" },
  { id: "account", icon: <UserCircle size={17} />, label: "Account" },
];

interface Folder {
  name: string;
  path: string;
  folders: Map<string, Folder>;
  notes: Note[];
}

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }).compare;

function buildTree(notes: Note[]): Folder {
  const root: Folder = { name: "", path: "", folders: new Map(), notes: [] };
  for (const note of notes) {
    let folder = root;
    for (const name of note.path.split("/").slice(0, -1)) {
      let next = folder.folders.get(name);
      if (!next) {
        next = { name, path: `${folder.path}${name}/`, folders: new Map(), notes: [] };
        folder.folders.set(name, next);
      }
      folder = next;
    }
    folder.notes.push(note);
  }
  return root;
}

type RowProps = Pick<ArchiveProps, "selectedNoteId" | "onSelectNote" | "onDeleteNote" | "onArchiveNote">;

const Row: React.FC<RowProps & { note: Note }> = ({ note, selectedNoteId, onSelectNote, onDeleteNote, onArchiveNote }) => {
  const selected = note.id === selectedNoteId;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  return (
    <div ref={ref} className={`rail-note ${selected ? "active" : ""}`}>
      <button type="button" title={note.title} aria-current={selected || undefined} onClick={() => onSelectNote(note.id)}>
        {note.title}
      </button>
      <button type="button" className="rail-action" title="Archive" aria-label={`Archive ${note.title}`} onClick={() => onArchiveNote(note.id)}>
        <ArchiveIcon size={12} />
      </button>
      <button type="button" className="rail-action" title="Delete" aria-label={`Delete ${note.title}`} onClick={() => onDeleteNote(note.id)}>
        <Trash2 size={12} />
      </button>
    </div>
  );
};

const Branch: React.FC<RowProps & { folder: Folder; selectedPath?: string }> = ({ folder, selectedPath, ...row }) => {
  const holdsSelected = Boolean(selectedPath?.startsWith(folder.path));
  const [open, setOpen] = useState(holdsSelected);
  useEffect(() => {
    if (holdsSelected) setOpen(true);
  }, [holdsSelected, selectedPath]);
  return (
    <div>
      <button type="button" className="rail-folder" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronRight size={12} className={open ? "rotate-90" : ""} />
        <span>{folder.name}</span>
      </button>
      {open && <div className="rail-branch"><Contents folder={folder} selectedPath={selectedPath} {...row} /></div>}
    </div>
  );
};

const Contents: React.FC<RowProps & { folder: Folder; selectedPath?: string }> = ({ folder, selectedPath, ...row }) => (
  <>
    {[...folder.folders.values()].sort((a, b) => byName(a.name, b.name)).map((child) => (
      <Branch key={child.path} folder={child} selectedPath={selectedPath} {...row} />
    ))}
    {[...folder.notes].sort((a, b) => byName(a.title, b.title)).map((note) => <Row key={note.id} note={note} {...row} />)}
  </>
);

export const Archive: React.FC<ArchiveProps> = ({
  userName,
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
  onCloseVault,
}) => {
  const drawings = activeSection === "drawings";
  const showTree = drawings || activeSection === "all-notes";
  const tree = useMemo(
    () => buildTree(notes.filter((note) =>
      note.vaultId === selectedVaultId && !note.archived && (note.noteType === "drawing") === drawings)),
    [notes, selectedVaultId, drawings],
  );
  const selectedPath = notes.find((note) => note.id === selectedNoteId)?.path;

  const item = ({ id, icon, label }: (typeof NAV)[number]) => (
    <button
      key={id}
      type="button"
      onClick={() => onSelectSection(id)}
      aria-current={activeSection === id ? "page" : undefined}
      className={`sidebar-item ${activeSection === id && !selectedNoteId ? "active" : ""}`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <div className="flex flex-col h-full w-64 px-3 pb-3">
      {/* Clears the window buttons, and moves the window. */}
      <div data-tauri-drag-region className="h-11 shrink-0" />
      <div className="mb-5 px-2 flex items-center gap-2.5">
        <span className="library-mark" aria-hidden="true">Z</span>
        <div className="min-w-0">
          <h1 className="text-[15px] leading-tight">Zine</h1>
          <p className="text-[11px] text-muted truncate">{userName ? `${userName}'s library` : "Local library"}</p>
        </div>
      </div>

      <button type="button" onClick={onNewNote} className="rail-new">
        <Plus size={16} /> {drawings ? "New drawing" : "New note"}
      </button>

      <nav className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-0.5" aria-label="Library">
        <h2 className="rail-label">Library</h2>
        {NAV.slice(0, 4).map(item)}
        <h2 className="rail-label mt-4">Workspace</h2>
        {NAV.slice(4).map(item)}

        <div className="mt-5 pt-4 border-t border-line">
          <h2 className="rail-label">Vaults</h2>
          {vaults.map((vault) => (
            <div key={vault.id} className={`rail-vault ${vault.id === selectedVaultId ? "active" : ""}`}>
              <button type="button" title={vault.dir} onClick={() => onSelectVault(vault.id)}><i /><span>{vault.name}</span></button>
              <button type="button" className="rail-action" title="Remove from Zine (files stay on disk)" aria-label={`Remove ${vault.name} from Zine`} onClick={() => onCloseVault(vault.id)}>
                <X size={12} />
              </button>
            </div>
          ))}
        </div>

        {showTree && (
          <div className="mt-4">
            <h2 className="rail-label">{drawings ? "Drawings" : "Notes"}</h2>
            <Contents
              folder={tree}
              selectedPath={selectedPath}
              selectedNoteId={selectedNoteId}
              onSelectNote={onSelectNote}
              onDeleteNote={onDeleteNote}
              onArchiveNote={onArchiveNote}
            />
            {!tree.notes.length && !tree.folders.size && (
              <p className="px-3 py-2 text-xs text-muted">{drawings ? "No drawings in this vault yet." : "This vault is empty."}</p>
            )}
          </div>
        )}
      </nav>

      <div className="pt-3 border-t border-line space-y-0.5">
        {FOOTER.map(item)}
      </div>
    </div>
  );
};
