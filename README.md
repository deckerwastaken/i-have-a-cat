<div align="center">

<img src="https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif" width="420" alt="A cat furiously typing on a laptop keyboard" />

# I have a cat 🐈

### Your cat doesn't know what a token is. Your bill does.

**A zero-dependency guard for AI coding agents that blocks keyboard-walking cats<br/>before a single token is sent. 0 input tokens. 0 output tokens. ~10 µs.**

[![npm](https://img.shields.io/npm/v/i-have-a-cat?color=ff69b4&label=npm)](https://www.npmjs.com/package/i-have-a-cat)
[![license](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![deps](https://img.shields.io/badge/dependencies-0-brightgreen)](package.json)
[![tokens wasted on cats](https://img.shields.io/badge/tokens%20wasted%20on%20cats-0-success)](#how-it-works)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-orange)](CONTRIBUTING.md)

[Install](#install) · [How it works](#how-it-works) · [Supported agents](#supported-agents) · [The math](docs/HOW-IT-WORKS.md) · [FAQ](#faq)

</div>

---

```text
> jjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjj;;;;;;;;;;'''''''⏎

🐾 I have a cat: A cat walked across your keyboard. Nothing was sent.
   why: autorepeat run "j" x33
   blocked so far: 7 (~175k tokens saved)
   If that was you: press ↑, add "nocat " at the start, and send.
```

## The problem

You get up for coffee. Your laptop stays open. Your agent is waiting for input.

Your cat walks across the keyboard, types `fgbhnj;;;;;;;;;'''`, and steps on **Enter**.

Your agent then **re-sends your whole context** (system prompt, tools, CLAUDE.md, the conversation so far: often 20k–200k tokens) to a frontier model, which thinks hard about what `fgbhnj` might mean. Sometimes it decides to *do something about it*.

| What the cat did | What it cost you |
|---|---|
| Typed 14 characters | ~14 tokens of prompt |
| Pressed Enter after you'd been away 5+ minutes (prompt cache gone cold) | **~$0.25–$1.00** re-sending 100–200k tokens of context, plus the output |
| Pressed Enter 6 times while sitting on the keyboard | 6× that, and a confused agent editing your files |

On a subscription plan it costs usage limit instead of dollars. Either way it's a cat spending your money.

**I have a cat** sits in the prompt-submit hook of your coding agent. It's a plain local script, not a model, so **a blocked prompt costs 0 input tokens and 0 output tokens.**

## Install

In your project (it detects which agents you use):

```bash
npx i-have-a-cat
```

Every supported agent:

```bash
npx i-have-a-cat --all
```

Once for your user account (Claude Code, Cursor, Codex, Gemini CLI):

```bash
npx i-have-a-cat --global
```

Check it works:

```bash
npx i-have-a-cat check "jjjjjjjjjjjjjjjjjjjj"
```

Check the install (Node, hooks, versions, self-test):

```bash
npx i-have-a-cat doctor
```

Update later with `npx i-have-a-cat@latest` (re-running is safe). Remove with `npx i-have-a-cat uninstall`: it removes only its own hooks and any folders it created.

That's it. Commit the `.ihaveacat/` folder and the hook config, and everyone on your team is protected, cat or no cat. Want it just for yourself? Use `npx i-have-a-cat --personal`: Claude Code gets `.claude/settings.local.json`, and `.ihaveacat/` is kept out of git.

> Needs Node 18+. That's already on your machine if you installed Claude Code, Codex, Gemini CLI or Qwen Code with npm.

## How it works

```mermaid
flowchart LR
    A[You press Enter<br/>or your cat does] --> B{prompt-submit hook<br/>I have a cat<br/>~10 µs, local}
    B -- human --> C[Agent sends prompt<br/>to the model]
    B -- cat --> D[Blocked<br/>0 tokens spent<br/>🐾 message shown]
```

The detector is one file (~460 lines, most of it comments and word lists) with no dependencies. It runs a series of cheap checks, from cheapest and most decisive to the least, so most prompts are settled by the first regex or two:

| # | Gate | Catches | Why it works |
|---|---|---|---|
| 0 | Empty, `nocat …` or `/command` | your bypass | never in the way |
| 1 | Short-reply allowlist | `y`, `2`, `ok`, `lgtm` | humans answer agents in 1–3 keys |
| 2 | **Autorepeat run** (12+ of one key) | `jjjjjjjjjjjjjj`, `;;;;;;;;;;;` | a resting paw triggers key-repeat at ~30 keys/second. Human habits are let through: `nooooooo`, `argggggh`, `kkkkkkk funcionou`, redactions like `ghp_xxxxxxxx`, `0xffffffff`, `4111111111111111`, `AAAA==`, quoted test strings |
| 3 | **Symbol mash** | `]\\\\\\\=-[;'` | cats rarely press Shift; humans don't type 80% punctuation |
| 4 | Non-Latin script | Hindi, CJK, Cyrillic… | never block what we can't judge |
| 5 | Mask URLs, paths, hashes, keys, JWTs, UUIDs, code | `a3f9c2e`, `sk_live_…`, `eyJhbGci…` | random-looking but human |
| 6 | **Keyboard path + bigram surprise** per word | `fgbhnj`, `oiuytrewq`, `asdasdfasdlf` | paws press neighbouring keys; English rarely does *and* makes unpronounceable bigrams |
| 7 | Prompt-level vote | mixed prompts | several real words around a bit of junk → still human |

The full maths, with thresholds and how they were tuned, is in **[docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md)**.

### Numbers

Measured with `npm test` and `scripts/fp-scan.cjs`:

| Test set | Result |
|---|---|
| Cat strings (real ones from GitHub issues, tweets and forums, including one cat that prompted Claude, plus typical patterns) | **55 / 56 blocked** (the miss is a staged marketing tweet full of Shift-only `{{{{`) |
| 1,883 simulated cat walks (random paw steps on QWERTY, rests, stray spaces) | **93% blocked** |
| Day-to-day developer prompts: shorthand, typos, emphasis, Hinglish, Bengali, Spanish, Polish, Vietnamese, Hindi, Chinese, Russian, code, logs, stack traces, UUIDs, JWTs, hashes, test cards, base64, box-drawing tables, tool names, `y`/`n` | **277 / 277 allowed** |
| 235,764 dictionary words typed alone as a prompt | 99.98% allowed |
| 119,266 lines of real JS and Markdown pasted alone as a prompt | 99.92% allowed (most "misses" are things like `"sdfsfd"`, literal human keyboard mash in test fixtures) |
| Time per check | **~8 µs** typical, < 10 ms worst case even for a 1 MB paste. The whole hook, including Node start-up, takes ~60 ms |

It's tuned so a mistake costs you as little as possible: tiny prompts are judged aggressively, because a wrong block costs you 3 keystrokes. Long prompts are judged leniently, and if one is ever blocked, **your text is printed back so you can copy it.**

## Supported agents

| Agent | Hook | Blocks before tokens? | Installed to |
|---|---|:---:|---|
| **Claude Code** | `UserPromptSubmit` | ✅ | `.claude/settings.json` |
| **Cursor** | `beforeSubmitPrompt` | ✅ ¹ | `.cursor/hooks.json` |
| **OpenAI Codex CLI** | `UserPromptSubmit` | ✅ ² | `.codex/hooks.json` |
| **Gemini CLI** | `BeforeAgent` | ✅ | `.gemini/settings.json` |
| **Windsurf / Devin Local** | `UserPromptSubmit` | ✅ | `.devin/hooks.v1.json` |
| **Cline** | `UserPromptSubmit` | ✅ ³ | `.clinerules/hooks/UserPromptSubmit` |
| **Kiro** | `UserPromptSubmit` | ✅ | `.kiro/hooks/i-have-a-cat.json` |
| **Qwen Code** | `UserPromptSubmit` | ✅ | `.qwen/settings.json` |
| **Factory Droid** | `UserPromptSubmit` | ✅ | `.factory/settings.json` |
| **Continue (`cn`)** | reads `.claude/settings.json` | ✅ (via Claude config) | — |
| GitHub Copilot CLI, Augment | prompt hooks can only *observe* | ❌ | not possible yet |
| Aider, Zed, Roo Code | no prompt hook | ❌ | not possible yet |

¹ Cursor has an open bug where a blocked prompt is attached to your *next* message. ² Codex asks you to approve new hooks once with `/hooks`. ³ Not on Windows.
Per-agent details and sources: **[docs/AGENTS.md](docs/AGENTS.md)**.

## Configure

`.ihaveacat/config.json`:

```json
{
  "enabled": true,
  "sensitivity": "normal",
  "layout": "qwerty",
  "tokensPerTurn": 25000
}
```

| Key | Values |
|---|---|
| `sensitivity` | `relaxed` (fewest blocks), `normal`, `strict` (for very determined cats) |
| `layout` | `qwerty`, `qwertz`, `azerty`, `dvorak`, `colemak` |
| `tokensPerTurn` | roughly how much context one wasted turn re-sends; only used for the "tokens saved" line |

Turn it off for a moment with `ICAT_OFF=1`. Let one prompt through by starting it with `nocat `.

```bash
npx i-have-a-cat stats
```

```text
🐾 12 cat prompt(s) blocked, ~300,000 tokens saved.
```

## Built not to get in your way

- **Fails open.** If anything goes wrong (Node missing, a crash, a payload format it doesn't recognise), your prompt goes through. It can never lock you out of your agent.
- **Never waits.** Checks take microseconds and stay under 10 ms even for a 1 MB paste. The whole hook, including Node starting up, takes about 60 ms. If an agent forgets to close the hook's input, it decides after 1.5 s.
- **Works from any folder.** The hook finds `.ihaveacat/` by walking up from wherever the agent runs, with no environment variables and no absolute paths, so it behaves the same on macOS, Linux and Windows, and in a committed config.
- **Never breaks your config.** The installer merges into existing hook files and writes them atomically. A file it can't parse safely (comments, a typo) is left untouched, with a warning, and so is someone else's existing Cline hook. `uninstall` removes only its own hooks and folders.
- **Checks itself.** `npx i-have-a-cat doctor` runs every installed hook exactly as your agent would, from a subfolder, and confirms it blocks a cat.
- **Knows developer text.** Code, logs, stack traces, shell commands, paths, URLs, UUIDs, JWTs, hashes, `0xffff…`, test card numbers, base64, API keys, tool names (`fzf`, `tqdm`, `xvfb-run`), shorthand (`pls chk`, `wdyt`), typos, laughter (`hahaha`, `kkkkk`, `jajaja`), Hinglish, accented languages and non-Latin scripts all pass.
- **Cheap mistakes.** Very short prompts are judged aggressively (a wrong block costs 3 keystrokes). Long ones are judged leniently, and you always get your text back.

## FAQ

<details>
<summary><b>Does this send my prompts anywhere?</b></summary>

No. It's a local script with no network code and no dependencies. Read [`src/guard.cjs`](src/guard.cjs): it's one file.
</details>

<details>
<summary><b>Why not just ask the model if the prompt is gibberish?</b></summary>

Because that spends the tokens you're trying to save. The whole point is that the decision happens *before* the model is involved.
</details>

<details>
<summary><b>Why not lock the keyboard instead?</b></summary>

Do that too, if you like. Keyboard lockers (PawSense, Cats Lock, PawPause) are great, but they need to be installed on each machine, they can get in your way, and they don't know what your agent costs. This lives in the project, works for the whole team, and only steps in at the one moment that costs money: Enter.
</details>

<details>
<summary><b>It blocked something I really typed!</b></summary>

Your text is shown with the block message (in Claude Code, press ↑ to get it back). Add `nocat ` at the start and send it. Then please [open a false-positive issue](../../issues/new?template=false_positive.yml) with the text so we can fix the detector.
</details>

<details>
<summary><b>My cat got through!</b></summary>

Impressive cat. Please [report it](../../issues/new?template=cat_got_through.yml) with exactly what it typed. Every real sample makes the detector better.
</details>

<details>
<summary><b>I don't have a cat. I have a toddler / dog / ferret / elbow.</b></summary>

Works the same. The detector doesn't check species.
</details>

## Contributing

The most valuable contribution is **real cat input**. If your cat ever types something, save it and send a PR adding it to [`test/corpus/cat.txt`](test/corpus/cat.txt). False positives go in [`test/corpus/human.txt`](test/corpus/human.txt). See [CONTRIBUTING.md](CONTRIBUTING.md).

```bash
npm test
```

## License

Code: [Apache-2.0](LICENSE). The name **"I have a cat"** and the logo are trademarks of the project author; see [TRADEMARKS.md](TRADEMARKS.md). The hero GIF is hosted by [GIPHY](https://giphy.com/gifs/JIX9t2j0ZTN9S) and isn't covered by this license.

<div align="center">
<br/>
<i>Made by a human, while a cat sat on half the keyboard.</i><br/>
If this saved you tokens, give it a ⭐. Your cat won't.
</div>
