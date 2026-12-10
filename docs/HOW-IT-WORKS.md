# How it works: the maths of a cat on a keyboard

## 1. Where to stop the cat

The prompt has to be stopped **after the cat presses Enter and before the agent calls the model**. Every major agent now has a hook at exactly that point (`UserPromptSubmit`, `beforeSubmitPrompt`, `BeforeAgent`…). It runs a local command, hands it the prompt as JSON on stdin, and cancels the turn if the command says so.

The cost of a turn is dominated by **context, not the prompt**:

```
cost(turn) ≈ context_tokens × input_price  +  output_tokens × output_price
```

A 14-character cat prompt adds ~10 tokens, but the turn re-sends the entire context. Claude Code starts at about 18–35k tokens before you type anything, and mid-session contexts of 50–200k are normal. Cats strike while you're away, so the 5-minute prompt cache has usually expired, and the whole context is billed at the full input rate. At Opus 5.5 prices ($4/MTok in, $20/MTok out):

| Context | Cache warm | Cache cold (you walked away) |
|---|---|---|
| 30k | <$0.01 | ~$0.15 |
| 100k | ~$0.03 | ~$0.50 |
| 200k | ~$0.05 | ~$1.00 |

…and more if the agent *acts* on the gibberish. Because the hook is not a model, **a blocked prompt costs 0 tokens**, whatever the context size.

That also means **a short cat prompt is as expensive as a long one**, so the detector has to catch 4-character cats as well as 400-character ones.

## 2. What a cat actually types

From real samples (GitHub issues, tweets, forums, one cat that prompted Claude) and from physics:

- **Paw ≈ 38 × 35 mm, key pitch = 19.05 mm.** One paw covers about 2 × 2 keys, so each step presses 1–4 **neighbouring** keys at once, in more or less random order.
- **Resting paw → key autorepeat.** OS defaults start repeating after ~375–660 ms, at ~25–30 keys/second. Two seconds of rest gives **15–45 identical characters**. This is the single most common cat signature (`jjjjjjjjjjjjjjj`, `;;;;;;;;;;;;`).
- **Walking paths.** Steps move across the keyboard: `fgbhnj`, `oiuytrewq`, `yt6r5e4w`, home-row slides like `asdasdfasdlf`.
- **Almost no Shift.** Cats rarely hold a modifier while stepping on a letter, so camelCase, `{}`, `()`, `"` and `CONSTANTS` are strong evidence of a human.
- **Unshifted punctuation is common.** `;`, `'`, `[`, `]`, `\`, `,`, `.`, `/` all sit next to Enter.

## 3. The gates

Checks run cheapest and most decisive first. Most prompts are settled after a regex or two, and the median check takes about 10 µs.

### Gate 0–1: get out of the way
Empty prompts, `nocat …`, `/slash-commands` and short replies (`y`, `2`, `ok`, `lgtm`, `continue`) pass at once.

### Gate 2: autorepeat
```
block if  /([a-z;'\[\]\\,{}])\1{11,}/i   or   /([1-9])\2{11,}/
```
12 or more of the same key (`relaxed` = 16, `strict` = 8). Characters that humans hammer on purpose are never checked: `=`, `-`, `*`, `#`, `.`, `_`, `~`, `0`, `/` (markdown rules, `1000000`, banner comments). Text inside `"…"`, `` `…` `` and code fences is ignored.

A run is then excused if it looks like human text:

| Habit | Test | Example |
|---|---|---|
| Data | the run is inside a hex, number or base64 token, and that token is < 80% of the prompt or sits next to a real word | `0xffffffffffffffff`, `4111111111111111`, `AAAAAAAA==` |
| Redaction | the run is `x`/`X` standing alone (no letters touching it), and is < 80% of the prompt or follows `_ - = :` | `sk-xxxxxxxx`, `ghp_xxxxxxxx`, `password=XXXXXXXX` |
| Emphasis | the run stretches the word's last letter (or second-to-last, as in `argggh`) or a vowel, is ≤ 25 long, isn't glued to digits or symbols, and the word collapses to something pronounceable that isn't a keyboard path | `noooooooo` → `no`, `argggggh` → `argh`, `soooo good` → `so` |
| Laughter | a `k` run with other words around it | `kkkkkkkk funcionou` |
| Minority | all unexcused runs together are < 50% of the prompt (and the longest is < 40 characters, or < 25% of it) | left to the word vote |

Only the first 20 runs are examined, each within a 40-character window, so the gate's cost doesn't grow with the input.

Cats don't get these excuses: `jjjjjjj` collapses to `j`, `fgjjjjjj` to `fgj` (a keyboard path), and `tytttttt789` is glued to digits.

### Gate 1b: long pastes
Anything over 2,000 characters is a paste; a cat can't paste. It's blocked only if over 80% of it is one held cat-key (`;;;;…`, `jjjj…`). This check runs before everything else below, so huge logs stay fast.

### Gate 3: symbol mash
```
block if  non_space ≥ 5
      and alnum / non_space < 0.2
      and path_adjacency ≥ 0.5
      and no code markers ( {}()<>|" )
      and only ASCII (cats can't type ┌──┐, ████ or ═══)
      and not a markdown rule (one or two of = - * # . _)
```

### Gate 4: languages we can't judge
If fewer than 70% of the letters are ASCII (Hindi, Chinese, Russian, Arabic…), the prompt is never blocked on word shape. The autorepeat gate still applies.

### Gate 5: mask the random-but-human
Before scoring, these are removed: code fences, `inline code`, URLs, file paths, hex hashes (7–64 chars with at least one digit and one letter), API keys and base64 (16+ chars mixing upper case, lower case and digits), and `@handles`, `#tags`, `$vars`.

**Code mode.** If the prompt contains `(){}<>|"`, `` ` ``, ` = `, `==`, `=>`, `a.b`, or starts like a comment, it gets split into identifiers and judged more strictly, because a cat almost never produces those characters.

### Gate 6: tiny prompts
For 1–3 characters a wrong block costs 3 keystrokes, so this gate is aggressive: block if every consecutive key pair is adjacent (`vb`, `fg`, `kl`), unless the prompt is a known short word (`hi`, `we`, `see`, `ui`, `gh`, `jk`, `def`…), has a capital letter (`RFC`), a digit (`p99`) or a space (`i j k`).

### Gate 7: per-word scoring

For every token (split on whitespace, or on identifier boundaries in code mode) three numbers are computed.

**(a) Keyboard path adjacency**

```
adj = |{ i : key[i] = key[i-1]  or  key[i] neighbours key[i-1] }| / (n − 1)
```

Neighbours means within one row and one column on the chosen layout (QWERTY, QWERTZ, AZERTY, Dvorak or Colemak). An isolated double letter (`ee`, `ss`, `ll`) is ordinary spelling and is skipped. Runs of three or more count.

English already uses a lot of neighbouring keys (`were`, `dessert`, `address` are all left-hand), so adjacency alone is never enough for a pure-letter word.

**(b) Bigram surprise**

A 27 × 27 table of `floor(−log₂ P(next | prev) / 1.5)`, capped at 9, built from 235k English words plus a developer vocabulary weighted ×25 (`scripts/build-bigrams.cjs`). Symbol 0 is the word boundary. The table is embedded as a 729-character string.

```
surprise(w) = mean over bigrams of "_w_"  of  table[a][b]
```

| word | surprise |
|---|---|
| `dessert` | 1.88 |
| `strength` | 2.11 |
| `address` | 2.13 |
| `hello` | 2.33 |
| `oiuytrewq` | 4.00 |
| `asdfjkl` | 4.25 |

**(c) Linguistic points**

| Signal | Points |
|---|---|
| surprise ≥ 5.2 / ≥ 4.4 | 2 / 1 |
| no vowels (len ≥ 4) / < 15% vowels (len ≥ 6) | 2 / 1 |
| consonant run ≥ 6 / ≥ 5 | 2 / 1 |
| distinct letters / length < 0.35 (len ≥ 6) | 1 |
| length ≥ 18 with no space | 1 |

Emphatic repeats are collapsed first (`hmmmm` → `hmm`). These are never scored as cat: tech words (`npm`, `kubectl`, `nginx`, `grpc`, `xkcd`…), anything that needs Shift (camelCase, CONSTANT, Titlecase), words with accented letters (`szczęście`), and laughter (`hahaha`, `jajaja`, `wkwkwk`).

**A token is cat if any of these holds:**

```
adj ≥ 0.70 and len ≥ 6 and (has non-letters or surprise ≥ 3.0)
adj ≥ 0.95 and len ≥ 7 and surprise ≥ 2.8
adj ≥ 0.90 and len ≥ 4 and mixes digits & letters           (vfr4, w456…)
adj ≥ 0.50 and alternates letter/digit twice                 (yt6r5e4w)
adj ≥ 0.70 and contains ; ' [ ] \ =
adj ≥ 0.90 and len ≥ 4 and points ≥ 1
len ≥ 8 and every key on one row and (points ≥ 1 or distinct/len < 0.5)
points ≥ 3   (4 in code mode; +1 for tokens of 5 characters or fewer)
mostly symbols (alnum < 30%) and adj ≥ 0.5 and not code mode
```

### Gate 8: vote
```
frac = cat_characters / judged_characters
block if frac ≥ 0.60 (relaxed 0.75, strict 0.45)
      unless ≥ 4 real words and frac < 0.80
```
So `fix the login bug jjjjjjjjjjjjjj` is still caught by gate 2, but `use pnpm with nginx` isn't caught by anything.

## 4. Failing safely

- **Fail open.** Any exception, an unparsable payload or an unknown format lets the prompt through.
- **Your text is echoed back** in the block message, so a false positive costs a copy-paste, not a rewrite.
- **Bypass**: start the prompt with `nocat `, set `ICAT_OFF=1`, or set `"enabled": false`.
- **Control characters.** Cat input can put raw control bytes into the hook's JSON (a known Claude Code issue). The guard strips them and parses again.
- **No hanging.** If an agent never closes the hook's stdin, the guard decides after 1.5 s with whatever it has.
- **Bounded time.** Long pastes are routed out first, the run gate examines at most 20 runs in small windows, and masking is one pass per token (tokens over 200 characters are treated as pasted data). A 1 MB paste is checked in under 10 ms.
- **Duplicate runs** (global and project install, or an agent that reads two config formats) count once in the stats.

## 5. Results

| Set | Result |
|---|---|
| Cat strings (`test/corpus/cat.txt`) | 55/56 blocked |
| 1,883 simulated cat walks of 4+ characters | ~93% blocked (the misses are mostly 4–5-character walks that are also real English fragments, like `frty` in "forty") |
| Human prompts (`test/corpus/human.txt` + `daily.txt`, including every false positive found in review) | 277/277 allowed |
| 235,764 dictionary words as a whole prompt | 0.022% blocked |
| 119,266 lines of npm source and docs as a whole prompt | 0.08% blocked |
| Worst-case time (1 MB single-token paste, 150 KB crash log) | < 10 ms |

Reproduce:

```bash
npm test
node scripts/fp-scan.cjs /path/to/any/big/codebase
```

## 6. Prior art and what's new

Detecting cats on keyboards isn't new. **PawSense** (BitBoost, 2000 Ig Nobel Prize) looked at keypress timing and key combinations at the OS level, and modern Mac apps (Cats Lock, PawPause) do something similar. Character n-gram gibberish detectors (e.g. rrenaud/Gibberish-Detector) are well known.

What this project does differently is **where** it acts and **what** it protects. It acts at the AI agent's prompt-submit boundary, where the cost actually happens, and it protects the token budget. It uses only the submitted text (hooks can't see key timing), combines keyboard geometry with language statistics, and is tuned around the cost of a mistake.
