// File-based vault storage for Electron - reads from actual markdown files
import type { Note, Vault } from "./types";

const VAULTS_CONFIG_PATH = ".zine-vaults.json";

// Read .zine-vaults.json to get vault list
async function readVaultsConfig(): Promise<Vault[]> {
  try {
    const response = await fetch(VAULTS_CONFIG_PATH);
    if (!response.ok) throw new Error("Failed to load vaults config");
    const data = await response.json();
    return data.vaults || [];
  } catch (e) {
    console.error("Error reading vaults config:", e);
    return [];
  }
}

// Read a markdown file from a relative path
async function readMarkdownFile(path: string): Promise<string | null> {
  try {
    const response = await fetch(path);
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}

// Get vault ID from directory path
function getVaultIdFromDir(dir: string): string {
  const parts = dir.split('/');
  const name = parts[parts.length - 1];
  return name === 'vault' ? 'vault-local' : `vault-${name}`;
}

// Convert filename to title
function filenameToTitle(filename: string): string {
  return filename
    .replace('.md', '')
    .replace(/-/g, ' ')
    .replace(/_/g, ' ')
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

// Scan a directory for markdown files
async function scanVaultDirectory(dir: string, vaultId: string): Promise<Note[]> {
  const notes: Note[] = [];

  // Legacy static-fetch path: only allow project-relative dirs.
  // Absolute developer-machine paths (e.g. /Users/...) never resolve in
  // packaged builds — treat as empty instead of fetching garbage.
  if (dir.startsWith("/") && !dir.startsWith("./") && !dir.startsWith("../")) {
    console.warn(`[vaultFileStorage] skipping absolute dir outside bundle: ${dir}`);
    return notes;
  }
  // Convert absolute path to relative path for fetch
  // From: /Users/aayush/code_Projects/zine-ob/vault
  // To: ./vault or ./vaults/vault-name
  const relativeDir = dir.replace('/Users/aayush/code_Projects/zine-ob', '.');
  
  // Common markdown files in vault folders
  const commonPatterns = [
    // Try to load by common names
    'README.md', 'index.md', 'main.md',
    // Then try to discover any .md files
  ];
  
  // Try to load known files first
  for (const pattern of commonPatterns) {
    const content = await readMarkdownFile(`${relativeDir}/${pattern}`);
    if (content) {
      const title = pattern === 'README.md' || pattern === 'index.md' 
        ? 'Overview' 
        : filenameToTitle(pattern);
      notes.push({
        id: `${vaultId}-${pattern.replace('.md', '')}`,
        vaultId: vaultId,
        title,
        content,
        date: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
        updatedAt: new Date().toISOString(),
        tags: [],
        layoutType: 'editorial',
        links: [],
      });
    }
  }
  
  // For the main vault folder, try to load known design files
  if (relativeDir === './vault') {
    const designFiles = [
      'color-theory.md',
      'component-design.md',
      'making-software.md',
      'motion-principles.md',
      'the-grid.md',
      'typography-systems.md'
    ];
    
    for (const file of designFiles) {
      const content = await readMarkdownFile(`${relativeDir}/${file}`);
      if (content) {
        notes.push({
          id: `${vaultId}-${file.replace('.md', '')}`,
          vaultId: vaultId,
          title: filenameToTitle(file),
          content,
          date: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
          updatedAt: new Date().toISOString(),
          tags: [],
          layoutType: 'editorial',
          links: [],
        });
      }
    }
  }
  
  // For vaults in vaults/ folder, the files will be loaded when the user navigates to them
  // We can also try to read a directory listing via IPC if available
  
  return notes;
}

export async function listVaultsFileBased(): Promise<Vault[]> {
  const vaults = await readVaultsConfig();
  // Add dir property to each vault for internal use
  return vaults.map(v => ({
    ...v,
    dir: (v as any).dir
  }));
}

export async function listVaultNotesFileBased(): Promise<Note[]> {
  const vaults = await readVaultsConfig();
  const allNotes: Note[] = [];
  
  for (const vault of vaults) {
    const vaultId = getVaultIdFromDir((vault as any).dir);
    const notes = await scanVaultDirectory((vault as any).dir, vaultId);
    allNotes.push(...notes);
  }
  
  return allNotes;
}

export async function saveVaultNoteFileBased(note: Note): Promise<Note> {
  // In file-based mode, notes are saved via IPC to main process
  // For now, fall back to localStorage for new/edited notes
  const notes = await listVaultNotesFileBased();
  const existingIndex = notes.findIndex(n => n.id === note.id);
  
  if (existingIndex >= 0) {
    notes[existingIndex] = note;
  } else {
    notes.push(note);
  }
  
  // Save to localStorage as overlay for edited/new notes
  // The original files remain unchanged
  localStorage.setItem('zine-file-vault-overlay', JSON.stringify(notes.filter(n => n.id.startsWith('edited-') || n.id.startsWith('new-'))));
  
  return note;
}
