import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { unified } from "unified";
import rehypeSanitize from "rehype-sanitize";
import { noteSchema } from "../src/lib/sanitizeSchema.ts";
import { SAFE_COLOR, SAFE_FONT, fetchGithubText, importThemeFromGithubUrl } from "../src/lib/githubImport.ts";

const el = (tagName: string, properties: Record<string, unknown> = {}, children: any[] = []) =>
  ({ type: "element", tagName, properties, children });
const root = (children: any[]) => ({ type: "root", children }) as any;
const clean = (tree: any) => unified().use(rehypeSanitize, noteSchema as any).runSync(tree) as any;

const props = (nodes: any[]): Record<string, unknown>[] =>
  nodes.flatMap((node) => [node.properties ?? {}, ...(node.children ? props(node.children) : [])]);

test("note sanitizer blocks CSS beacons and UI overlay but keeps KaTeX sizing", () => {
  const tree = clean(root([
    el("span", { style: "background-image:url(https://evil.test/beacon)" }, []),
    el("div", { style: "position:fixed;inset:0" }, []),
    el("span", { style: "width:2em" }, []),
    el("script", {}, []),
    el("img", { src: "x", onerror: "alert(1)" }, []),
    el("picture", {}, [el("source", { srcSet: "https://evil.test/px" }, [])]),
  ]));
  const all = props(tree.children);
  assert.equal(all.some((p) => /url\s*\(|position\s*:\s*fixed/i.test(String(p.style ?? ""))), false);
  assert.ok(all.some((p) => p.style === "width:2em"));
  assert.equal(tree.children.some((n: any) => n.tagName === "script" || n.tagName === "picture"), false);
  assert.equal(all.some((p) => p.onerror !== undefined), false);
});

test("imported theme colours and fonts stay plain CSS values", () => {
  for (const good of ["#4f46e5", "#fff", "rgb(26, 26, 26)", "rgba(0,0,0,.5)"]) {
    assert.ok(SAFE_COLOR.test(good), good);
  }
  for (const bad of ["red</style><img src=x onerror=alert(1)>", "#fff;background:url(https://evil.test)", "url(https://evil.test)"]) {
    assert.equal(SAFE_COLOR.test(bad), false, bad);
  }
  assert.ok(SAFE_FONT.test('"JetBrains Mono", Menlo'));
  assert.equal(SAFE_FONT.test("Inter; } body { background:url(x)"), false);
});

test("GitHub import never fetches arbitrary hosts", async () => {
  const result = await fetchGithubText("http://127.0.0.1:9999/secret");
  assert.equal(result.ok, false);
});

// The dev server applies no CSP, so features the app fetches are pinned here.
test("the shipped CSP allows what the app fetches", () => {
  const csp = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8")).app.security.csp;
  const connect = csp["connect-src"].split(" ");
  for (const source of ["asset:", "http://asset.localhost", "http://localhost:*", "http://127.0.0.1:*"]) {
    assert.ok(connect.includes(source), `connect-src is missing ${source}`);
  }
});

test("maths is typeset after sanitising, so KaTeX's SVG survives", () => {
  const layout = readFileSync(new URL("../src/components/ZineLayout.tsx", import.meta.url), "utf8");
  assert.match(layout, /rehypeRaw, \[rehypeSanitize, noteSchema\], rehypeKatex\]/);
  const tree = clean(root([el("code", { className: ["language-math", "math-display"] })]));
  assert.deepEqual(tree.children[0].properties.className, ["language-math", "math-display"]);
});

test("theme import reads theme.css from a repo URL and never reports an empty success", async () => {
  const real = globalThis.fetch;
  const fallback = { type: "custom", fontSans: "Inter", fontSerif: "Newsreader", fontMono: "Menlo",
    colors: { bg: "#000000", paper: "#000000", ink: "#ffffff", muted: "#888888", accent: "#ff0000", line: "#222222" } } as any;
  const serve = (files: Record<string, string>) =>
    (globalThis.fetch = (async (url: string) => {
      const body = files[url.split("/").slice(5).join("/")];
      return new Response(body ?? "", { status: body === undefined ? 404 : 200 });
    }) as typeof fetch);
  try {
    serve({ "main/manifest.json": '{"name":"x","version":"1"}', "master/theme.css": "body{--background-primary: #101010; --text-normal: #eeeeee;}" });
    const found = await importThemeFromGithubUrl("https://github.com/o/r", fallback);
    assert.equal(found.ok && found.data.colors.bg, "#101010");
    serve({ "main/manifest.json": '{"name":"x","version":"1"}' });
    assert.equal((await importThemeFromGithubUrl("https://github.com/o/r", fallback)).ok, false);
  } finally {
    globalThis.fetch = real;
  }
});
