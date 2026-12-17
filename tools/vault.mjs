#!/usr/bin/env node
// vault.mjs — 知識バンドルを「育てる素材置き場(Vault)」の最小実装。
//
// 趣旨: 資料(PDF・スライド・テキストなど)を、そのまま捨てずに
//   raw/(原本+SHA-256) → wiki相当の概念ノート(v03/concepts/*.qmd)
//   → vault/index.md(目次) → vault query(BM25検索)
// という4層で蓄積し、後からAI/人間が検索・参照できるようにする。
// 本リポジトリ独自のツールであり、他製品の互換を標榜するものではない。
// Knowledge Compiler(KC)・Obsidian・Notion は連携先として想定する:
// 接続面は汎用 Markdown + YAML frontmatter に絞り、出力ノートを
// それらのツールから読み書きできる形に寄せる(専用設定・依存機能には依存しない)。
// 「vault」は資料の置き場を指す呼び名に過ぎない。
//
// Usage:
//   node tools/vault.mjs extract <source-file> [--title=..] [--type=Playbook] [--slug=..]
//   node tools/vault.mjs query <word...> [--limit=10]
//   node tools/vault.mjs list

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VAULT_DIR = join(ROOT, 'vault');
const CONCEPTS_DIR = join(ROOT, 'v03', 'concepts');
const RAW_DIR = join(VAULT_DIR, 'raw');
const MANIFEST_PATH = join(RAW_DIR, 'manifest.json');
const INDEX_PATH = join(VAULT_DIR, 'index.md');
const ACTOR = 'process:okf-seedling-vault';
const TEXT_EXTS = new Set(['.md', '.txt', '.csv', '.json', '.qmd', '.yaml', '.yml']);
const MAX_BODY_CHARS = 20000;

function argValue(name) {
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.split('=').slice(1).join('=');
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

function positional() {
  const out = [];
  for (let i = 3; i < process.argv.length; i += 1) {
    const a = process.argv[i];
    if (a.startsWith('--')) { if (!a.includes('=')) i += 1; continue; }
    out.push(a);
  }
  return out;
}

function sha256Hex(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function slugify(text, fallback) {
  const slug = String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug || fallback;
}

function uniqueSlug(baseSlug) {
  let slug = baseSlug;
  let n = 2;
  while (existsSync(join(CONCEPTS_DIR, `${slug}.qmd`))) {
    slug = `${baseSlug}-${n}`;
    n += 1;
  }
  return slug;
}

function loadManifest() {
  if (!existsSync(MANIFEST_PATH)) return { entries: [] };
  try { return JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')); }
  catch { return { entries: [] }; }
}

function saveManifest(manifest) {
  mkdirSync(RAW_DIR, { recursive: true });
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
}

function writeVaultIndex(manifest) {
  mkdirSync(VAULT_DIR, { recursive: true });
  const lines = [
    '# Vault Index',
    '',
    `_${manifest.entries.length} source(s) ingested. Concepts live in \`v03/concepts/\`; run \`quarto render\` to rebuild the bundle._`,
    '',
  ];
  for (const e of manifest.entries) {
    lines.push(`- [${e.title}](${e.notePath}) — \`${e.rawFile}\` (sha256:${e.sha256.slice(0, 12)})`);
  }
  writeFileSync(INDEX_PATH, `${lines.join('\n')}\n`);
}

function yamlQuote(value) {
  return `"${String(value).replace(/["\\]/g, '\\$&')}"`;
}

function relPosix(fromDir, toPath) {
  return relative(fromDir, toPath).split(sep).join('/');
}

function extractText(sourcePath, buf) {
  const ext = extname(sourcePath).toLowerCase();
  if (TEXT_EXTS.has(ext)) return buf.toString('utf8');
  return null;
}

function firstLine(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const first = lines.find((l) => !l.startsWith('#')) || lines[0] || '';
  return first.replace(/^#+\s*/, '').slice(0, 120);
}

function cmdExtract() {
  const [sourceArg] = positional();
  if (!sourceArg) { console.error('Usage: node tools/vault.mjs extract <source-file> [--title=..] [--type=Playbook] [--slug=..]'); process.exit(1); }
  const sourcePath = resolve(sourceArg);
  if (!existsSync(sourcePath)) { console.error(`vault: source not found: ${sourcePath}`); process.exit(1); }

  const types = JSON.parse(readFileSync(join(ROOT, 'tools', 'okf-types.json'), 'utf8'));
  const type = argValue('type') || 'Playbook';
  if (!types[type]) { console.error(`vault: unknown type "${type}". Registered: ${Object.keys(types).filter((k) => k !== 'shared' && k !== 'optional').join(', ')}`); process.exit(1); }
  const headings = types[type].headings || [];

  const buf = readFileSync(sourcePath);
  const sha = sha256Hex(buf);
  const manifest = loadManifest();
  const cached = manifest.entries.find((e) => e.sha256 === sha);
  if (cached) {
    console.log(`vault: cached (sha256:${sha.slice(0, 12)}) — ${cached.notePath}`);
    return;
  }

  mkdirSync(RAW_DIR, { recursive: true });
  mkdirSync(CONCEPTS_DIR, { recursive: true });
  const rawName = `${sha.slice(0, 12)}-${basename(sourcePath)}`;
  const rawPath = join(RAW_DIR, rawName);
  copyFileSync(sourcePath, rawPath);

  const text = extractText(sourcePath, buf);
  let title = argValue('title');
  if (!title && text) {
    const heading = text.split(/\r?\n/).find((l) => l.startsWith('# '));
    if (heading) title = heading.replace(/^#+\s*/, '').trim();
  }
  if (!title) title = basename(sourcePath, extname(sourcePath));
  const slug = uniqueSlug(argValue('slug') || slugify(title.startsWith('#') ? title.slice(1) : title, `source-${sha.slice(0, 8)}`));
  const notePath = join(CONCEPTS_DIR, `${slug}.qmd`);
  const now = new Date();
  const stale = new Date(now.getTime());
  stale.setDate(stale.getDate() + 180);
  const iso = now.toISOString();
  const description = text ? (firstLine(text) || `${basename(sourcePath)} から取り込んだ資料ノート。`) : `${basename(sourcePath)} から取り込んだ資料ノート（原本は vault/raw に保存）。`;
  const rawRel = relPosix(dirname(notePath), rawPath);
  const bodyText = text
    ? `\`\`\`text\n${text.slice(0, MAX_BODY_CHARS)}${text.length > MAX_BODY_CHARS ? '\n…(truncated)' : ''}\n\`\`\``
    : `バイナリ資料のため、本文の抽出は行っていません。原本は \`${rawRel}\` に SHA-256 ハッシュ付きで保存しています。本文を起こしてここに貼ると知識として育ちます。`;

  const headingBlocks = headings.length
    ? headings.map((h, i) => `# ${h}\n\n${i === 0 ? `資料「${title}」を取り込み、知識ノートとして育てるための入口です。出典は frontmatter の sources と拡張キーに記録します。` : bodyText}`).join('\n\n')
    : `# Summary\n\n${bodyText}`;

  const fm = [
    '---',
    `type: ${type}`,
    `title: ${yamlQuote(title)}`,
    `description: ${yamlQuote(description)}`,
    'status: draft',
    `generated: { by: ${ACTOR}, at: ${iso} }`,
    'verified:',
    `  - { by: ${ACTOR}, at: ${iso} }`,
    `stale_after: "${stale.toISOString()}"`,
    'tags: [vault, imported]',
    'sources:',
    `  - id: ${slug}`,
    `    resource: ${rawRel}`,
    `    title: ${yamlQuote(basename(sourcePath))}`,
    `x-okf-seedling-source-sha256: "${sha}"`,
    `x-okf-seedling-source-name: ${yamlQuote(basename(sourcePath))}`,
    '---',
    '',
    headingBlocks,
    '',
  ];
  writeFileSync(notePath, fm.join('\n'));

  const entry = {
    title,
    sha256: sha,
    rawFile: `vault/raw/${rawName}`,
    sourceName: basename(sourcePath),
    notePath: relPosix(VAULT_DIR, notePath),
    extractedAt: iso,
    textExtracted: text !== null,
  };
  manifest.entries.push(entry);
  saveManifest(manifest);
  writeVaultIndex(manifest);
  console.log(`vault: ingested ${basename(sourcePath)}`);
  console.log(`  raw : ${entry.rawFile} (sha256:${sha.slice(0, 12)})`);
  console.log(`  note: v03/concepts/${slug}.qmd`);
  console.log('  next: node tools/validate-okf.mjs v03/okf  (after: quarto render)');
}

function tokenize(text) {
  const tokens = [];
  const lower = String(text || '').toLowerCase();
  for (const m of lower.matchAll(/[a-z0-9][a-z0-9_-]*/g)) tokens.push(m[0]);
  const cjk = lower.replace(/[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu, ' ');
  for (const run of cjk.split(/\s+/)) {
    if (run.length < 2) { if (run) tokens.push(run); continue; }
    for (let i = 0; i < run.length - 1; i += 1) tokens.push(run.slice(i, i + 2));
  }
  return tokens;
}

function cmdQuery() {
  const words = positional();
  if (!words.length) { console.error('Usage: node tools/vault.mjs query <word...>'); process.exit(1); }
  const limit = Number(argValue('limit') || 10);
  const queryTerms = tokenize(words.join(' '));
  if (!existsSync(CONCEPTS_DIR)) { console.log('vault: no concepts directory yet.'); return; }

  const docs = readdirSync(CONCEPTS_DIR)
    .filter((n) => n.endsWith('.qmd'))
    .map((name) => {
      const content = readFileSync(join(CONCEPTS_DIR, name), 'utf8');
      const body = content.replace(/^---[\s\S]*?\n---/, '');
      const tokens = tokenize(`${name} ${body}`);
      const tf = new Map();
      for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
      return { name, tokens, tf };
    });
  if (!docs.length) { console.log('vault: no notes to search.'); return; }

  const avgLen = docs.reduce((s, d) => s + d.tokens.length, 0) / docs.length || 1;
  const df = new Map();
  for (const term of queryTerms) {
    let count = 0;
    for (const d of docs) if (d.tf.has(term)) count += 1;
    df.set(term, count);
  }
  const k1 = 1.5;
  const b = 0.75;
  const scored = docs.map((d) => {
    let score = 0;
    for (const term of queryTerms) {
      const f = d.tf.get(term) || 0;
      if (!f) continue;
      const idf = Math.log(1 + (docs.length - df.get(term) + 0.5) / (df.get(term) + 0.5));
      score += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * (d.tokens.length / avgLen)));
    }
    return { name: d.name, score };
  }).filter((d) => d.score > 0).sort((a, b2) => b2.score - a.score).slice(0, limit);

  if (!scored.length) { console.log('vault: no matches.'); return; }
  for (const d of scored) console.log(`${d.score.toFixed(3)}\tv03/concepts/${d.name}`);
}

function cmdList() {
  const manifest = loadManifest();
  if (!manifest.entries.length) { console.log('vault: empty. Ingest with: node tools/vault.mjs extract <file>'); return; }
  for (const e of manifest.entries) console.log(`${e.sha256.slice(0, 12)}\t${e.sourceName}\t-> ${e.notePath}`);
}

const cmd = process.argv[2];
if (cmd === 'extract') cmdExtract();
else if (cmd === 'query') cmdQuery();
else if (cmd === 'list') cmdList();
else {
  console.log('Usage: node tools/vault.mjs <extract|query|list> ...');
  console.log('  extract <source-file> [--title=..] [--type=Playbook] [--slug=..]');
  console.log('  query <word...> [--limit=10]');
  console.log('  list');
  process.exit(cmd ? 1 : 0);
}
