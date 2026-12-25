import assert from "node:assert/strict";
import { test } from "node:test";
import { readField, setField, splitFrontmatter } from "../src/lib/frontmatter.ts";
import { excerpt, findAttachment, noteFinder, noteTasks, remarkObsidian, wikiLinks } from "../src/lib/obsidian.ts";
import { normalizeNoteMarkdown } from "../src/lib/noteMarkdown.ts";
import type { Note } from "../src/lib/types.ts";

const note = (path: string, content = "", vaultId = "v") =>
  ({ id: `${vaultId}:${path}`, vaultId, path, content, title: path.split("/").pop()!.replace(".md", ""), noteType: "note" }) as Note;

test("front matter: reads YAML lists and edits one key without touching the rest", () => {
  const raw = "---\ntags:\n  - a\n  - 'b c'\naliases: [x, \"y\"] \n# comment\nlayoutType: minimal\n---\n\nBody\n---\nx";
  const { yaml, body } = splitFrontmatter(raw);
  assert.deepEqual(readField(yaml, "tags"), ["a", "b c"]);
  assert.deepEqual(readField(yaml, "aliases"), ["x", "y"]);
  assert.equal(body, "\nBody\n---\nx");
  assert.equal(setField(raw, "layoutType", "editorial"), raw.replace("minimal", "editorial"));
  assert.equal(setField(raw, "archived", true), raw.replace("minimal\n", "minimal\narchived: true\n"));
  assert.equal(setField("Hi", "archived", true), "---\narchived: true\n---\nHi");
  assert.equal(splitFrontmatter("---\nno end").body, "---\nno end");
  assert.equal(setField("---\n---\nx", "a", "$& b"), '---\na: "$& b"\n---\nx');
});

test("links resolve by path, then by name, inside one vault", () => {
  const notes = [note("deep/dir/Tmux.md"), note("Tmux.md"), note("b/Other.md"), note("Only.md", "", "w")];
  const find = noteFinder(notes);
  assert.equal(find("tmux", "v")?.path, "Tmux.md");
  assert.equal(find("deep/dir/Tmux#Keys", "v")?.path, "deep/dir/Tmux.md");
  assert.equal(find("Other.md", "v")?.path, "b/Other.md");
  assert.equal(find("Only", "v"), undefined);
  assert.deepEqual(wikiLinks(note("x.md", "[[A|b]] ![[c.png]] [[D#h]] [[E\\|t]]")), ["A", "c.png", "D", "E"]);
});

test("images resolve from the note, the root, or by name", () => {
  const files = ["assets/a b.png", "n/img/c.png"];
  assert.equal(findAttachment("img/c.png", "n/x.md", files), "n/img/c.png");
  assert.equal(findAttachment("../assets/a%20b.png", "n/x.md", files), "assets/a b.png");
  assert.equal(findAttachment("C.png", "x.md", files), "n/img/c.png");
  assert.equal(findAttachment("none.png", "x.md", files), undefined);
});

test("callouts keep their title, body and fold state", () => {
  const quote = { type: "blockquote", children: [{ type: "paragraph", children: [{ type: "text", value: "[!tip]- Read [[A|this]]\nbody" }] }] };
  const tree = { type: "root", children: [quote] };
  remarkObsidian()(tree);
  const box = tree.children[0] as any;
  assert.equal(box.data.hName, "details");
  assert.equal(box.data.hProperties.dataCallout, "tip");
  assert.equal(box.children[0].children[1].url, "#/note/A");
  assert.equal(box.children[1].children[0].value, "body");
});

test("the display clean-up drops orphan link tails and nothing else", () => {
  for (const same of ["[[Note]] and a[b[0]]", "$[[1,2],[3]]$", "[x](https://a.b)", "```\n](https://)\n```", "- [ ] todo"]) {
    assert.equal(normalizeNoteMarkdown(same), same);
  }
  assert.equal(normalizeNoteMarkdown("text](https://) end"), "text end");
});

test("excerpts are plain text", () => {
  assert.equal(excerpt(note("x.md", "---\na: 1\n---\n# Hi **you**\n> [!note] See [[A|b]]\n- [ ] do `it`"), 99), "Hi you See b do it");
});

test("dashboard tasks keep state and real line numbers, ignoring front matter and code", () => {
  const tasks = noteTasks([note("x.md", "---\ndescription: '- [ ] not a task'\n---\n# Jobs\n- [ ] first\n- [X] done\n```md\n- [ ] code\n```\n* [ ] second")]);
  assert.deepEqual(tasks.map(({ text, done, line }) => ({ text, done, line })), [
    { text: "first", done: false, line: 4 },
    { text: "done", done: true, line: 5 },
    { text: "second", done: false, line: 9 },
  ]);
});

test("a $$ equation alone on its line is display maths, as in Obsidian", () => {
  assert.equal(normalizeNoteMarkdown("a\n$$x+y$$\nb"), "a\n$$\nx+y\n$$\nb");
  assert.equal(normalizeNoteMarkdown("> $$x$$"), "> $$\n> x\n> $$");
  assert.equal(normalizeNoteMarkdown("cost $$x$$ here"), "cost $$x$$ here");
  assert.equal(normalizeNoteMarkdown("```\n$$x$$\n```"), "```\n$$x$$\n```");
});
