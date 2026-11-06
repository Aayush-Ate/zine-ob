import type { Note } from "./types";
import type { Vault } from "./types";

const REQUEST_TIMEOUT_MS = 6000;

async function requestJson<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(input, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      let message = res.statusText || "Request failed";
      if (text) {
        try {
          const parsed = JSON.parse(text) as { error?: string; message?: string };
          message = parsed.error || parsed.message || message;
        } catch {
          // Keep UI messages short for HTML/plain-text error bodies.
          message = text.length > 180 ? text.slice(0, 180) + "..." : text;
        }
      }
      throw new Error(`Request failed (${res.status}): ${message}`);
    }
    return (await res.json()) as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error(`Request timed out after ${REQUEST_TIMEOUT_MS / 1000}s`);
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function listVaultNotes(): Promise<Note[]> {
  const data = await requestJson<{ notes: Note[] }>("/api/notes");
  return data.notes;
}

export async function listVaults(): Promise<Vault[]> {
  const data = await requestJson<{ vaults: Vault[] }>("/api/vaults");
  return data.vaults;
}

export async function createVault(payload: {
  name: string;
  description?: string;
}): Promise<Vault> {
  const data = await requestJson<{ vault: Vault }>("/api/vaults", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data.vault;
}

export async function deleteVault(id: string): Promise<boolean> {
  const data = await requestJson<{ ok: boolean }>(
    `/api/vaults/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
    },
  );
  return data.ok;
}

export async function renameVault(
  id: string,
  payload: { name: string; description?: string },
): Promise<Vault> {
  const data = await requestJson<{ vault: Vault }>(
    `/api/vaults/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return data.vault;
}

export async function addExistingVault(payload: {
  folderPath: string;
  name?: string;
  description?: string;
}): Promise<Vault> {
  const data = await requestJson<{ vault: Vault }>("/api/vaults/add-existing", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data.vault;
}

export async function importVaultFromFiles(payload: {
  name?: string;
  description?: string;
  files: Array<{ path: string; content: string }>;
}): Promise<Vault> {
  const data = await requestJson<{ vault: Vault }>("/api/vaults/import-files", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data.vault;
}

export async function createVaultNote(partial?: Partial<Note>): Promise<Note> {
  const data = await requestJson<{ note: Note }>("/api/notes", {
    method: "POST",
    body: JSON.stringify(partial ?? {}),
  });
  return data.note;
}

export async function saveVaultNote(note: Note): Promise<Note> {
  const data = await requestJson<{ note: Note }>(`/api/notes/${note.id}`, {
    method: "PUT",
    body: JSON.stringify(note),
  });
  return data.note;
}

export async function deleteVaultNote(id: string, vaultId?: string): Promise<boolean> {
  const query = vaultId ? `?vaultId=${encodeURIComponent(vaultId)}` : "";
  const data = await requestJson<{ ok: boolean }>(`/api/notes/${id}${query}`, {
    method: "DELETE",
  });
  return data.ok;
}
