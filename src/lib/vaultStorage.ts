// Local storage implementation for Electron app (no backend server needed)
import type { Note, Vault } from "./types";

const STORAGE_KEYS = {
  VAULTS: 'zine_vaults',
  NOTES: 'zine_notes',
};

function electronInvoke<T>(channel: string, ...args: unknown[]): Promise<T> | null {
  const invoke = typeof window !== 'undefined' ? (window as any).electron?.invoke : undefined;
  return typeof invoke === 'function' ? invoke(channel, ...args) : null;
}

// Generate ID
function generateId(): string {
  const rand = Math.random().toString(36).substring(2, 10) + Math.random().toString(36).substring(2, 10);
  return `id-${Date.now().toString(36)}-${rand}`;
}

// Get vaults from localStorage
export async function listVaults(): Promise<Vault[]> {
  const ipc = electronInvoke<{ vaults: Vault[] }>('vault:list-vaults');
  if (ipc) {
    const data = await ipc;
    return data.vaults;
  }

  const data = localStorage.getItem(STORAGE_KEYS.VAULTS);
  return data ? JSON.parse(data) : [];
}

// Get notes from localStorage
export async function listVaultNotes(): Promise<Note[]> {
  const ipc = electronInvoke<{ notes: Note[] }>('vault:list-notes');
  if (ipc) {
    const data = await ipc;
    const diskNotes = data.notes;
    const legacyRaw = localStorage.getItem(STORAGE_KEYS.NOTES);
    const legacyNotes = legacyRaw ? JSON.parse(legacyRaw) as Note[] : [];
    const diskIds = new Set(diskNotes.map((note) => note.id));
    const toMigrate = Array.isArray(legacyNotes)
      ? legacyNotes.filter((note) => note?.id && !diskIds.has(note.id))
      : [];

    if (toMigrate.length) {
      const migrated = await Promise.all(
        toMigrate.map((note) =>
          electronInvoke<{ note: Note }>('note:save', note)?.then((result) => result.note),
        ),
      );
      return [...diskNotes, ...migrated.filter(Boolean) as Note[]];
    }

    return diskNotes;
  }

  const data = localStorage.getItem(STORAGE_KEYS.NOTES);
  return data ? JSON.parse(data) : [];
}

// Create a new vault
export async function createVault(payload: { name: string; description?: string }): Promise<Vault> {
  const ipc = electronInvoke<{ vault: Vault }>('vault:create', payload);
  if (ipc) {
    const data = await ipc;
    return data.vault;
  }

  const vaults = await listVaults();
  const newVault: Vault = {
    id: generateId(),
    name: payload.name,
    description: payload.description || '',
    createdAt: new Date().toISOString(),
  };
  vaults.push(newVault);
  localStorage.setItem(STORAGE_KEYS.VAULTS, JSON.stringify(vaults));
  return newVault;
}

// Delete a vault
export async function deleteVault(id: string): Promise<boolean> {
  const ipc = electronInvoke<{ ok: boolean }>('vault:delete', id);
  if (ipc) {
    const data = await ipc;
    return data.ok;
  }

  const vaults = await listVaults();
  const filtered = vaults.filter(v => v.id !== id);
  localStorage.setItem(STORAGE_KEYS.VAULTS, JSON.stringify(filtered));
  return true;
}

// Rename a vault
export async function renameVault(id: string, payload: { name: string; description?: string }): Promise<Vault> {
  const ipc = electronInvoke<{ vault: Vault }>('vault:rename', { id, ...payload });
  if (ipc) {
    const data = await ipc;
    return data.vault;
  }

  const vaults = await listVaults();
  const vault = vaults.find(v => v.id === id);
  if (!vault) throw new Error('Vault not found');
  vault.name = payload.name;
  vault.description = payload.description || vault.description;
  localStorage.setItem(STORAGE_KEYS.VAULTS, JSON.stringify(vaults));
  return vault;
}

// Add existing vault (simulated - just creates a new one)
export async function addExistingVault(payload: { folderPath: string; name?: string; description?: string }): Promise<Vault> {
  const ipc = electronInvoke<{ vault: Vault }>('vault:add-existing', payload);
  if (ipc) {
    const data = await ipc;
    return data.vault;
  }

  return createVault({
    name: payload.name || 'Imported Vault',
    description: payload.description || `From: ${payload.folderPath}`,
  });
}

// Import files as vault
export async function importVaultFromFiles(payload: { name?: string; description?: string; files: Array<{ path: string; content: string }> }): Promise<Vault> {
  const ipc = electronInvoke<{ vault: Vault }>('vault:import-files', payload);
  if (ipc) {
    const data = await ipc;
    return data.vault;
  }

  const vault = await createVault({
    name: payload.name || 'Imported Vault',
    description: payload.description || `${payload.files.length} files imported`,
  });

  // Create notes from files
  for (const file of payload.files) {
    await createVaultNote({
      vaultId: vault.id,
      title: file.path.split('/').pop() || 'Untitled',
      content: file.content,
    });
  }

  return vault;
}

// Create a note
export async function createVaultNote(partial?: Partial<Note>): Promise<Note> {
  const ipc = electronInvoke<{ note: Note }>('note:create', partial ?? {});
  if (ipc) {
    const data = await ipc;
    return data.note;
  }

  const notes = await listVaultNotes();
  const newNote: Note = {
    id: generateId(),
    vaultId: partial?.vaultId || 'default',
    title: partial?.title || 'Untitled',
    content: partial?.content || '',
    date: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    tags: partial?.tags || [],
    layoutType: partial?.layoutType || 'editorial',
    links: partial?.links || [],
  };
  notes.push(newNote);
  localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(notes));
  return newNote;
}

// Save a note
export async function saveVaultNote(note: Note): Promise<Note> {
  const ipc = electronInvoke<{ note: Note }>('note:save', note);
  if (ipc) {
    const data = await ipc;
    return data.note;
  }

  const notes = await listVaultNotes();
  const index = notes.findIndex(n => n.id === note.id);
  if (index >= 0) {
    notes[index] = { ...note, updatedAt: new Date().toISOString() };
  } else {
    notes.push({ ...note, updatedAt: new Date().toISOString() });
  }
  localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(notes));
  return note;
}

// Delete a note
export async function deleteVaultNote(id: string, vaultId?: string): Promise<boolean> {
  const ipc = electronInvoke<{ ok: boolean }>('note:delete', { id, vaultId });
  if (ipc) {
    const data = await ipc;
    return data.ok;
  }

  const notes = await listVaultNotes();
  const filtered = notes.filter(n => n.id !== id);
  localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(filtered));
  return true;
}
