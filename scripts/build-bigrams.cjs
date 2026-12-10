#!/usr/bin/env node
// Builds the 27x27 character-bigram "surprise" table embedded in src/guard.cjs.
//
// Each cell holds a digit 0-9: floor(-log2(P(next | prev)) / 1.5), capped at 9.
// Symbol 0 is the word boundary "_", symbols 1-26 are a-z.
// 0 = extremely common transition ("th", "e_"), 9 = almost never seen ("fj", "_q?").
//
// Corpus: a system word list (one word per line; defaults to /usr/share/dict/words)
// plus a built-in developer vocabulary weighted x25 so code words look "normal".
//
// Usage: node scripts/build-bigrams.cjs [wordlist] > table.txt
'use strict';
const fs = require('fs');

const DEV_WORDS = `
the be to of and a in that have it for not on with as you do at this but by from they we say
her she or an will my one all would there their what so up out if about who get which go me when
make can like time no just him know take people into year your good some could them see other than
then now look only come its over think also back after use two how our work first well way even new
want because any these give day most us fix bug error test tests build run deploy commit push pull
merge branch rebase file files folder function method class object array string number boolean null
undefined return import export const let var async await promise callback component state props hook
hooks render server client api endpoint request response json yaml config database query table schema
migration index route router page layout style css html javascript typescript python rust golang java
kotlin swift react next vue svelte node npm pnpm yarn docker kubernetes terraform aws azure cloud lambda
please can you could help explain why what where how refactor rename move delete remove add update create
write read open close check verify review lint format type types interface implement implementation feature
login logout auth user users password token session cookie cache redis postgres mysql sqlite mongo prisma
model models prompt agent agents claude codex cursor gemini copilot terminal shell bash zsh script scripts
debug debugger log logs logging warning exception stack trace crash fails failing failed works working
broken issue issues ticket pull request diff patch release version package dependency dependencies install
make sure keep only also instead again still never always maybe actually basically just really thanks
`;

const words = new Map();
const add = (w, n) => {
  w = w.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length < 2) return;
  words.set(w, (words.get(w) || 0) + n);
};

const src = process.argv[2] || '/usr/share/dict/words';
try {
  for (const w of fs.readFileSync(src, 'utf8').split(/\r?\n/)) add(w, 1);
} catch (e) {
  console.error(`warning: could not read ${src}; using dev vocabulary only`);
}
for (const w of DEV_WORDS.split(/\s+/)) add(w, 25);

const N = 27;
const counts = Array.from({ length: N }, () => new Array(N).fill(0));
const idx = (ch) => (ch === '_' ? 0 : ch.charCodeAt(0) - 96);
for (const [w, n] of words) {
  const s = '_' + w + '_';
  for (let i = 0; i < s.length - 1; i++) counts[idx(s[i])][idx(s[i + 1])] += n;
}

let out = '';
for (let a = 0; a < N; a++) {
  const row = counts[a];
  const total = row.reduce((x, y) => x + y, 0);
  for (let b = 0; b < N; b++) {
    if (a === 0 && b === 0) { out += '9'; continue; }
    const p = (row[b] + 0.5) / (total + 0.5 * N);
    out += String(Math.min(9, Math.floor(-Math.log2(p) / 1.5)));
  }
}
process.stdout.write(out + '\n');
