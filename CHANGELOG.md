# Changelog

## 0.1.3

- Catches a resting paw at the end of a longer walk: a long mixed-row mash ending in a run of one key (`oiikl…kl;;;;;;;;;;;;;;;;;;`) used to pass as human.
- Stretched words (`argggggggggggggh`) and `x` redactions (`sk-xxxxxxxx`) are still allowed.

## 0.1.2

- `uninstall` now removes the `.ihaveacat/` line that `--personal` added to `.git/info/exclude`.
- A shared install after a `--personal` one takes that line out too, so `.ihaveacat/` can be committed.
- `--personal` marks its line with a `# I have a cat (--personal)` comment, and never adds it twice.

## 0.1.1 — first litter

First public release on npm. (0.1.0 went through npm's staged-publish queue late and has the same code.)

- Zero-dependency detector: autorepeat runs, symbol mash, keyboard-path adjacency, character-bigram surprise, code/URL/hash masking, non-Latin pass-through.
- Installer for Claude Code, Cursor, Codex CLI, Gemini CLI, Windsurf/Devin Local, Cline, Kiro, Qwen Code and Factory Droid.
- `check`, `stats`, `uninstall`, `--global`.
- Layouts: QWERTY, QWERTZ, AZERTY, Dvorak, Colemak.
- Built for daily work: emphasis, redactions, hex/number/base64 data, laughter, accented words, tool names; long pastes handled first; bounded time (< 10 ms on 1 MB).
- Hook runtime: fails open, 1.5 s stdin fallback, duplicate-run dedupe, project config override, `ICAT_DRY_RUN`.
- Installer: cwd-independent launcher, atomic writes, refuses to edit unparsable configs or foreign hooks, `--personal`, `doctor` (runs each hook for real), clean `uninstall`.
