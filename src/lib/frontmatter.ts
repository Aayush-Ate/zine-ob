/** Read and edit a note's YAML header in place, leaving every other byte alone. */

export function splitFrontmatter(raw: string) {
  const match = raw.match(/^---[ \t]*\n((?:.*\n)*?)---[ \t]*(?:\n|$)/);
  if (!match) return { head: "", yaml: "", body: raw };
  return { head: match[0], yaml: match[1], body: raw.slice(match[0].length) };
}

const unquote = (value: string) => {
  const text = value.trim();
  if (text.startsWith('"')) {
    try {
      return String(JSON.parse(text));
    } catch {
      // Not a JSON-style string: fall through to the plain reading.
    }
  }
  return text.replace(/^(['"])(.*)\1$/, "$2");
};

// A key's line, plus the indented or "- item" lines that belong to it.
const entry = (key: string) => new RegExp(`^${key}:[ \\t]*(.*)((?:\\n(?:[ \\t]+\\S.*|- .*))*)`, "m");

/** A header value: a list for YAML lists, otherwise a string. */
export function readField(yaml: string, key: string): string | string[] | undefined {
  const match = yaml.match(entry(key));
  if (!match) return undefined;
  const [, inline, block] = match;
  const list = inline.trim().match(/^\[(.*)\]$/);
  if (list) return list[1].split(",").map(unquote).filter(Boolean);
  if (inline.trim()) return unquote(inline);
  return block.split("\n").flatMap((line) => line.match(/^\s*- (.*)/)?.[1] ?? []).map(unquote);
}

export function setField(raw: string, key: string, value: string | boolean) {
  const { head, yaml, body } = splitFrontmatter(raw);
  const line = `${key}: ${typeof value === "string" && !/^[\w-]+$/.test(value) ? JSON.stringify(value) : value}`;
  if (!head) return `---\n${line}\n---\n${raw}`;
  const next = entry(key).test(yaml) ? yaml.replace(entry(key), () => line) : `${yaml}${line}\n`;
  return `---\n${next}---\n${body}`;
}
