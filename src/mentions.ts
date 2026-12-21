import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseSkillBlock, stripFrontmatter, type SlashCommandInfo } from "@earendil-works/pi-coding-agent";

export function skills(commands: SlashCommandInfo[]) {
  return new Map(commands
    .filter(command => command.source === "skill" && command.name.startsWith("skill:"))
    .map(command => [command.name.slice("skill:".length), command]));
}

// A slash must start a token. Exclude paths, file extensions, and code examples.
const mention = /(?:^|[\s(])\/(?:skill:)?([a-z0-9][a-z0-9-]*)(?=$|[\s,;!?):\]}]|\.(?![\w./]))/g;

function block(name: string, command: SlashCommandInfo) {
  const path = command.sourceInfo.path;
  const body = stripFrontmatter(readFileSync(path, "utf8")).trim();
  return `<skill name="${name}" location="${path}">
References are relative to ${dirname(path)}.

${body}
</skill>`;
}

export function prepare(text: string, commands: SlashCommandInfo[]) {
  // Pi restores the expanded user message in the fork editor.
  if (parseSkillBlock(text)) return text;

  const head = text.split(/\s/, 1)[0];
  if (commands.some(c => c.source !== "skill" && head === "/" + c.name)) return text;

  const known = skills(commands);
  const prose = text.replace(/(`+)[\s\S]*?\1|~~~[\s\S]*?~~~/g, " ");
  const found = new Map<string, SlashCommandInfo>();
  for (const [, name] of prose.matchAll(mention)) {
    const skill = known.get(name);
    if (skill) found.set(name, skill);
  }
  const [first, ...rest] = found;
  if (!first) return text;

  // Pi expands one leading command after the input hook, even for queued messages.
  const native = "/skill:" + first[0];
  const args = head === native || head === "/" + first[0] ? text.slice(head.length).trim() : text;
  const extra = rest.map(([name, command]) => block(name, command));
  const body = [...extra, args].filter(Boolean).join("\n\n");
  return body ? native + " " + body : native;
}

// Pi has already folded the first block. Only change the remaining terminal text.
export function compact(text: string) {
  const labels: string[] = [];
  let remaining = text;
  while (remaining.startsWith("<skill ")) {
    const skill = parseSkillBlock(remaining);
    if (!skill || !skill.content.startsWith("References are relative to ")) break;
    labels.push("[skill] " + skill.name);
    remaining = skill.userMessage ?? "";
  }
  return [...labels, remaining].filter(Boolean).join("\n\n");
}
