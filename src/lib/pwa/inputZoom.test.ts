import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

test("on touch screens every form field has at least 16px text, so focusing it does not zoom", () => {
  const css = readFileSync("src/app/globals.css", "utf8").replace(/\r/g, "");
  const touch = /@media \(pointer: coarse\) \{[\s\S]*?\n\}/.exec(css)?.[0] ?? "";
  assert.match(touch, /@layer base \{\s*input,\s*textarea,\s*select \{\s*font-size: 1rem;/);
  assert.match(touch, /--text-xs: 1rem;/);
  assert.match(touch, /--text-sm: 1rem;/);
});

test("no field sets a size under 16px that the rule cannot raise", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"));
  const small: string[] = [];
  for (const file of files) {
    const source = readFileSync(`src/${file}`, "utf8");
    for (const [field] of source.matchAll(/<(input|textarea|select)\b[\s\S]*?(\/>|<\/(textarea|select)>)/g)) {
      for (const [size, value, unit] of field.matchAll(/(?<![\w-]:)\btext-\[([\d.]+)(px|rem)\]/g)) {
        if (Number(value) * (unit === "rem" ? 16 : 1) < 16) small.push(`${file}: ${size}`);
      }
    }
  }
  assert.deepEqual(small, []);
});
