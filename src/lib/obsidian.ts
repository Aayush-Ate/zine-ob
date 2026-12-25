import type { Note } from "./types";
import { splitFrontmatter } from "./frontmatter.ts";

type Node = { type: string; value?: string; children?: Node[]; [key: string]: unknown };

export const NOTE_LINK = "#/note/";
const IMAGE = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;
const INLINE = /(!?)\[\[([^\]\n]+)\]\]|==([^=\n]+)==|\n/g;

function inline(text: string): Node[] {
  const out: Node[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const [whole, bang, link, mark] = match;
    if (match.index > last) out.push({ type: "text", value: text.slice(last, match.index) });
    last = match.index + whole.length;
    if (link) {
      const [target, alias] = link.split("|").map((part) => part.trim());
      if (bang && IMAGE.test(target)) {
        const width = alias?.match(/^\d+/)?.[0];
        out.push({ type: "image", url: encodeURI(target), alt: "", data: { hProperties: width ? { width } : {} } });
      } else {
        const label = alias || target.replace(/^#/, "").replace(/#\^?/, " › ");
        out.push({ type: "link", url: NOTE_LINK + encodeURIComponent(target), children: [{ type: "text", value: label }] });
      }
    } else if (mark) {
      out.push({ type: "mark", data: { hName: "mark" }, children: [{ type: "text", value: mark }] });
    } else {
      out.push({ type: "break" });
      // The line's own indentation is not content.
      while (text[last] === " ") last += 1;
    }
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last) });
  return out;
}

/** `> [!type] Title` becomes a callout; `[!type]-` and `[!type]+` fold. */
function callout(quote: Node) {
  const para = quote.children?.[0];
  const first = para?.type === "paragraph" ? para.children?.[0] : undefined;
  const match = first?.type === "text" ? first.value!.match(/^\[!([\w-]+)\]([+-]?)[ \t]*/) : null;
  if (!para || !first || !match) return;

  const [marker, type, fold] = match;
  first.value = first.value!.slice(marker.length);
  const title: Node[] = [];
  const rest: Node[] = [];
  for (const child of para.children!) {
    const cut = !rest.length && child.type === "text" ? child.value!.indexOf("\n") : -1;
    if (rest.length) rest.push(child);
    else if (cut < 0) title.push(child);
    else {
      title.push({ type: "text", value: child.value!.slice(0, cut) });
      rest.push({ type: "text", value: child.value!.slice(cut + 1) });
    }
  }
  if (!title.some((node) => node.type !== "text" || node.value!.trim())) {
    title.splice(0, title.length, { type: "text", value: type[0].toUpperCase() + type.slice(1).toLowerCase() });
  }
  quote.type = "callout";
  quote.data = {
    hName: fold ? "details" : "div",
    hProperties: { className: ["callout"], dataCallout: type.toLowerCase(), ...(fold === "+" && { open: true }) },
  };
  quote.children = [
    { type: "calloutTitle", data: { hName: fold ? "summary" : "div", hProperties: { className: ["callout-title"] } }, children: title },
    ...(rest.length ? [{ type: "paragraph", children: rest }] : []),
    ...quote.children!.slice(1),
  ];
}

function transform(node: Node) {
  if (node.type === "blockquote") callout(node);
  if (!node.children) return;
  // Wikilinks inside a normal link would nest anchors.
  if (node.type !== "link" && node.type !== "linkReference") {
    node.children = node.children.flatMap((child) => (child.type === "text" ? inline(child.value!) : [child]));
  }
  node.children.forEach(transform);
}

/** remark plugin: wikilinks, embeds, ==highlights==, callouts and line breaks. */
export const remarkObsidian = () => (tree: unknown) => transform(tree as Node);

const links = new WeakMap<Note, string[]>();

/** Targets of a note's `[[links]]`, without aliases or headings. */
export function wikiLinks(note: Note): string[] {
  let found = links.get(note);
  if (!found) {
    found = note.noteType === "drawing"
      ? []
      : Array.from(note.content.matchAll(/\[\[([^\]|#^\\\n]+)/g), (match) => match[1].trim());
    links.set(note, found);
  }
  return found;
}

/** Look notes up the way Obsidian does: by path, else by name in the same vault. */
export function noteFinder(notes: Note[]) {
  const byName = new Map<string, Note>();
  const byPath = new Map<string, Note>();
  for (const note of notes) {
    const path = note.path.replace(/\.md$/i, "").toLowerCase();
    byPath.set(`${note.vaultId}:${path}`, note);
    for (const name of [path.split("/").pop()!, note.title.toLowerCase()]) {
      const key = `${note.vaultId}:${name}`;
      const known = byName.get(key);
      // With duplicate names, the note nearest the vault root wins.
      if (!known || note.path.split("/").length < known.path.split("/").length) byName.set(key, note);
    }
  }
  return (target: string, vaultId: string) => {
    const wanted = target.split(/[#^]/)[0].trim().replace(/\.md$/i, "").toLowerCase();
    return byPath.get(`${vaultId}:${wanted}`) ?? byName.get(`${vaultId}:${wanted.split("/").pop()}`);
  };
}

/** Find an image by its path from the note, from the vault root, or by name. */
export function findAttachment(src: string, notePath: string, attachments: string[]): string | undefined {
  let wanted = src;
  try {
    wanted = decodeURIComponent(src);
  } catch {
    // A stray % in a file name: use it as written.
  }
  const parts = notePath.split("/").slice(0, -1);
  for (const part of wanted.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  const root = wanted.replace(/^\.?\//, "").toLowerCase();
  const near = parts.join("/").toLowerCase();
  const name = root.split("/").pop();
  return (
    attachments.find((path) => path.toLowerCase() === near) ??
    attachments.find((path) => path.toLowerCase() === root) ??
    attachments.find((path) => path.toLowerCase().split("/").pop() === name)
  );
}

/** A note as one line of plain text, for cards and search results. */
export function excerpt(note: Note, length: number) {
  if (note.noteType === "drawing") return "Excalidraw canvas";
  const text = splitFrontmatter(note.content)
    .body.slice(0, length * 6)
    .replace(/^\s*(```|~~~).*$/gm, "")
    .replace(/<[^>]*>/g, "")
    .replace(/!?\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^[\s>]*(\[![\w-]+\][+-]?|#{1,6}|[-*+](?: \[.\])?|\d+\.)?\s+/gm, " ")
    .replace(/[*_`~=|]{1,3}/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text;
}

export type NoteTask = { noteId: string; noteTitle: string; text: string; done: boolean; line: number };

/** Markdown checkboxes, with their real line numbers so the dashboard can edit them. */
export function noteTasks(notes: Note[]): NoteTask[] {
  const tasks: NoteTask[] = [];
  for (const note of notes) {
    if (note.noteType === "drawing") continue;
    const lines = note.content.split(/\r?\n/);
    let first = lines[0] === "---" ? lines.indexOf("---", 1) + 1 : 0;
    if (first === 0 && lines[0] === "---") first = lines.length;
    let fence = false;
    for (let index = first; index < lines.length; index += 1) {
      const line = lines[index];
      if (/^\s*(```|~~~)/.test(line)) {
        fence = !fence;
        continue;
      }
      if (fence) continue;
      const match = line.match(/^\s*[-*+] \[( |x|X)\] +(.*\S)\s*$/);
      if (match) tasks.push({ noteId: note.id, noteTitle: note.title, text: match[2], done: match[1].toLowerCase() === "x", line: index });
    }
  }
  return tasks;
}
