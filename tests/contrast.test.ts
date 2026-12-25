import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readable } from "../src/lib/theme.ts";

const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");

function variables(selector: string) {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `missing ${selector}`);
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    Array.from(body.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})/gi), (match) => [match[1], match[2]]),
  );
}

function luminance(hex: string) {
  const channel = [1, 3, 5].map((at) => {
    const c = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channel[0] + 0.7152 * channel[1] + 0.0722 * channel[2];
}

function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

for (const name of [":root", ".dark", ".freehand"]) {
  test(`${name} meets WCAG AA text contrast`, () => {
    const v = variables(name);
    const pairs = [
      ["body on paper", v["--paper"], v["--ink"]],
      ["muted on paper", v["--paper"], v["--muted"]],
      ["active label on shell", v["--shell"], v["--accent-text"]],
      ["white on filled accent", "#ffffff", v["--accent"]],
    ];
    for (const [label, bg, fg] of pairs) {
      assert.ok(bg && fg, `${name}: missing ${label}`);
      assert.ok(contrast(bg, fg) >= 4.5, `${name}: ${label} ${contrast(bg, fg).toFixed(2)}:1 < 4.5:1`);
    }
  });
}

test("a chosen accent is shaded until it is readable", () => {
  for (const colour of ["#ffee00", "#101020", "#4f46e5"]) {
    for (const background of ["#ffffff", "#11151e"]) {
      const result = readable(colour, background);
      assert.ok(contrast(background, result) >= 4.5, `${colour} on ${background} gave ${result}`);
    }
  }
  assert.equal(readable("#4f46e5", "#ffffff"), "#4f46e5");
});
