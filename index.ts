import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { compact, prepare } from "./src/mentions.ts";

export default function skillMentions(pi: ExtensionAPI) {
  pi.on("input", (event) => {
    if (event.source === "extension" || !event.text.includes("/")) return;
    const text = prepare(event.text, pi.getCommands());
    if (text !== event.text) return { action: "transform", text };
  });
  pi.registerMarkdownTransformer(compact, { messageTypes: ["user"] });
}
