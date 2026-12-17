# DEV-MEMO.md

okf-seedling 開発メモ。OKF(Open Knowledge Format) v0.2 準拠のテンプレート作成ツールを Quarto で構築する。

## ゴール

- OKF v0.2 準拠の知識バンドル(.qmd オーサリング → .md ミラー)を作成できる **Quarto テンプレートツール**
- チュートリアル用 **LP を GitHub Pages と Cloudflare Pages に並行公開**
- **Playwright スタック**(レンダリングHTMLの読み取りによる知識蓄積)を後続実装予定。その前提(安定した見出し規約・frontmatterのHTML出力)を織り込んで実装する
- コマンドは `quarto` 一択で統一(`quarto use template <org>/okf-seedling`)

## 決定事項

1. **モノレポ構成**
2. **concept型は初回から全種**(API/Playbook/Metric/Attested Computation)+ typeレジストリ方式で拡張可能
3. **GitHub Pages と Cloudflare Pages に並行デプロイ**
4. **frontmatter を学習に含める(最重要)** → メタデータを HTML にも出力 + `.md` ミラー生成
5. テンプレートは `quarto use template`

## 技術制約(検証済み)

1. `quarto use template` は **repo 全体をコピー**する
   - → リポジトリルート自体をテンプレート化し、`.quartoignore` で `node_modules/`・`_site/`・`okf/`・`pipeline/`・`.github/` をスキャフォールドから除外
   - `tools/` はスキャフォールドに含める(`_quarto.yml` の post-render が参照するため、ツールキットとして同梱)
2. Quarto の md/gfm 出力は **カスタム frontmatter を完全には保持しない**(既知の制約)
   - → OKF 本体 `.md` は `tools/stamp-okf.mjs`(post-render)でソース `.qmd` から整形生成し、`okf/` に配置
3. frontmatter を学習に入れるには HTML 上に出す必要がある
   - → `_extensions/okf/` の小さなフィルタで各ページに metadata ブロックを描画。Playwright は DOM から取得(PLAY.md の「frontmatterをHTMLに残すか」問題への回答)

## リポジトリ構造

```
okf-seedling/                        ← quarto use template 対象 (ルート=Quarto website)
├── _quarto.yml                      # サイト設定・theme・OKF v0.2 デフォルト
├── index.qmd                        # LP(ランディング。about テンプレート)
├── tutorial/
│   ├── 01-create-bundle.qmd         # quarto use template → 新バンドル作成
│   ├── 02-concept-type.qmd          # concept型の書き方(全種)
│   └── 03-deploy.qmd                # 2系統デプロイ手順
├── concepts/                        # オーサリング対象(.qmd 雛形)
│   ├── api-overview.qmd / api-endpoint.qmd / api-schema.qmd
│   ├── playbook.qmd / metric.qmd / attested-computation.qmd
├── okf/                             # 生成物: OKF v0.2準拠バンドル(.md ミラー)
│   ├── index.md / log.md
│   └── concepts/*.md
├── _extensions/okf/                 # Quartoカスタムformat拡張(frontmatter→HTML表示フィルタ)
├── tools/
│   ├── okf-types.json               # typeレジストリ(キー追加で概念型を拡張)
│   ├── stamp-okf.mjs                # post-render: .qmd→okf/*.md 整形
│   └── validate-okf.mjs             # v0.2準拠チェック(type必須等)
├── pipeline/                        # (M5) Playwright学習パイプライン(予定)
├── .github/workflows/
│   ├── deploy-gh-pages.yml
│   └── deploy-cloudflare-pages.yml
├── .quartoignore                    # pipeline/ .github/ tools/ をスキャフォールド除外
└── AGENTS.md
```

## 拡張性の仕組み(typeレジストリ)

`tools/okf-types.json` に型定義を集約し、テンプレート生成・frontmatter検証・サイト描画・Playwrightのセクション規約がすべてこれを参照。

```json
{
  "APIEndpoint": {
    "frontmatter": ["method", "path", "tags"],
    "headings": ["Summary", "Responses", "Examples"],
    "icon": "endpoint"
  },
  "AttestedComputation": {
    "frontmatter": ["runtime", "parameters", "executor", "attester"],
    "headings": ["Computation"]
  }
}
```

新type追加 = JSONに1エントリ追加のみ。OKF v0.2 の `type`(必須)・`sources`・`generated`・`verified`・`status`・`stale_after` は全型共通で必ず付与。

## 2系統出力

| 系統 | 出力 | 用途 | 生成方法 |
|------|------|------|----------|
| 人間用 | `_site/`(HTML)+ metadataブロック | LP・チュートリアル・閲覧 | `quarto render` |
| 機械用 | `okf/` (.md + frontmatter) | OKF準拠バンドル・学習 | `tools/stamp-okf.mjs`(post-render) |

学習(#4): Playwright は**人間用HTML**から「metadataブロック + 見出しベースセクション」を安定セレクタで抽出。`.md`ミラーを保険に使える。

## マイルストーン

| # | 内容 | 完了条件 |
|---|------|----------|
| M1 | リポジトリ初期化・`.quartoignore`・typeレジストリ・`_quarto.yml` | `quarto render` が空サイトを出力 |
| M2 | 6種concept雛形 + `stamp-okf.mjs` + `validate-okf.mjs` | `okf/`に準拠バンドルを生成し、validatorがPASS |
| M3 | `_extensions/okf/`(metadata描画) + LP + チュートリアル | 各ページにmetadataブロックが出る |
| M4 | GH Pages / Cloudflare Pages 2系統デプロイ | 両URLにサイト公開 |
| M5 | Playwright学習パイプライン(concept単位差分更新) | 知識蓄積のdry-run成功 |

## 実装メモ

- `_quarto.yml` の `format: okf-html` は拡張 `_extensions/okf/`(Custom Format)が提供する形式。Quarto 1.3 は `website: footer` 非対応のためフッターは未使用
- `project.render: ["*.qmd"]` のみを対象にし、DEV-MEMO.md / okf/ の .md をサイト入力から除外
- frontmatter の HTML 描画(`.concept-meta`)は okf-meta.lua が担当。Quarto 経由の metadata 値は「平テーブル(インライン要素)」「MetaList」「MetaMap」等が混在するため、型を判別して整形する

## デプロイ状況

- GitHub Pages: https://watanabe3tipapa.github.io/okf-seedling/ 公開済み
- Cloudflare Pages: https://okf-seedling.pages.dev/ **公開済み**(2026-08-11、GH Actions 経由で `pages project create` + deploy / 31 files)。git 連携ビルドは停止済み
- GitHub Actions の `deploy-cloudflare-pages.yml` はシェルベース(`npx wrangler@4.120.1` を直接実行)に変更。シークレット `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` 未設定時は `::notice::` を出してジョブ成功のままスキップする
- ※ GitHub Actions の validation は `if:` 内での `secrets` 参照を弾く(ジョブ生成 0 件で "workflow file issue")ため使用しない
- **決定: Cloudflare は git 連携ビルドを停止し、GitHub Actions(`deploy-cloudflare-pages.yml`)に一本化**。シークレット設定後に初回デプロイ(プロジェクトは自動 `pages project create`)
- **追記(2026-08-24)**: 上記「停止済み」だったが、実際には git 連携ビルド(Worker Builds)の接続が Cloudflare 側に残っており、push のたびに「The build token selected for this build has been deleted or rolled and cannot be used for this build」で失敗していた。**本番への影響なし**(正式経路は GH Actions → wrangler のみ。pages.dev への最新反映も確認済み)。失敗ビルドが公開を上書きすることはないが、放置すると将来トークンを修復した際に**別のビルド設定による二重デプロイ**のリスクがあるため、ダッシュボード Workers & Pages → `okf-seedling` → Settings → Builds で **Git 接続を切断**すること

## M5: Playwright 学習パイプライン

- `pipeline/src/learn.mjs` + `extract.mjs`。`_site/concepts/*.html` を file:// で読み、concept 単位で `pipeline/knowledge/concepts/<id>.json` に蓄積
- 安定セレクタ: ルート `#quarto-document-content`、メタ情報 `.concept-meta` の dt/dd、セクションは h1/h3(Quarto は `<section class="levelN">` でラップするため文書順に h1/h3 を辿って切り出す)
- 差分更新: meta + sections の sha256(先頭16桁)を `hash` として保持し、同一なら `unchanged` でスキップ(updated / new / unchanged を index.json に集計)
- 実行: `quarto render && cd pipeline && npm run learn`
- 環境: Playwright 1.49.1 を固定(macOS 13 対応の最終版。1.62 は mac13 非対応)

## その他メモ

- M4 の Cloudflare Pages は GitHub Actions 経由(`wrangler-action` + APIトークン)で統一。Cloudflare側のプロジェクト作成はユーザー側のダッシュボード操作が必要。
- OKF v0.2 仕様は https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/okf/SPEC.md に準拠。

## M6: OKF バージョンアップ対応(validate ツール)

- 目的: OKF 仕様の将来バージョン(0.3 以降)に CI が初日から壊れず、段階的に対応できるようにする
- 構成(バージョンの単一 source of truth)
  - `tools/okf-version.json` … `{ "current": "0.2", "supported": ["0.2"] }`
  - `stamp-okf.mjs` → `index.md` の `okf_version:` をこの config から読む(ハードコード廃止)
  - `validate-okf.mjs` → バンドル宣言の `okf_version` を照合して 3 分岐
- 3 分岐の挙動

  | バンドル宣言 | 挙動 |
  |---|---|
  | `supported` 内 | 厳密チェック → PASS / FAIL |
  | current より新しい(未知) | 基本チェック + **警告のみで PASS**(CI 非破壊) |
  | 古い / 未指定 | 警告 + current として扱う |

- バージョン比較は semver 風に `major.minor` の数値比較(custom ヘルパー)
- CLI: `node tools/validate-okf.mjs --versions` で current / supported / 各バージョンのルール概要を表示
- 将来 OKF 0.3 対応手順 … ① `okf-version.json` に `"0.3"` 追加 + `current` 更新、② `validate-okf.mjs` の `RULES` マップに `"0.3"` ルール追加。宣言バンドルは自動で厳密チェックへ切替
- 落とし穴対策: `okf_version` は stamp 生成値と config を常に同期(生成現場で直書きしない)

## M7: LP ダークテーマ(hatch-marimo-sandbox 踏襲)

- 参照: https://watanabe3tipapa.github.io/hatch-marimo-sandbox/ の配色(ダーク + 青→紫グラデーション)
- 実装: `assets/styles.css` で CSS 変数 + Bootstrap 変数(`--bs-*`)を上書き。`theme: cosmo` は維持し、Quarto がスタイルシートを最後に読み込む仕様を利用
- パレット: bg `#0f1117` / panel `#1c202b` / border `#2a2f3d` / text `#e8eaf0` / dim `#9aa2b5` / accent `#4f8cff` / accent2 `#8b5cf6`
- navbar-brand はグラデーションテキスト、カードは panel 背景 + 角丸 12px、テーブルは border 色 + セル本文色を明色に
- 注意: テーブルは Bootstrap のセル実色が cosmo の濃色に勝つため `.table th/td` は `!important` で上書き

## M8: Apple Notes バンドル手法(検討メモ・特記事項)

- アイデア: 自分のデバイス/アカウントの Apple「メモ」(SQLite)を OKF バンドルに取り込む手法の紹介を追加
- 調査で確認した事実
  - `~/Library/Group Containers/group.com.apple.notes/` は **Full Disk Access 未付与だと読めない**(Operation not permitted)
  - **AppleScript / JXA 経由なら許可なしで全ノートにアクセス可能**(本機では 8,255 ノート・name/body/日付/フォルダ/id 取得可。body は HTML タグ混じり)
  - `node:sqlite`(Node 22+)が利用可能 → SQLite 直読みに外部依存不要
  - 本文は新世代では `ZICNOTEDATA.ZBODY`(NSKeyedArchiver バイナリ)等で、**素直なテキスト抽出は困難**

### 気になる点(重要度順) — 実装時の必須ガード

1. **プライバシー/秘密情報の流出**: 検証中に先頭ノートから Cloudflare API トークンが出現。メモをバンドル→コミットすると機密が git に載る。
   対策: 専用フォルダ運用 / `--skip-folders` / コミット対象になる旨の警告表示 / 機密を想定した UI ガード。
2. **型の相性**: OKF の 6 型(API/Playbook/Metric/…)は汎用メモに不向き。`type: Playbook` 強制は無理筋 → **型は明示指定**(デフォルト `Playbook`、`--type` で変更可)にとどめ、無理に当てはめない。
3. **SQLite の本文抽出は脆い**: `ZBODY` はバイナリのため抽出はヒューリスティック。**信頼できる抽出は AppleScript/JXA 経路**。SQLite 直読みは「高速だが best-effort」の副経路と明記。
4. **差分の頻度**: メモは頻繁に変わる → バンドル hash が毎回更新され、Playwright 知識パイプラインの差分(updated)ノイズになりがち。

### 方針(仮)

- 「tutorial/04 + 任意導入 importer(`tools/import-apple-notes.mjs`)」として **手法紹介枠** で実装(コア機能にしない)
- 抽出: AppleScript/JXA 主 + SQLite 副(auto でフォールバック)
- 「実験的機能」と明記し、上記 4 点のガードをセットで実装

### 結論(2026-08-11 更新)

- **検討の結果、実装は回避する**(このアイデアを採用しない)
- 理由: 秘密情報(API トークン等)がメモ内に実在し、バンドル/コミット経路で流出リスクが発生する点が致命的。型の相性・SQLite 本文抽出の脆さ・差分頻度の課題を考慮しても、ガードを十分に設けるコストと期待価値が見合わない
- 今後この方向を再検討する場合は: 抽出対象を「専用フォルダのみ」に限定し、機密スキャン(`--skip`/検出)を必須とする前提で、実装前に改めて本件の再評価を行うこと

## M9: Notion バンドル手法(検討メモ)

- 検証した事実(本機)
  - ローカルキャッシュ: `~/Library/Application Support/Notion/notion.db`(**336MB の SQLite が実在**、読取可能)
  - Notion はオフィシャルブログで SQLite キャッシュの存在を明言(best-effort な record cache)。notion-mcp-fast 等が 2 万ページを 3 秒で読む実績
  - 公式 **Notion API**(blocks 形式)は安定だが、Integration トークン(秘密)・ネットワーク・レート制限(約 3 req/s)・Markdown 変換が必要
- 抽出経路の比較

  | 経路 | 速度 | 完全性 | 秘密 | 備考 |
  |---|---|---|---|---|
  | ローカル `notion.db` | 高速 | **キャッシュで不確実**(未ドキュメントスキーマ) | 不要 | アプリ版の LRU キャッシュに依存、版間で壊れやすい |
  | Notion API | 低速(制限あり) | 正(クラウドが正) | **必要** | blocks → Markdown 変換必須 |
  | UI エクスポート | 手動 | 正 | 不要 | スケールしない |

- 気になる点
  1. **秘密情報**: Notion ページもトークン等を含み得る。バンドル/コミット経路で流出リスク(M8 と同型)
  2. **キャッシュの不確実性**: `notion.db` はあくまでキャッシュであり、実体はクラウド。完全性の保証なし + スキーマ非公開 → 壊れやすい。「ローカルが正」の Apple Notes と性質が異なる
  3. **型の相性**: OKF 6 型に当てはまらないページ多数
  4. **API 経路はシークレット管理**が追加で必要
  5. 差分頻度(M8 と同型)
- 結論: **実装は回避/保留が妥当**。抽出自体は可能(notion.db 実在確認)だが、キャッシュの脆さ + 秘密情報リスク + 型の相性が Apple Notes より悪く、価値対リスクが見合わない

## M10: Obsidian バンドル手法(検討メモ)

- 検証した事実(本機)
  - ボルトは **プレーン Markdown のファイル群**がそのまま source of truth(クラウド同期は iCloud Drive)
  - iCloud ボルト `/Documents` に **13,472 の .md** 実在。しかもボルト内に「Apple Notes」フォルダがあり、**Apple メモの Obsidian 同期が既に存在する**可能性が高い
  - 形式: Markdown + YAML frontmatter(Properties)/ wikilink `[[...]]` / embed `![[...]]` / callout / tag
- 抽出経路: ほぼ自明。`.md` をコピー → wikilink/embed/callout を標準 Markdown へ変換 → OKF frontmatter(`type` 等)を付与 → バンドルへ stamp。秘密・API・ネットワーク不要
- 気になる点(リスクは 3 ツール中最小)
  1. **Obsidian 固有構文の変換**: `[[wikilink]]`→標準リンク、`![[embed]]` 解決、`[!NOTE]` callout→標準化(移植性)
  2. **frontmatter 規格化**: 既存ノートに OKF `type` がない → フォルダ→型の対応付け or 明示指定で付与する設計が必要
  3. **秘密情報**: ボルトにも含み得るため警告は同様(M8 のガードを流用)
  4. **規模/差分**: 1.3 万超の .md。全量 import は hash 更新ノイズ大 → フォルダ/glob で対象を絞る運用が前提
- 結論: **3 ツール中で最も実現性が高い**(Markdown + YAML = 実質 OKF の形)。「手法紹介」の枠で扱うなら Obsidian が最有力候補。実装是非は指示待ち

## M8-M10 比較まとめ(Apple Notes / Notion / Obsidian)

| 項目 | Apple Notes | Notion | Obsidian |
|---|---|---|---|
| データの正体 | SQLite(暗号化・FD 制限) | クラウド + ローカル cache | **ローカル .md が正** |
| 抽出経路 | AppleScript(可) / SQLite(不可) | notion.db / API | ファイル読取 |
| 実現性 | 中 | 中(だが脆い) | **高** |
| 主なリスク | 秘密情報 / ZBODY 難 | キャッシュ脆さ / 秘密 / API秘密 | wikilink変換 / 型付与 |
| 判断 | 回避 | 回避/保留 | **最有力(要指示)** |

## M11: ツールバージョン管理(v0.3.0 以降)

- ツール本体のバージョンは `tools/tool-version.json`(単一 source of truth)。現行 `0.3.2`
- **方針: 機能追加はマイナーアップデートで積み上げる**(0.3.x / 0.4.0 / …)
- 表示: README バッジ(Version)・`node tools/validate-okf.mjs --versions` の `tool:` 行
- リリース時: `tools/tool-version.json` の `current` 更新 → README バッジ URL 更新 → `git tag vX.Y.Z` → push
- 注意: ツール版と **OKF 仕様対応版(`tools/okf-version.json`)は別物**。仕様準拠 v0.2 の読者は OKF current が指す物を参照

## M12: Quarto Editor PE 統合(オンライン編集)

- 目的: ローカルに Quarto を入れなくても、ブラウザから OKF 概念ファイルを編集・コミットできる導線を用意([Quarto Editor PE](https://quarto-editor-pe.vercel.app/editor)、GitHub OAuth 対応)
- 構成
  - `editor.qmd`(ルート) … オンライン編集室ページ。**外部リンク案内版を採用**(iframe 埋め込みは HTTP ヘッダ上は可能 — `X-Frame-Options` / CSP `frame-ancestors` なし確認済み — だがランタイム挙動が未検証のため安全側に)
  - `tutorial/04-online-editor.qmd` … ブラウザで育てるチュートリアル(手順・CI 検証の注意・深層リンク)
  - `tools/editor-link.mjs` … concept 雛形への深層リンク生成(`node tools/editor-link.mjs <owner/repo> [ref]`)
- 導線: `_quarto.yml` navbar 右端に「Editor」ボタン(right 新設)、Tutorial メニュー「4. Online Editor」、`index.qmd` に callout-tip + Get Started 直前ボタン
- 未検証事項: エディタ深層リンクのクエリパラメータ仕様(`repo` / `file` / `ref`)は公式ドキュメントが確認できておらず、実 URL での動作要確認。合わなければ `editor-link.mjs` の `encodeURIComponent` 部分を修正
- チュートリアル番号の繰り下げ: Apple Notes を 04 → **05** に変更(`git mv` ファイル名・title・メニュー)。Online Editor が 4 番になる

## M13: 知識の頭出し(Peek)セクション(v0.4.0)

- 設置目的の明文化: 「知識」の**頭出し(チラ見)**により、うろ覚えの知識にフックして新しい気づきを付与する。カセットテープの頭出しメタファー。OKF の「1 概念 1 ファイル + frontmatter」がそのまま頭出しの単位になる
- 実装
  - `tools/gen-peek.mjs`(新規, post-render): `okf/concepts/*.md`(stamp-okf 生成物)から type / title / description / status / stale_after / tags / 本文の頭(~120字)を抽出し JSON 化 → `_site/index.html` の `<!--PEEK_DATA-->` プレースホルダを `<script type="application/json" id="peek-data">` に置換
  - `index.qmd`: 「知識の頭出し(Peek)」セクション(Synergy の後)。Peekカード(type バッジ + 鮮度チップ + title/description 2行clamp)+ クリックで本文頭を展開 + 「今日の頭出し」ボタン(未見を優先したランダム1枚スポットライト、n/m カウンタ)
  - `assets/peek.css`: カードグリッド(auto-fill minmax 240px)・バッジ・チップ(ok/stale/neutral)・展開・パルスアニメーション
  - `tutorial/01-create-bundle.qmd` に再利用手順(`#peek-lp`)、README バッジは v0.3.2 → v0.4.0
- 決定事項
  - **独立ページにはしない**(LP 内セクションに留める。navbar 7項目以上増やさない)
  - **fetch 不使用の post-render 注入**: `file://` でも動作・非同期フラッシュなし。プレースホルダ未検出時は警告のみ exit 0(CI 非破壊)。注入ブロックへの再置換で冪等
  - **`pipeline/knowledge/` は使わない**(gitignored のローカル成果物のため。バンドル `.md` が唯一の source)
  - 再利用は、`quarto use template` 派生に最初から同梱する `tools/gen-peek.mjs` + 手順ドキュメントでまかないます(利用者は `_quarto.yml` 2行 + セクションコピーのみ)
- セキュリティ: カード DOM 構築は `textContent` のみ(XSS 回避)。JSON 注入時に `<` を `\u003c` エスケープ(`</script>` 突破防止)
- 鮮度チップ: `stale_after >= now` なら ok 色、期限切れは「/ 要更新」表示、未設定は neutral

## M14: 秘密領域 notes/(v0.4.1)

- 目的: リポジトリルート直下に「クローンされないシークレット領域」を設け、ユーザーが自由に使える受け皿を作る。M8〜M10 で繰り返し浮上した「秘密情報の git 流出」懸念に対する安全側の設計
- 実装
  - `.gitignore` に `/notes/`(テンプレート同梱なので派生バンドルにも自動で効く)
  - `_quarto.yml` render に `!notes/` `!notes/**`。**重要な落とし穴**: Quarto の `render: ["*.qmd"]` はサブディレクトリ再帰マッチ(concepts/・tutorial/ をレンダする証拠)のため、除外しないと git 管理外でも `_site/` 公開物に載ってしまう
  - `validate-okf.mjs` 冒頭で `git ls-files -- notes/` を検査 → 追跡ファイルがあればエラー終了(`git add -f` 事故の保険)。CI の Validate step でも自動的に効く。git 不在・非 git 環境はスキップ(非破壊)
  - ローカルには注意書き付き `notes/README.md`(未追跡)。clone 先に notes/ 自体がないのは正常
  - `tutorial/01-create-bundle.qmd` に「秘密領域 notes/」セクション(`#secret-notes`)
- 版数: 0.4.0 → **0.4.1**(小規模な仕掛け追加のためユーザー指定でパッチ扱い)
- 検証: check-ignore / `notes/_test.qmd` を置いてのレンダ遮断 / `git add -f` での FAIL→復旧 を実施

## M15: 対話型アーキテクチャ図(Archify)(v0.4.3)

- 目的: LP の静的な mermaid フローに加え、ツール全体像を**対話的に**辿れる図を用意する(コンポーネント選択・ルート探索・ガイドビュー)
- 実装
  - `assets/archify/tool-overview.json` … Archify(architecture)スペック。10 コンポーネント / 10 リレーション / 3 カード / guided views(human-path・agent-path)。`meta.repository` で各ノードから該当 source へリンク
  - `assets/archify/tool-overview.html` … 単体 HTML 成果物(ダーク/ライト、ガイド、ルート探索、印刷・エクスポート)。派生バンドルでもそのまま使える自己完結ファイル
  - `index.qmd`「アーキテクチャ図(対話型)」セクション → 別タブで開くボタン
  - `_quarto.yml` `project.resources` に HTML を追加(`_site` へコピー。未指定だと Quarto は素の HTML を公開物に含めない)
  - `.gitignore` に `assets/archify/*.visual-check.*`(再生成可能な検証 sidecar はコミットしない。スペック + HTML のみ追跡)
- 検証
  - Archify showcase validate: 9/9 checks・composition errors 0 / warnings 0
  - 初回 visual-check は **1440x900 で縦 1130px あふれ**(カード 4 枚が 960px リーダー幅で 3+1 の 2 行に折り返し)→ カード 4→3(品質ゲートをパイプラインカードへ統合)+ Y 座標圧縮(150/300/440/590 → 130/270/390/510)で解消
  - 再検証: validate 通過 → deliver → visual-check pass(1440x900 / 1600x1000 / 1920x1080 / 2048x1320、overflow なし)
- 注意
  - Viewer の UI クロームは英語のまま(日本語ロケール未対応)。図中の文言は日本語
  - 知覚的な見た目レビュー(人手/画像レビュー)は未実施。機械検証は validate + visual-check の範囲
  - スペックを編集したら **必ず validate → deliver → visual-check を通す**(validate 通過で凍結、編集したら再検証)
- 版数: 0.4.2 → **0.4.3**

## M16: 対話型ビルドワークフロー図 + mermaid サブグラフ可読性改善(v0.4.3 据え置き)

- 目的: 全体像に加え、`.qmd` 執筆からビルド・検査・公開・配布までの**工程**を対話的に辿れる図を追加し、LP の「2 種類のバンドル」mermaid 図の濃い背景を解消する
- 実装
  - `assets/archify/bundle-pipeline.json` … Archify(workflow)スペック。3 レーン(執筆 / ビルド+検査+公開 / 利用側) / 7 ノード / 7 エッジ / 3 カード / 3 views。戻り道(validate → edit)は return edge で表現
  - `assets/archify/bundle-pipeline.html` … 単体 HTML 成果物。showcase validate 9/9・visual-check pass(1440x900 svg 1062x524 / 1920x1080 svg 1329x656、scrollHeight == innerHeight)
  - `index.qmd`「アーキテクチャ図(対話型)」セクション → 2 枚のボタン(全体像 / ビルドワークフロー)に拡張
  - `_quarto.yml` `project.resources` に `bundle-pipeline.html` を追加
  - `README.md` / `README_en.md` の主な特徴/Features に 2 枚の対話型図を追記
  - `assets/grid.css`: mermaid の **subgraph(cluster)を薄地化**(fill `#eef4fb` / stroke `#9db8d4` / タイトル `#14406b`)し、濃いグレー地のラベルを解消
- 検証
  - Archify workflow validate(showcase): 9/9 checks・composition errors 0 / warnings 0
  - 初回 6 レーン案は **WIDE_RATIO 制約**で 1440x900 時に縦 1646px あふれ(リーダー幅の自動縮小は viewBox アスペクト比 ≥ 1.55 のときだけ有効)→ 3 レーン化 + 冗長な「修正」ノード削除 + `route: return-left` ピン除去(自動ルーティングに委譲)で viewBox 1082x534(比 2.03)に収束
  - mermaid 可読性: 変更前 cluster 地色 `rgb(98,109,120)` に青ラベル `#2780e3` で **コントラスト 1.33:1** → 変更後 `#14406b` on `#eef4fb` で **9.60:1**(WCAG AAA)。ノード本文色 `#333` は据え置き
- 注意
  - mermaid は `pre.mermaid` を **`svg.mermaid-js` に置換**するため `.mermaid svg` セレクタは一致しない(既存の `.mermaid svg` 系ルールは実質無効)
  - テーマ CSS は SVG 内に **ID スコープ**(`#mermaid-N .cluster rect{fill:var(--mermaid-fg-color--lightest)}`)で埋め込むため、上書きには `svg.mermaid-js` セレクタ + `!important` が必要
  - `subgraph` を使うページは `index.qmd` のみ(サイト全体セレクタだが影響範囲はこの図だけ)
  - Viewer の UI クロームは英語のまま。知覚的な見た目レビューは未実施
- 版数: 0.4.3 据え置き(利用者指示によりバンプなし)

## M17: mermaid ノード枠の縦余白とラベル行高の固定(v0.4.3 据え置き)

- 目的: 「2 種類のバンドル」の色は改善したが文字が枠内に収まらない、という指摘への対応(枠を縦長に)
- 原因(切り分け)
  - Chrome(1440px、フォント読み込み有無どちらも)では DOM 計測上は文字は枠内(上下パディング 15px・左右 30px)。再現せず
  - 再現条件を特定: ラベルに `font-size` を 20px 以上で与えると枠外へあふれる(枠は mermaid が 16px で計測したサイズのまま)。ブラウザの最小フォントサイズ設定や大きめの既定フォントでは同様に起こる
  - ラベルの `line-height` は 24px 固定ではなく `normal`(環境依存)、かつ `foreignObject` は `overflow:hidden` → 環境差で行高が大きい場合は**文字が欠ける/はみ出す**
  - mermaid の計測フォントは `trebuchet ms, verdana, arial`(mermaid.min.js 既定)で、Quarto の描画フォント `var(--mermaid-font-family)` = Source Sans Pro と不一致(計測依存の溢れ要因)
- 実装(`assets/grid.css` のみ。ラベル文字列は変更なし)
  - `svg.mermaid-js:has(g.cluster) g.node rect` に `transform-box:fill-box; transform-origin:center; transform:scaleY(1.3); vector-effect:non-scaling-stroke` を適用し、枠を縦 1.3 倍(78 → 101、102 → 133)に拡大。subgraph のない図(パイプライン)は上下余白が 8px しかなく拡大すると viewBox から出るため `:has(g.cluster)` で限定
  - ラベル行高を `1.375`(16px → 22px)に固定し、`overflow:visible` に変更(環境差で行高が大きくても欠けない)
- 検証
  - 文字は枠内(`inside: true`)、上下パディング 18〜24px(左右 20px)に。エッジ端点は成長後の枠の外(depth 0)で矢印の接続は正常
  - 図 1(パイプライン)のノード高さは不変(78/54 のまま)。色(地 `#eef4fb` / タイトル `#14406b` / 本文 `#333`)も不変
  - 既定行高を 1.9 にした模擬環境(非 `!important` 上書き)でも固定行高が勝ち、枠外あふれ 0 件
- 注意
  - `transform` で拡大するため rect の `height` 属性は元のまま(見た目のみ変化)。角丸は縦に 1.3 倍(rx5 → ry6.5)でごく僅かに楕円
  - 画像の知覚レビューは当方では不可(画像入力非対応)。数値検証のみ
- 版数: 0.4.3 据え置き

## M18: AI 視点コラム「DeepSeek V4.1 Flash はこう考える」

- 目的: モデル自身の視点から OKF と知識バンドルの価値を率直に論じ、LP に読み物としての導線を追加する。批判(規格への忠実さはない・儀式化リスク・外部実装の薄さ)は残しつつ、「限界との付き合い方」という建設的な枠に再構成
- 実装
  - `tutorial/ai-perspective.qmd`(新規) … 位置づけ callout(非公式 / 未検証 / モデル更新で変動 / 永続記憶なし)、要旨、OKF の重要性(道具 / リポジトリ制約 / 規格への忠実さ)、モデル更新が削る/削らないもの、規格の役割と儀式化リスク、育てる 5 条件、このサイトへの含意、次に考えること、来歴と限界、関連リンク
  - `index.qmd` … 「OKF × RAG Synergy」と「知識の頭出し(Peek)」の間にコーナー追加。中心引用 + 要約 3 箇条 + 記事ボタン
  - シリーズ「AI はこう考える」#1 として設計(将来別モデル版を追加可能)
- 決定事項
  - 掲載形式は**別ページ + LP 導線**(LP 全文掲載はしない)
  - navbar 追加なし(M13 の方針)
  - `okf/` バンドルには収録しない(現行 6 concept 型に該当しない)。バンドル収録は将来の type 設計として記事内に記載
  - README / version は変更なし(コンテンツ追加のため)
  - モデル名・モデル ID・生成日・未検証・立場を記事内に明示
- 検証
  - `quarto render` / `validate-okf` / `gen-schema --check` / `okf/concepts`・`okf/index.md` の非差分確認
  - `_site/index.html` のコーナー表示、`_site/tutorial/ai-perspective.html` の生成、記事内リンクの解決を確認
- 未検証
  - 人間による事実確認・知覚レビューは未実施。モデル更新により内容が変わる可能性がある

## M19: AI 視点コラム #2「AI は『検証済み』を信じるか — REA の証拠と知識バンドルの対比」

- 目的: 第 2 弾として、OKF の `verified` を手続きの申告として相対化し、外部プロジェクト REA の Evidence 思想との対比から「検証・未知・来歴」の扱いを論じる。第 1 弾の「捨てる判断と監査」を具体化する
- 調査(2026-10-20、ドキュメントベース。REA の実行検証はなし)
  - [morluto/rea](https://github.com/morluto/rea) README … ローカル解析、MCP/CLI、Evidence と limitations、合法な利用範囲
  - `AGENTS.md` … observations / derivations / inferences / unknowns の区別、provenance、実際に実行したチェックのみ報告、`NOT_ENOUGH_INFO`
  - `docs/cli.md` … Evidence の内容(artifact identity / source locations / observations / inferences / unresolved findings)、snapshot の再利用条件、Evidence の import/export/compare
  - `docs/tool-design.md` … "Missing coverage is unknown, not absence."、実行していない計画は挙動を確立しない、未知の保持
- 実装
  - `tutorial/ai-perspective-2.qmd`(新規) … 位置づけ callout(非公式 / REA は外部・非提携 / 実行検証なし / 更新で変動)、要旨、`verified` の限界、現状 6 概念の自己検証の観察、REA の思考性、知識バンドルの弱点、対比表、噛み合う点/衝突する点、付き合い方 7 原則、`Investigation` / `Finding` 型の提案、このサイトへの含意、来歴と限界
  - `index.qmd` … コーナーをシリーズ一覧化。中心引用 + #1 / #2 の 2 カード
  - `tutorial/ai-perspective.qmd` … 冒頭のシリーズ導線を #1 / #2 に更新、末尾「関連」に #2 を追加
- 決定事項
  - 第 2 弾は「検証」を主軸に、REA との対比を統合する
  - REA は実名・URL で参照するが、提携・推奨ではないと明記
  - 生 Evidence は知識バンドルに含めない。公開バンドルには digest・要約・限界のみ
  - `Investigation` / `Finding` 型は**提案のみ**。スキーマ変更はしない(消費者が現れてから)
  - 現状の 6 概念の自己検証は「テンプレートの足場としては妥当、実運用では独立検証が必要」と明記
  - navbar / README / version / `okf/` バンドルは変更なし
- 検証
  - `quarto render` / `validate-okf` / `gen-schema --check` / `okf/concepts`・`okf/index.md` の非差分確認
  - `_site/index.html` の 2 カード、`_site/tutorial/ai-perspective-2.html` の生成、#1 ↔ #2 の相互リンク、REA 外部リンクの到達確認
  - タイポチェック(codespell + 目視)
- 未検証
  - REA の実行動作・Evidence の実データは未確認(ドキュメント記述に基づく)
  - 人間による事実確認・知覚レビューは未実施

## M20: 実践事例「DMM のメタデータ管理と OKF」+ 図 3 点 + 全文の能動態化

- 目的: DMM Data Blog の OKF 実践記事(Yuto さん、2026-12-14)を実践事例として章化し、記事を「OKF をベースに」視覚化する試みとして 3 パターンの図を作る。あわせてリポジトリ全体を能動態表現へ統一し、タイポチェックを入念に行う
- 調査(2026-12-16、出典記事を直接確認)
  - [60超の事業・約6,500テーブルを支えるDMMのデータ基盤、OKFとモノレポでメタデータ管理を始めました](https://zenn.dev/dmmdata/articles/dmm-metadata-management) … `catalog/`(物理)と `domain/`・`cross-domain/`(業務知識)の分離、テーブル定義の YAML SSoT、`CODEOWNERS` レビュー責務、`sync_to_agent` + Release Please、差分 CI と `unknown` 許容、`description` 統合とゴールデンクエリ/セマンティックレイヤーの未解決課題
- 実装
  - `tutorial/case-study-dmm.qmd`(新規) … 出典の要約・紹介(原文転載なし)、要旨、3 パターンの図への導線、記事の要点、okf-seedling 視点での読みどころ(対比表)、持ち帰りチェックリスト、限界と出典
  - 図 3 点(Archify、仕様 JSON + 自己完結 HTML を `assets/archify/` に同梱)
    - `dmm-concept-graph` … Jaffle Shop 例を OKF 概念として再構成した概念グラフ(型の対応色、参照・物理系譜のエッジ、`unknown`/検証/配信の注記)
    - `dmm-monorepo-tree` … `catalog/` と `domain/` のディレクトリ構成を包含の木として可視化
    - `dmm-delivery-flow` … モノレポから Knowledge Catalog / ナレッジプラグイン / 社内サイトへの配信と、レビュー・差分 CI・配信フラグのゲート
  - `_quarto.yml` … Tutorial メニューに「実践事例: DMM」、resources に図 3 点の HTML を追加
  - `index.qmd` … Synergy 節の後に実践事例セクションを追加
  - 全文の能動態化 … README(日英)、DEV-MEMO、`index.qmd`、`editor.qmd`、チュートリアル全般、概念 2 件、ツール類のコメント/警告メッセージ、ダイアグラム仕様のカード文言を、主語のある能動文へ書き換え(`bundle-pipeline.json` に `meta.output` を追加し再生成可能にした)
- 決定事項
  - 記事は要約・紹介に留め、原文を転載しない。数値・構成は出典記事に基づく紹介とし、本サイトで独立検証していないと明示
  - 概念グラフの frontmatter 相当情報は記事の Jaffle Shop 例に基づく再構成であり、DMM の実際のファイル内容ではないと図と章の両方に明示
  - 能動態化の例外 … Cloudflare エラーメッセージ引用、REA 適用範囲の引用語句「許可されたソフト」、潜在形(できる・読める等)、「にも…にも」の並列、状態描写は維持
  - 図の生成レシート類(`*.finalize*.json` 等)はコミットしない(既存の visual-check sidecar と同じ扱い)。仕様 JSON + HTML のみ追跡
  - `okf/` バンドルは概念 2 件の文言変更に合わせて再生成(`okf/log.md` の日付エントリはノイズのため都度復元)
- 検証
  - Archify finalize(showcase)… 概念グラフ / ツリー / データフロー / ビルドワークフロー再生成のすべてで validate・deliver・check・browser-check 通過
  - `quarto render` / `validate-okf` / `gen-schema --check` 通過、`okf/` バンドルは概念変更分のみ同期
  - タイポチェック … codespell 対象ファイルすべて 0 件。textlint(二重助詞・接続助詞)は変更行に新規指摘なし(残る 10 件は既存の文体警告で誤字ではない)。括弧・引用符・バッククォート対応、行末空白、内部リンク(local)も確認済み
- 未検証
  - 図の知覚的な見た目レビュー(人手/画像レビュー)は未実施。機械検証(browser-check)の範囲
  - 出典記事の数値・構成を本サイトで独立検証してはいない

## M21: コラム「なえだねばこ」と「育苗室」+ 用語チップの視覚仕様

- 目的: 管理者の企図する概念「Seedling: なえだねばこ」(育苗箱)と「Seedling: 育苗室」の定義と使い分けをコラムとして差し込む。規模と構造を中心に、自分の理解を深める行動を最優先に置く主題を真っ当に書き込む。あわせて OKF 仕様用語と私製用語の区別を読者が見分けられる視覚仕様を入れる
- 実装
  - `tutorial/column-seedling.qmd`(新規) … 定義(なえだねばこ=1 バンドルを育てる最小単位、育苗室=複数バンドルを置き環境条件だけを共通化する単位)、対照表、流れ図(種→箱→室→畑)、規模の順序(まず 1 箱で育て、育つ条件だけを室へ移し、出口を最初に決める)、構造の 5 原則、新節「AI とオントロジーの具現化」(概念の洗い出し等 7 作業 × 箱/室での AI の仕事 × 人間が確定する点)、主題(優先順位: 理解を深める行動 > 箱の条件 > 室の環境 > 規模)、来歴と限界
  - `assets/term.css`(新規) … 用語チップの視覚仕様。`.term-okf`(青・実線)=OKF 仕様用語、`.term-orig`(緑・破線)=サイト私製用語(なえだねばこ/育苗室/畑)。frontmatter フィールド名はコード書式で仕様用語を示す旨を凡例で明記
  - コラム冒頭に凡例(`.term-legend`)を置き、定義見出し・対照表・まとめ表・初出箇所にチップを適用
  - `_quarto.yml` … Tutorial メニューに「コラム: なえだねばこと育苗室」、css に `assets/term.css` を追加
  - `index.qmd` … LP にコラムのセクションを追加
  - `tutorial/why-seedling.qmd` … 末尾リンクにコラムを追加
- 決定事項
  - なえだねばこは既存の育苗箱の読み方(Vision 記事)を受け継ぎ、1 バンドルの最小単位と定義。育苗室は新規概念として、環境条件だけを共通化する単位と定義
  - AI の仕事は案出しと横断検査に限り、意味の決定・捨てる判断・型を作る時期の判断は人間が担うと明記。AI の出力は `generated` の下書きとして扱い、確定して `verified` へ進める二段構えを原則化
  - 用語チップは定義部中心の適用とし、フィールド名のコード書式と合わせて区別可能にした。色だけでなく実線/破線でも区別する
  - 来歴表に「草案として起草し、サイト管理者の査読を経て確定する」と明示。管理者の査読後に本コミットで確定
  - navbar 以外の既存ページへのチップ適用は行わない(コラム内で仕様を提示し、必要に応じて横展開する)
- 検証
  - `quarto render` / `validate-okf` / `gen-schema --check` 通過
  - 生成 HTML でチップ(OKF 6 件・私製 24 件)・凡例の表示と `_site/assets/term.css` のコピーを確認
  - タイポチェック … codespell 0 件、textlint(二重助詞・接続助詞)新規指摘なし、受動態スキャン残存なし、括弧・タグ対応、行末空白、`git diff --check` クリーン
- 未検証
  - チップの知覚的な見た目レビュー(人手/画像レビュー)は未実施。生成HTMLとCSSのコピー確認の範囲
  - コラムの定義の妥当性は管理者の査読と今後の運用で詰める

### M21 追記(2026-12-17): 査読完了に伴う文言整理

- 管理者の査読完了を受け、不要となった文言を削除した
  - 来歴表「本コラムの性格」から「OKF 仕様の用語ではありません」を削除(用語チップと凡例が区分を示すため重複)
  - 来歴表「検証」を「サイト管理者の査読を経て確定しました」に更新(草案・未来形の記述は査読完了で不要)

## v0.4.4 リリース(2026-12-17)

- 版数: 0.4.3 → **0.4.4**(`tools/tool-version.json` + README 日英バッジを更新)
- v0.4.3 以降の主な内容
  - ビルドワークフロー図(Archify)の追加と mermaid サブグラフ可読性改善(M16)、mermaid ノード枠の縦余白とラベル行高の固定(M17)
  - AI 視点コラム #1「DeepSeek V4.1 Flash はこう考える」(M18)+ #2「AI は『検証済み』を信じるか — REA の証拠と知識バンドルの対比」(M19)
  - 実践事例「DMM のメタデータ管理と OKF」+ 図 3 点(概念グラフ/モノレポツリー/配信データフロー)+ 全文の能動態化(M20)
  - コラム「なえだねばこと育苗室」+ 用語チップの視覚仕様(M21)+ 査読完了に伴う文言整理
  - `lang: ja` 設定と OKF バンドル同期の CI ガード追加

## M22: OKF v0.2/v0.3 峻別管理 + 完全分類移設 + 橋渡し章

- 目的: リポジトリを OKF v0.2 系統と v0.3 系統に峻別して管理する。ファイル配置を `v02/`・`v03/`・それ以外(共通)の 3 分類にし、両者を橋渡しするコーナーを設ける。作業資料 `knowledge_compiler_okf_v03_guide_v2.html` は実装完了後に削除する
- 調査(2026-12-17)
  - 公式 SPEC v0.3(open-knowledge-format)でガイドの主張を裏取りした。v0.3 の確定事項: 適合ルール(§11)、信頼階層は現在検証(`verified[].at >= generated.at`)のみで判定(§5.3)、アクター識別子(§7)、自己記述バンドル(§8.1)、`superseded_by`(§5.4)、パス解決の統一(§6)、拡張キー `x-<producer>-<name>`(§4.1)、破壊的変更は 2 点+フォールバック(§13.1)
  - Knowledge Compiler 固有要素(4 層ボールトの `raw/`、`x-kc-*` エッジ、BM25/グラフ検索、WebGL、MCP、ベンチマーク数値)は仕様外と峻別した
- 配置移設(`git mv` で履歴を保持)
  - `concepts/` → `v02/concepts/`、`okf/` → `v02/okf/`、`tutorial/00–03` → `v02/tutorial/`
  - 共通側に残置: `tutorial/` の 04・05・Synergy・Vision・AI 視点コラム・実践事例・コラム、`tools/`、`assets/`、`_extensions/`、`pipeline/`、LP・Editor・ルート文書群
  - 旧URLスタブを設置: 旧 `concepts/*.qmd`(6 件)と旧 `tutorial/00–03`(4 件)に meta refresh のスタブを置き、新位置へ誘導する。次期リリースでの除去を予定する
  - 旧バンドルURL(`/okf/...`)はスタブを置かず削除し、新位置 `v02/okf/` を橋渡し章と本記録で明示する
- ツール拡張
  - `tools/okf-version.json`: `supported` に `0.3` を追加し、`systems`(v02/v03 の版・概念の場所・生成先・v03 のタイトル/説明/ライセンス)を新設。`current` は 0.2 据置
  - `tools/stamp-okf.mjs`: `--system v02|v03`(既定 v02)で系統ごとに生成。v0.3 ではルート `index.md` に自己記述メタデータを併記する(SPEC §8.1)
  - `tools/validate-okf.mjs`: RULES に `"0.3"` を追加。`type` 無しファイルのスキップ(警告)、信頼階層の現在検証判定と履歴警告、アクター形式の警告、`superseded_by` の解決+deprecated 併用警告、`stale_after` 解釈不能の警告、パス解決の統一(絶対URL/ルート絶対/相対+宣言版 0.2 以下のフォールバック)。既定の検証対象を `v02/okf` に更新。ルート絶対パスの解決は 0.2 系統にも適用した(従来は外部扱いでスキップ)
  - `tools/gen-peek.mjs`: 参照先を `v02/okf/concepts` に更新し、カードのリンクを `v02/concepts/*.html` に変更
  - `pipeline/src/learn.mjs`・`extract.mjs`: 学習対象を `_site/v02/concepts` に更新
- v0.3 サンプル系統(`v03/concepts/`、計 7 概念)
  - v0.2 の 6 概念を複製し変換: `verified` を検証イベントの配列形式に、`stale_after` を date-time 形式(`"2026-12-31T00:00:00Z"`)に統一
  - `api-overview`: 拡張キー `x-okf-seedling-owner` を追加し、`sources` に `author` / `last_modified` を併記
  - `attested-computation`: `executor.resource` / `attester.resource` をルート絶対形式(`/references/...`)にし、`sources` に信頼シグナルと `usage_window` を併記
  - `legacy-get-user`(新規): `status: deprecated` + `superseded_by: /concepts/api-endpoint.md` のライフサイクル実例
  - 型名と必須見出しは両系統で同一レジストリ(`tools/okf-types.json`)を維持
- サイト導線
  - ナビゲーションを再編: Concepts を (v0.2)/(v0.3) の 2 メニューに分割し、Tutorial メニューに橋渡し章を追加
  - LP: 冒頭説明を両版表記に更新し、「まず読んでほしい」に v0.3 読者の橋渡し導線を追加。「OKF v0.3 と橋渡し」節を新設し、概念型表に v0.3 版リンクを併記。内部リンクと Peek の参照先を移設先へ更新
  - 橋渡し章 `tutorial/bridge-v02-v03.qmd`(共通側に新設): 系統の対応表、破壊的変更 2 点とフォールバック、変換手順チェックリスト、v0.3 サンプルの実例、Knowledge Compiler との関係の留保、両系統の検証コマンド
- インフラ
  - CI 両ワークフロー: 検証を両系統実行し、バンドル同期チェックの対象を `v02/okf`・`v03/okf` の concepts と index に拡張
  - `_quarto.yml` の post-render で両系統を生成。`_quarto.yml` の説明文とフッターを両版表記に更新
  - `.quartoignore`: 生成物除外を `v02/okf/`・`v03/okf/` に更新(テンプレート配布時は両系統のソースを含み、生成バンドルは含まない)
  - README 日英: OKF v0.3 バッジを追加し、概要・主な特徴・学習順序リンク・リポジトリ構成を 3 分類の表記に更新
- 決定事項
  - `current` は 0.2 据置。v0.3 系統は `supported` と明示切替で扱い、既存利用者の生成物を壊さない
  - KC 固有要素は橋渡し章での紹介に留め、実験導入はしない(実際にその拡張を読む消費者が現れてから判断)
  - 自動変換ツール(`migrate-v02-to-v03`)の実装は見送り、手順チェックリストの提示に留めました
  - 版数バンプは v0.5.0 とし、管理者の状態確認を経て実施する(M22 追記のとおり実施済み)
- 検証
  - `quarto render` 成功。生成HTMLでスタブの meta refresh(旧URL→新URL)と橋渡し章・v03 概念ページの生成を確認
  - `validate-okf` は v0.2(8 ファイル)・v0.3(9 ファイル)とも警告ゼロで通過。`gen-schema --check` 通過
  - スタンプ再生成で両バンドルの同期を確認(`v02/okf/log.md` の日付ノイズは復元し、`v03/okf/log.md` は初回エントリを保持)
  - 内部リンクを全件走査し、移設先の解決を確認(スタブの HTML リンクは出力先の存在で確認)。外部リンク(SPEC/KC リポジトリ)は HTTP 200
  - タイポチェック: codespell 0 件。textlint(二重助詞・接続助詞)は新規指摘なし(README の並列表現 1 件は既存の文体警告で誤字ではない)。能動態スキャンも橋渡し章・v03 概念・LP に残存なし。`git diff --check` クリーン
- 未検証
  - 知覚的な見た目レビュー(人手/画像レビュー)は未実施。生成HTML・リンク解決・検証出力の確認の範囲
  - 旧バンドルURLの外部利用者への影響は、橋渡し章と本記録での案内の範囲。自動変換ツールと KC 拡張の実験導入は未実施

### M22 追記(2026-12-17): 能動態の徹底点検と 3D 可視化

- 能動態スタイルの徹底点検(全文スキャンで再確認)
  - 取りこぼしていた受動態を修正した: 00 章の「書かれます」、LP の「自動生成され」「構成され」「展開され」、検証警告文の「反映されません」、Peek コメントの「置かれた」、AI #2 の「再利用され」、実践事例の「参照のされ方」、DEV-MEMO 旧表の「生成され」
  - 移設に伴う旧パス表記(`okf/`・`concepts/` のままの箇所)を `v02/` 前缀へ統一した(LP・00/01 章・Editor・Synergy・AI #1 の自サイト記述など)
  - 残置した例外: Cloudflare エラー引用、REA 適用範囲の引用「許可されたソフト」、潜在形(できる・読める等)、状態描写(更新されているが育っていない等)
- 3D 可視化の導入
  - `tools/gen-bundle-graph3d.mjs`(新規): 両系統の概念ソースからノード(13概念)とエッジ(本文リンク・`superseded_by`・版間同概念対応、計 16 本)を抽出し、自己完結 HTML を生成する生成器
  - `assets/archify/bundle-graph-3d.html`: Canvas 3D 投影の対話型グラフ。ドラッグ回転・ホイール拡大縮小・クリックで詳細パネル(概念ページへのリンク付き)、版フィルター、回転 ON/OFF、`prefers-reduced-motion` の尊重、noscript フォールバックを備える。外部依存なし(CDN 不使用)
  - 橋渡し章に「3D で見るバンドルグラフ」節と導線を追加し、LP の v0.3 節にもボタンを追加。`_quarto.yml` の resources に登録
  - 検証: 生成 HTML のスクリプトを `node --check` で構文確認し、Chrome ヘッドレスのスクリーンショットで初期表示(両クラスタ・凡例・deprecated の赤環)を確認した。配置は版ごとの球殻分布に調整した

## v0.5.0 リリース(2026-12-17)

- 版数: 0.4.4 → **0.5.0**(`tools/tool-version.json` + README 日英バッジを更新)。管理者の状態確認を経て実施
- v0.4.4 以降の主な内容
  - OKF v0.2 系統と v0.3 系統の峻別管理: `v02/`・`v03/`・共通の 3 分類への完全移設、旧URLスタブ 10 件
  - バリデータの v0.3 ルール(信頼階層・アクター・パス解決統一・`superseded_by`・拡張キー)、生成器の系統切替
  - 橋渡し章(差分表・変換手順・移行チェックリスト)と v0.3 サンプル系統(7 概念)
  - 3D バンドルグラフ(生成器 `tools/gen-bundle-graph3d.mjs` + 自己完結 HTML)
  - 全文の能動態スタイルの徹底点検と旧パス表記の統一
- 注意: 公開URLとバンドル配置が変わる変更です。旧バンドルURL(`/okf/...`)は廃止し、新位置を橋渡し章で案内します。旧ページURLはスタブで新位置へ誘導します

## M23: Quarto Editor PE との協調（v0.3-first 化と同期の仕組み）

- 目的: リポジトリ `quarto-editor-pe` の Editor を OKF v0.3 系にマッチしたツールとして仕上げ、seedling（正本）と PE（消費者）の協調を仕組み化する。本リポジトリの `current: 0.2` 据置と両系統管理は不変とし、PE は v03 を既定に最適化する分担とした。
- seedling 側の変更
  - `tools/editor-link.mjs`: 直書きの旧 `concepts/*.qmd` リスト（スタブを指す不具合）を廃止し、`tools/okf-version.json` の `systems` から対象ファイルを列挙するよう改めた。`--system v02|v03|all`（省略時は全系統）に対応し、出力パスの実在を CI で確認する前提を置いた。
  - `editor.qmd`: v0.3 系統（推奨）の雛形表（`legacy-get-user` 含む）と v0.2 系統の表を併記し、editor-link の使い方を追記した。
  - `tutorial/04-online-editor.qmd`: 概念ディレクトリ等の旧パス表記を系統表記（`v03/concepts/`・`v02/concepts/`）へ更新し、橋渡し章への導線と `--system` の説明を追加した。
- PE 側の追随（quarto-editor-pe DEV-MEMO §70）
  - 同期スクリプト `scripts/sync-okf-upstream.mjs` で本リポジトリの正本ツール一式を verbatim 同梱し、`--check` でドリフトを検知する。由来は `src/okf/scaffold/UPSTREAM.json`（toolVersion 0.5.0）。
  - 型レジストリと版・系統対応は echo せず同期 JSON を import する単一正本化。系統検出（`src/okf/systems.js`）を軸に検証・バンドル生成・テンプレート（v03 既定＋v02 選択可、ライブラリに両系統を登録）を系統対応化した。
- 決定事項
  - 連携は「ファイルツリー＋ディープリンクURL」のみとし、PE の実行時取得（常に最新化）は導入しない。オフライン・ローカルファーストを壊さないため、追随は版単位の同期コミットで行う。
  - PE の新規作成は v03 既定。v02 プロジェクト（および旧ルート `concepts/` 配置）は読み込み・検証・編集の互換を維持する。

### M23 追記(2026-12-17): PE にとっての主要リポジトリである旨の記述

- 本リポジトリが Quarto Editor PE にとって主要な上流リポジトリである位置付けを、LP（`index.qmd` の「Quarto Editor PE にとっての主要リポジトリ」節）と README 日英（オンライン編集節）に明記した。
- 根拠として、ツール一式（`validate-okf.mjs`・`stamp-okf.mjs`・`gen-schema.mjs`・`okf-meta.lua`）・型レジストリ・系統対応の正本を本リポジトリで定義すること、PE が verbatim 同梱と同期スクリプトで版単位に追随すること、深層リンク生成と CI 品質ゲートを本リポジトリが握ること、正（SoT）は本リポジトリに置き PE は v0.3 最適化の消費者として接続する分担を、能動態で記述した。
- PE 側 LP の OKF パネルにも同旨の説明を補強した（PE の DEV-MEMO §71 参照）。

### M23 追記2(2026-12-17): 増殖コラムの追加

- 新規コラム `tutorial/column-proliferation.qmd` を追加した。知識バンドルの発展系の増殖経路（テンプレート複製、Quarto Editor PE 経由の派生、型レジストリと系統の拡張、バンドル同士の接続）と、品質ゲートが増殖の質を決める点、今後の展望（v0.3 系統の普及と `current` 切替の留保、自動変換ツールと KC 拡張の未導入、旧 URL スタブ整理）を、実施済みと展望を区別して記述した。
- LP（`index.qmd`）にコラム節と導線を追加し、Tutorial ナビゲーションにも項目を足した。`quarto render` で新ページと LP からの導線の生成を確認した。

## M24: Vault 最小実装（tools/vault.mjs）とガイド

- 目的: 資料を構造化 Markdown 知識ベース OKF v0.3 として蓄積し、後から検索・参照できるようにする、本リポジトリ独自のツールを実装する。Knowledge Compiler・Obsidian・Notion を連携先として想定し、接続面を汎用 Markdown + frontmatter に絞る。KC 本体の複製でも互換を標榜するものでもない、あくまで独自ツールである。
- 実装 (`tools/vault.mjs`)
  - `extract <資料>`: 原本を `vault/raw/<sha256先頭12桁>-<名前>` にコピーし `manifest.json` に記録する。SHA-256 が一致する資料はキャッシュとして扱い、二重に取り込まない。テキスト形式は本文を埋め込み、バイナリ（PDF 等）は原本保存とその旨の明記に留める（要約はしない）。
  - ノートは `v03/concepts/*.qmd` として生成する。型はレジストリから選べる（既定 Playbook）で、必須見出し・`generated`/`verified`（v0.3 の検証イベント配列）・`stale_after`（date-time）・`sources`（原本への相対参照）・拡張キー `x-okf-seedling-source-sha256` / `x-okf-seedling-source-name` を持つ。`vault/index.md` は取り込み一覧の目次として再生成する。
  - `query`: BM25（依存なしの純粋 Node 実装、和文はバイグラム索引）で概念ノートを横断検索する。`list` は取り込み一覧を表示する。
  - `vault/` はローカル作業領域のため `.gitignore` と `.quartoignore` で除外した。Git に残すのは育てたノートのみである。
- 独自ツールであることの線引き（KC / Obsidian / Notion は連携先であり、傾倒先ではない）
  - Knowledge Compiler・Obsidian・Notion を連携先として想定し、接続面は汎用 Markdown + YAML frontmatter に絞る。互換は標榜せず、`.obsidian/` 設定、`[[wikilink]]`、プラグイン、Notion 専用書式、KC 固有命名空間 `x-kc-*` 等への依存は入れない。拡張キーは `x-okf-seedling-*` という独自のものにした。「Vault」は資料の置き場を指す呼び名に過ぎず、出力は seedling 正規の v03 概念ファイルである。LP・ガイド・ツール冒頭コメントの表記も「本リポジトリ独自のツール、連携先は KC/Obsidian/Notion」に統一した。
- 文書
  - ガイド `tutorial/vault-guide.qmd` を新設し、4 層対応・使い方・向き不向き・上記の線引きを明記した。LP（`index.qmd`）の OKF v0.3 と橋渡しの後に導線を追加した。
  - 増殖コラムの展望（KC 拡張の留保）を、最小実装の追加に合わせて更新した。
- 検証
  - サンプル資料で `extract` → `list` → `query` → 再取り込み（キャッシュ）を通しで確認し、生成ノートを含めて `quarto render` → `validate-okf.mjs v03/okf` が PASS することを確認した（検証用生成物は作業後に除去・復元済み）。
  - 未検証: PDF 等バイナリの本文抽出は対象外（原本保存のみ）。大規模資料での検索精度は未評価。

### M24 追記(2026-12-17): 両 LP のコンテンツ補完

- seedling LP（`index.qmd`）: 読む順番に Vault ガイドと増殖コラムを追加し、流れ図と代替文を両系統表記に更新した。主要リポジトリ節に連携先（Knowledge Compiler / Obsidian / Notion）の bullet を追加し、Create カードは両系統の雛形表記に、概念型表には廃止概念（`legacy-get-user`、v0.3 のみ）の行を足した。Quick Start は系統別検証コマンドと任意の Vault 取り込み手順に更新した。
- PE LP との整合: 両 LP で「正は seedling、PE は v0.3 最適化の消費者、連携先は KC/Obsidian/Notion、接続面は汎用 Markdown + frontmatter」という位置付けを統一した（PE 側の詳細は PE の DEV-MEMO §72）。

## v0.5.1 リリース(2026-12-17)

- 版数: 0.5.0 → **0.5.1**(`tools/tool-version.json` + README 日英バッジを更新)
- v0.5.0 以降の主な内容
  - Quarto Editor PE との協調: `tools/editor-link.mjs` の `systems` 導出対応（`--system v02|v03|all`）、`editor.qmd`・チュートリアル 04 の両系統表記、CI への深層リンク先実在チェック追加（M23）
  - 独自ツール `tools/vault.mjs`（資料の原本保存・ノート化・目次・BM25 検索の4層。連携先は Knowledge Compiler / Obsidian / Notion、接続面は汎用 Markdown + frontmatter）とガイド `tutorial/vault-guide.qmd`（M24）
  - コラム「知識バンドルはどのように増殖するか」（`tutorial/column-proliferation.qmd`）と LP 導線の追加
  - 両 LP のコンテンツ補完（本リポジトリが PE にとっての主要上流である旨の記述、Vault 節、連携先の特記など）
- 対応する PE 側の版は v0.7.15（同梱ピンは本版 0.5.1 に追随）

### v0.5.1 追記(2026-12-17): LP 冒頭への v0.2/v0.3 紹介の新設

- LP 冒頭（ヒーローのボタン直後）に「まず知ってほしい: v0.2 系と v0.3 系の違い」節を新設した。初見者向けに、2 系統の位置付け・配置・検証の考え方・書き方の特徴・向く使い方をカードで対比し、5 観点の比較表と「どちらを選ぶ？」の選び方ガイド（既存継続は v0.2、新規・迷ったら v0.3、移行は橋渡し章）を置いた。詳細は橋渡し章へ誘導する。
- `quarto render` で新節の生成を確認した。
- 追記: 同節に「機能対応表（このツールと Quarto Editor PE での対応）」を追加した。バンドル生成・検証・`verified` 書式・信頼階層・後継指定・ルート絶対パス・拡張キー・type 無しファイル・PE での新規作成/検証/来歴編集・3D グラフ・Vault 取り込みの 12 機能について、v0.2/v0.3 系の対応有無（○/△/—）を明記した。
- 追記2: 同節に「考察: それぞれに適した Editor 機能」表を追加した。フォーム編集・検証診断と行ジャンプ・系統フィルター・プレビュー・GitHub コミットの 5 機能について、v0.2 系での効き方（軽く安定して書き続ける）と v0.3 系での効き方（メタデータの意味を壊さず編集する）を対比した。
- 追記3: SQLite 派生インデックスを実装した。`tools/vault.mjs index` が `vault/.index/okf.db`（`node:sqlite` + FTS5）を一時ファイル経由で置き換え方式で構築し、`query` は索引DBがある場合に FTS5 検索（`--type` / `--status` 絞り込み付き）を使い、無い場合はメモリ上 BM25 にフォールバックする。表は `documents` / `provenance` / `sources` / `fts` / `meta`。正本は従来どおり `v03/concepts/*.qmd` で、DB は再構築可能な派生物として扱う（ガイドに節を追加）。Node 22.5 未満の環境では索引コマンドのみ対象外となる。
- 追記4: LP に「技術スタック」節を追加した。制作基盤（Quarto）・バンドル生成と検証（Node 製ツール）・型レジストリ（JSON 正本）・索引検索（SQLite 派生インデックス）・学習パイプライン（Playwright）・可視化（Mermaid / Archify）・編集連携（Quarto Editor PE）・配信と CI（GitHub Actions → 両 Pages）の構成を表形式で整理した。PE LP にも同内容の技術スタック表を追加した（PE の DEV-MEMO §74 追記）。

## v0.5.2 リリース(2026-12-17)

- 版数: 0.5.1 → **0.5.2**(`tools/tool-version.json` + README 日英バッジを更新)
- v0.5.1 以降の主な内容
  - `tools/vault.mjs` への SQLite 派生インデックス追加(`index` コマンド、`vault/.index/okf.db`、FTS5 検索と型/ステータス絞り込み。索引が無い環境ではメモリ検索へフォールバック)
  - LP 冒頭への v0.2/v0.3 紹介・機能比較表・Editor 機能の考察の追加と、LP への技術スタック節の新設
- 対応する PE 側の版は v0.7.16（同梱ピンは本版 0.5.2 に追随）
