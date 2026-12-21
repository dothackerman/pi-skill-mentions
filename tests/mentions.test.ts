import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import type { SlashCommandInfo } from "@earendil-works/pi-coding-agent";
import { compact, prepare } from "../src/mentions.ts";

const root = mkdtempSync(join(tmpdir(), "mentions-"));
after(() => rmSync(root, { recursive: true, force: true }));

function skill(name: string): SlashCommandInfo {
  const dir = join(root, name);
  mkdirSync(dir);
  const path = join(dir, "SKILL.md");
  writeFileSync(path, "---\r\nname: " + name + "\r\n---\r\nInstructions for " + name);
  return {
    name: "skill:" + name, source: "skill",
    sourceInfo: { path, baseDir: root, source: "test", scope: "project", origin: "top-level" },
  };
}

const commands = [skill("plan"), skill("code-review"), skill("retro")];
const reviewDir = join(root, "code-review");
const review = `<skill name="code-review" location="${join(reviewDir, "SKILL.md")}">
References are relative to ${reviewDir}.

Instructions for code-review
</skill>`;

test("a leading alias behaves like Pi's command", () => {
  assert.equal(prepare("/plan", commands), "/skill:plan");
  assert.equal(prepare("/plan issue 42", commands), "/skill:plan issue 42");
  assert.equal(prepare("/skill:plan issue 42", commands), "/skill:plan issue 42");
});

test("inline mentions keep prose, order, and each skill's reference directory", () => {
  const text = "First /plan, then /code-review. Repeat /plan.";
  assert.equal(prepare(text, commands), "/skill:plan " + review + "\n\n" + text);
});

test("mixed syntax loads a distinct skill once per prompt", () => {
  const args = "then /skill:code-review and /code-review";
  assert.equal(prepare("/skill:plan " + args, commands), "/skill:plan " + review + "\n\n" + args);
  const result = prepare("/plan\n/code-review then /retro", commands);
  assert.ok(result.startsWith("/skill:plan " + review + '\n\n<skill name="retro"'));
});

test("leave code, unknown names, web addresses and file paths alone", () => {
  for (const text of [
    "/unknown", "see https://host/plan or /plan/input", "read /plan.md and /plan-2",
    "write `use /plan` here", "example:\n```sh\n/plan\n```", "use /skill:unknown",
  ]) assert.equal(prepare(text, commands), text);
});

test("commands keep the whole prompt including their arguments", () => {
  for (const source of ["prompt", "extension"] as const) {
    const all = [...commands, { ...commands[0], source, name: "plan" }];
    assert.equal(prepare("/plan use /retro", all), "/plan use /retro");
    assert.equal(prepare("use /plan", all), "/skill:plan use /plan");
  }
});

test("resubmitting a forked message does not expand its instructions or mentions", () => {
  const saved = review + "\n\nDo /code-review and /plan";
  assert.equal(prepare(saved, commands), saved);
});

test("show the prompt without labels or instructions for additional skills", () => {
  const text = "Use /plan, /code-review and /retro.";
  const afterFirst = prepare(text, commands).slice("/skill:plan ".length);
  assert.equal(compact(afterFirst), text);
  assert.equal(compact(review + "\n\nCheck the diff."), "Check the diff.");
  assert.equal(compact("Example:\n" + review), "Example:\n" + review);
  assert.equal(compact("[skill] typed by the user"), "[skill] typed by the user");
});

test("read the current file again on the next invocation", () => {
  const local = [commands[0], skill("editable")];
  const text = "Use /plan then /editable";
  assert.match(prepare(text, local), /Instructions for editable/);
  writeFileSync(local[1].sourceInfo.path, "Updated instructions");
  assert.match(prepare(text, local), /Updated instructions/);
});
