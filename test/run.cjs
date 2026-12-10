#!/usr/bin/env node
// Runs the detector against the corpora plus a simulated cat. Exit 1 on any
// false positive (blocked human) or if recall on cats drops below 95% (90% for simulated cats).
'use strict';
const fs = require('fs');
const path = require('path');
const { detect } = require('../src/guard.cjs');

const read = (f) => fs.readFileSync(path.join(__dirname, 'corpus', f), 'utf8').split('\n').filter((l) => l.length);
const cats = read('cat.txt');
const humans = [...read('human.txt'), ...read('daily.txt')];

// --- Simulated cat: random walk over QWERTY. Each step a paw lands on 1-3
// neighbouring keys; sometimes it rests (autorepeat); sometimes it steps on space.
const rows = ['1234567890-=', 'qwertyuiop[]', "asdfghjkl;'", 'zxcvbnm,./'];
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
function simCat() {
  let r = 1 + Math.floor(rnd() * 3), c = Math.floor(rnd() * 10);
  let s = '';
  const steps = 2 + Math.floor(rnd() * 8);
  for (let i = 0; i < steps; i++) {
    const paw = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < paw; k++) s += rows[r][Math.min(rows[r].length - 1, c + k)] || '';
    if (rnd() < 0.1) s += rows[r][c].repeat(15 + Math.floor(rnd() * 40)); // paw rests
    if (rnd() < 0.08) s += ' ';
    r = Math.max(0, Math.min(3, r + Math.floor(rnd() * 3) - 1));
    c = Math.max(0, Math.min(9, c + Math.floor(rnd() * 3) - 1 + (rnd() < 0.5 ? 1 : 0)));
  }
  return s;
}
const sims = Array.from({ length: 2000 }, simCat).filter((s) => s.trim().length >= 4);

let fail = 0;
const fp = humans.filter((h) => detect(h).block);
const fnHand = cats.filter((c) => !detect(c).block);
const fnSim = sims.filter((c) => !detect(c).block);

console.log(`humans: ${humans.length - fp.length}/${humans.length} allowed`);
fp.forEach((h) => console.log('  FALSE POSITIVE:', JSON.stringify(h), detect(h).reason));
console.log(`hand cats: ${cats.length - fnHand.length}/${cats.length} blocked`);
fnHand.forEach((c) => console.log('  missed:', JSON.stringify(c), detect(c).reason));
const simRecall = (sims.length - fnSim.length) / sims.length;
console.log(`simulated cats (>=4 chars): ${(simRecall * 100).toFixed(1)}% blocked of ${sims.length}`);
if (process.argv.includes('-v')) fnSim.slice(0, 30).forEach((c) => console.log('  sim missed:', JSON.stringify(c), detect(c).reason));

// Speed
const t0 = process.hrtime.bigint();
for (let i = 0; i < 20000; i++) detect(humans[i % humans.length]);
const us = Number(process.hrtime.bigint() - t0) / 1000 / 20000;
console.log(`avg detect time: ${us.toFixed(1)} µs`);

if (fp.length) fail = 1;
if ((cats.length - fnHand.length) / cats.length < 0.95 || simRecall < 0.9) fail = 1;
process.exit(fail);
