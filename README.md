<p align="center"><img src="icon128.png" width="96" alt="玉鳳台院內報告小幫手"></p>

# 玉鳳台院內報告小幫手｜hospital-lab-viewer

> **保護病患資料是本工具的前提**
> - **只在院內網路、只用醫院既有系統**：資料來源是院內 ernode 醫令查詢與 opdweb 報告頁，需填操作人員代號（OPSID）；院外或 VPN 外打不開。本工具不提供任何繞過院內權限的方式。
> - **不設伺服器、不回傳病患資料**：查過的報告只快取在**這台電腦的瀏覽器**（IndexedDB，6 小時內重用），不上傳到任何自建伺服器，沒有分析或追蹤程式。
> - **唯一固定的對外連線是下載公開規則**：每 24 小時從 GitHub 下載 `patterns.json`（判讀規則與參考值，不帶任何病患資料）。
> - **健檢影像報告翻譯預設不連網**（mock 模式）。若在健檢報告視窗改用 Gemini／Claude／OpenAI，**影像報告內文會送到該服務**；啟用前請確認符合院內資安規範。

門診打開小幫手 → 輸入病歷號（可多位）→ 一鍵產生病人衛教用的檢驗報告單（A4 橫式，彩色或黑白），異常值依本院區參考值標示。同一個入口也能開「健檢報告」批次翻譯。版本與變更見 `WORKLOG.md`。

- **報告查詢與列印**：單人或多人批次；🎨 彩色（紅＝高、藍＝低）／🖨️ 黑白（粗體＋底線／粗體＋斜體）；另有 A5 單表版型。
- **腎臟病分期**：eGFR（CKD-EPI 2021）→ CKD 分期 → KDIGO 風險 → 臺灣 CKD 分類 → 早期 CKD 收案判定；UACR／UPCR 分級。
- **肝炎、HIV 區塊**：HBsAg／Anti-HBs／Anti-HCV 定性加效價；HIV 區塊可勾選開關。
- **參考值依院區、性別、年齡與時間**：玉里與臺東試劑不同，參考值分開維護；改版前後的報告用當時的參考值判讀。
- **🩻 健檢報告**：CXR／骨密（BMD）／冠脈鈣化（CAC）／低劑量肺 CT（LDCT）報告批次整理成中文白話摘要，標出異常。
- **🏠 住民關注清單個人報告（玉里後院區，1.5.0）**：每日清單首頁（院內網路資料夾上的 HTML）點住民姓名，個人檢驗報告（`resident.html`）直接浮在姓名旁、不換頁（Ctrl+點選開新分頁）。點開當下向 ernode 抓值，每項列最近 3 次。病歷號放在連結 `#` 之後，只在這台電腦內傳給外掛頁，不會送到任何網站；開清單的瀏覽器（Chrome 或 Edge）要裝本外掛並填好 OPSID；直接雙擊檔案會用 Windows 預設的瀏覽器開，那個瀏覽器也要裝。
- **規則自動更新**：判讀規則在本 repo 的 `patterns/`，門診電腦 24 小時內自動拿到新版，**不用重新安裝外掛**；外掛程式本身改版才需要重跑下方腳本。

## 環境需求

- 院內網路可連 ernode（`http://ernode.vghb12.<院區>.gov.tw:8000`）與 opdweb 報告頁。
- Chrome 或 Edge 102 以上（Windows 10／11）。兩個瀏覽器的外掛與設定各自獨立，要用哪個就在哪個安裝。
- 操作人員代號（OPSID）。
- 可連 GitHub（下載外掛與每日規則）：`github.com`、`codeload.github.com`、`raw.githubusercontent.com`。若院內擋 GitHub，外掛仍可用內建規則，只是不會自動更新。

## 院內安裝（未封裝）

### 一鍵下載（PowerShell）
Windows「開始」→ 輸入 `powershell` → 開「Windows PowerShell」→ 把下面整段貼上（Ctrl+V 或按右鍵）→ 按 Enter。不需要系統管理員權限；Windows PowerShell 5.1（Windows 10／11 內建）即可。

腳本會：
1. 從 GitHub 下載本 repo `main` 分支最新程式（zip）。
2. 解壓到**桌面\hospital-lab-viewer**（桌面被 OneDrive 重導也找得到）。資料夾已存在就**保留同一個資料夾、只清空內容再放新檔**；確認 `桌面\hospital-lab-viewer\manifest.json` 存在，否則報錯停止。
3. 安全檢查：桌面同名資料夾若是別的東西、或是 git 開發目錄，**不刪、直接停止**。
4. 把資料夾路徑複製到剪貼簿，打開這台電腦有的 Chrome 與 Edge，並印出下一步。擴充功能頁要自己在網址列輸入（瀏覽器不允許程式代開）。

<!-- install.ps1 開始：與 scripts/install.ps1 內容相同，改一邊要同步另一邊 -->
```powershell
# 玉鳳台院內報告小幫手（hospital-lab-viewer）下載安裝/更新（Windows PowerShell 5.1 以上）：整段貼進 PowerShell 視窗後按 Enter。
# 下載 GitHub main 分支最新程式 → 桌面\hospital-lab-viewer。更新時資料夾路徑不變、只換內容（瀏覽器是從這個路徑載入外掛）。
# 不改登錄檔、不改瀏覽器設定；最後一步（載入/重新載入）需在 Chrome 或 Edge 手動按。
& {
  [Net.ServicePointManager]::SecurityProtocol = 'Tls12'
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  $repo = 'Yuchunchen/hospital-lab-viewer'
  $branch = 'main'
  $folder = 'hospital-lab-viewer'
  $marker = '院內報告小幫手'
  $ua = @{ 'User-Agent' = 'hospital-lab-viewer-install' }
  function Fail($why, $hint) {
    Write-Host ''
    Write-Host "失敗：$why" -ForegroundColor Red
    if ($hint) { Write-Host $hint -ForegroundColor Yellow }
  }
  $net = '可能是院內網路擋 GitHub：請資訊室開放 github.com、codeload.github.com、raw.githubusercontent.com，或改用可連外的電腦下載 zip（見 README「手動安裝」）。'
  $desktop = [Environment]::GetFolderPath('Desktop')
  if (-not $desktop) { Fail '找不到桌面資料夾。' '請改用 README「手動安裝」步驟。'; return }
  $dest = Join-Path $desktop $folder
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('hlv-' + [Guid]::NewGuid().ToString('N'))
  # 公司代理伺服器需要登入時，用目前 Windows 帳號
  try { [Net.WebRequest]::DefaultWebProxy.Credentials = [Net.CredentialCache]::DefaultNetworkCredentials } catch { }
  try {
    Write-Host "1/3 下載 $repo（$branch 分支）…"
    New-Item -ItemType Directory -Path $tmp -Force | Out-Null
    $zip = Join-Path $tmp "$folder.zip"
    try {
      Invoke-WebRequest -UseBasicParsing -Headers $ua -Uri "https://github.com/$repo/archive/refs/heads/$branch.zip" -OutFile $zip
    } catch { Fail "下載失敗：$($_.Exception.Message)" $net; return }
    Write-Host '2/3 解壓縮…'
    $stage = Join-Path $tmp 'unzip'
    try { Expand-Archive -LiteralPath $zip -DestinationPath $stage -Force } catch { Fail "解壓縮失敗：$($_.Exception.Message)" '請重新執行；持續發生請回報維護者。'; return }
    # GitHub 分支 zip 會多包一層 hospital-lab-viewer-main\，往下找到 manifest.json 所在層
    $root = $stage
    for ($i = 0; $i -lt 3 -and -not (Test-Path -LiteralPath (Join-Path $root 'manifest.json')); $i++) {
      $sub = @(Get-ChildItem -LiteralPath $root -Force | Where-Object { $_.Name -ne '__MACOSX' })
      if ($sub.Count -eq 1 -and $sub[0].PSIsContainer) { $root = $sub[0].FullName } else { break }
    }
    $mf = Join-Path $root 'manifest.json'
    if (-not (Test-Path -LiteralPath $mf)) { Fail 'zip 內找不到 manifest.json。' '請回報維護者。'; return }
    $man = Get-Content -LiteralPath $mf -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($man.name -notmatch $marker) { Fail "zip 內的外掛名稱是「$($man.name)」，不是$marker，未安裝。" '請回報維護者。'; return }
    $ver = $man.version
    Write-Host "3/3 放到 $dest …"
    try {
      if (Test-Path -LiteralPath $dest) {
        if (Test-Path -LiteralPath (Join-Path $dest '.git')) { Fail "$dest 是 git 工作目錄（開發用），為避免覆蓋已停止。" '門診電腦請把該資料夾改名後再執行；開發電腦請用 git pull 更新。'; return }
        $old = @(Get-ChildItem -LiteralPath $dest -Force)
        $oldName = ''
        if (Test-Path -LiteralPath (Join-Path $dest 'manifest.json')) { try { $oldName = (Get-Content -LiteralPath (Join-Path $dest 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json).name } catch { } }
        if ($old.Count -gt 0 -and $oldName -notmatch $marker) { Fail "$dest 裡已有其他檔案，不是$marker，為避免誤刪已停止。" '請確認該資料夾內容後自行清空或改名，再重新執行。'; return }
        # 保留資料夾本身（路徑 = 外掛 ID），只清空內容
        $old | Remove-Item -Recurse -Force
      } else {
        New-Item -ItemType Directory -Path $dest | Out-Null
      }
      # 先放 manifest.json：中途失敗時資料夾仍認得出是本外掛，可直接重跑
      Copy-Item -LiteralPath $mf -Destination $dest -Force
      Get-ChildItem -LiteralPath $root -Force | Where-Object { $_.Name -ne 'manifest.json' } | Copy-Item -Destination $dest -Recurse -Force
    } catch {
      $e = $_.Exception
      if ($e -is [UnauthorizedAccessException] -or $e -is [Security.SecurityException]) { Fail "沒有寫入權限：$dest" '可能是桌面被院內政策鎖定或被防毒「受控資料夾存取」阻擋，請資訊室協助。' }
      elseif ($e -is [IO.IOException]) { Fail "無法寫入 ${dest}：$($e.Message)" '請關閉開著該資料夾的檔案總管視窗後重新執行。' }
      else { Fail "無法寫入 ${dest}：$($e.Message)" }
      return
    }
    if (-not (Test-Path -LiteralPath (Join-Path $dest 'manifest.json'))) { Fail "$dest\manifest.json 不存在，安裝未完成。" '請重新執行；持續發生請回報維護者。'; return }
    $clip = ''
    try { Set-Clipboard -Value $dest; $clip = '（路徑已複製到剪貼簿）' } catch { }
    # 瀏覽器不允許從命令列打開擴充功能頁，只能先開瀏覽器，再請使用者自己輸入網址
    $names = @()
    foreach ($b in @(@('Chrome', 'Google\Chrome\Application\chrome.exe'), @('Edge', 'Microsoft\Edge\Application\msedge.exe'))) {
      $exe = @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) | Where-Object { $_ } | ForEach-Object { Join-Path $_ $b[1] } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
      if ($exe) { try { Start-Process -FilePath $exe -ArgumentList 'about:blank'; $names += $b[0] } catch { } }
    }
    Write-Host ''
    if ($names.Count -eq 0) { Write-Host '找不到 Chrome 或 Edge：請自行打開瀏覽器。' -ForegroundColor Yellow }
    Write-Host "已下載 $marker v$ver 到 $dest $clip" -ForegroundColor Green
    if ($names.Count -gt 0) { Write-Host "已打開：$($names -join '、')。要用哪個瀏覽器，就在那個瀏覽器做下面的步驟；兩個都要用就各做一次，設定也各自填。" }
    Write-Host '先在網址列輸入：Chrome 用 chrome://extensions，Edge 用 edge://extensions，按 Enter。' -ForegroundColor Cyan
    Write-Host '首次安裝：打開「開發人員模式」（Chrome 在右上角，Edge 在左側）→ 按「載入未封裝項目」（Edge 叫「載入解壓縮」）→ 貼上路徑（Ctrl+V）→「選擇資料夾」；再按工具列拼圖圖示把小幫手釘選，並到「選項」選院區、填 OPSID。'
    Write-Host '更新：在擴充功能頁找到小幫手，按「重新載入」；設定會保留。'
    Write-Host '從 1.4 或更早的版本更新：外掛 ID 會改變、設定會清空，重新載入後會多出一張 v1.5.0 卡片，舊的 1.4 卡片（已停用）請移除；再釘選新的小幫手，到「選項」選院區、填 OPSID 並儲存（只需一次）。' -ForegroundColor Yellow
  } finally {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}
```
<!-- install.ps1 結束 -->

| 腳本訊息 | 原因與處理 |
|---|---|
| 下載失敗 | 院內網路擋 GitHub。請資訊室開放 `github.com`、`codeload.github.com`、`raw.githubusercontent.com`，或在可連外的電腦下載 zip 後照下方「手動安裝」。 |
| 裡已有其他檔案，不是院內報告小幫手 | 桌面已有同名資料夾，腳本不刪；確認內容後自行清空或改名再跑。 |
| 是 git 工作目錄（開發用） | 這台是開發機，桌面放的是 git clone；請改用 `git pull` 更新，或把該資料夾改名。 |
| 沒有寫入權限 | 桌面被院內政策鎖定或防毒「受控資料夾存取」阻擋，請資訊室協助。 |
| 無法寫入（IOException） | 有檔案總管視窗開著該資料夾；關掉後重跑。 |
| 找不到 Chrome 或 Edge | 檔案已放好；自行打開瀏覽器，網址列輸入 `chrome://extensions` 或 `edge://extensions`。 |
| 「載入未封裝項目」（Edge「載入解壓縮」）反灰或不見 | 院內政策停用了開發人員模式，需資訊室協助。 |

### 載入外掛到 Chrome 或 Edge（開發人員模式）並釘選到工具列

腳本或手動解壓後，資料夾應在**桌面\hospital-lab-viewer**，裡面直接看得到 `manifest.json`。首次安裝照下列步驟（更新只需按「重新載入」，不用重做）：

| 步驟 | Chrome | Edge |
|---|---|---|
| 1. 網址列輸入後按 Enter | `chrome://extensions` | `edge://extensions` |
| 2. 打開**開發人員模式** | 右上角 | 左側選單下方（視窗較窄時先按左上角選單圖示） |
| 3. 按載入按鈕 | 左上「**載入未封裝項目**」 | 「**載入解壓縮**」 |
| 4. 選資料夾 | 左側點**桌面**，選 **hospital-lab-viewer**，按「選擇資料夾」 | 同左 |
| 5. 確認 | 出現「玉鳳台院內報告小幫手」卡片、開關為開 | 同左 |
| 6. **釘選** | 網址列右側**拼圖圖示** → 小幫手右邊的**圖釘** | 網址列右側**拼圖圖示** → 讓小幫手顯示在工具列 |

- 第 4 步要選到有 `manifest.json` 的那一層，不要再點進子資料夾。卡片顯示紅色錯誤，多半是選錯層，回到第 3 步重選。
- 兩個瀏覽器都要用時，選**同一個資料夾**，步驟和「首次設定」各做一次。
- 瀏覽器啟動時若提醒「開發人員模式的擴充功能」，關掉提醒即可，不要選停用或移除。

注意：資料夾**不要搬移、改名**。1.4.0 以前外掛 ID 由路徑決定，搬動後瀏覽器會當成新外掛，設定會不見。1.5.0 起 `manifest.json` 帶固定公鑰（`key`），外掛 ID 固定為 `jkdelklhhongdfpbpihaaakgiloijpgk`（住民清單的連結靠它）；**由 1.4.0 以前更新到 1.5.0 時 ID 會改一次，請重新到「選項」選院區、填 OPSID**，快取也會重抓。

### 首次設定
在小幫手圖示按右鍵 →「選項」：

| 欄位 | 填什麼 |
|---|---|
| 本機院區 | 按「玉里分院」或「臺東分院」，API 網址、報告表頭與判讀參考值會一起套用，**一定要選對**。首次開 popup 也會問一次。 |
| 操作人員代號（OPSID） | 自己的操作人員代號（必填） |
| 進階 | API 網址與報告表頭，一般不用改。自訂後再按一次院區按鈕即還原標準值。 |

按「儲存」。之後點小幫手圖示 → 輸入病歷號 →「報告查詢」即可。

### 手動安裝
1. 在可連外的電腦開 <https://github.com/Yuchunchen/hospital-lab-viewer> → 綠色「Code」→「Download ZIP」。
2. 解壓後會得到 `hospital-lab-viewer-main` 資料夾；把**裡面的檔案**放到 `桌面\hospital-lab-viewer`（確認該資料夾裡直接看得到 `manifest.json`）。
3. 照上面「載入外掛到 Chrome 或 Edge」與「首次設定」。

### 更新
- **規則／參考值**：不用做任何事，24 小時內自動更新。想立刻更新：開 popup，點右上角規則狀態圖示強制重抓。
- **外掛程式**：再貼一次上面那段腳本 → 到 `chrome://extensions` 或 `edge://extensions`，在小幫手卡片按「重新載入」（兩個瀏覽器都裝了就各按一次）。設定會保留；只有**從 1.4 或更早的版本更新到 1.5.0** 時要多做一次：
  1. 按「重新載入」後會多出一張 1.5.0 的新卡片，舊的 1.4 卡片變成停用；按舊卡片的「移除」（沒移除的話，重開瀏覽器後也會消失）。
  2. 重新釘選新的小幫手。
  3. 到「選項」選院區、填 OPSID 並儲存。
- **手動**：下載新 zip，把原資料夾**清空後放入新檔**（資料夾本身保留、路徑不變）→ 按「重新載入」。

### 回報問題
院區／電腦、用 Chrome 或 Edge、外掛版號（擴充功能頁的卡片上）、病歷號以外的操作步驟、截圖、F12 Console 錯誤訊息。**不要把病歷號、姓名、報告內容貼到 GitHub issue**，請私下提供。

## 開發者

判讀規則、參考值與計算值都在 `patterns/`（2026-12-23 由 [hospital-lab-patterns](https://github.com/Yuchunchen/hospital-lab-patterns) 併入，舊紀錄留在該 repo）。`dist/patterns.json`、`mapping.js`、`normalizers.js`、`patterns-computed.js` 由 `npm run release` 產生，**不要手改**。開發請用 `git clone`：從 GitHub 下載的 zip 只含外掛執行檔，不含規則原始檔與內部文件。

```powershell
# 改完 patterns\ 後（在 hospital-lab-viewer 資料夾；需要 Node.js，不必 npm install）
npm run release     # 驗證 → 參考值測試 → dist/patterns.json → 內建規則
# 開發機直接載入 git 工作目錄：chrome://extensions → 載入未封裝項目 → 選本資料夾
```

```
hospital-lab-viewer/
├── manifest.json             Chrome 擴充功能 manifest（MV3）
├── popup.html / popup.js     主入口：病歷號輸入、報告查詢、開健檢報告
├── report.js                 列印用報告單（A4 橫式、A5 單表）
├── report-viewer.html/js     列印用 iframe 檢視頁
├── lab-core.js               ernode／opdweb 抓取、IndexedDB 快取、子頁補值
├── pattern-loader.js         執行期抓 dist/patterns.json（24h 快取）
├── mapping.js                自動產生：內建規則（離線備援）
├── normalizers.js            自動產生：單位換算
├── patterns-computed.js      自動產生：eGFR、CKD 分期、肝炎等計算值
├── cxr.html / cxr.js         健檢影像報告批次翻譯
├── resident.html / .js       住民關注清單點姓名開啟的個人檢驗報告（只對 file:// 頁開放）
├── llm-translate.js          翻譯後端（mock／Gemini／Claude／OpenAI）
├── options.html / options.js 設定頁
├── scripts/install.ps1       一鍵下載腳本（與本 README 內嵌版相同）
├── patterns/                 判讀規則唯一來源（catalog、版面 manifest、計算值、參考值解析）
├── dist/patterns.json        自動產生：執行期規則快照（門診外掛從 main 抓這個檔）
├── scripts/*.js              規則驗證、參考值測試、產生 dist
├── sync-patterns.js          由 patterns/ 重產 mapping.js 等內建規則
├── docs/、PROJECT_CONTEXT.md 規則欄位說明、維護 SOP、新機器設定
├── AGENTS.md                 repo 規則（Claude、Codex 共用）
├── CLAUDE.md                 以 @AGENTS.md 匯入（Claude 專屬補充）
└── WORKLOG.md                變更紀錄（繁體中文）
```

### 其他專案要用這套規則

直接讀公開的 JSON，不需要 clone：

```
https://raw.githubusercontent.com/Yuchunchen/hospital-lab-viewer/main/dist/patterns.json
```

`catalog` 是全部檢驗項目，正規表示式存成 `{"__regex": [source, flags]}`，`normalize` 是函式名稱（見 `patterns/normalizers.js`）；欄位說明見 [docs/pattern-spec.md](docs/pattern-spec.md)。

隱私：**永遠不要 commit 真實病歷號、姓名或 API 回應**；`examples/`、`data/` 已列入 `.gitignore`。

## 授權

院內使用（Proprietary / internal use）。
