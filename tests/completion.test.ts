import assert from "node:assert/strict";
import { test } from "node:test";
import { CombinedAutocompleteProvider } from "@earendil-works/pi-tui";
import type { SlashCommandInfo } from "@earendil-works/pi-coding-agent";
import { completion } from "../src/completion.ts";

const commands: SlashCommandInfo[] = ["skill:code-review", "skill:plan", "plan"].map(name => ({
  name, source: name === "plan" ? "prompt" : "skill",
  sourceInfo: { path: name, origin: "top-level", source: "test", scope: "project" },
}));
const native = new CombinedAutocompleteProvider([...commands, { name: "model" }], process.cwd());
const provider = completion(native, () => commands);
const signal = new AbortController().signal;

async function tab(text: string, label: string, tail = "") {
  const lines = (text + tail).split("\n");
  const line = lines.length - 1;
  const col = lines[line].length - tail.length;
  const menu = await provider.getSuggestions(lines, line, col, { signal });
  const item = menu?.items.find(i => i.label === label);
  assert.ok(menu && item, "Missing suggestion " + label);
  return provider.applyCompletion(lines, line, col, item, menu.prefix).lines.join("\n");
}

test("Tab keeps short names and explicit skill commands", async () => {
  assert.equal(await tab("/code-r", "/code-review"), "/code-review ");
  assert.equal(await tab("/skill:code-r", "skill:code-review"), "/skill:code-review ");
  assert.equal(await tab("Use /code-r", "/code-review"), "Use /code-review ");
  assert.equal(await tab("Then /skill:pl", "/skill:plan"), "Then /skill:plan ");
});

test("complete on later lines and keep the text after the cursor", async () => {
  assert.equal(await tab("First /plan\n/co", "/code-review", "de-review, then fix it."),
    "First /plan\n/code-review, then fix it.");
});

test("built-in commands and templates remain available", async () => {
  assert.equal(await tab("/mod", "model"), "/model ");
  assert.equal(await tab("/pla", "plan"), "/plan ");
  assert.equal(await tab("/pla", "skill:plan"), "/skill:plan ");
  assert.equal(await tab("Start /pl", "/plan"), "Start /plan ");
});
