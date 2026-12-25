/**
 * Content-shape repairs for notes produced by the EasyMDE toolbar.
 *
 * The link/image/table buttons insert raw templates like `[`(selection)`](#url#)`
 * and the table block. When a link template is inserted and dismissed without a
 * URL (or the user splits lines around it), the note can end up with orphan
 * `](https://)` fragments and broken list/heading prefixes that render as raw
 * text in the Reading pane. These helpers normalize that damage so the preview
 * always renders clean markdown, matching what the user visually intended.
 */

/** Remove dangling `](url)` fragments that no `[` opened, outside code blocks. */
function stripOrphanLinkClosers(md: string): string {
  let fenced = false;
  return md
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
      if (fenced || !line.includes("](")) return line;
      let depth = 0;
      return line.replace(/\[|\]\((?:https?:\/\/)?[^)\s]*\)|\]/g, (token) => {
        if (token === "[") depth += 1;
        else if (depth > 0) depth -= 1;
        else if (token !== "]") return "";
        return token;
      });
    })
    .join("\n");
}

/** Unwraps `1. > ### ` style list-prefix mangling: keeps the heading intent. */
function repairListWrappedHeadings(md: string): string {
  return md.replace(
    /^(\s*)\d+\.\s*(&gt;|>)\s*(#{1,6}\s+)/gm,
    (_match, indent: string, _quote: string, hashes: string) => `${indent}${hashes}`,
  );
}

/** If the note contains a bare table header twice (editor + preview drift), keep the first. */
function dedupeAdjacentTables(md: string): string {
  const lines = md.split("\n");
  const headerIndex = lines.findIndex((line) => /^\|\s*Column 1\s*\|/.test(line));
  if (headerIndex === -1) return md;
  const header = lines[headerIndex];
  const firstIdx = lines.indexOf(header);
  const dupIdx = lines.indexOf(header, firstIdx + 1);
  if (dupIdx === -1) return md;
  // Remove the second copy plus its divider/row lines that immediately follow.
  const drop: number[] = [];
  for (let i = dupIdx; i < lines.length; i += 1) {
    if (lines[i].trim() === "" && drop.length > 0) break;
    if (/^\|/.test(lines[i]) || lines[i].trim() === "") drop.push(i);
    else break;
  }
  if (drop.length === 0) return md;
  return lines.filter((_, idx) => !drop.includes(idx)).join("\n");
}

/** Obsidian centres a `$$…$$` that has its own line; remark-math needs the fences on separate lines. */
function openDisplayMath(md: string): string {
  let fenced = false;
  return md
    .split("\n")
    .map((line) => {
      if (/^\s*(?:>\s*)*(```|~~~)/.test(line)) fenced = !fenced;
      const math = !fenced && /^((?:\s*>)*\s*)\$\$(?!\$)(.+?)\$\$\s*$/.exec(line);
      if (!math || math[2].includes("$$")) return line;
      const [, lead, body] = math;
      return [`${lead}$$`, `${lead}${body}`, `${lead}$$`].join("\n");
    })
    .join("\n");
}

/** Public entry: normalize a note's markdown before it reaches the preview. */
export function normalizeNoteMarkdown(content: string): string {
  if (!content) return content;
  let out = stripOrphanLinkClosers(content);
  out = repairListWrappedHeadings(out);
  out = dedupeAdjacentTables(out);
  out = openDisplayMath(out);
  return out;
}
