#!/usr/bin/env node
// False-positive scan: runs every line of .md/.js files under a directory
// through the detector. Usage: node scripts/fp-scan.cjs <dir> [samples]
'use strict';
const { detect } = require('../src/guard.cjs');
const fs = require('fs'), path = require('path');
const root = process.argv[2] || '.';
const show = +(process.argv[3] || 40);
let lines = [];
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p);
    else if (/\.(md|js|ts|py|txt)$/.test(f.name))
      for (const l of fs.readFileSync(p, 'utf8').split('\n')) { const t = l.trim(); if (t.length >= 3 && t.length < 300) lines.push(t); }
  }
})(root);
lines = [...new Set(lines)];
const b = lines.filter((l) => detect(l).block);
console.log(`lines: ${lines.length}  blocked: ${b.length}  (${((b.length / lines.length) * 100).toFixed(3)}%)`);
b.slice(0, show).forEach((x) => console.log(JSON.stringify(x.slice(0, 90)), '->', detect(x).reason));
