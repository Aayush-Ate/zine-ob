# zine_ob — a local-first Markdown knowledge system

A local-first notes and drawing app for the desktop. Markdown files on disk, an
editorial reading page, a parallax backdrop, seven themes, and an Obsidian-style
plugin shelf — built as an Electron app with React, TypeScript and Tailwind.

The look is the point: a note reads like a printed page (rules, kicker, serif
display, measured line length), the paper behind it drifts as you scroll, and
the theme you pick changes the frame, the rail, the diagrams and the art, not
just the accent colour.

## Requirements

- Node.js 20 or newer
- macOS to package a desktop build (`electron-forge make`)

## Running it

```sh
npm install
npm run electron:dev   # Vite on :3001, then the Electron window
```

The window talks to the main process over IPC; nothing is served over the
network, and the vault lives in the app's data directory
(`~/Library/Application Support/zine_ob/vault-store` on macOS), as one Markdown
file per note with YAML front matter.

`npm run dev` is the browser-only fallback: the same renderer, with a small
Express server (`server/`) holding the vault under `vault/` and `vaults/`.

## Building

```sh
npm run package   # build the renderer, then an unpacked app
npm run make      # build installers (zip on macOS)
```

Both run `vite build` first; the packaged app loads `dist/index.html`.

## What is in it

| Area | Where |
|---|---|
| Shell, routing, vaults, notes, exports | `src/App.tsx` |
| Reading page (header, markdown, footer, paging) | `src/components/ZineLayout.tsx` |
| Parallax backdrop | `src/components/ParallaxBackground.tsx` |
| Animated constellation (three.js) | `src/components/ZineMotionBackdrop.tsx` |
| Markdown editor | `src/components/NoteEditor.tsx` |
| Search and AI ask | `src/components/SearchModal.tsx` |
| Themes, palette, fonts | `src/components/ThemeSettings.tsx`, `src/index.css` |
| Graphics | `src/components/ExcalidrawDrawing.tsx` |
| Vault storage (IPC) | `main.js`, `preload.js` |
| Vault storage (browser fallback) | `server/index.ts`, `server/vaultStore.ts` |
| Markdown render rules and sanitising | `src/lib/noteMarkdown.ts`, `src/lib/sanitizeSchema.ts` |

## Notes on the app

- **Nothing leaves the machine.** AI search is opt-in and uses a key you enter
  in Settings; Ollama is called on `localhost`; the plugin browser reads the
  public Obsidian index from GitHub and installs metadata only, never code.
- **Notes are the source of truth.** The editor writes Markdown with YAML front
  matter, so any file can be edited outside the app and picked up again.
- **Themes** set `--bg`, `--paper`, `--ink`, `--muted`, `--accent`, `--line` and
  the rail's `--shell*` pair. A theme class goes on `<html>`; anything that
  needs to know whether it is drawing on a dark surface reads it from there.
- **Motion** respects `prefers-reduced-motion`: the backdrop holds still.
- **Printing** goes through the OS dialog, and prints the reading pane only.

## Keyboard

| Shortcut | Does |
|---|---|
| `Cmd/Ctrl + K` | Search |
| `Cmd/Ctrl + N` | New note |
| `Cmd/Ctrl + S` | Save now |
| `Cmd/Ctrl + P` | Print |
| `Cmd/Ctrl + \` | Toggle the rail |

## Credits

Inspired by Obsidian's vault model and by Dan Hollick's *Making Software*.

Contact: aayushate@gmail.com
