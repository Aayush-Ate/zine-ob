import type { Plugin } from "./types";

export interface PluginCapability {
  label: string;
  description: string;
  surface: "editor" | "preview" | "workflow" | "export";
}

export const BUILTIN_PLUGIN_CAPABILITIES: Record<string, PluginCapability> = {
  "vim-mode": { label: "Vim editing", description: "Vim keybindings are enabled in the Markdown editor.", surface: "editor" },
  "mermaid-diagrams": { label: "Mermaid diagrams", description: "Mermaid code fences render as diagrams in Read and Split views.", surface: "preview" },
  mathjax: { label: "Math rendering", description: "LaTeX expressions render with KaTeX in notes and exports.", surface: "preview" },
  "advanced-tables": { label: "Table starter", description: "Adds a one-click Markdown table to the editor toolbar.", surface: "editor" },
  outliner: { label: "Outliner helpers", description: "Adds outline and task-list snippets to the editor toolbar.", surface: "editor" },
  templater: { label: "Templates", description: "Adds a reusable note template snippet to the editor toolbar.", surface: "editor" },
  "zotero-integration": { label: "Citation block", description: "Adds a citation template to the editor toolbar.", surface: "editor" },
  "ai-autocomplete": { label: "AI prompt starter", description: "Adds a safe prompt block without sending note data anywhere.", surface: "editor" },
  dataview: { label: "Dataview blocks", description: "Renders a local note index from dataview code fences.", surface: "preview" },
  kanban: { label: "Kanban blocks", description: "Renders Markdown task groups as a simple board in preview.", surface: "preview" },
  calendar: { label: "Calendar workflow", description: "Daily note creation is available from the plugin panel.", surface: "workflow" },
  "periodic-notes": { label: "Periodic notes", description: "Creates daily, weekly, and monthly note templates.", surface: "workflow" },
  "pdf-pro": { label: "PDF export", description: "Uses the print-quality A4 export pipeline.", surface: "export" },
  "pdf-viewer": { label: "PDF export", description: "Uses the same safe print-quality export pipeline.", surface: "export" },
  "modern-screenshot": { label: "Print rendering", description: "Preserves the rendered preview when generating PDF output.", surface: "export" },
  "excalidraw": { label: "Drawing canvas", description: "Enables the standalone Excalidraw canvas and PNG/SVG export.", surface: "editor" },
  "excalidraw-core": { label: "Drawing engine", description: "Provides the shared drawing engine used by canvas notes.", surface: "editor" },
  "excalidraw-libraries": { label: "Drawing libraries", description: "Keeps drawing library support available in canvas notes.", surface: "editor" },
  "excalidraw-scripts": { label: "Drawing scripts", description: "Keeps drawing automation hooks available in canvas notes.", surface: "editor" },
  "sliding-panes": { label: "Pane navigation", description: "Keeps the Write, Read, and Split workspace modes available.", surface: "workflow" },
  "git-sync": { label: "Vault-safe sync", description: "Exposes local vault files so they can be versioned by Git without hidden uploads.", surface: "workflow" },
  "tech-stack-analyzer": { label: "Workspace stats", description: "Shows note and vault statistics in the Account view.", surface: "workflow" },
};

export function getPluginCapability(plugin: Plugin) {
  return BUILTIN_PLUGIN_CAPABILITIES[plugin.id] ?? {
    label: "Metadata-only plugin",
    description: "Imported plugin metadata is visible, but remote code is never executed.",
    surface: "workflow" as const,
  };
}

export function getPluginToolbarActions(pluginIds: string[]) {
  const active = new Set(pluginIds);
  const insert = (editor: any, value: string) => editor.replaceSelection(value);
  const actions: Array<{ name: string; title: string; action: (editor: any) => void }> = [];

  if (active.has("templater")) actions.push({ name: "template", title: "Insert note template", action: (editor) => insert(editor, "# {{title}}\n\n## Context\n\n## Next steps\n") });
  if (active.has("advanced-tables")) actions.push({ name: "table", title: "Insert Markdown table", action: (editor) => insert(editor, "| Column | Column |\n| --- | --- |\n| Value | Value |\n") });
  if (active.has("outliner")) actions.push({ name: "outliner", title: "Insert outline", action: (editor) => insert(editor, "- [ ] First task\n  - Supporting detail\n") });
  if (active.has("zotero-integration")) actions.push({ name: "citation", title: "Insert citation", action: (editor) => insert(editor, "> [!cite] Citation\n> Author, *Title*, Year.\n") });
  if (active.has("ai-autocomplete")) actions.push({ name: "ai-prompt", title: "Insert private AI prompt", action: (editor) => insert(editor, "\n<!-- AI prompt: describe the next paragraph without sending this note automatically. -->\n") });

  return actions;
}
