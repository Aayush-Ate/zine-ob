# Zine


A local-first Markdown notes app for macOS, built in Rust with Tauri. The native shell is Rust; the interface is React and TypeScript. It opens ordinary folders of `.md` files where they are, so the same vault works in Obsidian and Zine.

yes it is rs based app

I built the first version myself about a year ago in Electron, around 1 GB, then used AI to rebuild it in Rust with Tauri. The DMG is now about 7 MB.
So see i know ai apps are bad but i just tried my best to reduce the size and make it best but i could not do it so i wanted to make it available early and make their own and the app name i didnt have anything in my mind just use it i dont want any credit just use it make it urs.
## What it does

- Edits Markdown files in place with YAML front matter. Changes from Obsidian, Finder or git are picked up when the window regains focus.
- Reads notes as typeset pages: serif headlines, a quiet margin outline, maths via KaTeX, Mermaid diagrams, tables, tasks and callouts.
- Exports an editorial or plain document to PDF (A4 or US Letter, 80–125% scale) and to a self-contained HTML file. The save dialog starts in Downloads.
- Ships eight themes, a colour picker, and bundled fonts. Themes colour the sidebar and the page together.
- Includes Excalidraw canvases saved into the vault, search, graph view, an Obsidian plugin browser, and an optional local password lock.

Notes stay on disk as plain Markdown. The password lock hides them inside Zine; it does not encrypt the files.

## Building

Requires Node.js 20+, Rust, and Xcode command-line tools on macOS.

```sh
npm install
npm run app     # tauri dev
npm run dmg     # builds src-tauri/target/release/bundle/dmg/Zine_0.2.0_aarch64.dmg
npm test        # 18 Node tests + 10 Rust tests
```

The Rust backend lives in `src-tauri/src/` (`main.rs` for IPC commands, `vault.rs` for file operations, `pdf.rs` for printing). The React frontend is in `src/`.

## Shortcuts

| Shortcut | Action |
|---|---|
| `⌘K` | Search |
| `⌘N` | New note |
| `⌘E` | Switch Write / Read |
| `⌘S` | Save now |
| `⌘P` | Print |
| `⌘,` | Settings |
| `⌘\` | Toggle the sidebar |

## Credits

Dan Hollick's *Making Software* for the diagrams and editorial format, and Obsidian for the vault model and plugin index.
See it is just wanted to know how people work and see interest in notes app i personal make notes and keep it well just let me know what do you think about this app as such 

I am always ready for negative or positive comments or issues for this and fork it build urs and let me know.

