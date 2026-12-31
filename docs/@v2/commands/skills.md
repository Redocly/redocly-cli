---
seo:
  title: skills command in Redocly CLI v2
  description: Install and update Redocly agent skills for AI coding agents such as Claude Code, Codex, and Cursor using the Redocly CLI v2 skills command.
---

# `skills`

## Introduction

The `skills` command installs the Redocly agent skills into your project.
Agent skills teach AI coding agents, such as Claude Code, Codex, and Cursor, how to work with Redocly CLI and other Redocly products.

The command installs two groups of skills:

- Redocly CLI skills ship inside Redocly CLI.
  The skills always match your installed version of Redocly CLI, and they install without a network connection.
- The other Redocly skills, such as the skills for Redocly documentation projects, come from `redocly.com`.
  The command installs their latest version.

The Redocly CLI skills are:

- `redocly-cli`: day-to-day usage, such as lint, bundle, build docs, test, and generate a client.
- `redocly-lint-rules`, best for [migration from Spectral](../guides/migrate-from-spectral.md): turn a check written in plain language into a built-in rule, a configurable rule, or a custom plugin.
- `recheck-lint`: run `redocly recheck` on the Markdown that the agent changed and fix what it finds.
- `recheck-config`: write and tune the `recheck` block in `redocly.yaml`.

To see all the skills with their descriptions, run `redocly skills --list`.

If the command cannot get the other skills from `redocly.com`, it shows a warning and installs only the Redocly CLI skills.

## Usage

```bash
redocly skills
redocly skills --agent claude
redocly skills --agent claude codex
redocly skills --global
redocly skills --global --agent rovo
redocly skills --cli-only
redocly skills --list
```

## Options

| Option     | Type     | Description                                                                                                                       |
| ---------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| --agent    | [string] | Agents to install the skills for. Without this option, the command detects the agents. See [Supported agents](#supported-agents). |
| --global   | boolean  | Install the skills in your home folder instead of the current project. Default value is `false`.                                  |
| --cli-only | boolean  | Install only the Redocly CLI skills, without a network request. Default value is `false`.                                         |
| --list     | boolean  | List the skills without installing them.                                                                                          |
| --help     | boolean  | Display help.                                                                                                                     |

## Supported agents

The command always writes the skills to `.agents/skills/`.
Codex, Cursor, GitHub Copilot, Gemini CLI, OpenCode, and many other agents read this folder.

Claude Code, Windsurf, Kiro, Continue, Roo Code, Goose, Junie, and Augment read only their own folder.
The command also writes the skills to the folder of each of these agents that you name with `--agent`, or that it detects.
It detects an agent when the agent folder exists in the project or in your home folder.
For example, if `~/.claude` exists, the command writes the skills to `.claude/skills/`.

With `--global`, the command writes to the home folder.
For Rovo CLI, run `redocly skills --global --agent rovo` to install skills in `~/.rovo/skills/` and `~/.agents/skills/`.
If `~/.rovo` exists, `redocly skills --global` detects Rovo CLI automatically.

## Update the skills

Run the command again after you upgrade Redocly CLI, and to get the latest version of the other Redocly skills.
The command replaces the skill files that changed and reports each file as `created`, `updated`, `unchanged`, or `removed`.
If a skill has the same name as a Redocly skill, the command overwrites its files, even if you changed them or created the skill yourself.
To see the names of the Redocly skills, run `redocly skills --list`.
The command leaves skills with other names unchanged.

## Related pages

- [`inspect-node-types` command](./inspect-node-types.md)
- [Recheck](../recheck/index.md)
