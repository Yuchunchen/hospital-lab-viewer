## Hospital Lab Viewer

<!-- 門診衛教單列印用 Chrome extension -->

Chrome extension that fetches lab and imaging orders from the hospital system
(臺北榮民總醫院玉里分院 vhyl / 臺東分院 vhtt) and generates printable patient
reports for health education. The lab/imaging pattern catalog lives in `patterns/`
(merged from the former `hospital-lab-patterns` repo on 2026-12-23).

- `PROJECT_CONTEXT.md` — 架構細節、規則維護 SOP（§ 9）、機器與工具分工（§ 1.5）
- `docs/` — 規則欄位說明、pattern learning、院區差異、新機器設定、Cowork 指示

### Reference

<!-- ernode API 端點（院內網路才能存取） -->

```
http://ernode.vghb12.vhtt.gov.tw:8000/order/get_lab_orders?chartno=000x&opsid=A123456789
http://ernode.vghb12.vhyl.gov.tw:8000/order/get_lab_orders?chartno=000xF&opsid=A123456789
```

Pattern learning workflow: see `docs/learning-workflow.md`.

### Architecture

<!-- 檔案清單與職責 -->

- **popup.html / popup.js** — Extension popup UI. Search bar accepts chart numbers, displays lab and imaging orders in tables, and has a print button to generate reports. Also hosts the first-run 院區 (vhtt/vhyl) picker modal.
- **report.js** — Builds the printable HTML report. Generates A4 landscape pages with test results, text-report blocks, and reminders.
- **lab-core.js** — Shared utilities loaded by popup AND the dashboard/cxr windows: CONFIG/loadConfig, chart-no parsing, `parseOrdersPage`/`fetchAllOrders`/`fetchIncremental`, IndexedDB cache, sub-page enrichment, and the machine-source helpers (`loadMachineSource`/`getMachineSource`/`setMachineSource` for `chrome.storage.local.currentMachine`).
- **dashboard.html / dashboard.js** — Standalone window (opened from popup) for DM/CKD 個案管理 batch screening. `renderLabCell` colours values via the shared `resolveRef`.
- **cxr.html / cxr.js** — Standalone window for 健檢報告 (CXR/BMD/CAC/LDCT imaging) batch fetch + LLM translation, opened from popup/dashboard. Chart-no list comes in via `chrome.storage.session['cxr_chartlist']` (input order preserved). Two stages, both reusing `lab-core`: (1) batch fetch (concurrency 3) — four track-only catalog patterns each pull the latest order, sub-page `OpdOrderReport.aspx` 報告 text; (2) batch translate (concurrency 5) via `llm-translate` (mock/gemini/claude/openai) → IndexedDB `cxrTranslations` cache (key = `ordapno`). Renders a 6-col table (病歷號/檢查類型/開單日期/檢查日期/原始內容/摘要) with exam-type + 異常/無報告 filters, A4-portrait print. **Default sort = `inputOrder`** (patient paste order; `cxrState.sortKey`, changed from `'abnormal'` float on 2026-06-19) — header click re-sorts temporarily, `abnormal` branch kept as non-default. Full feature detail in `PROJECT_CONTEXT.md` §3. All top-level decls use `CXR_`/`cxr` prefix (classic-script shared global scope — must not collide with `mapping.js` `CATALOG` etc.).
- **llm-translate.js** — LLM translation helper (`window.cxrLlmTranslate`) used by the cxr window; provider + apiKey + model from `chrome.storage.local`.
- **pattern-loader.js** — Runtime pattern fetch + cache logic. On popup open: tries `chrome.storage.local` cache (24h TTL) → fetches `dist/patterns.json` from GitHub → falls back to bundled `mapping.js`. Freshness badge: ✓ fresh · 📦 cached · ⚠ stale.
- **mapping.js** — *AUTO-GENERATED*. Bundled catalog + viewer manifest + normalizers + resolver. Source of truth is `patterns/`. Refresh via `npm run release`. Do NOT hand-edit.
- **normalizers.js** — *AUTO-GENERATED*. Named transform functions (wbcCount, plateletCount). From `patterns/normalizers.js`.
- **patterns-computed.js** — *AUTO-GENERATED*. Shared computed-value helpers (eGFR, URR, Ca×P, CKD/KDIGO staging, hepatitis display). Available as `window.HOSPITAL_LAB_PATTERNS_COMPUTED`. Report.js dispatches hepatitis rendering through these helpers (Phase 2 complete as of 2026-05-06).
- **patterns/** — 規則唯一來源：`catalog.js`（全部檢驗項目）、`viewer.js`（報告版面 manifest，A4＋A5）、`normalizers.js`、`computed.js`、`lib/resolveRef.js`（參考值解析）、`schema.js`、`index.js`。欄位說明見 `docs/pattern-spec.md`。
- **scripts/validate.js · test-refhistory.js · build-json.js** — 驗證、參考值測試、產生 `dist/patterns.json`。
- **sync-patterns.js** — 由 `patterns/` 產生 mapping.js、normalizers.js、patterns-computed.js；由 `npm run release` 呼叫。
- **dist/patterns.json** — 執行期規則快照，**必須 commit**；門診外掛從 `main` 的 raw 網址抓取。
- **options.html / options.js** — Extension options page for configuring API server URL, OPSID, and other settings.
- **report-viewer.html / report-viewer.js** — Standalone page that loads the generated report HTML from `chrome.storage.local` into an iframe for viewing/printing.
- **ckd_staging.svg / ckd_staging.png** — Visual reference diagram for CKD staging logic (GFR → CKD stage → KDIGO risk → Taiwan CKD → Early CKD class).
- **resident.html / resident.js** — 住民關注清單（玉里後院區每日產生、放在院內網路資料夾的 HTML，以 file:// 開啟）點姓名開啟的個人檢驗報告。參數在 `#` 之後（`c` 病歷號、遮罩姓名、病房床號、原因等，格式見 resident.js 檔頭）；用 `loadData` 抓值、TEST_MAP pattern 取值、`resolveRef` 標色，ernode 姓名遮罩後與清單遮罩姓名不同時先警示。只在 manifest 第二組 `web_accessible_resources`（`matches: file:///*`）開放。
- **manifest.json** — Chrome extension manifest (MV3). 1.5.0 起帶 `key`（公鑰）固定外掛 ID `jkdelklhhongdfpbpihaaakgiloijpgk`，住民清單連結依賴此 ID；私鑰不在 repo，不要更換或移除 `key`。

### Key design decisions

- **院區設定**: `SITES`（`lab-core.js`）是兩院 API 網址、報告表頭的唯一來源；選院區（`chrome.storage.local.currentMachine`）就一起決定 API、表頭與參考值。`chrome.storage.sync` 的 `baseUrl`／`reportTitle` 只存自訂值，等於任一院區標準值的一律忽略。
- **Page 1**: 4-column grid layout. Col 1: 血糖, 血脂肪, 肝功能. Col 2: 腎功能 (含 UACR/UPCR), 腎臟病分期. Col 3: 血液, 營養／電解質. Col 4: 癌症指數, 甲狀腺, 肝炎.
- **Page 2**: 4-column grid — column 1 holds all text-report blocks (bone density, endoscopy, ultrasound), column 2 holds the reminder box ("其他三個月內檢查"), columns 3–4 are empty placeholders.
- **Reminder box**: White background, dashed orange border. Title: "其他三個月內檢查". Lists lab orders from the past 3 months not captured by TEST_MAP patterns.
- **Multi-patient batch printing**: Input field accepts multiple chart numbers separated by commas, semicolons, pipes, or spaces. Each patient's pages are concatenated into one HTML document. Invalid IDs or fetch errors are silently skipped.
- **Print modes**: Two print buttons — "🎨 彩色列印" (color) and "🖨️ 黑白列印" (B&W). Color mode uses red=high, blue=low. B&W mode uses bold+underline=high, bold+italic=low. Both modes use gray background shade on the most recent value.
- **Report font**: Verdana/Arial for non-Chinese characters, Microsoft JhengHei/PingFang TC for Chinese.
- **Computed values**: eGFR is calculated from Creatinine via CKD-EPI 2021 formula (not reported by the hospital API directly). Free/Total PSA ratio is calculated when PSA > 4, with thresholds: >25% normal, 10-25% caution, <10% warning (marked with *).
- **Regex patterns**: Lab values use patterns matching the actual labels from the ernode API. Patterns support multiple hospital label variants (e.g. `Glucose(AC-serum):` / `GLU:`, `Creatinine(serum):` / `CREAT:`, `r-GT:` / `RGT:`). CREAT/eGFR patterns match both `Creatinine(serum):` and `CREAT:` but NOT `Creatinine(24hrs Urine):`. WBC pattern uses a negative lookahead to reject urine-routine range values like `WBC: 0-5` (only matches single numeric values from blood CBC). WBC/Platelet have `normalize` functions to handle unit differences (e.g. WBC 6700 → 6.7 ×10³/µL). Hemoglobin matches both `Hb:` and `HGB:`. Glucose matches `Glucose(AC-serum):`, `GLU:`, `GLU-AC:`, `Sugar:`, `飯前血糖:` etc.
- **Cache**: IndexedDB with 6-hour TTL. 快取鍵都經 `siteKey()` 帶上 API 網址，因為兩院的病歷號與 ordapno 可能相同；新增快取時也要用它。 Lab + imaging both store all orders (no date cutoff — `MAX_HISTORY = 3` in report.js caps display per test). Past TTL → incremental fetch (only pages with new/changed orders); ↻ button forces full refetch.
- **Kidney disease staging**: In the 腎臟病分期 section (page 1, col 2), six computed entries display 3 time points like regular test blocks:
  - GFR stage (正常/CKD2–CKD5) — one per eGFR date
  - UACR stage (正常/A2/A3) — one per UACR date
  - UPCR stage (正常/輕度/顯著/腎病範圍) — one per UPCR date
  - KDIGO risk (低/中/高/極高風險) — per eGFR date, paired with same-date or 1-month-nearest UACR
  - Taiwan CKD stage (正常/第一期–第五期, 第三期分3a/3b) — per eGFR date, paired with same-date or 1-month-nearest UPCR+UACR. G1/G2 require damage marker (UACR≥30 or UPCR≥150).
  - Early CKD class (健保正常/P1早期/P2中晚期) — derived from Taiwan CKD stage. 正常時顯示「正常」(normal tag)；CKD 時顯示 P1=CKD 1–3a (eGFR≥45) / P2=CKD 3b–5 (eGFR<45)。只有 eGFR 缺值時才空白。
- **Staging pairing logic**: KDIGO and Taiwan CKD pair eGFR with UACR/UPCR at the same date first; if not found, fall back to the nearest value within 1 month (30 days). Beyond 1 month → no pairing. (Tightened from 90→30 days on 2026-05-07 — wider window paired one UACR with multiple eGFR dates and produced misleading staging on dates where no UACR was actually drawn.)
- **Sub-page enrichment** (generalized 2026-05-07): manifest-driven `enrichMissingValues()` in popup.js fetches opdweb `OpdOrderReport.aspx` sub-pages for tests that opt in via catalog `subpage.orderNameMatch` (UACR currently the only opted-in viewer test). Strict opt-in — non-subpage missing tests don't trigger brute-fetch. Sub-page text is cached in IndexedDB store `enrichCache` (key = `ordapno`, no TTL — lab reports are immutable post-signoff). DB schema bumped 3 → 4 to add the new store. Two-phase apply: Phase A tries main pattern against sub-page text; Phase B uses optional `subpage.resultPattern` + orderName translation to synthesize main-page label (designed for cases like Aluminum's `Result: N` → `Al鋁: N`, though Aluminum isn't in viewer manifest). See `PROJECT_CONTEXT.md` §3 for the mechanism.
- **UPCR pattern**: Matches `RATTC:` label from the ernode API (in addition to UPCR/TP/Cr variants).
- **Hepatitis section** (Phase 2 complete 2026-05-06): Col 4 肝炎 section. HCV / HBsAgDisplay / AntiHBsDisplay are computed entries resolved via `patterns-computed.js` dispatcher — report.js no longer has hardcoded `findHepatitis()` / `findAntiHBs()`. Raw extract-only entries (HBsAg, HBsAgTiter, AntiHBs, AntiHBsTiter, AntiHCV, AntiHCVTiter) are in the viewer manifest without `page` so they get parsed but not rendered. Display format combines qualitative + numeric: "正常 (HBsAg 0.24)" / "帶原 (Anti-HCV 1.92)". Shows only single most-recent result, not limited to 1-year window.
- **HIV報表 checkbox**: When checked, adds an HIV section to page 2, col 3 with: HIV virus load (3 timepoints, pattern `HIV virus load:`), CD4 (3 timepoints, pattern `LEU3AN:`), RPR (singleValue, all-time, computed: qualitative `REACT:` + titer `OTHER:`), TPHA (singleValue, all-time, computed: qualitative+numeric from `TPHA(TT)` lines). TEST_MAP entries with `hivOnly:true` are excluded from report unless the checkbox is checked. RPR/TPHA/HIV/CD4 orders are included in all-time filter alongside hepatitis.
- **Gender filtering**: TEST_MAP entries with `gender:'M'` or `gender:'F'` are shown only for matching patients.

### Build

- **Pattern updates**: Edit `patterns/` → `npm run release`（validate → test → build-json → sync）→ reload extension at `chrome://extensions`. Recipe: `docs/learning-workflow.md`.
- **Distribution**: No local zip packaging. Each machine pulls the latest from GitHub and loads/reloads the **unpacked** extension at `chrome://extensions`. Pattern-only changes don't even need a reload — OPD picks up `dist/patterns.json` within 24h via runtime fetch (see pattern-loader.js).
- **下載檔內容**：門診用 GitHub 的 `main.zip` 安裝。內部文件與建置檔由 `.gitattributes` 的 `export-ignore` 排除；新增執行時要用的檔案時確認沒有被排除，新增內部文件時記得加進去。

---

## 工作協定（給 Claude — Cowork 與 Code 模式皆適用）

`mapping.js`、`normalizers.js`、`patterns-computed.js`、`dist/patterns.json` 都是
**由 `npm run release` 自動產生** — 不要手改。

### 每次修改後必做（順序不可顛倒）

1. **改到 `patterns/`**：跑 `npm run release`，必須全綠；產出的 4 個檔案與規則**同一個 commit**。
2. **手動測**（改到外掛程式時）：載入未封裝擴充功能 → 開一筆已知病人的 lab 頁 → popup →
   確認頂部 freshness badge（✓ 表示 fresh / 📦 cached / ⚠ stale）。
3. **更新 WORKLOG.md**：在最頂端新增條目，**繁體中文**。格式見下方。
4. **commit 與 push**：分支可以直接 commit、push。**推 `main` 前先問 YC**，因為門診電腦
   直接下載 `main`，規則也會在 24 小時內生效。
5. **過渡期（門診電腦全部更新到 1.5.0 之前）**：規則推上 `main` 後，把 `dist/patterns.json`
   也發布到舊 repo `hospital-lab-patterns`，指令見 `PROJECT_CONTEXT.md` § 2。

### WORKLOG.md 條目範本（繁體中文）

```markdown
## YYYY-MM-DD — 一句話摘要

- 作者：claude（與 YC 共同）
- 範圍：<catalog | viewer-manifest | normalizers | computed | popup | report | options | pattern-loader | build | manifest | docs>
- 變更：<新增 | 修改 | 移除>
- 檔案：<相對路徑,例如 popup.js>
- 原因：<為什麼這麼做>
- 測試：<開哪一筆 chartNo / 哪個院區（vhtt / vhyl）/ 看到什麼結果>
- 影響：<門診是否 24 小時內自動拿到；是否需要重新下載外掛；是否要發布到舊 repo>
```

日期取得：

- PowerShell：`Get-Date -Format yyyy-MM-dd`
- bash：`date +%Y-%m-%d`

### Coding behavior contract（Cowork + Claude Code 寫程式時皆適用）

> Cowork 端思考規則見 `docs/cowork-project-instructions.md` § 思考規則。

- **A. 外科手術式修改**:只改必須改的;不順手「最佳化」相鄰程式碼、註釋、格式;不重構沒壞掉的東西;保持與該檔現有風格一致。
- **B. 矛盾模式不混用**:同一 repo 內若已有兩種模式衝突(例如錯誤處理、命名、儲存後端、regex 風格),選一條 + 說明理由,另一條標 cleanup,不要寫「同時滿足兩套」的平均程式碼。歷史教訓:5/8 對 vhtt RATIO 的誤判就是試圖讓 vhyl/vhtt 兩套行為「自動分流」沒先選一條。
- **C. 新增程式碼前先讀**:該檔 exports、直接呼叫方、相關共享工具(`patterns/catalog.js` 是否已有 entry 用同一個 alternation、`patterns/computed.js`／`normalizers.js` 是否已有 helper、`mapping.js` resolver、`pattern-loader.js`)。不理解現有組織就先問;「在我看來不相關」是這個 codebase 最危險的話。歷史教訓:5/13 FreePSA orderNameFilter brief 就是因為原本沒讀到 UACR 也用 `RATIO:`,改 FreePSA pattern 時撞到 UACR。

來源:Forrest Chang 12-rule CLAUDE.md(blocktempo 2026-05-14 中文版整理,原規則 3 / 7 / 8);只挑出對應本專案實際踩過坑的條目。

### 不要做的事

- 不要手改 `mapping.js`、`normalizers.js`、`patterns-computed.js`、`dist/patterns.json`
- 不要把 `dist/` 加進 `.gitignore`，也不要改名或搬移 `dist/patterns.json`（門診外掛寫死這個網址）
- 不要在 `npm run release` 還沒通過前說「完成」
- 不要在舊 repo `hospital-lab-patterns` 改規則
- 不要刪除、重排或合併 WORKLOG.md 既有條目
- 不要把真實病人 HTML / JSON / 圖片 commit 進去
- 不要動 `manifest.json` 的 `host_permissions`（已是 `https://*/*`），
  除非真的有跨網域 fetch 需要

### 病人資料安全

- `examples/` 與 `*.real.*` 已 gitignore，不要解除
- 任何 commit 前若不確定有沒有夾帶真實資料,先
  `git diff --stat | grep -E "real|examples|chartno"`
- 院區字串（vhtt / vhyl）OK；個案 chartNo 不可 commit
