# BOOTSTRAP — 新機器啟用流程

**適用情境：** 在新的 desktop 上要做 hospital-lab-viewer 的開發/測試
（例如台東 vhtt 內網 desktop、家裡新筆電、暫時性的虛擬機等）。

**設計原則：** 用 git 同步，不依賴 Dropbox。任何兩台機器之間的同步都靠
GitHub `github.com/Yuchunchen`  的 public repo。

**2026-05-12 後** bootstrap 完最後一步:打開 Notion「🛠 開機 SOP
(vhyl ↔ vhtt 共用)」page,把它加入 bookmark / pin tab。每次 boot
Cowork 或 Claude Code 都從那裡讀當前 TODO(細節見 PROJECT_CONTEXT § 10)。

---

## Phase 0 — 確認新機器的網路前提

在動手裝任何東西之前，先在目標機器試這幾件事：

```powershell
# 1. 連得到 GitHub？（git push/pull 需要）
ping github.com
git ls-remote https://github.com/Yuchunchen/hospital-lab-viewer.git

# 2. 連得到 Anthropic？（Cowork / Claude Code 需要）
nslookup api.anthropic.com
nslookup claude.ai

# 3. 連得到該機器要測的 vhtt/vhyl 內網？
ping ernode.vghb12.<host>.gov.tw   # 替換成實際 hostname
```

**結果分支：**

- 三個都通 → Phase 1 直接走完整流程
- GitHub 不通但 Anthropic 通 → 用個人手機熱點完成 git clone，後續 push/pull
  也走熱點；或請院方 IT 加白名單
- Anthropic 不通 → 整個流程不適用，改用其他方式（USB 拷檔、本機編輯器）
- 內網 vhtt/vhyl 不通 → 走錯機器了

---

## Phase 1 — 安裝 Cowork（或 Claude Code）

至少裝其中一個。建議**兩個都裝**：Cowork 處理設計討論，Claude Code 處理多檔
重構/git。

從 Anthropic 官網下載 desktop installer，安裝後用同一個 Anthropic 帳號登入。
帳號層級的設定（plugins、connectors 部分）會自動同步；project instructions
看版本，不一定同步（所以才有本 repo 的 `docs/cowork-project-instructions.md`）。

**Claude in Chrome：** 如果要跑 SOP A（live-fetch），需要在新機器的 Chrome
裝 Claude extension 並重新跟 Cowork/Claude Code 配對 — extension 配對是
device-level，不會跨機器同步。

---

## Phase 2 — Clone repo

選一個本機資料夾（**不要選 Dropbox 或其他 sync 資料夾** — 會撞 line-ending 翻轉、
`.git/index.lock` 殘留、conflicted copy）：

```powershell
mkdir D:\self\hospital-lab
cd D:\self\hospital-lab
git clone https://github.com/Yuchunchen/hospital-lab-viewer.git
```

需要 Node.js（沒有其他相依套件）。clone 完先跑一次 `npm run release`，全綠後用
`git checkout -- .` 還原只有時間戳不同的產出檔。

過渡期（門診電腦全部更新到 1.5.0 之前）負責發布規則的那台，另外 clone
`hospital-lab-patterns`，發布方式見 `PROJECT_CONTEXT.md` § 2。

開發機上的外掛：`chrome://extensions` → 載入未封裝項目 → 選 `hospital-lab-viewer` 資料夾。

---

## Phase 3 — 設定 Cowork

1. 開 Cowork → 選 workspace folder → 指向 `D:\self\hospital-lab\hospital-lab-viewer\`
2. 開新 thread
3. 打開 Cowork 的 **Project Instructions** UI
4. 用編輯器打開 `docs/cowork-project-instructions.md`，找到
   裡面那段以 ` ``` ` 包起來的內容（從 `# Project: Hospital Lab Data System`
   開始）
5. 把那整段純文字複製貼進 Cowork Project Instructions UI（覆蓋掉原本內容
   或者第一次設定）
6. Save

**驗證：** 在 Cowork 開新 thread 問「現有強制規則有幾條」，應該回 7 條。

---

## Phase 4 — 設定 Claude Code（可選但推薦）

Claude Code 不需要手動設 project instructions — 從 repo 資料夾啟動就會自動讀
`CLAUDE.md`（匯入 `AGENTS.md`）。

---

## Phase 5 — 測試 SOP A（live-fetch pattern learning）

這一步只在新機器需要做 vhtt/vhyl 內網實測時跑。

1. Claude in Chrome 已配對 → 確認
2. 在 Claude Code 打入觸發語法：
   ```
   vhtt/[病歷號] GPT
   ```
3. 應該自動啟動 SOP A：開 ernode 頁面、抓 label、提議 regex...
4. 我會等你確認後才寫進 `patterns/catalog.js`、加 manifest、跑 release

如果 SOP 沒自動觸發，確認是從 repo 資料夾啟動，並讀 `PROJECT_CONTEXT.md` § 9。

---

## Phase 6 — 兩台機器之間的日常同步

兩台機器都 setup 完之後，日常工作流程：

```powershell
# 開工前
cd <repo>
git pull

# 改完 → Claude Code 會帶你 commit + 等你說 push → push

# 收工前確認都已 push
git status
```

**衝突避免規則：**

- 同一個 repo 同一時間只在一台機器改
- 改完立刻 push，另一台 pull 後再開始改
- TASK_BRIEF 流程只在一台機器跑（不要同時兩台都在做同一個 brief）

**如果兩台同時改了又都 push（罕見但會發生）：** GitHub 會擋第二個 push，你
需要在第二台先 pull、解 merge conflict、再 push。WORKLOG.md 的 conflict 通常
最常見（兩邊都加了當天的 entry）— 手動合併兩段。

---

## Phase 7 — 環境差異備忘

兩台 desktop 環境差異（自 2026-05-10 起兩台路徑統一、純 git 同步）：

| 項目 | vhyl（玉里 desktop） | vhtt（台東 desktop） |
|---|---|---|
| Workspace 路徑 | `D:\self\hospital-lab\` | `D:\self\hospital-lab\` |
| Sync 機制 | git only | git only |
| 內網存取 | vhyl 內網 | vhtt 內網 |
| Cowork project instructions | UI 裡（路徑統一後不再分歧） | 同 |
| Claude in Chrome 配對 | per-machine 配對 | per-machine 配對 |
| 預設 opsid | A123456789 | 同 |
| 角色 | 測試 + minor revision | 主開發 |

> 環境分工原則詳見 `PROJECT_CONTEXT.md` § 1.5。
>
> 歷史備註：vhyl 2026-05-10 之前位於 `D:\self\Dropbox\1.Project.YuLi\20251005.lab_report\`，
> 同時依賴 Dropbox + git，已知會撞 line-ending 翻轉與 .git lock 問題。已淘汰。

特別注意：**Pattern catalog 是共用的**，但 vhtt 跟 vhyl 兩家醫院的 lab 報告
格式可能略有不同。如果發現某條 pattern 在 vhtt 抓不到，依 SOP F → B 偵錯
流程；如果是 vhtt 專屬欄位 catalog 還沒有，依 SOP A 新增。

--
