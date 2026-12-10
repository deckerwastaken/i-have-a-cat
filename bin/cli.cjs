#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright (c) 2026 decker.
// I have a cat — installer. Wires src/guard.cjs into every AI coding agent it finds.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const GUARD_SRC = path.join(__dirname, '..', 'src', 'guard.cjs');
const MARK = '.ihaveacat'; // every hook we write mentions it; nothing else should

// The project hook command. It finds .ihaveacat/guard.cjs by walking up from the
// agent's working directory, so it works from subfolders, needs no environment
// variables (which differ between sh, cmd.exe and PowerShell) and no absolute
// paths (so the config can be committed for the whole team). If the guard is
// missing, require() throws, node exits 1, and every agent lets the prompt through.
const launcher = (agent) =>
  `node -e "for(var p=require('path'),f=require('fs'),d=process.cwd(),g;;d=p.dirname(d)){g=p.join(d,'.ihaveacat','guard.cjs');if(f.existsSync(g)||p.dirname(d)==d)break}require(g).run('${agent}')"`;

// --- small JSON helpers -----------------------------------------------------
class Unreadable extends Error {}
// Missing file -> default. Existing but unparsable (comments, typo) -> refuse, never overwrite it.
const readJSON = (f, d = {}) => {
  let txt;
  try { txt = fs.readFileSync(f, 'utf8'); } catch { return d; }
  if (!txt.trim()) return d;
  try { return JSON.parse(txt); } catch { throw new Unreadable(f); }
};
const readJSONQuiet = (f, d = {}) => { try { return readJSON(f, d); } catch { return d; } };
// Atomic: write a temp file, then rename over the original, so a crash can't leave half a settings file.
const writeJSON = (f, o) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.ihaveacat-${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(o, null, 2) + '\n');
  fs.renameSync(tmp, f);
};
const ours = (h) => JSON.stringify(h).includes(MARK);

// Claude-style event map: { hooks: { Event: [ { matcher?, hooks: [ {type, command} ] } ] } }
function addClaudeStyle(file, event, command, extra = {}, wrapper = true) {
  const cfg = readJSON(file);
  const root = wrapper ? (cfg.hooks = cfg.hooks || {}) : cfg;
  const list = (root[event] = (root[event] || []).filter((g) => !ours(g)));
  list.push({ ...(wrapper ? {} : { matcher: '' }), hooks: [{ type: 'command', command, ...extra }] });
  writeJSON(file, cfg);
}
function removeClaudeStyle(file, event, wrapper = true) {
  if (!fs.existsSync(file) || !hasOurHook(file)) return false;
  const cfg = readJSON(file);
  const root = wrapper ? cfg.hooks : cfg;
  if (!root || !root[event]) return false;
  root[event] = root[event].filter((g) => !ours(g));
  if (!root[event].length) delete root[event];
  if (wrapper && cfg.hooks && !Object.keys(cfg.hooks).length) delete cfg.hooks;
  writeJSON(file, cfg);
  return true;
}

// --- agent table --------------------------------------------------------------
// dir: marker folder used for auto-detection. g = guard path as the agent should call it.
const AGENTS = {
  claude: {
    name: 'Claude Code', dir: '.claude',
    files: (p) => [path.join(p, '.claude', 'settings.json'), path.join(p, '.claude', 'settings.local.json')],
    install: (p, cmd, o = {}) => addClaudeStyle(path.join(p, '.claude', o.personal ? 'settings.local.json' : 'settings.json'), 'UserPromptSubmit', cmd('claude'), { timeout: 10 }),
    uninstall: (p) => [removeClaudeStyle(path.join(p, '.claude', 'settings.json'), 'UserPromptSubmit'), removeClaudeStyle(path.join(p, '.claude', 'settings.local.json'), 'UserPromptSubmit')].some(Boolean),
    global: () => path.join(os.homedir(), '.claude', 'settings.json'),
  },
  cursor: {
    name: 'Cursor', dir: '.cursor',
    files: (p) => [path.join(p, '.cursor', 'hooks.json')],
    install: (p, cmd) => {
      const f = path.join(p, '.cursor', 'hooks.json');
      const cfg = readJSON(f, { version: 1, hooks: {} });
      cfg.version = cfg.version || 1; cfg.hooks = cfg.hooks || {};
      cfg.hooks.beforeSubmitPrompt = (cfg.hooks.beforeSubmitPrompt || []).filter((h) => !ours(h));
      cfg.hooks.beforeSubmitPrompt.push({ command: cmd('cursor') });
      writeJSON(f, cfg);
    },
    uninstall: (p) => {
      const f = path.join(p, '.cursor', 'hooks.json');
      if (!hasOurHook(f)) return false;
      const cfg = readJSON(f);
      if (cfg.hooks?.beforeSubmitPrompt) cfg.hooks.beforeSubmitPrompt = cfg.hooks.beforeSubmitPrompt.filter((h) => !ours(h));
      if (cfg.hooks && !cfg.hooks.beforeSubmitPrompt?.length) delete cfg.hooks.beforeSubmitPrompt;
      writeJSON(f, cfg); return true;
    },
    global: () => path.join(os.homedir(), '.cursor', 'hooks.json'),
  },
  codex: {
    name: 'OpenAI Codex CLI', dir: '.codex',
    files: (p) => [path.join(p, '.codex', 'hooks.json')],
    install: (p, cmd) => addClaudeStyle(path.join(p, '.codex', 'hooks.json'), 'UserPromptSubmit', cmd('codex'), { timeout: 10 }),
    uninstall: (p) => removeClaudeStyle(path.join(p, '.codex', 'hooks.json'), 'UserPromptSubmit'),
    note: 'Codex asks you to trust new hooks once: run /hooks inside Codex and approve "I have a cat".',
    global: () => path.join(os.homedir(), '.codex', 'hooks.json'),
  },
  gemini: {
    name: 'Gemini CLI', dir: '.gemini',
    files: (p) => [path.join(p, '.gemini', 'settings.json')],
    install: (p, cmd) => addClaudeStyle(path.join(p, '.gemini', 'settings.json'), 'BeforeAgent', cmd('gemini'), { name: 'i-have-a-cat', timeout: 5000 }),
    uninstall: (p) => removeClaudeStyle(path.join(p, '.gemini', 'settings.json'), 'BeforeAgent'),
    global: () => path.join(os.homedir(), '.gemini', 'settings.json'),
  },
  qwen: {
    name: 'Qwen Code', dir: '.qwen',
    files: (p) => [path.join(p, '.qwen', 'settings.json')],
    install: (p, cmd) => addClaudeStyle(path.join(p, '.qwen', 'settings.json'), 'UserPromptSubmit', cmd('qwen')),
    uninstall: (p) => removeClaudeStyle(path.join(p, '.qwen', 'settings.json'), 'UserPromptSubmit'),
  },
  factory: {
    name: 'Factory Droid', dir: '.factory',
    files: (p) => [path.join(p, '.factory', 'settings.json')],
    install: (p, cmd) => addClaudeStyle(path.join(p, '.factory', 'settings.json'), 'UserPromptSubmit', cmd('factory')),
    uninstall: (p) => removeClaudeStyle(path.join(p, '.factory', 'settings.json'), 'UserPromptSubmit'),
  },
  devin: {
    name: 'Windsurf / Devin Local', dir: '.devin',
    files: (p) => [path.join(p, '.devin', 'hooks.v1.json')],
    install: (p, cmd) => addClaudeStyle(path.join(p, '.devin', 'hooks.v1.json'), 'UserPromptSubmit', cmd('devin'), { timeout: 10 }, false),
    uninstall: (p) => removeClaudeStyle(path.join(p, '.devin', 'hooks.v1.json'), 'UserPromptSubmit', false),
  },
  cline: {
    name: 'Cline', dir: '.clinerules',
    files: (p) => [path.join(p, '.clinerules', 'hooks', 'UserPromptSubmit')],
    install: (p) => {
      if (process.platform === 'win32') throw new Error('Cline hooks are not supported on Windows; skipped');
      const f = path.join(p, '.clinerules', 'hooks', 'UserPromptSubmit');
      if (fs.existsSync(f) && !fs.readFileSync(f, 'utf8').includes(MARK)) throw new Unreadable(f + ' (you already have a UserPromptSubmit hook; add a line that runs: node .ihaveacat/guard.cjs cline)');
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, `#!/bin/sh\n# ${MARK} (I have a cat)\nexec node "$(dirname "$0")/../../.ihaveacat/guard.cjs" cline\n`);
      fs.chmodSync(f, 0o755);
    },
    uninstall: (p) => {
      const f = path.join(p, '.clinerules', 'hooks', 'UserPromptSubmit');
      if (fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes(MARK)) { fs.unlinkSync(f); return true; }
      return false;
    },
    note: 'Cline hooks are not supported on Windows.',
  },
  kiro: {
    name: 'Kiro', dir: '.kiro',
    files: (p) => [path.join(p, '.kiro', 'hooks', 'i-have-a-cat.json')],
    install: (p, cmd) => writeJSON(path.join(p, '.kiro', 'hooks', 'i-have-a-cat.json'), {
      version: 'v1',
      hooks: [{ name: 'i-have-a-cat', trigger: 'UserPromptSubmit', action: { type: 'command', command: cmd('kiro') } }],
    }),
    uninstall: (p) => {
      const f = path.join(p, '.kiro', 'hooks', 'i-have-a-cat.json');
      if (hasOurHook(f)) { fs.unlinkSync(f); return true; }
      return false;
    },
  },
};

const DEFAULT_CONFIG = {
  enabled: true,
  sensitivity: 'normal', // relaxed | normal | strict
  layout: 'qwerty', // qwerty | qwertz | azerty | dvorak | colemak
  tokensPerTurn: 25000, // rough tokens one wasted turn re-sends (for the stats line)
};

// --- commands -----------------------------------------------------------------
function installGuard(home) {
  const dir = path.join(home, '.ihaveacat');
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(GUARD_SRC, path.join(dir, 'guard.cjs'));
  const cfgFile = path.join(dir, 'config.json');
  if (!fs.existsSync(cfgFile)) writeJSON(cfgFile, DEFAULT_CONFIG);
  fs.writeFileSync(path.join(dir, '.gitignore'), 'stats.json\n');
  return dir;
}

function findProjectRoot(dir) {
  for (let d = dir; ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, '.git'))) return d;
    if (path.dirname(d) === d) return dir;
  }
}

function init(cwd, opts) {
  const project = opts.global ? cwd : findProjectRoot(cwd);
  if (project !== cwd) info(`installing at the project root: ${project}`);
  let names;
  if (opts.agents) names = opts.agents.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  else if (opts.all) names = Object.keys(AGENTS);
  else {
    const base = opts.global ? os.homedir() : project;
    names = Object.keys(AGENTS).filter((k) => fs.existsSync(path.join(base, AGENTS[k].dir)));
    if (!names.includes('claude')) names.unshift('claude'); // Claude's format is also read by Continue and others
  }
  const bad = names.filter((n) => !AGENTS[n]);
  if (bad.length) die(`unknown agent(s): ${bad.join(', ')}. Known: ${Object.keys(AGENTS).join(', ')}`);

  let failed = 0;
  const run = (a, fn) => {
    try { fn(); return true; } catch (e) {
      failed++;
      if (e instanceof Unreadable) warn(`${a.name}: left untouched — couldn't safely edit ${e.message}. See docs/AGENTS.md to add the hook by hand.`);
      else warn(`${a.name}: ${e.message}`);
      return false;
    }
  };

  if (opts.global) {
    const dir = installGuard(os.homedir());
    const abs = JSON.stringify(path.join(dir, 'guard.cjs').split(path.sep).join('/'));
    const cmd = (agent) => `node ${abs} ${agent}`;
    for (const n of names) {
      const a = AGENTS[n];
      if (!a.global) { warn(`${a.name}: no global install; run without --global inside the project`); continue; }
      if (run(a, () => a.install(os.homedir(), cmd))) { ok(`${a.name} (global: ${a.global()})`); if (a.note) info(a.note); }
    }
  } else {
    installGuard(project);
    for (const n of names) {
      const a = AGENTS[n];
      if (run(a, () => a.install(project, launcher, opts))) { ok(a.name + (n === 'claude' && opts.personal ? ' (personal: .claude/settings.local.json)' : '')); if (a.note) info(a.note); }
    }
    if (opts.personal) {
      if (setExclude(project, true)) info('.ihaveacat/ is hidden from git via .git/info/exclude');
    } else {
      setExclude(project, false); // a shared install must be visible to git, even after an earlier --personal one
      info('commit .ihaveacat/ and the hook files to protect your whole team (or reinstall with --personal)');
    }
    const dupes = names.filter((n) => AGENTS[n].global && hasOurHook(AGENTS[n].global()));
    if (dupes.length) info(`also installed globally for ${dupes.join(', ')}: it will run twice (harmless, but you can remove one)`);
  }
  console.log(`\n🐈 Done. Your cat can still walk on the keyboard, but it can no longer spend your tokens.`);
  console.log(`   Try it:  npx i-have-a-cat check "jjjjjjjjjjjjjjjjjjjj"`);
  console.log(`   Health:  npx i-have-a-cat doctor`);
  if (failed) process.exitCode = 1;
}

// every "command" string in a hook config that is ours
function commandsIn(o, out = []) {
  if (Array.isArray(o)) o.forEach((x) => commandsIn(x, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) {
    if (k === 'command' && typeof v === 'string' && v.includes(MARK)) out.push(v); else commandsIn(v, out);
  }
  return out;
}
const hasOurHook = (f) => { try { return fs.readFileSync(f, 'utf8').includes(MARK); } catch { return false; } };

// --personal hides .ihaveacat/ from git in .git/info/exclude (never the shared .gitignore).
// on=false takes our lines back out; other lines are left exactly as they are.
const EXCLUDE_TAG = '# I have a cat (--personal)';
function setExclude(project, on) {
  const ex = path.join(project, '.git', 'info', 'exclude');
  try {
    if (!fs.existsSync(path.join(project, '.git'))) return false;
    let cur = '';
    try { cur = fs.readFileSync(ex, 'utf8'); } catch {}
    // 0.1.0/0.1.1 wrote a bare ".ihaveacat/" line without the tag, so that exact line is ours too
    const kept = cur.split('\n').filter((l) => l !== EXCLUDE_TAG && l !== '.ihaveacat/');
    let next = kept.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '\n');
    if (next === '\n') next = '';
    if (on) next = next.replace(/\n*$/, '\n') + `${EXCLUDE_TAG}\n.ihaveacat/\n`;
    if (next === cur) return false;
    fs.mkdirSync(path.dirname(ex), { recursive: true });
    fs.writeFileSync(ex, next);
    return true;
  } catch { return false; }
}

function uninstall(cwd, opts) {
  const project = opts.global ? os.homedir() : findProjectRoot(cwd);
  for (const a of Object.values(AGENTS)) {
    try {
      if (a.uninstall(project)) {
        ok(`removed from ${a.name}`);
        for (const f of a.files(project)) { dropIfEmpty(f); pruneUp(path.dirname(f), project); }
      }
    } catch (e) { warn(`${a.name}: ${e.message}`); }
  }
  const dir = path.join(project, '.ihaveacat');
  if (fs.existsSync(dir)) { fs.rmSync(dir, { recursive: true }); ok('removed .ihaveacat/'); }
  if (!opts.global && setExclude(project, false)) ok('removed .ihaveacat/ from .git/info/exclude');
}
// A hook file we emptied ({} or Cursor's {"version":1,"hooks":{}}) is deleted.
function dropIfEmpty(f) {
  try {
    const o = JSON.parse(fs.readFileSync(f, 'utf8'));
    const keys = Object.keys(o).filter((k) => !(k === 'version' || (k === 'hooks' && !Object.keys(o.hooks || {}).length)));
    if (!keys.length) fs.unlinkSync(f);
  } catch {}
}
// Remove the folders our hook file lived in, if they are now empty, up to the project root.
// Only that chain: a user's own empty folder elsewhere (e.g. .claude/agents/) is never touched.
function pruneUp(dir, stop) {
  for (let d = dir; d.startsWith(stop) && d !== stop; d = path.dirname(d)) {
    try { if (fs.readdirSync(d).length) return; fs.rmdirSync(d); } catch { return; }
  }
}

function doctor(cwd) {
  const project = findProjectRoot(cwd);
  const { detect } = require(GUARD_SRC);
  const major = +process.versions.node.split('.')[0];
  (major >= 18 ? ok : warn)(`node ${process.versions.node}${major >= 18 ? '' : ' (needs 18+)'}`);
  if (process.platform !== 'win32') {
    const nodeOnPath = require('child_process').spawnSync('sh', ['-lc', 'command -v node'], { encoding: 'utf8' }).stdout.trim();
    if (nodeOnPath) ok(`node on login PATH: ${nodeOnPath}`);
    else warn('node is not on your login-shell PATH. GUI apps (Cursor, Windsurf) may not find it, and the hook will fail open (never block).');
  }
  for (const [where, base] of [['project', project], ['global', os.homedir()]]) {
    const g = path.join(base, '.ihaveacat', 'guard.cjs');
    if (!fs.existsSync(g)) { info(`${where}: not installed`); continue; }
    const same = fs.readFileSync(g, 'utf8') === fs.readFileSync(GUARD_SRC, 'utf8');
    (same ? ok : warn)(`${where}: ${g}${same ? '' : ' is a different version (re-run: npx i-have-a-cat@latest' + (where === 'global' ? ' --global)' : ')')}`);
    try { readJSON(path.join(base, '.ihaveacat', 'config.json')); } catch { warn(`${where}: .ihaveacat/config.json is not valid JSON (defaults are used)`); }
  }
  // Run each installed hook exactly as written, from a subfolder, with a cat prompt.
  const sub = fs.readdirSync(project, { withFileTypes: true }).find((e) => e.isDirectory() && !e.name.startsWith('.'));
  const cwdForTest = sub ? path.join(project, sub.name) : project;
  for (const [k, a] of Object.entries(AGENTS)) {
    const targets = [...a.files(project).map((f) => ['project', f]), ...(a.global ? [['global', a.global()]] : [])].filter(([, f]) => hasOurHook(f));
    for (const [where, f] of targets) {
      const cmds = f.endsWith('.json') ? commandsIn(readJSONQuiet(f)) : [JSON.stringify(f)];
      for (const c of cmds) {
        const r = require('child_process').spawnSync(c, {
          shell: true, cwd: cwdForTest, encoding: 'utf8', timeout: 10000,
          input: JSON.stringify({ prompt: 'jjjjjjjjjjjjjjjjjjjjjjjj', userPromptSubmit: { prompt: 'jjjjjjjjjjjjjjjjjjjjjjjj' } }),
          env: { ...process.env, ICAT_DRY_RUN: '1', CLAUDE_PROJECT_DIR: project },
        });
        const blocked = r.status === 2 || /"continue":false|"cancel":true/.test(r.stdout || '');
        (blocked ? ok : warn)(`${a.name} (${where}): ${blocked ? 'hook runs and blocks a cat' : 'hook did NOT block (exit ' + r.status + ') ' + (r.stderr || '').trim().split('\n')[0]}`);
      }
    }
    if (targets.length === 2) info(`${a.name}: installed both globally and in this project, so it runs twice (harmless)`);
  }
  const cat = detect('jjjjjjjjjjjjjjjjjjjj').block && detect('asdfghjkl;').block;
  const human = !detect('please fix the failing test in src/app.ts').block;
  (cat && human ? ok : warn)(`self-test: ${cat ? 'cats blocked' : 'CATS NOT BLOCKED'}, ${human ? 'humans allowed' : 'HUMANS BLOCKED'}`);
}

function check(text) {
  const { detect } = require(GUARD_SRC);
  const cfg = readJSONQuiet(path.join(findProjectRoot(process.cwd()), '.ihaveacat', 'config.json'));
  const v = detect(text, cfg);
  console.log(v.block ? `🐾 BLOCK  (${v.reason})` : `🙂 allow  (${v.reason})`);
  process.exitCode = v.block ? 2 : 0;
}

function stats(project) {
  const s = readJSONQuiet(path.join(findProjectRoot(project), '.ihaveacat', 'stats.json'), null);
  if (!s) return console.log('No cats caught yet in this project. Good cat.');
  console.log(`🐾 ${s.blocked} cat prompt(s) blocked, ~${s.tokensSaved.toLocaleString()} tokens saved. Last: ${s.last}`);
}

// --- tiny arg parser & output -------------------------------------------------
const ok = (m) => console.log(`  ✓ ${m}`);
const info = (m) => console.log(`    ↳ ${m}`);
const warn = (m) => console.log(`  ! ${m}`);
const die = (m) => { console.error(`i-have-a-cat: ${m}`); process.exit(1); };

function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0] && !argv[0].startsWith('-') ? argv.shift() : 'init';
  const opts = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--all') opts.all = true;
    else if (a === '--global' || a === '-g') opts.global = true;
    else if (a === '--agents' || a === '-a') opts.agents = argv[++i];
    else if (a === '--personal') opts.personal = true;
    else if (a.startsWith('--agents=')) opts.agents = a.slice(9);
    else rest.push(a);
  }
  const project = process.cwd();
  switch (cmd) {
    case 'init': case 'install': return init(project, opts);
    case 'uninstall': case 'remove': return uninstall(project, opts);
    case 'doctor': return doctor(project);
    case 'check': case 'test': return check(rest.join(' '));
    case 'stats': return stats(project);
    case 'agents': return Object.entries(AGENTS).forEach(([k, a]) => console.log(`${k.padEnd(8)} ${a.name}`));
    default:
      console.log(`i-have-a-cat — block cat keyboard-walks before your AI agent spends tokens

  npx i-have-a-cat                 install into this project (auto-detects agents)
  npx i-have-a-cat --all           install for every supported agent
  npx i-have-a-cat -a claude,codex install for specific agents
  npx i-have-a-cat --global        install once for your user (claude, cursor, codex, gemini)
  npx i-have-a-cat --personal      project install that stays out of git (Claude: settings.local.json)
  npx i-have-a-cat check "text"    see what the detector thinks
  npx i-have-a-cat stats           cats caught + tokens saved
  npx i-have-a-cat agents          list supported agents
  npx i-have-a-cat doctor          check the install and run a self-test
  npx i-have-a-cat uninstall       remove everything from this project (add --global for yours)`);
  }
}
main();
