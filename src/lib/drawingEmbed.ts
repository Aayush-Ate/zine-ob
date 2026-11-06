import type { Note } from "./types";

const EMBED_MARKER = "<!-- zine-drawing-embed -->";

export function parseDrawingMeta(content: string): {
  linkedNoteId: string | null;
  sceneJson: string;
} {
  const trimmed = (content || "").trim();
  const jsonStart = trimmed.indexOf("{");
  if (jsonStart < 0) {
    return { linkedNoteId: null, sceneJson: trimmed };
  }

  try {
    const parsed = JSON.parse(trimmed.slice(jsonStart)) as {
      linkedNoteId?: string;
      type?: string;
      elements?: unknown[];
    };
    const { linkedNoteId, ...rest } = parsed;
    return {
      linkedNoteId: linkedNoteId || null,
      sceneJson: JSON.stringify(rest, null, 2),
    };
  } catch {
    return { linkedNoteId: null, sceneJson: trimmed };
  }
}

export function buildDrawingContent(
  linkedNoteId: string | null,
  scene: {
    elements: unknown;
    appState?: Record<string, unknown>;
    files?: Record<string, unknown>;
  },
) {
  return JSON.stringify(
    {
      type: "excalidraw",
      version: 2,
      linkedNoteId,
      elements: scene.elements ?? [],
      appState: scene.appState ?? {},
      files: scene.files ?? {},
    },
    null,
    2,
  );
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** One embed block per drawing id — replaces prior preview for that canvas. */
export function upsertDrawingEmbedInNote(
  note: Note,
  drawingTitle: string,
  drawingId: string,
  pngDataUrl: string,
): string {
  const embedLine = `${EMBED_MARKER}\n![${drawingTitle}](${pngDataUrl})\n`;
  const idMarker = `drawing:${drawingId}`;
  const block = `${idMarker}\n${embedLine}`;

  const drawingBlockPattern = new RegExp(
    `${escapeRegExp(idMarker)}\\s*\\n(?:${escapeRegExp(EMBED_MARKER)}\\s*\\n)?!\\[[^\\]]*\\]\\([^)]+\\)\\s*\\n?`,
    "g",
  );

  let content = (note.content || "").replace(drawingBlockPattern, "").trim();

  // Legacy embeds (marker without id line) — drop extras when updating this drawing
  const legacyPattern = new RegExp(
    `${escapeRegExp(EMBED_MARKER)}\\s*\\n!\\[${escapeRegExp(drawingTitle)}\\]\\(data:image\\/png;base64,[^)]+\\)\\s*\\n?`,
    "g",
  );
  content = content.replace(legacyPattern, "").trim();

  content = content ? `${content}\n\n${block}` : block;

  return content.trim() + "\n";
}
