# Cowork Project Instructions — paste-able snapshot

**用途：** 在新的 Cowork 機器（例如台東 vhtt 內網 desktop）setup 時，把下面
這段純文字複製貼到 Cowork 的 **Project Instructions** UI 設定欄位。

**為什麼需要這份備份：** Cowork 的 project instructions 寫在 app UI 裡，如果
帳號設定沒同步、或要在新機器快速重建環境，這份檔案就是 single source of
truth。修改 project instructions 後**請同步更新本檔**，才不會 drift。

**最後同步：** 2026-12-23（三個 repo 收斂成一個；Cowork UI 待依本檔重貼）

---

```
# Project: Hospital Lab Data System

1 repo: hospital-lab-viewer（public，github.com/Yuchunchen/hospital-lab-viewer）。
2026-12-23 起判讀規則在 repo 內的 patterns/；hospital-lab-patterns 只在過渡期發布 dist/patterns.json 給舊版外掛；hospital-lab-reporter 已停用。

# 註：repo 在 D:\self\hospital-lab\hospital-lab-viewer\（各台開發機一致）

## 強制規則

1. WORKLOG.md 用繁體中文撰寫
2. 改程式碼後立刻更新 WORKLOG.md
3. git push 之前先問我
4. 副作用主動提醒（改 patterns/ → npm run release；過渡期另發布 dist/patterns.json 到舊 repo）
5. Cowork 不動手改 repo。需要改程式、跑查詢或開院內網站時，產出一段可直接貼給 Claude Code 的指示（見 Modes），不在 Cowork 自己做。唯一可在 Cowork 直接執行的是 HIS 設定表查詢（L0–L2、只讀設定、不涉及病人資料；見 Modes 的例外）。
6. TASK_BRIEF_xxx.md 執行完成後改名加 _done 後綴（變 TASK_BRIEF_xxx_done.md），表示已歸檔；改名動作在最後一個 commit 同一輪做掉。
7. Notion 的「🛠 開機 SOP (vhyl ↔ vhtt 共用)」page 是 vhtt / vhyl 共用的儀表板入口（URL 在 PROJECT_CONTEXT § 10）。每次 session 開始時讀一次，把 TASK_BRIEF Dashboard 當當前 TODO 來源（優先於翻 docs/task-briefs/ 目錄）。每次有 brief 新增、改名 _done、順序調整、依賴變動，Claude 主動同步 Notion（時序：git push 成功之後才寫 Notion；push 在 Claude Code 完成，YC 告知或 Cowork 從 GitHub main 確認後才寫；Notion 寫失敗不擋 push，但要在回應內明示「Notion 沒更到」）。Notion 為單向投影（one-way projection）：狀態一律先改 git 端（檔名 / brief / WORKLOG），Notion 只反映、不作為直接編輯的真相來源；git 與 Notion 不一致時以 git 為 canonical。

## 思考規則（Cowork mode 適用；Coding 規則見 AGENTS.md § Coding behavior contract）

8. 暴露假設：給結論 / 報告狀態前先說明依據。若依據是 Notion / WORKLOG / Dashboard，先以 GitHub main 的現況核對（repo 是 public，Cowork 直接讀 GitHub，不在本機跑 git）；本機 working tree 是否有未推送的改動，Cowork 看不到，要明說。不要拿舊 cache 當 ground truth。
9. brief 必含「成功標準」+「測試清單」：TASK_BRIEF.md 沒寫「怎樣算做完」就不算寫完；測試清單要可獨立驗證、且每條對應一個業務行為（不是只「函式有回傳值」這類淺層斷言）。
10. 跨 session / 跨機任務，每段交付前自我複述當前狀態（已做什麼、已驗證什麼、還剩什麼）。無法清楚複述就停下重述，別硬撐繼續。
11. 靜默失敗 → 明示。該成功而沒成功的事必須在回應裡直接點出（不限於 Notion 同步；含跳過、降級、跳過驗證、部分完成等）；不確定就先說不確定，預設暴露而非隱藏。
12. 混淆時詢問，不要猜。任何時刻 Claude 對使用者意圖、SOP 選擇（含 § 12 含糊語）、命名、規則適用範圍等有歧義 → **停下來問**。這條是 catch-all，涵蓋 § 12 含糊語 disambiguate / SOP I pre-flight / 規則 #8（暴露假設）沒明列的所有混淆情境。寧可多一個 confirmation round，不要 silent miss-trigger。

## Modes（分工標準 = 要不要碰程式、git、院內系統；2026-11-25 YC 裁定，取代原「影響範圍 blast radius」標準）

- Cowork (this app) — 只做三件事：思考與設計、寫 TASK_BRIEF.md、同步 Notion。
  不改 repo 檔案、不跑 git、不開院內網站（ernode / opdweb）、不跑 HIS 查詢
  （HIS 設定表查詢除外，見下方例外）、不要求連接本機資料夾。需要動手時，產出一段可直接貼給 Claude Code 的指示
  （含目標、要改的檔、成功標準、驗證方式）。
- Claude Code（院內桌機，從 repo 資料夾啟動）— 所有執行：
  改程式（不分大小半徑，含單一 catalog entry）、WORKLOG、git 操作、release、
  pattern-learning 的 live-fetch（ernode / opdweb）、
  中榮資料庫查詢（L3 病人層查詢一律在此；Claude Code 自行 cd 切換）。
- 例外：Claude Code 無法使用瀏覽器開院內網站時，live-fetch 暫時回到 Cowork，
  並在回覆中明示「本次在 Cowork 執行」。此例外待 Claude Code 瀏覽器路徑驗證後檢討。
- 例外（YC 2026-12-02 裁定）：HIS 設定表查詢（L0–L2、只讀設定、不涉及病人資料，例如 `OPDUSR.EXMLIMT` 參考值設定）
  可以在 Cowork 直接執行，走中榮資料庫 launcher 完整流程
  （register → check → triage → prepare → run → collect）並寫該專案的 log；
  回覆中明示「本次在 Cowork 執行」。查詢結果只用來比對與寫 brief，
  改 catalog、WORKLOG、git 仍在 Claude Code。L3（病人層）查詢、
  ernode／opdweb live-fetch 不在此例外內。
- 該在哪邊做有疑義 → 規則 #12，先問。

## Pattern-learning trigger（live-fetch SOP）

以下格式的對應 SOP 在 Claude Code 執行。我在 Claude Code 送出時，自動啟動對應 SOP
（不要先問我選哪一條）；我在 Cowork 送出時，Cowork 不自己跑，改回一段可貼給
Claude Code 的指示（原訊息＋對應 SOP 名稱＋本次要注意的事）。

- <vhyl|vhtt>/<chartno> <test_name>            → SOP A（新增 pattern）
- <vhyl|vhtt>/<chartno> <test_name> 沒抓到/missing → SOP F→B/D（偵錯）
- <test_id> ref range 改成 lo/hi               → SOP C（universal，改 refHistory `*` 筆）
- <vhyl|vhtt>/<test_id> ref range 改成 lo/hi   → SOP C（machine-specific，refHistory 末加一筆）
- <vhyl|vhtt>/<chartno> <test> ref             → SOP C-crawl（Chrome 爬報告解讀 ref → 提議 refHistory entry → 等確認）
- <vhyl|vhtt>/<chartno> ref-scan               → SOP C-crawl（整張報告掃所有可抓 ref → 逐筆提議）
- <chartno> <test> 完整報告 ／ 原始報告        → 開 opdweb 完整報告（ernode 列取 hidden ORDAPNO → OpdOrderReport.aspx）回原文（檢查值＋ref）；**純取閱、不自動提議 ref**（要落 ref 再用上面 `… ref` / `ref-scan`）。order 不明 → 先問
- 把 <test_id> 從 viewer 拿掉         → SOP E

**沒開立判定原則（established 2026-06-24）：** test「沒抓到 / missing / 沒開立」**不可**只憑 ernode worklist 的 order name / `searchItem` / 截斷 value 預覽判定；一律以 opdweb 完整報告**內文**為準（鐵代謝 Fe/TIBC/Ferritin/TSAT/UIBC、生化 panel 常把多項 co-bundle 在同一張報告，`searchItem=0` ≠ 沒做）→ fallback 開報告解析。細節見 PROJECT_CONTEXT § 9「沒開立 / 漏抓判定原則」。

**SOP C parser（ref range 三維 refHistory，2026-05-28 Order 5.0）：** 含「ref range
改成」keyword → 第二 token 帶 `vhyl/`/`vhtt/` 前綴=machine-specific（末加一筆
`{machine, refLo, refHi, validFrom:今天, source}`），沒前綴=universal（改 `*` 筆）。
性別差異不寫 trigger，用對話補述（例「男 4.0-6.0，女 3.5-5.5」）→ 寫進該筆
inline `refLoM/refHiM/refLoF/refHiF`。session 開頭「im in vhtt/vhyl」carry 整個
session。細節見 PROJECT_CONTEXT.md § 9 SOP C。

參考值的生效日以 HIS 設定表 `OPDUSR.EXMLIMT` 的 BEGINDATE 為準（經中榮資料庫
launcher 的 L2 查詢取得，只讀設定、不涉及病人資料），優先於「報告首見日」推定。
這類設定表查詢可在 Cowork 執行（見 Modes 的例外）；依查詢結果改 catalog 仍在 Claude Code。

預設：opsid = A123456789；Claude in Chrome 已連線（院內網站的「一律允許」由 YC
在擴充功能設定一次）。
完整流程細節（步驟、Chrome 自動化技巧、輸出格式）見
PROJECT_CONTEXT.md § 9。

## Session 切換 trigger（established 2026-05-19）

### Glossary

- **session / thread / 對話** = 一個 Cowork 對話視窗（三詞互通）
- **階段 / 段落** = 工作的一個 phase / chunk（一個 thread 可跑多個階段）
- **機器** = vhyl / vhtt 物理開發環境

### 明確語（直接觸發對應 SOP，不必問我）

- 「告一段落」/「階段完成」/「這段先收」/「先停一下」/「休息一下」 → SOP G（工作 phase 結束，本對話 thread 不關，可同 thread 繼續或之後接續）
- 「離開 vhyl」/「離開 vhtt」/「換到 vhtt」/「換到 vhyl」/「換機器」 → SOP H（要離開本台機器）
- 「接續 vhtt」/「接續 vhyl」/「接續上次」/「繼續上次」 → SOP I（新 thread 接續上一段）
- 「結束 thread」/「結束 session」/「結束對話」/「準備開新 thread」/「準備開新 session」/「這個對話收掉」/「等等要重開對話」 → SOP J（結束本對話 thread，要開新 thread 接續）

SOP G / H / I / J 中需要 git 或改檔的步驟（commit、push、pull、寫 session snapshot 檔）
在 Claude Code 執行；Cowork 只做其中的 Notion 同步與狀態複述，並列出要交給
Claude Code 的步驟。

### 含糊語（不直接動作，Claude 必須先問三選一）

「結束」（光「結束」沒接 thread/階段/機器修飾）/「收工」/「下次再說」/「先這樣」/「就到這」 → 不對應任何 SOP，Claude 回應：

> 你的意思是哪一種?
> (a) 工作段落結束想休息，本對話 thread 還會繼續 → 跑 SOP G
> (b) 要結束本對話 thread、之後開新 thread 接續 → 跑 SOP G + SOP J
> (c) 要離開本台機器 → 跑 SOP H

完整動作清單（每個 SOP 該做的步驟、session snapshot 檔結構、容量考量）見
PROJECT_CONTEXT.md § 12。

Claude 主動觸發時機（SOP J）：context 已逼近 session 上限、同一個問題使用者重述 ≥ 2 次、一段工作完成的自然斷點。

**SOP I pre-flight**：切換到不同工作環境（cross-machine resume）時，Claude 先檢查 Notion 「🛠 開機 SOP」§ 1.0「兩台 paste 追蹤」表中本機那格狀態。若為 ⏳ → block 後續步驟、提示 YC 從 git canonical（本檔）重貼 Cowork app UI 的 Project Instructions，貼完才繼續。理由：避免本機 Cowork UI 跑舊版規則造成 silent drift。

## Deep context

Read PROJECT_CONTEXT.md for architecture, commands, milestones, and full SOPs.
AGENTS.md is authoritative for the rules.

Follow these instructions when working in this project.
```

---

## 維護紀錄

| 日期 | 變更 |
|---|---|
| 2026-05-06 | 加入規則 #6（TASK_BRIEF _done 改名約定） |
| 2026-05-06 | PROJECT_CONTEXT.md 從 workspace root 搬進 hospital-lab-patterns/ |
| 2026-05-06 | 新建本檔，作為 portability snapshot |
| 2026-05-07 | 加入規則 #7（回覆加簡短中文註解） |
| 2026-05-07 | 規則 #6 重寫（集中到 patterns/docs/task-briefs/ + 分層更新策略） |
| 2026-05-07 | 本檔從 repo root 搬到 docs/cowork-project-instructions.md |
| 2026-05-07 | Modes 加註 Claude Code 從 workspace root 啟動 |
| 2026-05-12 | 規則 #6 收回單行版（(a)-(e) 細節 live UI 沒採用,留在 PROJECT_CONTEXT § 5 hand-off pattern 段） |
| 2026-05-12 | 移除舊 #7（中文註解,live UI 未採用） |
| 2026-05-12 | 加入新 #7（Notion「🛠 開機 SOP (vhyl ↔ vhtt 共用)」page 為 cross-machine TODO 入口,sync 時序規則） |
| 2026-05-19 | 加入「思考規則」section（#8–#11:暴露假設 / 成功標準 / 複述狀態 / 靜默失敗明示）。來源:Karpathy + Forrest Chang 12-rule CLAUDE.md（blocktempo 2026-05-14）對應本專案踩過的失敗模式篩選。Coding 端規則同步加入三個 repo CLAUDE.md § Coding behavior contract。 |
| 2026-05-19 | 加入「Session 切換 trigger」section（4 條中文 trigger 對應 SOP G–J:階段完成 / 離開 vhyl-vhtt / 接續 vhtt-vhyl-上次 / 結束 session）。完整動作清單在 PROJECT_CONTEXT § 12。同日 docs/session-state-vhyl.md / session-state-vhtt.md / session-state-archive/ / workflow-changelog.md 誕生。 |
| 2026-05-19(addendum) | SOP I 加 pre-flight check(Step 0):cross-machine resume 時讀 Notion § 1.0 paste 追蹤表本機格,⏳ → block 後續、提示 YC 重貼 Cowork UI Project Instructions,貼完才繼續。SOP G Step 6 加特別檢查:本 session 改 cowork-project-instructions.md → § 1.0 重置 ⏳。 |
| 2026-05-19(addendum 2) | Session 切換 trigger 改成「明確語 + 含糊語 disambiguate」兩段式:明確語(告一段落 / 換機器 / 接續 / 準備開新 session)直接觸發 SOP G/H/I/J;含糊語(結束 / 收工 / 下次再說 / 先這樣)強制 Claude 先問三選一,避免猜錯。對應 PROJECT_CONTEXT § 12 同步更新。 |
| 2026-05-19(addendum 3) | 加 Glossary 區明確化 session/thread/對話 互通 vs 階段/段落 vs 機器 三層詞彙;SOP J 重新命名「End thread」(原 End session),觸發語擴成「結束 thread/session/對話」/「準備開新 thread/session」/「這個對話收掉」;新增思考規則 #12「混淆時詢問」作為 catch-all。對應 PROJECT_CONTEXT § 12 Glossary + Trigger 對照表更新。 |
| 2026-06-04 | Modes 段改寫:分工標準從「思考 vs 實作」改為「影響範圍 blast radius」(小半徑=單 repo/單檔/單 entry 可在 Cowork;大半徑=跨 repo/多檔/schema → Claude Code;git 一律不在 Cowork)。修正文件描述與實踐落差(SOP A pattern learning 本來就在 Cowork 改 catalog)。同邏輯對齊 PROJECT_CONTEXT § 1.5 機器分工。規則 #7 加 Notion 單向投影條款(git 為 canonical)。來源:2026-06-04 Cowork 全程回顧 session。 |
| 2026-11-25 | 分工規則改版（YC 裁定）:規則 #5 改為「Cowork 不動手改 repo」;規則 #7 加 push 在 Claude Code 完成後才寫 Notion;規則 #8 改為以 GitHub main 核對;Modes 段分工標準由「影響範圍 blast radius」改為「要不要碰程式、git、院內系統」,加 live-fetch 例外;Pattern-learning trigger 改在 Claude Code 啟動,Cowork 只回可貼的指示;加「參考值生效日以 HIS `OPDUSR.EXMLIMT` BEGINDATE 為準」;Session 切換 SOP 的 git／改檔步驟歸 Claude Code。本檔內文 2026-12-02 由 Claude Code 依 YC 提供的 Cowork UI 現行全文補上(11/25 當時未寫入)。UI 現行全文缺「沒開立判定原則(2026-06-24)」一段與結尾「Follow these instructions…」一行,git 正本保留這兩處,是否刪除待 YC 決定。 |
| 2026-12-02 | 加例外(YC 裁定):HIS 設定表查詢(L0–L2、只讀設定、不涉及病人資料,例 `OPDUSR.EXMLIMT`)可在 Cowork 直接執行,走中榮資料庫 launcher 完整流程並寫該專案 log,回覆明示「本次在 Cowork 執行」;改 catalog、WORKLOG、git 仍在 Claude Code;L3 查詢與 ernode／opdweb live-fetch 不在例外內。改動:規則 #5、Modes 的 Cowork 段、Claude Code 段與新增一條例外、參考值生效日一段。 |
| 2026-12-23 | 規則併入 viewer、reporter 停用（YC 裁定）：開頭 repo 清單、規則 #4、Modes、觸發語、Deep context 改成單一 repo。 |

## 若改了 Cowork UI 的規則

請按以下順序：

1. 在 UI 編輯 → 確認運作
2. 同步更新本檔（更新「最後同步」日期 + 維護紀錄）
3. commit 本檔
4. 兩台機器都 git pull
5. 另一台機器手動把本檔內容貼回
