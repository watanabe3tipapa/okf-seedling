#!/usr/bin/env node
// stamp-okf.mjs
// post-render: <system>/concepts/*.qmd (source of truth) -> <system>/okf/ bundle (.md).
// Keeps the YAML frontmatter verbatim, preserving provenance/trust metadata for agents.
// Usage: node tools/stamp-okf.mjs [--system v02|v03]   (default: v02)

import { readdir, readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { resolve, join, basename, dirname } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const CFG = JSON.parse(readFileSync(join(ROOT, "tools", "okf-version.json"), "utf8"));
const SYSTEM_NAME = (() => {
  const a = process.argv.slice(2);
  const eq = a.find((x) => x.startsWith("--system="));
  if (eq) return eq.split("=")[1];
  const i = a.indexOf("--system");
  return i >= 0 && a[i + 1] ? a[i + 1] : "v02";
})();
const SYSTEM = CFG.systems?.[SYSTEM_NAME] ?? {
  version: CFG.current,
  concepts: "concepts",
  bundle: "okf",
};
const SRC_DIR = join(ROOT, SYSTEM.concepts);
const OUT_DIR = join(ROOT, SYSTEM.bundle);
const BUNDLE_ROOT = OUT_DIR;
const OKF_VERSION = String(SYSTEM.version);

function parseFrontmatter(src) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(src);
  if (!m) return { yaml: {}, body: src };
  const yaml = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([a-zA-Z0-9_]+):\s*(.*)$/.exec(line);
    if (kv) yaml[kv[1]] = kv[2].replace(/^["']|["']$/g, "");
  }
  return { yaml, body: m[2] };
}

async function walkQmd(dir, acc = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) await walkQmd(full, acc);
    else if (e.name.endsWith(".qmd")) acc.push(full);
  }
  return acc;
}

function mdPath(qmdPath) {
  const rel = qmdPath.replace(SRC_DIR + "/", "").replace(/\.qmd$/, ".md");
  return join(BUNDLE_ROOT, "concepts", rel);
}

// Rewrite relative ``.qmd`` links to ``.md`` so the standalone bundle's
// internal references resolve (see PLAN2.md 2-E). External/absolute/anchored
// links and footnotes are left untouched.
function rewriteLinks(src) {
  return src.replace(/(\]\()([^()\s)]+?\.qmd)(?:[#?][^)]*)?(\))/g, (m, pre, target, post) => {
    return pre + target.replace(/\.qmd$/, ".md") + post;
  });
}

async function writeIndex(concepts) {
  const byDir = new Map();
  for (const { yaml, path } of concepts) {
    const rel = path.replace(BUNDLE_ROOT + "/", "");
    const dir = dirname(rel);
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir).push({
      title: yaml.title ?? basename(rel, ".md"),
      desc: yaml.description ?? "",
      file: basename(rel),
    });
  }

  const lines = ["---", `okf_version: "${OKF_VERSION}"`];
  // v0.3 の自己記述バンドル (§8.1): ルート index.md の frontmatter に
  // title / description / license を併記する。v0.2 系統は従来形式を維持。
  const [maj, min] = OKF_VERSION.split(".").map(Number);
  if (maj > 0 || min >= 3) {
    if (SYSTEM.title) lines.push(`title: ${SYSTEM.title}`);
    if (SYSTEM.description) lines.push(`description: ${SYSTEM.description}`);
    if (SYSTEM.license) lines.push(`license: ${SYSTEM.license}`);
  }
  lines.push("---", "", "# Open Knowledge Format bundle", "");
  for (const [dir, items] of byDir) {
    lines.push(`## ${dir === "." ? "Root" : dir}`);
    lines.push("");
    for (const it of items) {
      const href = dir === "." ? it.file : `${dir}/${it.file}`;
      lines.push(`* [${it.title}](${href}) - ${it.desc}`);
    }
    lines.push("");
  }
  await writeFile(join(BUNDLE_ROOT, "index.md"), lines.join("\n"));
}

async function writeLog(conceptCount) {
  const logPath = join(BUNDLE_ROOT, "log.md");
  const today = new Date().toISOString().slice(0, 10);
  let existing = "";
  try {
    existing = await readFile(logPath, "utf8");
  } catch {
    // will create below
  }
  if (existing.trim() === "") {
    await writeFile(
      logPath,
      [
        "# Directory Update Log",
        "",
        `## ${today}`,
        `* **Update**: Initialized bundle with ${conceptCount} concept(s).`,
        "",
      ].join("\n"),
    );
    return;
  }
  // Append a dated entry once per day (kept append-only, avoids per-render spam).
  if (existing.includes(`## ${today}`)) {
    return;
  }
  const update = [
    `## ${today}`,
    `* **Update**: Rebuilt bundle with ${conceptCount} concept(s).`,
    "",
  ].join("\n");
  await writeFile(logPath, existing.replace(/\s+$/, "") + "\n\n" + update);
}

async function main() {
  const sources = await walkQmd(SRC_DIR);
  if (sources.length === 0) {
    console.log(`stamp-okf: no ${SYSTEM.concepts}/*.qmd found; doing nothing.`);
    return;
  }
  await mkdir(BUNDLE_ROOT, { recursive: true });
  const conceptsDir = join(BUNDLE_ROOT, "concepts");
  await rm(conceptsDir, { recursive: true, force: true });
  await mkdir(conceptsDir, { recursive: true });
  const concepts = [];
  for (const src of sources) {
    const content = await readFile(src, "utf8");
    const { yaml, body } = parseFrontmatter(content);
    const out = mdPath(src);
    await mkdir(dirname(out), { recursive: true });
    const outContent = body.trim()
      ? `${rewriteLinks(content).replace(/\s+$/m, "")}\n`
      : content;
    await writeFile(out, outContent);
    concepts.push({ yaml, path: out });
    console.log(`stamp-okf: wrote ${out.replace(ROOT + "/", "")}`);
  }
  await writeIndex(concepts);
  await writeLog(concepts.length);
  console.log(`stamp-okf: bundle ready at ${SYSTEM.bundle}/ (${concepts.length} concepts)`);
}

main().catch((err) => {
  console.error("stamp-okf:", err.message);
  process.exit(1);
});