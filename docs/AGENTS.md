# Agent support

## The hook command

Every project hook runs the same small launcher:

```
node -e "for(var p=require('path'),f=require('fs'),d=process.cwd(),g;;d=p.dirname(d)){g=p.join(d,'.ihaveacat','guard.cjs');if(f.existsSync(g)||p.dirname(d)==d)break}require(g).run('<agent>')"
```

It walks up from the agent's working directory to the nearest `.ihaveacat/guard.cjs`, so it works:
- from any subfolder,
- without environment variables (which are written differently in sh, cmd.exe and PowerShell),
- without absolute paths, so the config can be committed.

If the guard is missing, node exits 1 and every agent lets the prompt through. Global installs (`--global`) use the absolute path to `~/.ihaveacat/guard.cjs` instead.

To add the hook by hand (e.g. when your settings file has comments), copy the launcher above into the agent's config as shown in the table below.

## Agents

Checked against official docs and source in December 2026. A prompt blocked by a **command** hook spends no model tokens in any of these agents.

| Agent | Event | Config written | Prompt field | How we block | Notes |
|---|---|---|---|---|---|
| Claude Code | `UserPromptSubmit` | `.claude/settings.json` (`--personal`: `settings.local.json`) | `prompt` | exit 2, message on stderr | Claude Code shows your original prompt under the block message and keeps it in ↑ history. |
| Cursor | `beforeSubmitPrompt` | `.cursor/hooks.json` | `prompt` | stdout `{"continue":false,"user_message":…}` | Known bug: a blocked prompt may be attached to your next message ([forum](https://forum.cursor.com/t/prompt-blocked-by-a-beforesubmitprompt-hook-is-still-sent-to-the-model-with-the-next-message/173565)). |
| OpenAI Codex CLI | `UserPromptSubmit` | `.codex/hooks.json` | `prompt` | exit 2, stderr | Project hooks load only in trusted projects; approve once with `/hooks`. |
| Gemini CLI | `BeforeAgent` | `.gemini/settings.json` | `prompt` | exit 2, stderr (turn aborted, prompt erased) | Timeout is in ms. |
| Windsurf / Devin Local | `UserPromptSubmit` | `.devin/hooks.v1.json` | `prompt` | exit 2, stderr | Legacy Cascade `pre_user_prompt` isn't documented any more; use Devin Local. |
| Cline | `UserPromptSubmit` | `.clinerules/hooks/UserPromptSubmit` (executable) | `userPromptSubmit.prompt` | stdout `{"cancel":true,"errorMessage":…}` | Not on Windows. |
| Kiro | `UserPromptSubmit` | `.kiro/hooks/i-have-a-cat.json` | stdin JSON or `$USER_PROMPT` | exit 2, stderr | Other non-zero exits fail open. |
| Qwen Code | `UserPromptSubmit` | `.qwen/settings.json` | `submitted_prompt` | exit 2, stderr | Approve the project hook or trust the folder. |
| Factory Droid | `UserPromptSubmit` | `.factory/settings.json` | `prompt` | exit 2, stderr | Hands the prompt back to you unsent. |
| Continue `cn` | `UserPromptSubmit` | reads `.claude/settings.json` | `prompt` | exit 2 | Comes free with the Claude install. |
| Amp | plugin `agent.start` | — | `event.message` | `ctx.thread.cancel()` | Plugin API only; not installed automatically yet (PRs welcome). |
| OpenCode | server hook `prompt` | — | `event.prompt.text` | unclear | No documented way to reject a prompt yet. |
| GitHub Copilot CLI | `userPromptSubmitted` | — | `prompt` | ❌ | Output is ignored; can't block. |
| Augment / Auggie | `PromptSubmit` | — | `user_prompt` | ❌ | Runs in the background; can't block. |
| Aider, Zed, Roo Code | — | — | — | ❌ | No prompt hook. Roo Code is archived. |

## Sources

- Claude Code: https://code.claude.com/docs/en/hooks
- Cursor: https://docs.grok.com/build/agents-window/hooks
- Codex: https://learn.chatgpt.com/docs/hooks
- Gemini CLI: https://geminicli.com/docs/hooks/reference/
- Devin Local: https://docs.devin.ai/cli/extensibility/hooks/overview.md
- Cline: https://github.com/cline/cline/blob/main/.clinerules/hooks/README.md
- Kiro: https://kiro.dev/docs/hooks/actions.md
- Qwen Code: https://qwenlm.github.io/qwen-code-docs/en/users/features/hooks/
- Factory: https://docs.factory.com/reference/hooks-reference
- Copilot: https://docs.github.com/en/copilot/reference/hooks-reference
- Amp: https://ampcode.com/docs/plugin-api
- Augment: https://docs.augmentcode.com/cli/hooks.md
