import fs from "node:fs/promises";
import path from "node:path";

const DEFAULT_VAULT_ID = "vault-local";

export function getVaultDir(projectRoot) {
  return path.join(projectRoot, "vault");
}

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

function parseFrontmatter(raw) {
  if (!raw.startsWith("---\n")) return { frontmatter: {}, body: raw };
  const endIdx = raw.indexOf("\n---\n", 4);
  if (endIdx === -1) return { frontmatter: {}, body: raw };

  const fmBlock = raw.slice(4, endIdx).trim();
  const body = raw.slice(endIdx + "\n---\n".length);

  const frontmatter = {};
  for (const line of fmBlock.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const sep = trimmed.indexOf(":");
    if (sep === -1) continue;
    const key = trimmed.slice(0, sep).trim();
    const valueRaw = trimmed.slice(sep + 1).trim();
    try {
      frontmatter[key] = JSON.parse(valueRaw);
    } catch {
      frontmatter[key] = valueRaw.replace(/^"(.*)"$/, "$1");
    }
  }

  return { frontmatter, body };
}

function toFrontmatter(note) {
  const fm = {
    id: JSON.stringify(note.id),
    title: JSON.stringify(note.title),
    date: JSON.stringify(note.date),
    updatedAt: JSON.stringify(note.updatedAt ?? null),
    tags: JSON.stringify(note.tags),
    layoutType: JSON.stringify(note.layoutType),
    links: JSON.stringify(note.links ?? []),
    vaultId: JSON.stringify(note.vaultId),
  };
  const lines = Object.entries(fm).map(([k, v]) => `${k}: ${v}`);
  return `---\n${lines.join("\n")}\n---\n`;
}

function noteFromFile(id, raw, stats) {
  const { frontmatter, body } = parseFrontmatter(raw);

  const title =
    typeof frontmatter.title === "string"
      ? frontmatter.title
      : id.replace(/^note-/, "").replace(/[-_]/g, " ");

  const date =
    typeof frontmatter.date === "string"
      ? frontmatter.date
      : stats
        ? new Date(stats.mtimeMs).toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
          })
        : new Date().toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
          });

  const tags = Array.isArray(frontmatter.tags)
    ? frontmatter.tags.filter((t) => typeof t === "string")
    : [];

  const layoutType = frontmatter.layoutType === "minimal" ? "minimal" : "editorial";

  const vaultId =
    typeof frontmatter.vaultId === "string" ? frontmatter.vaultId : DEFAULT_VAULT_ID;

  const links = Array.isArray(frontmatter.links)
    ? frontmatter.links.filter((l) => typeof l === "string")
    : [];

  const updatedAt =
    typeof frontmatter.updatedAt === "string"
      ? frontmatter.updatedAt
      : stats
        ? new Date(stats.mtimeMs).toISOString()
        : undefined;

  return {
    id,
    vaultId,
    title,
    content: body,
    date,
    updatedAt,
    tags,
    layoutType,
    links,
  };
}

function filePathForId(vaultDir, id) {
  const safeId = String(id).replace(/[^a-zA-Z0-9-_]/g, "");
  return path.join(vaultDir, `${safeId}.md`);
}

export async function listNotes(projectRoot) {
  const vaultDir = getVaultDir(projectRoot);
  await ensureDir(vaultDir);

  const entries = await fs.readdir(vaultDir, { withFileTypes: true });
  const mdFiles = entries
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".md"))
    .map((e) => e.name);

  const notesWithMeta = await Promise.all(
    mdFiles.map(async (name) => {
      const id = name.replace(/\.md$/i, "");
      const fullPath = path.join(vaultDir, name);
      const [raw, stats] = await Promise.all([
        fs.readFile(fullPath, "utf8"),
        fs.stat(fullPath),
      ]);
      return { note: noteFromFile(id, raw, stats), mtimeMs: stats.mtimeMs };
    }),
  );

  notesWithMeta.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return notesWithMeta.map((n) => n.note);
}

export async function getNote(projectRoot, id) {
  const vaultDir = getVaultDir(projectRoot);
  await ensureDir(vaultDir);

  const p = filePathForId(vaultDir, id);
  try {
    const [raw, stats] = await Promise.all([fs.readFile(p, "utf8"), fs.stat(p)]);
    return noteFromFile(id, raw, stats);
  } catch {
    return null;
  }
}

export async function upsertNote(projectRoot, note) {
  const vaultDir = getVaultDir(projectRoot);
  await ensureDir(vaultDir);

  const normalized = {
    ...note,
    vaultId: note.vaultId || DEFAULT_VAULT_ID,
    tags: note.tags?.length ? note.tags : [],
    links: note.links ?? [],
    layoutType: note.layoutType === "minimal" ? "minimal" : "editorial",
    updatedAt: note.updatedAt ?? new Date().toISOString(),
  };

  const p = filePathForId(vaultDir, normalized.id);
  const raw = `${toFrontmatter(normalized)}${normalized.content ?? ""}`;
  await fs.writeFile(p, raw, "utf8");
  return normalized;
}

export async function deleteNote(projectRoot, id) {
  const vaultDir = getVaultDir(projectRoot);
  await ensureDir(vaultDir);

  const p = filePathForId(vaultDir, id);
  try {
    await fs.unlink(p);
    return true;
  } catch {
    return false;
  }
}

