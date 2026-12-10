# Contributing

Thanks for helping keep cats away from token budgets. 🐈

## The best contribution: real data

1. **Your cat typed something?** Add the exact text as one line in `test/corpus/cat.txt`.
2. **A real prompt got blocked?** Add it to `test/corpus/daily.txt` (day-to-day prompts) or `test/corpus/human.txt`.
3. Run `npm test`. It fails on any blocked human prompt, or if fewer than 95% of real cat strings (90% of simulated ones) are caught.

## Changing the detector

- `src/guard.cjs` must stay **one file with zero dependencies**. It gets copied into users' projects.
- Prefer a mistake in the cheap direction: a wrong block on a 3-letter prompt costs a retype, a wrong block on a 2,000-character prompt costs a lot more.
- Run `node scripts/fp-scan.cjs <some big folder of code/docs>` before and after your change, and put both numbers in the PR.
- The bigram table is generated: `node scripts/build-bigrams.cjs > /tmp/t.txt`, then paste the result into `BIGRAMS`.

## Adding an agent

Add an entry to `AGENTS` in `bin/cli.cjs` and, if the agent blocks differently, a case in `emitBlock` in `src/guard.cjs`. Link the agent's official hook docs in `docs/AGENTS.md`.

## Sign-off (DCO)

Every commit must be signed off: `git commit -s`. That certifies the [Developer Certificate of Origin](https://developercertificate.org/): you wrote the change, or have the right to submit it under the project's license.

## Code of conduct

Be kind. Assume the other person's cat is also on their keyboard.
