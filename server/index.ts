import express from "express";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  addExistingVault,
  createVault,
  deleteVault,
  deleteNote,
  getNote,
  importVaultFromFiles,
  listNotes,
  listVaults,
  renameVault,
  upsertNote,
  type VaultNote,
} from "./vaultStore.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");

const app = express();
app.use(express.json({ limit: "20mb" }));

function normalizeNoteTitle(value: string) {
  return value.trim().toLowerCase();
}

function sanitizeExportFilename(value: string) {
  const fallback = "Untitled_Note.pdf";
  const base = value.trim() || fallback;
  const withExtension = base.toLowerCase().endsWith(".pdf") ? base : `${base}.pdf`;
  return (
    withExtension
      .replace(/[\/\\?%*:|"<>]/g, "_")
      .replace(/\s+/g, "_")
      .replace(/^_+|_+$/g, "") || fallback
  );
}

function cleanMarkdownForPdf(value: string) {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/```([\s\S]*?)```/g, (_match, code) => `\n${code}\n`)
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, (_match, alt) => `[image: ${alt || "untitled"}]`)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/[*_~`]/g, "")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .trim();
}

async function getUniqueNoteTitle(
  vaultId: string,
  candidateTitle: string,
  excludeId?: string,
) {
  const base = candidateTitle.trim() || "Untitled Note";
  const notes = await listNotes(projectRoot);
  const usedTitles = new Set(
    notes
      .filter((note) => note.vaultId === vaultId && note.id !== excludeId)
      .map((note) => normalizeNoteTitle(note.title)),
  );

  if (!usedTitles.has(normalizeNoteTitle(base))) {
    return base;
  }

  let index = 2;
  let next = `${base} ${index}`;
  while (usedTitles.has(normalizeNoteTitle(next))) {
    index += 1;
    next = `${base} ${index}`;
  }

  return next;
}

app.get("/api/notes", async (_req, res) => {
  try {
    const notes = await listNotes(projectRoot);
    res.json({ notes });
  } catch (err) {
    res.status(500).json({ error: "Failed to list notes" });
  }
});

app.get("/api/notes/:id", async (req, res) => {
  const id = req.params.id;
  const vaultId = typeof req.query.vaultId === "string" ? req.query.vaultId : undefined;
  const note = await getNote(projectRoot, id, vaultId);
  if (!note) return res.status(404).json({ error: "Not found" });
  return res.json({ note });
});

app.post("/api/export-pdf", async (req, res) => {
  try {
    const title =
      typeof req.body?.title === "string" && req.body.title.trim()
        ? req.body.title.trim()
        : "Untitled Note";
    const date = typeof req.body?.date === "string" ? req.body.date : "";
    const vaultName =
      typeof req.body?.vaultName === "string" && req.body.vaultName.trim()
        ? req.body.vaultName.trim()
        : "Local Vault";
    const content = typeof req.body?.content === "string" ? req.body.content : "";
    const theme = req.body?.theme === "dark" ? "dark" : "light";
    const filename = sanitizeExportFilename(
      typeof req.body?.filename === "string" ? req.body.filename : `${title}.pdf`,
    );

    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "pt",
      format: "a4",
      compress: true,
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 54;
    const maxWidth = pageWidth - margin * 2;
    const darkMode = theme === "dark";
    const textColor: [number, number, number] = darkMode ? [228, 228, 231] : [26, 26, 26];
    const mutedColor: [number, number, number] = darkMode ? [161, 161, 170] : [107, 114, 128];
    let y = margin;

    const setTextColor = (color: [number, number, number]) => {
      pdf.setTextColor(color[0], color[1], color[2]);
    };

    const paintPage = () => {
      if (!darkMode) return;
      pdf.setFillColor(19, 22, 29);
      pdf.rect(0, 0, pageWidth, pageHeight, "F");
    };

    const ensureRoom = (height: number) => {
      if (y + height <= pageHeight - margin) return;
      pdf.addPage();
      paintPage();
      y = margin;
    };

    paintPage();
    pdf.setFont("times", "bold");
    pdf.setFontSize(26);
    setTextColor(textColor);
    const titleLines = pdf.splitTextToSize(title, maxWidth) as string[];
    pdf.text(titleLines, margin, y);
    y += titleLines.length * 30 + 6;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    setTextColor(mutedColor);
    pdf.text(`${date}${date ? " · " : ""}${vaultName}`, margin, y);
    y += 34;

    const body = cleanMarkdownForPdf(content) || "No note content to export.";
    for (const rawLine of body.split("\n")) {
      const line = rawLine.trimEnd();
      if (!line.trim()) {
        y += 12;
        continue;
      }

      const isList = /^\s*(?:[-*+]|\d+\.)\s+/.test(line);
      const text = isList ? line.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "- ") : line;
      pdf.setFont("helvetica", isList ? "normal" : "normal");
      pdf.setFontSize(11);
      setTextColor(textColor);
      const wrapped = pdf.splitTextToSize(text, maxWidth) as string[];
      ensureRoom(wrapped.length * 16 + 6);
      pdf.text(wrapped, margin, y);
      y += wrapped.length * 16 + 6;
    }

    const exportDir = path.join(projectRoot, "exports");
    await fsp.mkdir(exportDir, { recursive: true });
    const filePath = path.join(exportDir, filename);
    await fsp.writeFile(filePath, Buffer.from(pdf.output("arraybuffer")));

    return res.json({ success: true, path: filePath, filename });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to export PDF";
    return res.status(500).json({ success: false, error: message });
  }
});

app.get("/api/vaults", async (_req, res) => {
  try {
    const vaults = await listVaults(projectRoot);
    res.json({
      vaults: vaults.map(({ id, name, description, createdAt, icon, isExternal }) => ({
        id,
        name,
        description,
        createdAt,
        icon,
        isExternal: Boolean(isExternal),
      })),
    });
  } catch {
    res.status(500).json({ error: "Failed to list vaults" });
  }
});

app.post("/api/vaults", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const description =
    typeof req.body?.description === "string" ? req.body.description : undefined;
  if (!name) {
    return res.status(400).json({ error: "Vault name is required" });
  }
  try {
    const vault = await createVault(projectRoot, { name, description });
    return res.status(201).json({
      vault: {
        id: vault.id,
        name: vault.name,
        description: vault.description,
        createdAt: vault.createdAt,
        icon: vault.icon,
        isExternal: Boolean(vault.isExternal),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create vault";
    return res.status(400).json({ error: message });
  }
});

app.post("/api/vaults/add-existing", async (req, res) => {
  const folderPath =
    typeof req.body?.folderPath === "string" ? req.body.folderPath : "";
  const name = typeof req.body?.name === "string" ? req.body.name : undefined;
  const description =
    typeof req.body?.description === "string" ? req.body.description : undefined;

  if (!folderPath.trim()) {
    return res.status(400).json({ error: "Folder path is required" });
  }

  try {
    const vault = await addExistingVault(projectRoot, {
      folderPath,
      name,
      description,
    });
    return res.status(201).json({
      vault: {
        id: vault.id,
        name: vault.name,
        description: vault.description,
        createdAt: vault.createdAt,
        icon: vault.icon,
        isExternal: Boolean(vault.isExternal),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to add existing vault";
    return res.status(400).json({ error: message });
  }
});

app.post("/api/vaults/import-files", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name : undefined;
  const description =
    typeof req.body?.description === "string" ? req.body.description : undefined;
  const files = Array.isArray(req.body?.files) ? req.body.files : [];

  try {
    const vault = await importVaultFromFiles(projectRoot, {
      name,
      description,
      files,
    });
    return res.status(201).json({
      vault: {
        id: vault.id,
        name: vault.name,
        description: vault.description,
        createdAt: vault.createdAt,
        icon: vault.icon,
        isExternal: Boolean(vault.isExternal),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to import vault";
    return res.status(400).json({ error: message });
  }
});

app.delete("/api/vaults/:id", async (req, res) => {
  const id = req.params.id;
  try {
    await deleteVault(projectRoot, id);
    return res.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete vault";
    const status = message.startsWith("Vault not found:") ? 404 : 400;
    return res.status(status).json({ error: message });
  }
});

app.patch("/api/vaults/:id", async (req, res) => {
  const id = req.params.id;
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const description =
    typeof req.body?.description === "string" ? req.body.description : undefined;

  if (!name) {
    return res.status(400).json({ error: "Vault name is required" });
  }

  try {
    const vault = await renameVault(projectRoot, id, { name, description });
    return res.json({
      vault: {
        id: vault.id,
        name: vault.name,
        description: vault.description,
        createdAt: vault.createdAt,
        icon: vault.icon,
        isExternal: Boolean(vault.isExternal),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to rename vault";
    const status = message.startsWith("Vault not found:") ? 404 : 400;
    return res.status(status).json({ error: message });
  }
});

app.post("/api/notes", async (req, res) => {
  const id = `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    const vaultId =
      typeof req.body?.vaultId === "string" && req.body.vaultId.trim()
        ? req.body.vaultId
        : "vault-local";
    const requestedTitle =
      typeof req.body?.title === "string" ? req.body.title : "Untitled Note";
    const title = await getUniqueNoteTitle(vaultId, requestedTitle);

    const note: VaultNote = {
      id,
      vaultId,
      title,
      content: req.body?.content ?? "# Untitled Note\n\nStart writing...",
      date:
        req.body?.date ??
        new Date().toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        }),
      tags: Array.isArray(req.body?.tags) ? req.body.tags : ["Draft"],
      layoutType: req.body?.layoutType === "minimal" ? "minimal" : "editorial",
      links: Array.isArray(req.body?.links) ? req.body.links : [],
      updatedAt:
        typeof req.body?.updatedAt === "string" ? req.body.updatedAt : new Date().toISOString(),
      archived: Boolean(req.body?.archived),
      shared: Boolean(req.body?.shared),
      noteType: req.body?.noteType === "drawing" ? "drawing" : "note",
    };

    const saved = await upsertNote(projectRoot, note);
    res.status(201).json({ note: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create note";
    res.status(500).json({ error: message });
  }
});

app.put("/api/notes/:id", async (req, res) => {
  const id = req.params.id;
  const body = req.body ?? {};

  if (!body || typeof body !== "object") {
    return res.status(400).json({ error: "Invalid payload" });
  }

  try {
    const vaultId =
      typeof body.vaultId === "string" && body.vaultId.trim()
        ? body.vaultId
        : "vault-local";
    const requestedTitle =
      typeof body.title === "string" ? body.title : "Untitled Note";
    const title = await getUniqueNoteTitle(vaultId, requestedTitle, id);

    const note: VaultNote = {
      id,
      vaultId,
      title,
      content: body.content ?? "",
      date:
        body.date ??
        new Date().toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        }),
      tags: Array.isArray(body.tags) ? body.tags : ["Draft"],
      layoutType: body.layoutType === "minimal" ? "minimal" : "editorial",
      links: Array.isArray(body.links) ? body.links : [],
      updatedAt:
        typeof body.updatedAt === "string" ? body.updatedAt : new Date().toISOString(),
      archived: Boolean(body.archived),
      shared: Boolean(body.shared),
      noteType: body.noteType === "drawing" ? "drawing" : "note",
    };

    const saved = await upsertNote(projectRoot, note);
    res.json({ note: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save note";
    res.status(500).json({ error: message });
  }
});

app.delete("/api/notes/:id", async (req, res) => {
  const id = req.params.id;
  const vaultId = typeof req.query.vaultId === "string" ? req.query.vaultId : undefined;
  const ok = await deleteNote(projectRoot, id, vaultId);
  res.json({ ok });
});

const port = Number(process.env.VAULT_SERVER_PORT || 5174);
app.listen(port, () => {
  // Intentionally minimal log.
  console.log(`[vault] listening on :${port}`);
});
