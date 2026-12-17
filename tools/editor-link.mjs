#!/usr/bin/env node
/**
 * editor-link.mjs
 *
 * OKF concept 雛形から Quarto Editor PE の直接編集 URL を生成する。
 * 対象ファイルは tools/okf-version.json の `systems`（配置の正本）から導出する。
 *
 * Usage:
 *   node tools/editor-link.mjs <owner/repo> [ref] [--system v02|v03|all]
 *   node tools/editor-link.mjs watanabe3tipapa/okf-seedling main
 *   node tools/editor-link.mjs YOURNAME/my-knowledge-bundle --system v03
 *
 * --system 省略時は tools/okf-version.json の `systems` にある全系統を出力する。
 */

import { readFileSync, readdirSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

const EDITOR_BASE = 'https://quarto-editor-pe.vercel.app/editor';

// --- okf-version.json から系統を読取る（正本） -------------------------------
const versionCfg = JSON.parse(
  readFileSync(join(__dirname, 'okf-version.json'), 'utf-8'),
);
const SYSTEMS = versionCfg.systems || {};
const currentSystemName = Object.entries(SYSTEMS).find(
  ([, entry]) => String(entry.version) === String(versionCfg.current),
)?.[0] || 'v02';

// --- 引数 ----------------------------------------------------------------------
const args = process.argv.slice(2);
const systemFlagAt = args.indexOf('--system');
let systemArg = null;
if (systemFlagAt >= 0) {
  systemArg = args[systemFlagAt + 1] || null;
  args.splice(systemFlagAt, 2);
} else {
  const eq = args.find((a) => a.startsWith('--system='));
  if (eq) {
    systemArg = eq.split('=')[1];
    args.splice(args.indexOf(eq), 1);
  }
}

const repo = args[0];
if (!repo || repo.includes('help') || repo === '-h') {
  console.error('Usage: node tools/editor-link.mjs <owner/repo> [ref] [--system v02|v03|all]');
  process.exit(1);
}
const ref = args[1] || 'main';

let targetSystems;
if (!systemArg || systemArg === 'all') {
  targetSystems = Object.keys(SYSTEMS);
} else if (SYSTEMS[systemArg]) {
  targetSystems = [systemArg];
} else {
  console.error(`Unknown system "${systemArg}". Available: ${Object.keys(SYSTEMS).join(', ')}, all`);
  process.exit(1);
}

// --- 系統ごとの concept ファイルを列挙する -------------------------------------
function conceptFiles(systemName) {
  const dir = SYSTEMS[systemName]?.concepts;
  if (!dir) return [];
  const absDir = join(ROOT, dir);
  if (!existsSync(absDir)) return [];
  return readdirSync(absDir)
    .filter((name) => name.endsWith('.qmd'))
    .sort()
    .map((name) => `${dir}/${name}`);
}

function editorUrl(file) {
  return `${EDITOR_BASE}?repo=${encodeURIComponent(repo)}&file=${encodeURIComponent(file)}&ref=${encodeURIComponent(ref)}`;
}

function typeLabelFor(file) {
  const slug = file.split('/').pop().replace(/\.qmd$/, '');
  // 簡易な整形: api-overview -> Api Overview（表示用）
  return slug
    .split('-')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(' ');
}

console.log('# Quarto Editor PE 深層リンク');
console.log(`# Repository: ${repo}`);
console.log(`# Ref: ${ref}`);
console.log(`# Editor: ${EDITOR_BASE}`);
console.log(`# Current system: ${currentSystemName}`);
console.log('');

const rows = [];
for (const systemName of targetSystems) {
  const files = conceptFiles(systemName);
  const version = SYSTEMS[systemName]?.version || '?';
  console.log(`## ${systemName} (OKF v${version})`);
  console.log('');
  for (const file of files) {
    const label = typeLabelFor(file);
    console.log(`## ${label}`);
    console.log(`  File : ${file}`);
    console.log(`  Link : ${editorUrl(file)}`);
    console.log('');
    rows.push(`| ${label} | \`${file}\` | [Edit](${editorUrl(file)}) |`);
  }
}

console.log('## まとめ（テーブル）');
console.log('| 型 | ファイル | 編集リンク |');
console.log('|---|---|---|');
for (const row of rows) console.log(row);
