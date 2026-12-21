# Pi skill mentions

Use multiple skills in one Pi prompt. Type `/` anywhere between words and press **Tab** to complete a skill name.

```text
Use /implement-spec for issue 42, then /code-review before you commit.
```

The same prompt works when Pi is idle, when you steer with **Enter**, and when you queue a follow-up with **Alt+Enter**.

## Install in a project

Run this command from the project root. It adds the package to `.pi/settings.json`.

```sh
pi install -l git:github.com/dothackerman/pi-skill-mentions
```

For a shared devcontainer, append `@<commit-sha>` to the Git source to pin a revision. Commit the settings file. If Pi is already open, run `/reload`.

Keep only one inline skill extension active. Remove the previous inline skill package or disable its extension before you switch.

## Write a prompt

Use skills that Pi already discovers in your project or user configuration. This package adds no skills to your project.

- Start with a short name, as in `/implement-spec issue 42`.
- Mix both forms, as in `/skill:implement-spec issue 42, then /code-review`.
- Mention a skill again to refer to it later in the same prompt. Each distinct skill loads once per prompt.
- Use backticks when you want to discuss a skill name without invoking it.

A leading command or prompt template keeps its arguments. If a name conflicts, use `/skill:name` to select the skill explicitly.

## What Pi saves

The extension turns the first mention into a native skill command. It adds the other skill instructions to the same input, each with its own reference directory. Pi handles the queue and saves one user message with the full instructions. Later prompts read the files again.

Pi displays the first skill separately. The extension hides additional skill blocks in the terminal so the prompt stays readable. The model and session history still receive all the instructions.

When you use `/fork`, Pi restores the expanded text. Resubmitting it preserves the existing skill blocks. To load updated instructions, start a fresh prompt.

## Development

Tested with Pi 1.10.0 and Node.js 24. Pi supplies the runtime packages. The repository includes a local UB-mode skill for contributors.

```sh
npm ci
npm run check
npm test
```

The queue tests start Pi with a temporary project and a local HTTP provider. They compare the model requests with the session JSONL. They require no API key.

After a Pi upgrade, check that typing and pasting a partial name mid-sentence opens suggestions. Pi reserves the slash trigger, so automatic suggestions use an internal editor method. Tab uses Pi's completion provider.
