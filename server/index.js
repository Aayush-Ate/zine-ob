import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deleteNote, getNote, listNotes, upsertNote } from "./vaultStore.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");

const app = express();
app.use(express.json({ limit: "2mb" }));

app.get("/api/notes", async (_req, res) => {
  try {
    const notes = await listNotes(projectRoot);
    res.json({ notes });
  } catch {
    res.status(500).json({ error: "Failed to list notes" });
  }
});

app.get("/api/notes/:id", async (req, res) => {
  const id = req.params.id;
  const note = await getNote(projectRoot, id);
  if (!note) return res.status(404).json({ error: "Not found" });
  return res.json({ note });
});

app.post("/api/notes", async (req, res) => {
  const now = Date.now();
  const id = `note-${now}`;

  const note = {
    id,
    vaultId: "vault-local",
    title: req.body?.title ?? "Untitled Note",
    content: req.body?.content ?? "# Untitled Note\n\nStart writing...",
    date:
      req.body?.date ??
      new Date().toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
    updatedAt: new Date().toISOString(),
    tags: Array.isArray(req.body?.tags) ? req.body.tags : [],
    layoutType: req.body?.layoutType === "minimal" ? "minimal" : "editorial",
    links: Array.isArray(req.body?.links) ? req.body.links : [],
  };

  try {
    const saved = await upsertNote(projectRoot, note);
    res.status(201).json({ note: saved });
  } catch {
    res.status(500).json({ error: "Failed to create note" });
  }
});

app.put("/api/notes/:id", async (req, res) => {
  const id = req.params.id;
  const body = req.body ?? {};

  if (!body || typeof body !== "object") {
    return res.status(400).json({ error: "Invalid payload" });
  }

  const note = {
    id,
    vaultId: body.vaultId ?? "vault-local",
    title: body.title ?? "Untitled Note",
    content: body.content ?? "",
    date:
      body.date ??
      new Date().toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
    updatedAt: new Date().toISOString(),
    tags: Array.isArray(body.tags) ? body.tags : [],
    layoutType: body.layoutType === "minimal" ? "minimal" : "editorial",
    links: Array.isArray(body.links) ? body.links : [],
  };

  try {
    const saved = await upsertNote(projectRoot, note);
    res.json({ note: saved });
  } catch {
    res.status(500).json({ error: "Failed to save note" });
  }
});

app.delete("/api/notes/:id", async (req, res) => {
  const id = req.params.id;
  const ok = await deleteNote(projectRoot, id);
  res.json({ ok });
});

// Proxy external images for export/print so browser can fetch same-origin.
app.get("/api/proxy-image", async (req, res) => {
  const url = String(req.query.url || "");
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return res.status(400).send("Invalid protocol");
    }

    const r = await fetch(parsed.toString(), {
      redirect: "follow",
      // Some hosts require a UA.
      headers: { "User-Agent": "zine-ob/1.0" },
    });
    if (!r.ok) return res.status(502).send("Upstream fetch failed");

    const contentType = r.headers.get("content-type") || "application/octet-stream";
    const buf = Buffer.from(await r.arrayBuffer());

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(buf);
  } catch {
    return res.status(400).send("Bad url");
  }
});

const port = Number(process.env.VAULT_SERVER_PORT || 5174);
app.listen(port, () => {
  console.log(`[vault] listening on :${port}`);
});

