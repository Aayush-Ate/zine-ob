import { defaultSchema } from "rehype-sanitize";

/**
 * Notes are sanitised because they can be imported from anywhere, but the stock
 * GitHub schema deletes the three things this app renders notes with:
 *
 * - KaTeX is spans and divs carrying class names and inline offsets, plus a
 *   MathML layer, so every span lost its class and math came out unstyled;
 * - the editor's Style menu writes `<mark class="hl-…">` and `<u>`, and neither
 *   tag is in the stock allow-list;
 * - an embedded drawing or pasted image is a `data:` URL on `img[src]`.
 *
 * The allow-list stays narrow everywhere else: scripts, event handlers and
 * unknown tags are still stripped.
 */
const KATEX_TAGS = [
  "math",
  "semantics",
  "annotation",
  "mrow",
  "mi",
  "mo",
  "mn",
  "ms",
  "mtext",
  "mspace",
  "msup",
  "msub",
  "msubsup",
  "mfrac",
  "msqrt",
  "mroot",
  "munder",
  "mover",
  "munderover",
  "mtable",
  "mtr",
  "mtd",
  "mstyle",
  "mpadded",
  "menclose",
  "mphantom",
  "none",
];

// Reject CSS that can beacon to a remote host or cover the interface.
const SAFE_STYLE = [
  "style",
  /^(?!.*(?:url\s*\(|expression\s*\(|@import|image-set\s*\(|position\s*:\s*(?:fixed|absolute)))/is,
];
const CLASS_AND_STYLE = ["className", SAFE_STYLE];

const mathAttributes = Object.fromEntries(
  KATEX_TAGS.filter((tag) => tag !== "math" && tag !== "annotation" && tag !== "mspace").map(
    (tag) => [tag, CLASS_AND_STYLE],
  ),
);

export const noteSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []).filter((tag) => tag !== "picture" && tag !== "source"), "mark", "u", ...KATEX_TAGS],
  attributes: {
    ...(defaultSchema.attributes ?? {}),
    ...mathAttributes,
    span: [...(defaultSchema.attributes?.span ?? []), ...CLASS_AND_STYLE],
    div: [...(defaultSchema.attributes?.div ?? []), ...CLASS_AND_STYLE, "dataCallout"],
    details: ["className", "dataCallout", "open"],
    summary: ["className"],
    code: [["className", /^language-./, "math-inline", "math-display"]],
    mark: ["className"],
    math: [...CLASS_AND_STYLE, "xmlns", "display"],
    annotation: ["encoding"],
    mspace: [...CLASS_AND_STYLE, "width", "height", "depth"],
  },
  protocols: {
    ...(defaultSchema.protocols ?? {}),
    src: [...(defaultSchema.protocols?.src ?? []), "data", "blob"],
  },
};
