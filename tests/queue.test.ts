import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";

for (const type of ["steer", "follow_up"]) {
  test(`Pi keeps both skills in the model request and history for ${type}`, { timeout: 15000 }, async t => {
    const cwd = mkdtempSync(join(tmpdir(), "pi-queue-"));
    const session = join(cwd, "session.jsonl");
    for (const name of ["plan", "review"]) {
      const path = join(cwd, ".pi", "skills", name);
      mkdirSync(path, { recursive: true });
      writeFileSync(join(path, "SKILL.md"),
        `---\nname: ${name}\ndescription: test\ndisable-model-invocation: true\n---\nBody of ${name}`);
    }

    // Hold the first response until Pi acknowledges the queue. No sleep or real model.
    const requests: string[] = [];
    const queued = Promise.withResolvers<void>();
    const provider = createServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      const messages = JSON.parse(body).messages;
      requests.push(messages.at(-1).content[0].text);
      if (requests.length === 1) {
        send({ type, message: "Use /review and /plan." });
        await queued.promise;
      }
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write('data: {"choices":[{"index":0,"delta":{"role":"assistant","content":"ok"}}]}\n\n');
      res.end('data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    });
    provider.listen(0, "127.0.0.1");
    await once(provider, "listening");
    const address = provider.address();
    assert.ok(address && typeof address !== "string");
    const local = {
      baseUrl: `http://127.0.0.1:${address.port}/v1`, api: "openai-completions", apiKey: "local",
      models: [{ id: "mock", contextWindow: 99000, maxTokens: 6000 }],
    };
    writeFileSync(join(cwd, "models.json"), JSON.stringify({ providers: { local } }));
    const pi = spawn(resolve("node_modules/.bin/pi"), [
      "--mode", "rpc", "--offline", "--no-mcp", "--no-context-files", "--approve",
      "--no-extensions", "-e", resolve("index.ts"), "--model", "local/mock", "--session", session,
    ], { cwd, env: { PATH: process.env.PATH, HOME: cwd, PI_CODING_AGENT_DIR: cwd } });
    const send = (data: object) => pi.stdin.write(JSON.stringify(data) + "\n");
    t.after(async () => {
      queued.resolve();
      provider.close();
      provider.closeAllConnections();
      if (pi.exitCode === null && pi.kill()) await once(pi, "exit");
      rmSync(cwd, { recursive: true, force: true });
    });

    send({ type: "prompt", message: "/plan then /skill:review" });
    for await (const line of createInterface({ input: pi.stdout })) {
      const event = JSON.parse(line);
      if (event.type === "response") assert.ok(event.success, event.error);
      if (event.type === "response" && event.command === type) {
        assert.equal(event.data.disposition, "queued");
        queued.resolve();
      }
      if (event.type === "agent_end") break;
    }
    const entries = readFileSync(session, "utf8").trim().split("\n").map(line => JSON.parse(line));
    const users = entries.filter(e => e.message?.role === "user").map(e => e.message.content[0].text);
    assert.equal(entries.filter(e => e.type === "custom_message").length, 0);
    assert.equal(users.length, 2);
    assert.deepEqual(requests, users);
    assert.match(requests[0], /Body of plan.*Body of review/s);
    assert.match(requests[1], /Body of review.*Body of plan/s);
  });
}
