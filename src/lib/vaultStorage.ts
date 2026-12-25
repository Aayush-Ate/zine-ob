import { invoke } from "@tauri-apps/api/core";
import type { Note, Vault } from "./types";
import { readField, splitFrontmatter } from "./frontmatter";

export interface VaultFile {
  vaultId: string;
  path: string;
  content: string;
  createdMs: number;
  updatedMs: number;
  rev: string;
}

interface Listing {
  files: VaultFile[];
  attachments: { vaultId: string; path: string }[];
  problems: string[];
}

/** What is on disk for each note: the revision a save must be based on. */
const known = new Map<string, { file: Pick<VaultFile, "vaultId" | "path">; rev: string; crlf: boolean }>();
/** Writes to one note run in order, so an old save never lands after a new one. */
const queues = new Map<string, Promise<unknown>>();

export const noteId = (file: Pick<VaultFile, "vaultId" | "path">) => `${file.vaultId}:${file.path}`;
export const fileText = (file: VaultFile) => file.content.replace(/\r\n/g, "\n");

const longDate = (ms: number) =>
  new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

/** The parts of a note that come from its text, so edits to the header show at once. */
export function describe(content: string, path: string, createdMs: number) {
  const { yaml } = splitFrontmatter(content);
  const field = (key: string) => (yaml ? readField(yaml, key) : undefined);
  const text = (key: string) => (typeof field(key) === "string" ? (field(key) as string) : undefined);
  const tags = field("tags");
  const written = Date.parse(text("date") ?? text("created") ?? "");
  // Notes from the first zine-ob are named by id and keep their title in the header.
  const title = field("vaultId") !== undefined ? text("title") : undefined;
  return {
    title: title || path.split("/").pop()!.replace(/\.md$/i, ""),
    tags: (typeof tags === "string" ? tags.split(/[,\s]+/) : (tags ?? [])).map((tag) => tag.replace(/^#/, "")).filter(Boolean),
    date: longDate(Number.isNaN(written) ? createdMs : written),
    layoutType: text("layoutType") === "editorial" ? ("editorial" as const) : ("minimal" as const),
    archived: text("archived") === "true",
    noteType: text("noteType") === "drawing" ? ("drawing" as const) : ("note" as const),
  };
}

/** Accept a file as the current state of its note. */
export function adopt(file: VaultFile): Note {
  const id = noteId(file);
  const content = fileText(file);
  known.set(id, { file: { vaultId: file.vaultId, path: file.path }, rev: file.rev, crlf: file.content.includes("\r\n") });
  return {
    id,
    vaultId: file.vaultId,
    path: file.path,
    content,
    createdMs: file.createdMs,
    updatedAt: new Date(file.updatedMs).toISOString(),
    ...describe(content, file.path, file.createdMs),
  };
}

function enqueue<T>(id: string, work: () => Promise<T>): Promise<T> {
  const run = (queues.get(id) ?? Promise.resolve()).catch(() => {}).then(work);
  queues.set(id, run);
  return run;
}

export const listVaults = () => invoke<Vault[]>("list_vaults");
export const listFiles = () => invoke<Listing>("list_notes");
export const createVault = (name: string, description: string) => invoke<Vault>("create_vault", { name, description });
export const openVault = (dir: string, name = "", description = "") =>
  invoke<Vault>("open_vault", { dir, name, description });
export const renameVault = (id: string, name: string) => invoke<Vault>("rename_vault", { id, name });
export const closeVault = (id: string) => invoke<void>("close_vault", { id });

export async function createVaultNote(vaultId: string, title: string, content = ""): Promise<Note> {
  return adopt(await invoke<VaultFile>("create_note", { vaultId, title, content }));
}

/**
 * Write a note. If another app changed the file first, that version is returned
 * with the name of the copy holding ours; saves stay blocked until it is adopted.
 */
export function saveVaultNote(note: Note): Promise<{ file: VaultFile; conflict: string | null }> {
  return enqueue(note.id, async () => {
    const entry = known.get(note.id);
    if (!entry) throw new Error(`"${note.title}" is no longer in this vault.`);
    const content = entry.crlf ? note.content.replace(/\n/g, "\r\n") : note.content;
    const saved = await invoke<{ file: VaultFile; conflict: string | null }>("save_note", {
      ...entry.file,
      content,
      rev: entry.rev,
    });
    entry.rev = saved.conflict ? "stale" : saved.file.rev;
    return saved;
  });
}

export function renameVaultNote(note: Note, title: string): Promise<Note> {
  return enqueue(note.id, async () => {
    const file = await invoke<VaultFile>("rename_note", { vaultId: note.vaultId, path: note.path, title });
    known.delete(note.id);
    return adopt(file);
  });
}

export function trashVaultNote(note: Note): Promise<void> {
  return enqueue(note.id, async () => {
    await invoke("trash_note", { vaultId: note.vaultId, path: note.path });
    known.delete(note.id);
  });
}
