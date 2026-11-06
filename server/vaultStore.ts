import fs from "node:fs/promises";
import path from "node:path";
import type { Stats } from "node:fs";

export type VaultNote = {
  id: string;
  vaultId: string;
  title: string;
  content: string;
  date: string;
  updatedAt?: string;
  tags: string[];
  layoutType: "editorial" | "minimal";
  links: string[];
  archived?: boolean;
  shared?: boolean;
  noteType?: "note" | "drawing";
};

export type VaultRecord = {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  dir: string;
  icon?: string;
  isExternal?: boolean;
};

type VaultRegistry = {
  version: 1;
  vaults: VaultRecord[];
};

type Frontmatter = Record<string, unknown>;

const DEFAULT_VAULT_ID = "vault-local";
const VAULT_REGISTRY_FILE = ".zine-vaults.json";

function nowDateString() {
  return new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function getVaultDir(projectRoot: string) {
  return path.join(projectRoot, "vault");
}

function getRegistryPath(projectRoot: string) {
  return path.join(projectRoot, VAULT_REGISTRY_FILE);
}

function isInsidePath(parent: string, child: string) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true });
}

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function sanitizeNoteId(value: string) {
  return value.replace(/[^a-zA-Z0-9-_]/g, "").trim();
}

function dateForVaultMeta() {
  return new Date().toISOString().slice(0, 10);
}

async function fileExists(p: string) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function ensureDefaultRegistry(projectRoot: string): Promise<VaultRegistry> {
  const defaultVaultDir = getVaultDir(projectRoot);
  await ensureDir(defaultVaultDir);
  const registry: VaultRegistry = {
    version: 1,
    vaults: [
      {
        id: DEFAULT_VAULT_ID,
        name: "Local Vault",
        description: "Notes stored as markdown files in /vault.",
        createdAt: "Local",
        dir: defaultVaultDir,
        icon: "folder",
      },
    ],
  };
  const legacyVaults = await discoverVaultDirectories(projectRoot, registry.vaults);
  registry.vaults.push(...legacyVaults);
  await fs.writeFile(getRegistryPath(projectRoot), JSON.stringify(registry, null, 2), "utf8");
  return registry;
}

async function discoverVaultDirectories(
  projectRoot: string,
  existing: VaultRecord[],
): Promise<VaultRecord[]> {
  const vaultsRoot = path.join(projectRoot, "vaults");
  if (!(await fileExists(vaultsRoot))) return [];
  const entries = await fs.readdir(vaultsRoot, { withFileTypes: true });
  const usedIds = new Set(existing.map((v) => v.id));
  const usedDirs = new Set(existing.map((v) => path.resolve(v.dir)));
  const found: VaultRecord[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.resolve(path.join(vaultsRoot, entry.name));
    if (usedDirs.has(dir)) continue;
    let baseId = `vault-${slugify(entry.name)}`;
    if (!baseId || baseId === "vault-") baseId = `vault-${Date.now()}`;
    let id = baseId;
    let idx = 1;
    while (usedIds.has(id)) {
      idx += 1;
      id = `${baseId}-${idx}`;
    }
    usedIds.add(id);
    usedDirs.add(dir);
    found.push({
      id,
      name: entry.name,
      description: `Recovered from ${entry.name}`,
      createdAt: dateForVaultMeta(),
      dir,
      icon: "folder",
      isExternal: false,
    });
  }

  return found;
}

async function readRegistry(projectRoot: string): Promise<VaultRegistry> {
  const p = getRegistryPath(projectRoot);
  if (!(await fileExists(p))) {
    return ensureDefaultRegistry(projectRoot);
  }
  try {
    const raw = await fs.readFile(p, "utf8");
    const parsed = JSON.parse(raw) as VaultRegistry;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.vaults)) {
      return ensureDefaultRegistry(projectRoot);
    }
    if (!parsed.vaults.some((v) => v.id === DEFAULT_VAULT_ID)) {
      const merged: VaultRegistry = {
        version: 1,
        vaults: [
          {
            id: DEFAULT_VAULT_ID,
            name: "Local Vault",
            description: "Notes stored as markdown files in /vault.",
            createdAt: "Local",
            dir: getVaultDir(projectRoot),
            icon: "folder",
          },
          ...parsed.vaults,
        ],
      };
      await fs.writeFile(p, JSON.stringify(merged, null, 2), "utf8");
      return merged;
    }
    const discovered = await discoverVaultDirectories(projectRoot, parsed.vaults);
    if (discovered.length > 0) {
      const merged: VaultRegistry = {
        version: 1,
        vaults: [...parsed.vaults, ...discovered],
      };
      await fs.writeFile(p, JSON.stringify(merged, null, 2), "utf8");
      return merged;
    }
    return parsed;
  } catch {
    return ensureDefaultRegistry(projectRoot);
  }
}

async function writeRegistry(projectRoot: string, registry: VaultRegistry) {
  await fs.writeFile(getRegistryPath(projectRoot), JSON.stringify(registry, null, 2), "utf8");
}

function parseFrontmatter(raw: string): { frontmatter: Frontmatter; body: string } {
  if (!raw.startsWith("---\n")) return { frontmatter: {}, body: raw };
  const endIdx = raw.indexOf("\n---\n", 4);
  if (endIdx === -1) return { frontmatter: {}, body: raw };

  const fmBlock = raw.slice(4, endIdx).trim();
  const body = raw.slice(endIdx + "\n---\n".length);

  const frontmatter: Frontmatter = {};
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

function toFrontmatter(note: VaultNote) {
  const fm: Record<string, string> = {
    id: JSON.stringify(note.id),
    title: JSON.stringify(note.title),
    date: JSON.stringify(note.date),
    updatedAt: JSON.stringify(note.updatedAt ?? null),
    tags: JSON.stringify(note.tags),
    layoutType: JSON.stringify(note.layoutType),
    links: JSON.stringify(note.links ?? []),
    vaultId: JSON.stringify(note.vaultId),
    archived: JSON.stringify(Boolean(note.archived)),
    shared: JSON.stringify(Boolean(note.shared)),
    noteType: JSON.stringify(note.noteType === "drawing" ? "drawing" : "note"),
  };
  const lines = Object.entries(fm).map(([k, v]) => `${k}: ${v}`);
  return `---\n${lines.join("\n")}\n---\n`;
}

function noteFromFile(id: string, raw: string, fallbackVaultId: string, stats?: Stats): VaultNote {
  const { frontmatter, body } = parseFrontmatter(raw);

  const title =
    typeof frontmatter.title === "string"
      ? frontmatter.title
      : id.replace(/^note-/, "").replace(/[-_]/g, " ");

  const date = typeof frontmatter.date === "string" ? frontmatter.date : stats ? nowDateString() : nowDateString();

  const tags = Array.isArray(frontmatter.tags)
    ? frontmatter.tags.filter((t) => typeof t === "string")
    : ["Draft"];

  const layoutType = frontmatter.layoutType === "minimal" ? "minimal" : "editorial";

  const vaultId =
    typeof frontmatter.vaultId === "string" && frontmatter.vaultId.trim()
      ? frontmatter.vaultId
      : fallbackVaultId;

  const links = Array.isArray(frontmatter.links)
    ? frontmatter.links.filter((l) => typeof l === "string")
    : [];

  const updatedAt =
    typeof frontmatter.updatedAt === "string" && frontmatter.updatedAt.trim()
      ? frontmatter.updatedAt
      : stats
        ? new Date(stats.mtimeMs).toISOString()
        : undefined;

  const archived = Boolean(frontmatter.archived);
  const shared = Boolean(frontmatter.shared);
  const noteType = frontmatter.noteType === "drawing" ? "drawing" : "note";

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
    archived,
    shared,
    noteType,
  };
}

function filePathForId(vaultDir: string, id: string) {
  const safeId = sanitizeNoteId(id) || `note-${Date.now()}`;
  return path.join(vaultDir, `${safeId}.md`);
}

async function listNotesInVault(vault: VaultRecord): Promise<Array<{ note: VaultNote; mtimeMs: number }>> {
  await ensureDir(vault.dir);
  const entries = await fs.readdir(vault.dir, { withFileTypes: true });
  const mdFiles = entries.filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".md")).map((e) => e.name);

  const notesWithMeta = await Promise.all(
    mdFiles.map(async (name) => {
      const fullPath = path.join(vault.dir, name);
      const [raw, stats] = await Promise.all([fs.readFile(fullPath, "utf8"), fs.stat(fullPath)]);
      const baseId = sanitizeNoteId(name.replace(/\.md$/i, "")) || `imported-${Date.now()}`;
      return {
        note: noteFromFile(baseId, raw, vault.id, stats),
        mtimeMs: stats.mtimeMs,
      };
    }),
  );

  return notesWithMeta.map((entry) => ({
    ...entry,
    note: { ...entry.note, vaultId: vault.id },
  }));
}

export async function listVaults(projectRoot: string): Promise<VaultRecord[]> {
  const registry = await readRegistry(projectRoot);
  for (const vault of registry.vaults) {
    await ensureDir(vault.dir);
  }
  return registry.vaults;
}

export async function createVault(
  projectRoot: string,
  payload: { name: string; description?: string },
): Promise<VaultRecord> {
  const name = payload.name?.trim();
  if (!name) {
    throw new Error("Vault name is required");
  }

  const registry = await readRegistry(projectRoot);
  let baseId = `vault-${slugify(name)}`;
  if (!baseId || baseId === "vault-") {
    baseId = `vault-${Date.now()}`;
  }

  let id = baseId;
  let idx = 1;
  const existingIds = new Set(registry.vaults.map((v) => v.id));
  while (existingIds.has(id)) {
    idx += 1;
    id = `${baseId}-${idx}`;
  }

  const vaultRoot = path.join(projectRoot, "vaults");
  await ensureDir(vaultRoot);
  const dir = path.join(vaultRoot, id);
  await ensureDir(dir);

  const created: VaultRecord = {
    id,
    name,
    description: payload.description?.trim() || "A new collection of life manuals.",
    createdAt: dateForVaultMeta(),
    dir,
    icon: "folder",
    isExternal: false,
  };
  registry.vaults.push(created);
  await writeRegistry(projectRoot, registry);
  return created;
}

export async function renameVault(
  projectRoot: string,
  vaultId: string,
  payload: { name: string; description?: string },
): Promise<VaultRecord> {
  const id = vaultId.trim();
  const name = payload.name?.trim();

  if (!id) {
    throw new Error("Vault id is required");
  }

  if (!name) {
    throw new Error("Vault name is required");
  }

  const registry = await readRegistry(projectRoot);
  const index = registry.vaults.findIndex((vault) => vault.id === id);

  if (index === -1) {
    throw new Error(`Vault not found: ${id}`);
  }

  const existing = registry.vaults[index];
  const updated: VaultRecord = {
    ...existing,
    name,
    description:
      typeof payload.description === "string"
        ? payload.description.trim() || existing.description
        : existing.description,
  };

  registry.vaults[index] = updated;
  await writeRegistry(projectRoot, registry);
  return updated;
}

export async function deleteVault(projectRoot: string, vaultId: string): Promise<VaultRecord> {
  const id = vaultId.trim();
  if (!id) {
    throw new Error("Vault id is required");
  }
  if (id === DEFAULT_VAULT_ID) {
    throw new Error("Local Vault cannot be deleted");
  }

  const registry = await readRegistry(projectRoot);
  const index = registry.vaults.findIndex((v) => v.id === id);
  if (index === -1) {
    throw new Error(`Vault not found: ${id}`);
  }

  const [removed] = registry.vaults.splice(index, 1);
  await writeRegistry(projectRoot, registry);

  // Only remove files for managed vault folders inside the project vault root.
  const managedRoot = path.resolve(path.join(projectRoot, "vaults"));
  const resolvedDir = path.resolve(removed.dir);
  const canDeleteDirectory = !removed.isExternal && isInsidePath(managedRoot, resolvedDir);
  if (canDeleteDirectory) {
    await fs.rm(resolvedDir, { recursive: true, force: true });
  }

  return removed;
}

export async function addExistingVault(
  projectRoot: string,
  payload: { folderPath: string; name?: string; description?: string },
): Promise<VaultRecord> {
  const folderPath = payload.folderPath?.trim();
  if (!folderPath) {
    throw new Error("Folder path is required");
  }

  const resolved = path.resolve(projectRoot, folderPath);
  let stats: Stats;
  try {
    stats = await fs.stat(resolved);
  } catch {
    throw new Error("Folder path does not exist");
  }
  if (!stats.isDirectory()) {
    throw new Error("Provided path is not a directory");
  }

  const registry = await readRegistry(projectRoot);
  const already = registry.vaults.find((v) => path.resolve(v.dir) === resolved);
  if (already) {
    return already;
  }

  const suggested = payload.name?.trim() || path.basename(resolved) || "Imported Vault";
  let baseId = `vault-${slugify(suggested)}`;
  if (!baseId || baseId === "vault-") baseId = `vault-${Date.now()}`;
  let id = baseId;
  let idx = 1;
  const existingIds = new Set(registry.vaults.map((v) => v.id));
  while (existingIds.has(id)) {
    idx += 1;
    id = `${baseId}-${idx}`;
  }

  const created: VaultRecord = {
    id,
    name: suggested,
    description: payload.description?.trim() || `Imported from ${resolved}`,
    createdAt: dateForVaultMeta(),
    dir: resolved,
    icon: "folder",
    isExternal: true,
  };

  registry.vaults.push(created);
  await writeRegistry(projectRoot, registry);
  return created;
}

export async function importVaultFromFiles(
  projectRoot: string,
  payload: {
    name?: string;
    description?: string;
    files: Array<{ path: string; content: string }>;
  },
): Promise<VaultRecord> {
  const files = Array.isArray(payload.files) ? payload.files : [];
  const mdFiles = files.filter(
    (f) =>
      typeof f.path === "string" &&
      f.path.toLowerCase().endsWith(".md") &&
      typeof f.content === "string",
  );
  if (mdFiles.length === 0) {
    throw new Error("No markdown files found in selected folder");
  }

  const name = payload.name?.trim() || "Imported Vault";
  const created = await createVault(projectRoot, {
    name,
    description: payload.description?.trim() || `Imported ${mdFiles.length} markdown files`,
  });
  await ensureDir(created.dir);

  const usedNames = new Set<string>();
  for (const file of mdFiles) {
    const rel = file.path.replace(/\\/g, "/");
    const leaf = rel.split("/").pop() || "note.md";
    const base = leaf.replace(/\.md$/i, "");
    let safe = sanitizeNoteId(base) || `note-${Date.now()}`;
    let candidate = `${safe}.md`;
    let index = 1;
    while (usedNames.has(candidate)) {
      index += 1;
      candidate = `${safe}-${index}.md`;
    }
    usedNames.add(candidate);

    const frontmatter = toFrontmatter({
      id: safe,
      vaultId: created.id,
      title: base || "Untitled Note",
      content: "",
      date: nowDateString(),
      tags: ["Draft"],
      layoutType: "editorial",
      links: [],
    });
    const body = file.content.startsWith("---\n") ? file.content : `${frontmatter}${file.content}`;
    await fs.writeFile(path.join(created.dir, candidate), body, "utf8");
  }

  return created;
}

async function resolveVault(projectRoot: string, vaultId: string): Promise<VaultRecord> {
  const vaults = await listVaults(projectRoot);
  const found = vaults.find((v) => v.id === vaultId);
  if (!found) throw new Error(`Vault not found: ${vaultId}`);
  return found;
}

export async function listNotes(projectRoot: string): Promise<VaultNote[]> {
  const vaults = await listVaults(projectRoot);
  const notesWithMeta = (
    await Promise.all(vaults.map((vault) => listNotesInVault(vault)))
  ).flat();
  notesWithMeta.sort((a, b) => b.mtimeMs - a.mtimeMs);

  const byId = new Map<string, VaultNote>();
  for (const { note } of notesWithMeta) {
    if (!byId.has(note.id)) byId.set(note.id, note);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const aTs = Date.parse(a.updatedAt || "") || 0;
    const bTs = Date.parse(b.updatedAt || "") || 0;
    return bTs - aTs;
  });
}

export async function getNote(
  projectRoot: string,
  id: string,
  vaultId?: string,
): Promise<VaultNote | null> {
  const safeId = sanitizeNoteId(id);
  if (!safeId) return null;

  if (vaultId) {
    const vault = await resolveVault(projectRoot, vaultId);
    const p = filePathForId(vault.dir, safeId);
    try {
      const [raw, stats] = await Promise.all([fs.readFile(p, "utf8"), fs.stat(p)]);
      return noteFromFile(safeId, raw, vault.id, stats);
    } catch {
      return null;
    }
  }

  const vaults = await listVaults(projectRoot);
  for (const vault of vaults) {
    const p = filePathForId(vault.dir, safeId);
    try {
      const [raw, stats] = await Promise.all([fs.readFile(p, "utf8"), fs.stat(p)]);
      return noteFromFile(safeId, raw, vault.id, stats);
    } catch {
      // continue
    }
  }
  return null;
}

export async function upsertNote(projectRoot: string, note: VaultNote): Promise<VaultNote> {
  const targetVaultId = note.vaultId || DEFAULT_VAULT_ID;
  const vault = await resolveVault(projectRoot, targetVaultId);

  const normalized: VaultNote = {
    ...note,
    id: sanitizeNoteId(note.id) || `note-${Date.now()}`,
    vaultId: targetVaultId,
    tags: note.tags?.length ? note.tags : ["Draft"],
    links: note.links ?? [],
    layoutType: note.layoutType === "minimal" ? "minimal" : "editorial",
    updatedAt: note.updatedAt ?? new Date().toISOString(),
    archived: Boolean(note.archived),
    shared: Boolean(note.shared),
    noteType: note.noteType === "drawing" ? "drawing" : "note",
  };

  const p = filePathForId(vault.dir, normalized.id);
  const raw = `${toFrontmatter(normalized)}${normalized.content ?? ""}`;
  await fs.writeFile(p, raw, "utf8");
  return normalized;
}

export async function deleteNote(
  projectRoot: string,
  id: string,
  vaultId?: string,
): Promise<boolean> {
  const safeId = sanitizeNoteId(id);
  if (!safeId) return false;

  if (vaultId) {
    const vault = await resolveVault(projectRoot, vaultId);
    const p = filePathForId(vault.dir, safeId);
    try {
      await fs.unlink(p);
      return true;
    } catch {
      return false;
    }
  }

  const vaults = await listVaults(projectRoot);
  for (const vault of vaults) {
    const p = filePathForId(vault.dir, safeId);
    try {
      await fs.unlink(p);
      return true;
    } catch {
      // continue
    }
  }
  return false;
}
