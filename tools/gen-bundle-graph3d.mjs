#!/usr/bin/env node
// gen-bundle-graph3d.mjs
// v02/v03 の概念ソースから 3D バンドルグラフ(自己完結 HTML)を生成します。
// ノードは概念、エッジは本文リンク・superseded_by・版間の同概念対応を表します。
// 使い方: node tools/gen-bundle-graph3d.mjs

import { readdir, readFile, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { resolve, join, basename, dirname } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const CFG = JSON.parse(readFileSync(join(ROOT, "tools", "okf-version.json"), "utf8"));

function parseFrontmatter(src) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(src);
  if (!m) return { yaml: {}, body: src };
  const yaml = {};
  let currentKey = null;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([a-zA-Z0-9_-]+):\s*(.*)$/.exec(line);
    if (kv) {
      currentKey = kv[1];
      yaml[currentKey] = kv[2].replace(/^["']|["']$/g, "").trim();
    } else if (currentKey && /^\s+-/.test(line) && !yaml[currentKey]) {
      yaml[currentKey] = line.trim().replace(/^-+\s*/, "");
    }
  }
  return { yaml, body: m[2] };
}

async function collectSystem(name, sys) {
  const dir = join(ROOT, sys.concepts);
  const files = (await readdir(dir)).filter((f) => f.endsWith(".qmd")).sort();
  const nodes = [];
  const edges = [];
  const byBase = new Map();
  for (const f of files) {
    const base = basename(f, ".qmd");
    const src = await readFile(join(dir, f), "utf8");
    const { yaml, body } = parseFrontmatter(src);
    const id = name + "/" + base;
    byBase.set(base, id);
    const links = [...body.matchAll(/\]\(([^)\s]+\.qmd)(?:#[^)]*)?\)/g)].map((m) => basename(m[1], ".qmd"));
    const trust =
      yaml.status === "deprecated"
        ? "deprecated"
        : yaml.verified
          ? name === "v03"
            ? "verified あり(現在検証をバリデータが判定)"
            : "verified あり"
          : "verified なし";
    nodes.push({
      id,
      base,
      version: name,
      title: yaml.title || base,
      type: yaml.type || "",
      status: yaml.status || "stable",
      description: yaml.description || "",
      trust,
      url: "../../" + sys.concepts + "/" + base + ".html",
      links,
      supersededBy: yaml.superseded_by || "",
    });
  }
  for (const n of nodes) {
    for (const t of n.links) {
      const to = byBase.get(t);
      if (to && to !== n.id) edges.push({ from: n.id, to, kind: "link" });
    }
    if (n.supersededBy) {
      const toBase = basename(n.supersededBy, ".md");
      const to = byBase.get(toBase);
      if (to) edges.push({ from: n.id, to, kind: "superseded" });
    }
    delete n.links;
    delete n.supersededBy;
  }
  return { nodes, edges, byBase };
}

const v02 = await collectSystem("v02", CFG.systems.v02);
const v03 = await collectSystem("v03", CFG.systems.v03);
const nodes = [...v02.nodes, ...v03.nodes];
const edges = [...v02.edges, ...v03.edges];
for (const n of v02.nodes) {
  const peer = v03.byBase.get(n.base);
  if (peer) edges.push({ from: n.id, to: peer, kind: "equivalent" });
}

const TEMPLATE = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>3Dバンドルグラフ: OKF v0.2 / v0.3</title>
<style>
  html,body{margin:0;height:100%;background:#0f172a;color:#e2e8f0;font-family:"Hiragino Sans","Noto Sans JP",sans-serif;}
  #app{position:relative;height:100%;}
  canvas{display:block;width:100%;height:100%;cursor:grab;}
  canvas:active{cursor:grabbing;}
  header{position:absolute;top:12px;left:16px;pointer-events:none;max-width:520px;}
  header h1{font-size:20px;margin:0 0 4px;}
  header p{margin:0;font-size:13px;color:#94a3b8;line-height:1.6;}
  .controls{position:absolute;top:12px;right:16px;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;max-width:46%;}
  .controls button{background:#1e293b;color:#e2e8f0;border:1px solid #475569;border-radius:999px;padding:6px 12px;font-size:13px;cursor:pointer;}
  .controls button.active{background:#0ea5e9;border-color:#0ea5e9;color:#082f49;font-weight:700;}
  .legend{position:absolute;left:16px;bottom:12px;font-size:12px;color:#94a3b8;line-height:1.9;pointer-events:none;}
  .dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:middle;}
  #panel{position:absolute;right:16px;bottom:12px;width:min(320px,86vw);background:rgba(15,23,42,.92);border:1px solid #475569;border-radius:12px;padding:12px 16px;display:none;}
  #panel h2{font-size:16px;margin:2px 0 6px;}
  #panel p{font-size:13px;line-height:1.7;margin:4px 0;color:#cbd5e1;}
  #panel a{color:#38bdf8;}
  .chip{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;color:#082f49;background:#60a5fa;}
  .chip.v03{background:#2dd4bf;}
  .hint{position:absolute;left:50%;transform:translateX(-50%);bottom:12px;font-size:12px;color:#64748b;pointer-events:none;}
</style>
</head>
<body>
<div id="app">
  <canvas id="cv"></canvas>
  <header>
    <h1>3Dバンドルグラフ: OKF v0.2 / v0.3</h1>
    <p>ノードは概念、実線は本文リンク、赤線は superseded_by、破線は版間の同概念対応を表します。ノードをクリックすると概要を表示します。</p>
  </header>
  <div class="controls">
    <button data-f="all" class="active">すべて</button>
    <button data-f="v02">v0.2 のみ</button>
    <button data-f="v03">v0.3 のみ</button>
    <button id="rotateBtn">回転: ON</button>
  </div>
  <div class="legend">
    <div><span class="dot" style="background:#60a5fa"></span>v0.2 概念</div>
    <div><span class="dot" style="background:#2dd4bf"></span>v0.3 概念</div>
    <div><span class="dot" style="background:transparent;border:2px solid #f87171"></span>deprecated</div>
  </div>
  <div class="hint">ドラッグで回転 / ホイールで拡大縮小 / クリックで詳細</div>
  <div id="panel">
    <div><span id="pChip" class="chip">v0.2</span> <span id="pType" style="font-size:12px;color:#94a3b8"></span></div>
    <h2 id="pTitle"></h2>
    <p id="pDesc"></p>
    <p id="pMeta"></p>
    <p id="pRel"></p>
    <p><a id="pLink" href="#" target="_blank" rel="noopener">概念ページを開く</a></p>
  </div>
</div>
<noscript><p style="padding:16px">3D表示には JavaScript が必要です。概念一覧は <a href="../../v02/concepts/api-overview.html">v0.2 概念</a> と <a href="../../v03/concepts/api-overview.html">v0.3 概念</a> から開けます。</p></noscript>
<script>
"use strict";
const DATA = /*__DATA__*/;
const cv = document.getElementById("cv");
const ctx = cv.getContext("2d");
let W = 0, H = 0;
function resize() {
  const r = cv.parentElement.getBoundingClientRect();
  W = r.width; H = r.height;
  cv.width = W; cv.height = H;
}
window.addEventListener("resize", resize);
resize();

function seedPos(i, count, version) {
  const cx = version === "v02" ? -230 : 230;
  const a = i * 2.39996;
  const y = count > 1 ? 1 - (i / (count - 1)) * 2 : 0;
  const rad = Math.sqrt(Math.max(0, 1 - y * y)) * 150;
  return [cx + Math.cos(a) * rad, y * 130, Math.sin(a) * rad];
}
let positions = {};
{
  const counters = {};
  const totals = {};
  for (const n of DATA.nodes) totals[n.version] = (totals[n.version] || 0) + 1;
  for (const n of DATA.nodes) {
    const i = counters[n.version] || 0;
    counters[n.version] = i + 1;
    positions[n.id] = seedPos(i, totals[n.version], n.version);
  }
}

let rx = 0.35, ry = 0.6;
let autoRotate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let filter = "all";
let selected = null;
const rotateBtn = document.getElementById("rotateBtn");
function syncRotateBtn() { rotateBtn.textContent = autoRotate ? "回転: ON" : "回転: OFF"; }
syncRotateBtn();
rotateBtn.addEventListener("click", () => { autoRotate = !autoRotate; syncRotateBtn(); });
document.querySelectorAll(".controls button[data-f]").forEach((b) => {
  b.addEventListener("click", () => {
    filter = b.dataset.f;
    document.querySelectorAll(".controls button[data-f]").forEach((x) => x.classList.toggle("active", x === b));
    if (selected && filter !== "all" && selected.version !== filter) select(null);
  });
});

function visible(n) { return filter === "all" || n.version === filter; }
function rotate(p) {
  const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
  const x1 = p[0] * cy + p[2] * sy;
  const z1 = -p[0] * sy + p[2] * cy;
  const y2 = p[1] * cx - z1 * sx;
  const z2 = p[1] * sx + z1 * cx;
  return [x1, y2, z2];
}
let zoom = 1.05;
function project(p) {
  const r = rotate(p);
  const f = (620 / (620 + r[2])) * zoom;
  return { x: W / 2 + r[0] * f, y: H / 2 + r[1] * f, z: r[2], s: f };
}
const COLORS = { v02: "#60a5fa", v03: "#2dd4bf" };
let projected = {};
function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, W, H);
  projected = {};
  for (const n of DATA.nodes) {
    if (!visible(n)) continue;
    projected[n.id] = project(positions[n.id]);
  }
  for (const e of DATA.edges) {
    const a = projected[e.from], b = projected[e.to];
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    if (e.kind === "superseded") { ctx.strokeStyle = "rgba(248,113,113,.85)"; ctx.lineWidth = 2; ctx.setLineDash([]); }
    else if (e.kind === "equivalent") { ctx.strokeStyle = "rgba(148,163,184,.45)"; ctx.lineWidth = 1; ctx.setLineDash([5, 5]); }
    else { ctx.strokeStyle = "rgba(226,232,240,.5)"; ctx.lineWidth = 1.4; ctx.setLineDash([]); }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const order = DATA.nodes.filter(visible).sort((x, y) => projected[y.id].z - projected[x.id].z);
  for (const n of order) {
    const p = projected[n.id];
    const r = Math.max(6, 11 * p.s) * (selected === n ? 1.25 : 1);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = COLORS[n.version];
    ctx.globalAlpha = 0.92;
    ctx.fill();
    ctx.globalAlpha = 1;
    if (n.status === "deprecated") {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
      ctx.strokeStyle = "#f87171";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (selected === n) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 7, 0, Math.PI * 2);
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(226,232,240,.92)";
    ctx.font = "600 " + Math.max(10, 12 * p.s) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(n.title, p.x, p.y + r + 14);
  }
}
function frame() {
  if (autoRotate && !dragging) ry += 0.0035;
  draw();
  requestAnimationFrame(frame);
}

let dragging = false, lastX = 0, lastY = 0, moved = 0;
cv.addEventListener("pointerdown", (e) => { dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY; cv.setPointerCapture(e.pointerId); });
cv.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  moved += Math.abs(dx) + Math.abs(dy);
  ry += dx * 0.008;
  rx += dy * 0.008;
  rx = Math.max(-1.2, Math.min(1.2, rx));
  lastX = e.clientX; lastY = e.clientY;
});
cv.addEventListener("pointerup", (e) => {
  dragging = false;
  if (moved < 6) {
    const rect = cv.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    let best = null, bestD = 1e9;
    for (const n of DATA.nodes) {
      if (!visible(n)) continue;
      const p = projected[n.id];
      if (!p) continue;
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) { bestD = d; best = n; }
    }
    select(bestD < 900 ? best : null);
  }
});
cv.addEventListener("wheel", (e) => {
  e.preventDefault();
  zoom = Math.max(0.55, Math.min(2.2, zoom * (e.deltaY < 0 ? 1.08 : 0.93)));
}, { passive: false });

const panel = document.getElementById("panel");
function select(n) {
  selected = n;
  if (!n) { panel.style.display = "none"; return; }
  panel.style.display = "block";
  const chip = document.getElementById("pChip");
  chip.textContent = n.version === "v02" ? "OKF v0.2" : "OKF v0.3";
  chip.className = "chip" + (n.version === "v03" ? " v03" : "");
  document.getElementById("pType").textContent = n.type;
  document.getElementById("pTitle").textContent = n.title;
  document.getElementById("pDesc").textContent = n.description || "";
  document.getElementById("pMeta").textContent = "status: " + n.status + " / " + n.trust;
  const rel = DATA.edges.filter((e) => e.from === n.id || e.to === n.id)
    .map((e) => (e.from === n.id ? "→ " : "← ") + e.to + " (" + e.kind + ")");
  document.getElementById("pRel").textContent = rel.length ? "関係: " + rel.join(", ") : "関係: なし";
  document.getElementById("pLink").href = n.url;
}
requestAnimationFrame(frame);
</script>
</body>
</html>
`;

const html = TEMPLATE.replace("/*__DATA__*/", JSON.stringify({ nodes, edges }));
const out = join(ROOT, "assets", "archify", "bundle-graph-3d.html");
await writeFile(out, html);
console.log("gen-bundle-graph3d: wrote assets/archify/bundle-graph-3d.html (" + nodes.length + " nodes, " + edges.length + " edges)");
