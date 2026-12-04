import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_VAULT_ID = 'vault-local';

function userVaultRoot() {
  return path.join(app.getPath('userData'), 'vault-store');
}

function registryPath() {
  return path.join(userVaultRoot(), 'vaults.json');
}

function sanitizeId(value) {
  return String(value || '')
    .trim()
    .replace(/\.md$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

function safeFilename(value) {
  return sanitizeId(value) || `note-${Date.now()}`;
}

function defaultVault() {
  return {
    id: DEFAULT_VAULT_ID,
    name: 'Local Vault',
    description: `Notes stored in ${userVaultRoot()}.`,
    createdAt: 'Local',
    icon: 'folder',
  };
}

function vaultDir(vaultId) {
  return path.join(userVaultRoot(), safeFilename(vaultId || DEFAULT_VAULT_ID));
}

function ensureVaultStore() {
  fs.mkdirSync(userVaultRoot(), { recursive: true });
  if (!fs.existsSync(registryPath())) {
    const vault = defaultVault();
    fs.mkdirSync(vaultDir(vault.id), { recursive: true });
    fs.writeFileSync(registryPath(), JSON.stringify({ vaults: [vault] }, null, 2), 'utf8');
  }
}

function readRegistry() {
  ensureVaultStore();
  try {
    const parsed = JSON.parse(fs.readFileSync(registryPath(), 'utf8'));
    const vaults = Array.isArray(parsed.vaults) ? parsed.vaults : [];
    if (vaults.length) return { vaults };
  } catch {
    // Recreate a valid registry below.
  }
  const vault = defaultVault();
  fs.mkdirSync(vaultDir(vault.id), { recursive: true });
  fs.writeFileSync(registryPath(), JSON.stringify({ vaults: [vault] }, null, 2), 'utf8');
  return { vaults: [vault] };
}

function writeRegistry(registry) {
  ensureVaultStore();
  fs.writeFileSync(registryPath(), JSON.stringify(registry, null, 2), 'utf8');
}

function listVaultRecords() {
  const registry = readRegistry();
  registry.vaults.forEach((vault) => fs.mkdirSync(vaultDir(vault.id), { recursive: true }));
  return registry.vaults;
}

function serializeNote(note) {
  const normalized = {
    id: safeFilename(note.id) || `note-${Date.now()}`,
    vaultId: note.vaultId || DEFAULT_VAULT_ID,
    title: note.title || 'Untitled Note',
    date: note.date || new Date().toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }),
    updatedAt: note.updatedAt || new Date().toISOString(),
    tags: Array.isArray(note.tags) ? note.tags : [],
    layoutType: note.layoutType === 'minimal' ? 'minimal' : 'editorial',
    links: Array.isArray(note.links) ? note.links : [],
    archived: Boolean(note.archived),
    shared: Boolean(note.shared),
    noteType: note.noteType === 'drawing' ? 'drawing' : 'note',
    content: typeof note.content === 'string' ? note.content : '',
  };

  const frontmatter = {
    id: normalized.id,
    title: normalized.title,
    date: normalized.date,
    updatedAt: normalized.updatedAt,
    tags: normalized.tags,
    layoutType: normalized.layoutType,
    links: normalized.links,
    vaultId: normalized.vaultId,
    archived: normalized.archived,
    shared: normalized.shared,
    noteType: normalized.noteType,
  };

  const header = Object.entries(frontmatter)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join('\n');

  return {
    note: normalized,
    body: `---\n${header}\n---\n${normalized.content}`,
  };
}

function parseNoteFile(id, vaultId, raw, stats) {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {};
  let content = raw;

  if (match) {
    content = match[2] || '';
    for (const line of match[1].split('\n')) {
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim();
      const value = line.slice(idx + 1).trim();
      try {
        meta[key] = JSON.parse(value);
      } catch {
        meta[key] = value;
      }
    }
  }

  const fallbackDate = stats
    ? new Date(stats.mtimeMs).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });

  return {
    id: safeFilename(meta.id || id),
    vaultId: meta.vaultId || vaultId,
    title: meta.title || id.replace(/^note-/, '').replace(/[-_]/g, ' ') || 'Untitled Note',
    content,
    date: meta.date || fallbackDate,
    updatedAt: meta.updatedAt || (stats ? new Date(stats.mtimeMs).toISOString() : new Date().toISOString()),
    tags: Array.isArray(meta.tags) ? meta.tags : [],
    layoutType: meta.layoutType === 'minimal' ? 'minimal' : 'editorial',
    links: Array.isArray(meta.links) ? meta.links : [],
    archived: Boolean(meta.archived),
    shared: Boolean(meta.shared),
    noteType: meta.noteType === 'drawing' ? 'drawing' : 'note',
  };
}

function notePath(note) {
  return path.join(vaultDir(note.vaultId || DEFAULT_VAULT_ID), `${safeFilename(note.id)}.md`);
}

function upsertNote(note) {
  const { note: normalized, body } = serializeNote(note);
  const dir = vaultDir(normalized.vaultId);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(notePath(normalized), body, 'utf8');
  return normalized;
}

function listNotes() {
  const notes = [];
  for (const vault of listVaultRecords()) {
    const dir = vaultDir(vault.id);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (!file.toLowerCase().endsWith('.md')) continue;
      const filePath = path.join(dir, file);
      const stats = fs.statSync(filePath);
      const raw = fs.readFileSync(filePath, 'utf8');
      notes.push({ note: parseNoteFile(file.replace(/\.md$/i, ''), vault.id, raw, stats), mtimeMs: stats.mtimeMs });
    }
  }
  notes.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const byId = new Map();
  for (const entry of notes) {
    if (!byId.has(entry.note.id)) byId.set(entry.note.id, entry.note);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const aTs = Date.parse(a.updatedAt || '') || 0;
    const bTs = Date.parse(b.updatedAt || '') || 0;
    return bTs - aTs;
  });
}

const LEGACY_MIGRATION_MARKER = '.legacy-project-vaults-v1';

function legacyMarkdownFiles(rootDir) {
  if (!fs.existsSync(rootDir)) return [];
  const files = [];
  const visit = (currentDir) => {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
        files.push(fullPath);
      }
    }
  };
  visit(rootDir);
  return files;
}

/**
 * Bring forward the Markdown vaults that existed in the project before the
 * Electron app moved its storage into app.getPath('userData'). This is local,
 * one-time, and idempotent: existing note IDs are never overwritten.
 */
function migrateLegacyProjectVaults() {
  ensureVaultStore();
  const markerPath = path.join(userVaultRoot(), LEGACY_MIGRATION_MARKER);
  if (fs.existsSync(markerPath)) return;

  const projectRoot = __dirname;
  const legacyRoot = path.join(projectRoot, 'vault');
  const legacyVaultsRoot = path.join(projectRoot, 'vaults');
  const existingIds = new Set(listNotes().map((note) => note.id));
  const registry = readRegistry();
  let imported = 0;

  const importFolder = (folderPath, vaultId) => {
    for (const filePath of legacyMarkdownFiles(folderPath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      const stats = fs.statSync(filePath);
      const fileId = path.basename(filePath).replace(/\.md$/i, '');
      const parsed = parseNoteFile(fileId, vaultId, raw, stats);
      if (existingIds.has(parsed.id)) continue;
      upsertNote({ ...parsed, vaultId });
      existingIds.add(parsed.id);
      imported += 1;
    }
  };

  importFolder(legacyRoot, DEFAULT_VAULT_ID);

  if (fs.existsSync(legacyVaultsRoot)) {
    for (const entry of fs.readdirSync(legacyVaultsRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const name = entry.name.replace(/[-_]+/g, ' ').trim() || 'Imported Vault';
      const baseId = `vault-${safeFilename(entry.name).toLowerCase()}`;
      let vaultId = baseId;
      let suffix = 2;
      while (registry.vaults.some((vault) => vault.id === vaultId && vault.name !== name)) {
        vaultId = `${baseId}-${suffix}`;
        suffix += 1;
      }
      if (!registry.vaults.some((vault) => vault.id === vaultId)) {
        registry.vaults.push({
          id: vaultId,
          name,
          description: 'Imported from the previous local Markdown vault.',
          createdAt: new Date().toISOString(),
          icon: 'folder',
        });
      }
      importFolder(path.join(legacyVaultsRoot, entry.name), vaultId);
    }
  }

  writeRegistry(registry);
  fs.writeFileSync(markerPath, JSON.stringify({ imported, at: new Date().toISOString() }, null, 2), 'utf8');
  if (imported > 0) console.log(`Imported ${imported} legacy Markdown note(s) into the local vault store.`);
}

function compactMarkdownHtml(markdown) {
  return String(markdown || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '<div class="space"></div>';
      const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
      if (heading) {
        const level = Math.min(heading[1].length + 1, 4);
        return `<h${level}>${escapeHtml(heading[2])}</h${level}>`;
      }
      const list = trimmed.match(/^([-*+]|\d+\.)\s+(.+)$/);
      if (list) return `<p class="list">• ${escapeHtml(list[2])}</p>`;
      const quote = trimmed.match(/^>\s?(.+)$/);
      if (quote) return `<blockquote>${escapeHtml(quote[1])}</blockquote>`;
      return `<p>${escapeHtml(trimmed)}</p>`;
    })
    .join('\n');
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

ipcMain.handle('vault:list-vaults', async () => ({ vaults: listVaultRecords() }));

ipcMain.handle('vault:list-notes', async () => ({ notes: listNotes() }));

ipcMain.handle('vault:create', async (_event, payload = {}) => {
  const registry = readRegistry();
  const now = Date.now();
  const baseName = String(payload.name || 'New Vault').trim() || 'New Vault';
  const vault = {
    id: `vault-${safeFilename(baseName).toLowerCase() || now}`,
    name: baseName,
    description: payload.description || '',
    createdAt: new Date().toISOString(),
    icon: 'folder',
  };

  let suffix = 2;
  const baseId = vault.id;
  while (registry.vaults.some((existing) => existing.id === vault.id)) {
    vault.id = `${baseId}-${suffix}`;
    suffix += 1;
  }

  registry.vaults.push(vault);
  writeRegistry(registry);
  fs.mkdirSync(vaultDir(vault.id), { recursive: true });
  return { vault };
});

ipcMain.handle('vault:rename', async (_event, { id, name, description } = {}) => {
  const registry = readRegistry();
  const vault = registry.vaults.find((entry) => entry.id === id);
  if (!vault) throw new Error('Vault not found');
  vault.name = String(name || vault.name).trim() || vault.name;
  vault.description = description ?? vault.description;
  writeRegistry(registry);
  return { vault };
});

ipcMain.handle('vault:delete', async (_event, id) => {
  const registry = readRegistry();
  if (id === DEFAULT_VAULT_ID) return { ok: false };
  const next = registry.vaults.filter((vault) => vault.id !== id);
  writeRegistry({ vaults: next.length ? next : [defaultVault()] });
  return { ok: next.length !== registry.vaults.length };
});

ipcMain.handle('vault:add-existing', async (_event, payload = {}) => {
  const name = payload.name || 'Imported Vault';
  const description = payload.description || (payload.folderPath ? `From: ${payload.folderPath}` : '');
  const registry = readRegistry();
  const vault = {
    id: `vault-${safeFilename(name).toLowerCase() || Date.now()}`,
    name,
    description,
    createdAt: new Date().toISOString(),
    icon: 'folder',
    isExternal: Boolean(payload.folderPath),
  };
  let suffix = 2;
  const baseId = vault.id;
  while (registry.vaults.some((existing) => existing.id === vault.id)) {
    vault.id = `${baseId}-${suffix}`;
    suffix += 1;
  }
  registry.vaults.push(vault);
  writeRegistry(registry);
  fs.mkdirSync(vaultDir(vault.id), { recursive: true });
  return { vault };
});

ipcMain.handle('vault:import-files', async (_event, payload = {}) => {
  const registry = readRegistry();
  const name = payload.name || 'Imported Vault';
  const vault = {
    id: `vault-${safeFilename(name).toLowerCase() || Date.now()}`,
    name,
    description: payload.description || `${Array.isArray(payload.files) ? payload.files.length : 0} files imported`,
    createdAt: new Date().toISOString(),
    icon: 'folder',
  };
  let suffix = 2;
  const baseId = vault.id;
  while (registry.vaults.some((existing) => existing.id === vault.id)) {
    vault.id = `${baseId}-${suffix}`;
    suffix += 1;
  }
  registry.vaults.push(vault);
  writeRegistry(registry);
  fs.mkdirSync(vaultDir(vault.id), { recursive: true });

  for (const [index, file] of (payload.files || []).entries()) {
    const filename = path.basename(file.path || `imported-${index + 1}.md`).replace(/\.md$/i, '');
    upsertNote({
      id: `note-${Date.now()}-${index}`,
      vaultId: vault.id,
      title: filename || `Imported ${index + 1}`,
      content: file.content || '',
      tags: ['Imported'],
      layoutType: 'editorial',
      links: [],
    });
  }

  return { vault };
});

ipcMain.handle('note:create', async (_event, partial = {}) => {
  const now = Date.now();
  const note = upsertNote({
    id: `note-${now}`,
    vaultId: partial.vaultId || DEFAULT_VAULT_ID,
    title: partial.title || 'Untitled Note',
    content: partial.content ?? '# Untitled Note\n\nStart writing...',
    date: partial.date || new Date().toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }),
    tags: Array.isArray(partial.tags) ? partial.tags : ['Draft'],
    layoutType: partial.layoutType === 'minimal' ? 'minimal' : 'editorial',
    links: Array.isArray(partial.links) ? partial.links : [],
    archived: Boolean(partial.archived),
    shared: Boolean(partial.shared),
    noteType: partial.noteType === 'drawing' ? 'drawing' : 'note',
  });
  return { note };
});

ipcMain.handle('note:save', async (_event, note) => ({ note: upsertNote({ ...note, updatedAt: new Date().toISOString() }) }));

ipcMain.handle('note:delete', async (_event, { id, vaultId } = {}) => {
  const targetPath = path.join(vaultDir(vaultId || DEFAULT_VAULT_ID), `${safeFilename(id)}.md`);
  if (!fs.existsSync(targetPath)) return { ok: false };
  fs.unlinkSync(targetPath);
  return { ok: true };
});

ipcMain.handle('export-pdf', async (event, { html, css, filename, theme, bgColor, textColor, title, date, vaultName, content } = {}) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) throw new Error('No window found');

  try {
    // Create hidden window for PDF generation
    const pdfWin = new BrowserWindow({
      width: 794,
      height: 1123,
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
      },
    });

    const isCompactExport = typeof content === 'string';
    // Renderer now sends a full <!doctype><html> doc via buildObsidianExportHtml.
    // Extract <body> innerHTML to avoid nesting <html> inside <body> (inner head/@page ignored).
    const extractBodyInner = (doc) => {
      if (typeof doc !== 'string') return '';
      const m = doc.match(/<body[^>]*>([\s\S]*)<\/body>/i);
      return m ? m[1] : doc;
    };
    const bodyHtml = isCompactExport
      ? `
        <article class="compact-export">
          <h1 class="export-title">${escapeHtml(title || 'Untitled Note')}</h1>
          <p class="export-meta">${escapeHtml([date, vaultName].filter(Boolean).join(' - '))}</p>
          <div class="zine-body">${compactMarkdownHtml(content)}</div>
        </article>
      `
      : extractBodyInner(html);

    const fullHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Export</title>
  <style>
    @page { margin: 0; size: A4; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 40px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.6;
      color: ${textColor || (theme === 'dark' ? '#dcddde' : '#22201d')};
      background: ${bgColor || (theme === 'dark' ? '#1e1e1e' : '#f4f1ea')};
    }
    /* Export-specific title styling */
    .export-title { 
      font-size: 28px; 
      margin-bottom: 8px; 
      font-weight: 600;
      color: ${textColor || (theme === 'dark' ? '#dcddde' : '#22201d')};
    }
    .export-meta { 
      color: ${theme === 'dark' ? '#6b7280' : '#666'}; 
      margin-bottom: 32px; 
      font-size: 12px; 
    }
    h2, h3, h4 { break-after: avoid; margin: 22px 0 8px; }
    p { margin: 0 0 10px; }
    blockquote { margin: 12px 0; padding-left: 14px; border-left: 3px solid ${theme === 'dark' ? '#7f6df2' : '#2c55d4'}; color: #666; }
    .space { height: 12px; }
    .list { padding-left: 14px; }
    /* Captured app styles */
    ${isCompactExport ? '' : (css || '')}
    /* Ensure body colors override */
    .zine-body { background: transparent !important; }
    .zine-body img { max-width: 100%; height: auto; display: block; margin: 12px auto; }
    .katex-display { overflow-x: auto; margin: 1em 0; }
  </style>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" />
</head>
<body>
  ${bodyHtml}
</body>
</html>`;

    // Unique temp file + guaranteed cleanup (hidden window + temp litter on cancel/timeout)
    const crypto = await import('node:crypto');
    const tempPath = path.join(app.getPath('temp'), `zine-export-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.html`);
    fs.writeFileSync(tempPath, fullHtml, 'utf-8');
    const rmTemp = () => { try { fs.unlinkSync(tempPath); } catch {} };
    const destroyPdfWin = () => { try { if (!pdfWin.isDestroyed()) pdfWin.destroy(); } catch {} };

    const sanitizeSaveName = (v, fallback) => {
      const base = String(v || fallback || 'Untitled_Note').trim().slice(0, 120) || fallback;
      return base.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, '_') || fallback;
    };

    try {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('PDF render timeout')), 20000);
        pdfWin.webContents.once('did-finish-load', () => {
          clearTimeout(timeout);
          resolve();
        });
        pdfWin.loadFile(tempPath).catch(reject);
      });

      // Bounded image + font readiness inside the hidden window (no parent-window hang)
      await pdfWin.webContents.executeJavaScript(`
        (async () => {
          const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
          try { await withTimeout(document.fonts ? document.fonts.ready : Promise.resolve(), 5000); } catch {}
          const imgs = Array.from(document.images);
          await withTimeout(Promise.all(imgs.map((img) => {
            if (img.complete && img.naturalWidth > 0) return Promise.resolve();
            return new Promise((resolve) => {
              const t = setTimeout(resolve, 3000);
              img.addEventListener('load', () => { clearTimeout(t); resolve(); }, { once: true });
              img.addEventListener('error', () => { clearTimeout(t); resolve(); }, { once: true });
            });
          })), 8000);
          await new Promise((r) => requestAnimationFrame(() => r()));
        })();
      `);

      // Generate PDF
      const pdfData = await pdfWin.webContents.printToPDF({
        pageSize: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: false,
      });

      // Show save dialog (unicode-safe filename)
      const safeFilename = sanitizeSaveName(filename, 'Untitled_Note.pdf');
      const { filePath } = await dialog.showSaveDialog(win, {
        defaultPath: safeFilename,
        filters: [{ name: 'PDF Files', extensions: ['pdf'] }],
      });

      if (filePath) {
        fs.writeFileSync(filePath, pdfData);
        return { success: true, path: filePath };
      }

      return { success: false, cancelled: true };
    } finally {
      destroyPdfWin();
      rmTemp();
    }
  } catch (error) {
    console.error('PDF export error:', error);
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
});

/**
 * A link inside a note leaves the app: the renderer is one page and must never
 * navigate away from it.
 */
function openExternalLink(url) {
  if (/^(https?:|mailto:)/i.test(url)) {
    void shell.openExternal(url);
  }
}

/** Print goes through the OS dialog; `window.print()` does nothing in Electron. */
ipcMain.handle('print', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return { ok: false, error: 'No window to print' };
  return new Promise((resolve) => {
    win.webContents.print({ silent: false, printBackground: true }, (success, failureReason) => {
      resolve({ ok: success, error: failureReason || undefined });
    });
  });
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    titleBarStyle: 'hiddenInset',
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
        preload: path.join(__dirname, 'preload.js'),
      },
    });

    win.webContents.setWindowOpenHandler(({ url }) => {
      // Keep the app single-window; links open in the user's browser instead.
      openExternalLink(url);
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (event, url) => {
      const internal =
        url.startsWith('http://localhost:3001') ||
        url.startsWith('file://') ||
        url.startsWith('about:');
      if (internal) return;
      event.preventDefault();
      openExternalLink(url);
    });

  if (process.env.NODE_ENV === 'development') {
    // A renderer that fails to start looks like a blank window with no output.
    // Mirror its console into the terminal so a broken launch is visible here.
    win.webContents.on('console-message', (...args) => {
      const detail = args[0] && typeof args[0] === 'object' && 'message' in args[0] ? args[0] : null;
      const level = detail ? detail.level : args[1];
      const message = detail ? detail.message : args[2];
      const source = detail ? detail.sourceId : args[4];
      const line = detail ? detail.lineNumber : args[3];
      const isError =
        level === 'error' || level === 3 || level === 'warning' || level === 2;
      if (isError) console.error(`[renderer:${level}] ${message} (${source}:${line})`);
    });
    win.webContents.on('did-fail-load', (_event, code, description, url) => {
      console.error(`[renderer] failed to load ${url}: ${description} (${code})`);
    });
    win.webContents.on('render-process-gone', (_event, details) => {
      console.error(`[renderer] process gone: ${details.reason}`);
    });

    win.loadURL('http://localhost:3001');
    win.webContents.openDevTools();
  } else {
    const indexPath = path.join(app.getAppPath(), 'dist/index.html');

    console.log('Loading from:', indexPath);
    win.loadFile(indexPath);
  }
}

app.whenReady().then(() => {
  migrateLegacyProjectVaults();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
