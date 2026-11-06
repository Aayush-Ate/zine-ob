import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Note } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Keep the newest copy when the same note id appears in multiple vault scans. */
export function dedupeNotesById(notes: Note[]): Note[] {
  const byId = new Map<string, Note>();
  for (const note of notes) {
    const existing = byId.get(note.id);
    if (!existing) {
      byId.set(note.id, note);
      continue;
    }
    const existingTs = Date.parse(existing.updatedAt || "") || 0;
    const noteTs = Date.parse(note.updatedAt || "") || 0;
    if (noteTs >= existingTs) byId.set(note.id, note);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const aTs = Date.parse(a.updatedAt || "") || 0;
    const bTs = Date.parse(b.updatedAt || "") || 0;
    return bTs - aTs;
  });
}
