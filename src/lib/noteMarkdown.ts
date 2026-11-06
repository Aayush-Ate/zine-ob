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

/** Remove dangling `](…)` fragments not paired with an opening `[`. */
function stripOrphanLinkClosers(md: string): string {
  return md
    .split("\n")
    .map((line) => {
      // Track bracket state within the line: a `](` only closes a link if an
      // unclosed `[` precedes it on the same logical text flow.
      let out = "";
      let openBracket = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === "[" && !openBracket) {
          openBracket = true;
          out += ch;
        } else if (ch === "]" && openBracket) {
          openBracket = false;
          out += ch;
        } else if (ch === "]" && !openBracket) {
          // Orphan closer — drop it and any link tail that follows.
          const rest = line.slice(i);
          const tailMatch = rest.match(/^\]\((?:https?:\/\/)?[^)\s]*\)/);
          if (tailMatch) {
            i += tailMatch[0].length - 1;
          }
        } else {
          out += ch;
        }
      }
      return openBracket ? out : out;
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

/** Public entry: normalize a note's markdown before it reaches the preview. */
export function normalizeNoteMarkdown(content: string): string {
  if (!content) return content;
  let out = stripOrphanLinkClosers(content);
  out = repairListWrappedHeadings(out);
  out = dedupeAdjacentTables(out);
  return out;
}
