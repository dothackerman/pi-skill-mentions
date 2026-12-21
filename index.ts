import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { installCompletion } from "./src/completion.ts";
import { compact, prepare } from "./src/mentions.ts";

export default function skillMentions(pi: ExtensionAPI) {
  pi.on("session_start", (_, ctx) => {
    if (ctx.mode === "tui") installCompletion(ctx.ui, () => pi.getCommands());
  });
  pi.on("input", (event) => {
    if (event.source === "extension" || !event.text.includes("/")) return;
    const text = prepare(event.text, pi.getCommands());
    if (text !== event.text) return { action: "transform", text };
  });
  pi.registerMarkdownTransformer(compact, { messageTypes: ["user"] });
}
