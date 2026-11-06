import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Excalidraw, exportToBlob } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import type { Note } from "../lib/types";
import { buildDrawingContent, parseDrawingMeta } from "../lib/drawingEmbed";
import { Download, Save, Trash2 } from "lucide-react";

interface ExcalidrawDrawingProps {
  note: Note;
  onUpdate: (note: Note) => void;
  theme?: "light" | "dark";
  linkedNoteId?: string | null;
  onEmbedPreview?: (pngDataUrl: string) => void;
  onDelete?: () => void;
}

function normalizeExcalidrawAppState(appState: Record<string, unknown> = {}) {
  const normalized = { ...appState };
  const collaborators = normalized.collaborators;

  if (!(collaborators instanceof Map)) {
    normalized.collaborators = new Map();
  }

  return normalized;
}

export const ExcalidrawDrawing: React.FC<ExcalidrawDrawingProps> = ({
  note,
  onUpdate,
  theme = "dark",
  linkedNoteId = null,
  onEmbedPreview,
  onDelete,
}) => {
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasSeenInitialChange = useRef(false);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "dirty">("saved");

  const initialData = useMemo(() => {
    const meta = parseDrawingMeta(note.content);
    const jsonStart = meta.sceneJson.indexOf("{");
    if (jsonStart < 0) {
      return { elements: [], appState: {}, files: {}, resolvedLink: meta.linkedNoteId || linkedNoteId };
    }
    try {
      const parsed = JSON.parse(meta.sceneJson.slice(jsonStart)) as {
        elements?: unknown[];
        appState?: Record<string, unknown>;
        files?: Record<string, unknown>;
      };
      return {
        elements: parsed.elements || [],
        appState: normalizeExcalidrawAppState(parsed.appState),
        files: parsed.files || {},
        resolvedLink: meta.linkedNoteId || linkedNoteId,
      };
    } catch {
      return { elements: [], appState: {}, files: {}, resolvedLink: meta.linkedNoteId || linkedNoteId };
    }
  }, [note.id]);

  const persistScene = useCallback(
    async (excalidrawApi: ExcalidrawImperativeAPI | null) => {
      if (!excalidrawApi) return;
      const elements = excalidrawApi.getSceneElements();
      const appState = excalidrawApi.getAppState();
      const files = excalidrawApi.getFiles();
      const linkId = initialData.resolvedLink;

      const content = buildDrawingContent(linkId, {
        elements,
        appState: {
          ...normalizeExcalidrawAppState(appState as unknown as Record<string, unknown>),
          viewBackgroundColor: theme === "light" ? "#F2F0EA" : "#1e1e1e",
          theme: theme === "light" ? "light" : "dark",
          zenModeEnabled: false,
          viewModeEnabled: false,
        },
        files,
      });

      onUpdate({
        ...note,
        content,
        updatedAt: new Date().toISOString(),
      });
      setSaveState("saved");

      if (linkId && onEmbedPreview) {
        try {
          const blob = await exportToBlob({
            elements,
            appState,
            files,
            mimeType: "image/png",
          });
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") onEmbedPreview(reader.result);
          };
          reader.readAsDataURL(blob);
        } catch (e) {
          console.warn("Drawing preview embed failed:", e);
        }
      }
    },
    [note, onUpdate, theme, initialData.resolvedLink, onEmbedPreview],
  );

  const scheduleSave = useCallback(() => {
    if (!api) return;
    setSaveState("dirty");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      setSaveState("saving");
      void persistScene(api);
    }, 800);
  }, [api, persistScene, initialData.resolvedLink, note.id]);

  const handleSaveNow = useCallback(() => {
    if (!api) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveState("saving");
    void persistScene(api);
  }, [api, persistScene]);

  const handleExportImage = useCallback(
    async (mimeType: "image/png" | "image/svg+xml") => {
      if (!api) return;
      const blob = await exportToBlob({
        elements: api.getSceneElements(),
        appState: api.getAppState(),
        files: api.getFiles(),
        mimeType,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${(note.title || "drawing").replace(/[^\w.-]+/g, "_")}.${mimeType === "image/png" ? "png" : "svg"}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    },
    [api, note.title],
  );

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, []);

  useEffect(() => {
    hasSeenInitialChange.current = false;
    setSaveState("saved");
  }, [note.id]);

  return (
    <div className="h-full w-full min-h-0 flex flex-col bg-[#1e1e1e] excalidraw-host">
      <div className="shrink-0 px-3 py-2 border-b border-line bg-paper/95 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink truncate">{note.title || "Untitled Drawing"}</p>
          <p className="text-[10px] font-mono text-muted">
            {initialData.resolvedLink
              ? "Linked canvas - PNG preview embeds into markdown for PDF export"
              : "Standalone Excalidraw canvas"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono uppercase text-muted w-14 text-right">
            {saveState === "dirty" ? "Unsaved" : saveState === "saving" ? "Saving" : "Saved"}
          </span>
          <button
            type="button"
            onClick={handleSaveNow}
            className="px-3 py-2 rounded-lg bg-accent text-bg text-xs font-bold uppercase tracking-wider flex items-center gap-2"
            title="Save canvas"
          >
            <Save size={14} /> Save
          </button>
          <button
            type="button"
            onClick={() => void handleExportImage("image/png")}
            className="px-3 py-2 rounded-lg border border-line text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:bg-ink/5"
            title="Download PNG"
          >
            <Download size={14} /> PNG
          </button>
          <button
            type="button"
            onClick={() => void handleExportImage("image/svg+xml")}
            className="px-3 py-2 rounded-lg border border-line text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:bg-ink/5"
            title="Download SVG"
          >
            <Download size={14} /> SVG
          </button>
          {onDelete && (
            <button
              type="button"
              onClick={() => {
                if (confirm("Delete this canvas from the vault?")) onDelete();
              }}
              className="px-3 py-2 rounded-lg border border-red-200 text-red-600 text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:bg-red-50"
              title="Delete canvas"
            >
              <Trash2 size={14} /> Delete
            </button>
          )}
        </div>
      </div>
      <div className="flex-1 min-h-0 relative w-full excalidraw-canvas-pane">
        <Excalidraw
          key={note.id}
          excalidrawAPI={(instance) => setApi(instance)}
          initialData={{
            elements: initialData.elements as never[],
            appState: {
              ...normalizeExcalidrawAppState(initialData.appState),
              viewBackgroundColor: theme === "light" ? "#F2F0EA" : "#1e1e1e",
              theme: theme === "light" ? "light" : "dark",
              gridModeEnabled: true,
              zenModeEnabled: false,
              viewModeEnabled: false,
            } as never,
            files: initialData.files as never,
          }}
          onChange={() => {
            if (!hasSeenInitialChange.current) {
              hasSeenInitialChange.current = true;
              return;
            }
            scheduleSave();
          }}
        />
      </div>
    </div>
  );
};
