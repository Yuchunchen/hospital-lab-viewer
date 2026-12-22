'use strict';

// ════════════════════════════════════════════════════════════════════════════
// lab-core.js — Shared utilities for popup.js (Tab 1 報告) 與
// dashboard.js (Tab 2 篩檢 Dashboard，獨立視窗)。
//
// 內容：CONFIG / loadConfig、splitChartInput / formatChartNo、
// parseOrdersPage / fetchAllOrders / fetchIncremental、
// IndexedDB (records / enrichCache / registry)、
// buildSubpageUrl / fetchSubpageText / enrichMissingValues、loadData、
// registry add/list/remove。
//
// 兩個入口都先載 lab-core.js，再載自己的 UI 檔。所有函式以 var/function 宣告
// 為 global,popup.js / dashboard.js 直接使用。
// ════════════════════════════════════════════════════════════════════════════

// ─── Config ───────────────────────────────────────────────────────────────────
var CONFIG = {
  BASE_URL:        '',   // loaded from chrome.storage.sync
  OPSID:           '',   // loaded from chrome.storage.sync
  REPORT_TITLE:    '',   // loaded from chrome.storage.sync
  ENDPOINT:        '/order/get_lab_orders',
  CACHE_TTL_MS:    6 * 60 * 60 * 1000,   // 6 hours
  LAB_MONTHS_BACK: 12,
};

// ─── 院區設定 ────────────────────────────────────────────────────────────────
// 選院區（currentMachine）就決定 API 網址、報告表頭與參考值，三者不會對不上。
// currentMachine 存 storage.local（每台電腦各自設定）；baseUrl／reportTitle 存
// storage.sync，只在使用者另外自訂時才有值。
var SITES = {
  vhtt: { label: '臺東分院 (vhtt)', baseUrl: 'http://ernode.vghb12.vhtt.gov.tw:8000', reportTitle: '臺北榮民總醫院臺東分院門診報告' },
  vhyl: { label: '玉里分院 (vhyl)', baseUrl: 'http://ernode.vghb12.vhyl.gov.tw:8000', reportTitle: '臺北榮民總醫院玉里分院門診報告' },
};

// 使用者自訂值；空白或等於任一院區的標準值 → ''（一律跟著院區走，舊版存下的
// 標準值、或 storage.sync 從另一院電腦同步來的標準值也不會蓋過本機院區）。
function customSetting(field, value) {
  const v = String(value || '').trim();
  return v && !Object.values(SITES).some(s => s[field] === v) ? v : '';
}

function loadConfig() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['currentMachine'], (local) => {
      chrome.storage.sync.get(['baseUrl', 'opsid', 'reportTitle'], (result) => {
        // 還沒選院區：沿用舊設定的 API 網址推定，再沒有才用臺東。
        const site = SITES[local && local.currentMachine]
          || Object.values(SITES).find(s => s.baseUrl === result.baseUrl)
          || SITES.vhtt;
        CONFIG.BASE_URL     = customSetting('baseUrl', result.baseUrl) || site.baseUrl;
        CONFIG.OPSID        = result.opsid || '';
        CONFIG.REPORT_TITLE = customSetting('reportTitle', result.reportTitle) || site.reportTitle;
        resolve();
      });
    });
  });
}

// ─── Machine source (vhtt / vhyl) ──────────────────────────────────────────────
// resolveRef() needs to know which physical machine this install belongs to so
// it can read machine-specific reference ranges (refHistory). Per
// TASK_BRIEF_ref_range_machine_time_dim §3.1 the value comes from THIS install's
// chrome.storage.local (NOT from the lab order), set once via a first-run prompt.
// Cached here so synchronous render code (valueStyle / renderLabCell) can read it.
// When unset, getMachineSource() returns null → resolveRef matches only the '*'
// universal ref (= zero regression), so a missing first-run never breaks colouring.
var CURRENT_MACHINE = null;

function loadMachineSource() {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get(['currentMachine'], (r) => {
        CURRENT_MACHINE = (r && (r.currentMachine === 'vhtt' || r.currentMachine === 'vhyl'))
          ? r.currentMachine : null;
        resolve(CURRENT_MACHINE);
      });
    } catch (_) { resolve(null); }
  });
}

function getMachineSource() { return CURRENT_MACHINE; }

function setMachineSource(m) {
  return new Promise((resolve) => {
    if (m !== 'vhtt' && m !== 'vhyl') { resolve(false); return; }
    CURRENT_MACHINE = m;
    // 存好後重讀 CONFIG，API 網址與表頭立即換成該院區的。
    try { chrome.storage.local.set({ currentMachine: m }, () => loadConfig().then(() => resolve(true))); }
    catch (_) { resolve(true); }
  });
}

// ─── Split Input Into Multiple IDs ───────────────────────────────────────────
// Two modes (auto-detected):
//   1. TABULAR PASTE (lines contain tabs) → column roles are auto-detected from
//      the first ≤3 tab rows, ORDER-AGNOSTIC (欄位順序可能互換, 2026-06-26):
//        • chartno column = the column whose sampled cells all match the chart-
//          number pattern (1–9 digits + 1 letter, e.g. 000000123X).
//        • visitSerial column = an integer column whose values DIFFER across the
//          sampled rows. Tie-break (多欄都變動時): col 6 (index 5) preferred,
//          else leftmost candidate. Needs ≥2 sampled rows — a single tabular
//          row yields visitSerial = null (YC 2026-06-26 拍板).
//      Replaces the old hard-coded col-5 chartno / col-1 serial assumption;
//      handles the new col-3 chartno / col-6 serial layout and future swaps.
//      Detection failure (no chartno-pattern column) → that line falls through
//      to free-form, so valid chartno cells are still recovered downstream.
//   2. FREE-FORM (no tabs): split on comma, semicolon, pipe, or whitespace;
//      visitSerial = null.
// Returns: Array<{chartno: string, visitSerial: string|null}>
function detectTabularColumns(rows) {
  // rows: Array<string[]> of trimmed cells (tab-containing lines, ≤3 sampled).
  const CHARTNO_CELL_RE = /^\d{1,9}[A-Za-z]$/;   // 9碼(含補零前)+ 1 字母
  const INT_CELL_RE     = /^\d+$/;
  const nCols = Math.max(...rows.map(r => r.length));

  // chartno 欄:該欄所有非空 sampled cell 都符合病歷號 pattern,取最左。
  let chartCol = -1;
  for (let c = 0; c < nCols; c++) {
    const cells = rows.map(r => (r[c] || '').trim()).filter(Boolean);
    if (cells.length && cells.every(v => CHARTNO_CELL_RE.test(v))) { chartCol = c; break; }
  }

  // serial 欄:整數且各列不同(需 ≥2 列才能比對「上下列不一樣」)。
  let serialCol = -1;
  if (rows.length >= 2) {
    const candidates = [];
    for (let c = 0; c < nCols; c++) {
      if (c === chartCol) continue;
      const cells = rows.map(r => (r[c] || '').trim()).filter(Boolean);
      if (cells.length < 2) continue;
      if (!cells.every(v => INT_CELL_RE.test(v))) continue;
      if (new Set(cells).size > 1) candidates.push(c);
    }
    if (candidates.includes(5)) serialCol = 5;            // 第6欄優先
    else if (candidates.length) serialCol = candidates[0]; // 否則取最左
  }
  return { chartCol, serialCol };
}

function splitChartInput(raw) {
  const tokens = [];
  const lines = (raw || '').split(/\r?\n/).filter(l => l.trim());
  const tabRows = lines.filter(l => l.includes('\t'))
                       .slice(0, 3)
                       .map(l => l.split('\t').map(s => s.trim()));
  const { chartCol, serialCol } = tabRows.length
    ? detectTabularColumns(tabRows)
    : { chartCol: -1, serialCol: -1 };

  lines.forEach(line => {
    if (line.includes('\t') && chartCol >= 0) {
      const cells = line.split('\t').map(s => s.trim());
      const chartno     = cells[chartCol] || '';
      const visitSerial = (serialCol >= 0 ? cells[serialCol] : '') || null;
      if (chartno) tokens.push({ chartno, visitSerial });
      return;
    }
    // Free-form line (no tabs, or tabular detection failed for this paste).
    line.split(/[,;|\s]+/).forEach(t => {
      const s = t.trim();
      if (s) tokens.push({ chartno: s, visitSerial: null });
    });
  });
  return tokens;
}

// ─── Chart Number Formatting ──────────────────────────────────────────────────
// API requires exactly 9 digits + 1 uppercase letter, e.g. "000000123X"
function formatChartNo(raw) {
  const s = raw.trim();
  if (!s) throw new Error('Please enter a chart number.');
  const last = s[s.length - 1];
  if (!/[a-zA-Z]/.test(last)) throw new Error('Chart number must end with a letter (e.g. 123X).');
  const letter = last.toUpperCase();
  const digitStr = s.slice(0, -1).replace(/\D/g, '');
  if (!digitStr) throw new Error('No digits found before the letter.');
  if (digitStr.length > 9) throw new Error('Too many digits — maximum 9 before the letter.');
  return digitStr.padStart(9, '0') + letter;
}

// ─── Date Utilities ───────────────────────────────────────────────────────────
function parseDateResdttm(str) {
  if (!str || str.length < 8) return null;
  const y = +str.slice(0, 4), m = +str.slice(4, 6) - 1, d = +str.slice(6, 8);
  if (!y || !m || !d) return null;
  return new Date(y, m, d);
}

function parseDateTaiwan(str) {
  if (!str) return null;
  const match = str.match(/^(\d+)\/(\d+)\/(\d+)/);
  if (!match) return null;
  return new Date(+match[1] + 1911, +match[2] - 1, +match[3]);
}

// ─── Patient Info Extraction ──────────────────────────────────────────────────
function parsePatientInfo(doc, chartno) {
  const headerText = doc.querySelector('table.Header')?.textContent || '';
  const rest = chartno ? headerText.split(chartno)[1] || '' : headerText;
  const m = rest.match(/\s+(.+?)\s+([MF])\s+(\d+)\s*歲/);
  if (!m) return null;
  return {
    chartno,
    name:   m[1].trim(),
    gender: m[2] === 'M' ? '男' : '女',
    age:    m[3],
  };
}

// ─── Imaging report cleaning（共用：popup imaging row + cxr.js 健檢視窗） ──────
// master orders page `cells[2].textContent` 與 ernode 子頁面 textContent 同格式：
// letterhead + 表頭欄位行 + 「報告內容：」分隔 + `>` 標記的 finding/impression。
// cells[2].textContent 既已把 hidden + visible 全部 concat 抓進來,本組函式對既
// 有的字串套 cleaning,把 letterhead+表頭去掉只留 body —— 不另抓 hidden、不 fetch
// 子頁面。三層：
//   ① 主路徑：取「報告內容：」之後 free text（表頭天然被排除）
//   ② 備援：無分隔線時（BMD/CAC/LDCT 格式可能不同）逐行去掉已知表頭欄位行
//   ③ 通用清理：免責聲明 box / LDCT 協議括號 / 檢查項目碼行 / 稽核表單 / 空行收斂
// 從 cxr.js 抽出（原 cxrExtractReportText + cxrStripHeaderLines + cxrCleanReportText），
// 行為一致；cxr.js 與 popup.js 皆 call cleanImagingReport(rawText)。
var IMAGING_HEADER_LABELS = [
  '索引號', '姓名', '姓 名', '性別', '性 別', '科別', '科 別',
  '判讀醫師', '簽收時間', '報告時間', '申請序號', '檢查項目', 'IMPRESSION',
];

function stripImagingHeaderLines(text) {
  return text.split(/\r?\n/).filter(line => {
    const t = line.trim();
    if (!t) return false;
    const compact = t.replace(/\s/g, '');
    return !IMAGING_HEADER_LABELS.some(lbl => {
      const l = lbl.replace(/\s/g, '');
      return compact.startsWith(l) || t.startsWith(lbl);
    });
  }).join('\n');
}

// 報告內容清理：刪掉常見的免責聲明 box、LDCT 協議說明、檢查項目碼行、ernode 稽核
// 表單,這些不是臨床 findings（送 LLM 翻譯只會浪費 token 且干擾摘要,popup 顯示也雜）。
function cleanImagingReportText(text) {
  let t = text || '';
  // a) 免責聲明 box（box-drawing 字元行 / 敬告 / 請病患妥為保管）
  t = t.replace(/[┌┐└┘│─]+.*\n?/g, '');
  t = t.replace(/.*敬告.*\n?/g, '');
  t = t.replace(/.*請病患妥為保管.*\n?/g, '');
  // b) LDCT 協議說明（整段括號內）
  t = t.replace(/\(The low dose protocol[\s\S]*?evaluation\.\)\s*/g, '');
  // c) 檢查項目碼行（"檢查項目：15001010 CHEST PA or AP (TT)" 等）
  t = t.replace(/檢查項目：\d+\s+.*?(?:\n|$)/g, '');
  // e) 病歷稽核表單（ernode 子頁面存取紀錄，非報告內容）
  const auditKeywords = [
    '名稱','病人詢問病情','病歷稽核','病歷審查','司法查案',
    '保險公司查詢','系統稽核','病患申請','健保需求','教學研究',
    '病歷複製','公文回覆','用藥申請','查詢原因',
    '本科臨床處置決策','他科醫師會診'
  ];
  const auditRe = new RegExp(
    '^\\s*(' + auditKeywords.join('|') + '|其他[：:]?.*?)\\s*$', 'gm'
  );
  t = t.replace(auditRe, '');
  // f) 只含空白字元的行（spaces/tabs）→ 刪除
  t = t.replace(/^\s+$/gm, '');
  // d) 連續空行收斂（2+ → 無空行）
  t = t.replace(/\n{2,}/g, '\n');
  return t.trim();
}

function cleanImagingReport(rawText) {
  if (!rawText) return '';
  let body;
  const m = rawText.match(/報告內容[：:]\s*([\s\S]*)/);
  if (m) body = m[1];
  else   body = stripImagingHeaderLines(rawText);
  // 去掉尾端可能的版面雜訊
  body = body.split(/列印日期|報告醫師|登打人員|頁次/)[0];
  // 以 `>` 標記切行（DOMParser textContent 可能把換行壓掉,故優先用 >）
  const segs = body.split(/\s*>\s*/).map(s => s.trim()).filter(Boolean);
  const joined = segs.length > 1
    ? segs.join('\n')
    : body.split(/\r?\n/).map(s => s.trim()).filter(Boolean).join('\n');
  // extraction 後再清理免責聲明 / 協議說明 / 檢查項目碼行
  return cleanImagingReportText(joined);
}

// ─── HTML Parsing ─────────────────────────────────────────────────────────────
function parseOrdersPage(html, chartno) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const grid = doc.querySelector('table.Grid');
  if (!grid) return { orders: [], nextUrl: null, total: 0, patientInfo: null };
  const patientInfo = parsePatientInfo(doc, chartno);

  const orders = [];

  grid.querySelectorAll('tr.Row').forEach(row => {
    if (row.cells.length < 6) return;

    const h = name => row.querySelector(`input[name="${name}"]`)?.value?.trim() || '';

    orders.push({
      ordseq:      h('ORDSEQ'),    // O91114471OR0006
      comKey:      h('COM_KEY'),   // OPD 13461829
      ordapno:     h('ORDAPNO'),   // 13461829
      resdttm:     h('RESDTTM'),   // 20260414203800 (Gregorian)
      pfcode:      h('PFCODE'),    // 90111100
      ordType:     h('ORDTYPE'),   // LAB | RAD

      orderName:   row.cells[0]?.textContent.trim() || '',
      status:      row.cells[1]?.textContent.trim() || '',
      reportText:  row.cells[2]?.textContent.trim() || '',
      dept:        row.cells[3]?.textContent.trim() || '',
      orderDate:   row.cells[4]?.textContent.trim() || '',
      receiveDate: row.cells[5]?.textContent.trim() || '',
    });
  });

  let nextUrl = null;
  doc.querySelectorAll('a').forEach(a => {
    if (a.textContent.trim() === '>>' && !nextUrl) {
      const href = a.getAttribute('href');
      nextUrl = href ? CONFIG.BASE_URL + href : null;
    }
  });

  const footerText = doc.querySelector('tr.Footer')?.textContent || '';
  const totalMatch = footerText.match(/總筆數：(\d+)/);
  const total = totalMatch ? +totalMatch[1] : 0;

  return { orders, nextUrl, total, patientInfo };
}

// ─── Fetch All Pages ──────────────────────────────────────────────────────────
async function fetchAllOrders(chartno, onProgress) {
  let url = `${CONFIG.BASE_URL}${CONFIG.ENDPOINT}?chartno=${chartno}&opsid=${CONFIG.OPSID}`;
  const all = [];
  let page = 0, total = 0, patientInfo = null;

  while (url) {
    page++;
    if (page > 50) break;

    const resp = await fetch(url, { credentials: 'omit' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status} — server error`);
    const html = await resp.text();

    const { orders, nextUrl, total: t, patientInfo: pi } = parseOrdersPage(html, chartno);
    if (page === 1) { if (t) total = t; if (pi) patientInfo = pi; }
    all.push(...orders);

    if (onProgress) onProgress(all.length, total || '?');
    if (!nextUrl || (total && all.length >= total)) break;
    url = nextUrl;
  }

  return { orders: all, total, patientInfo };
}

// ─── Incremental Fetch (stable-frontier) ─────────────────────────────────────
// ernode 回傳 newest-first;簽收的報告 immutable,只有 `未執行` 會變狀態。
// 一旦碰到「整頁皆已知且狀態未變」就可以停。
async function fetchIncremental(chartno, cachedOrders, onProgress) {
  const knownMap = new Map();
  cachedOrders.forEach((o, i) => knownMap.set(o.ordseq, { idx: i, status: o.status }));

  const newOrders = [];
  let url = `${CONFIG.BASE_URL}${CONFIG.ENDPOINT}?chartno=${chartno}&opsid=${CONFIG.OPSID}`;
  let page = 0, total = 0, patientInfo = null;

  while (url) {
    page++;
    if (page > 50) break;

    const resp = await fetch(url, { credentials: 'omit' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status} — server error`);
    const html = await resp.text();
    const { orders, nextUrl, total: t, patientInfo: pi } = parseOrdersPage(html, chartno);
    if (page === 1) { if (t) total = t; if (pi) patientInfo = pi; }

    let allKnown = true;
    for (const order of orders) {
      const known = knownMap.get(order.ordseq);
      if (!known) {
        newOrders.push(order);
        allKnown = false;
      } else if (known.status !== order.status) {
        cachedOrders[known.idx] = order;
        allKnown = false;
      }
    }

    if (onProgress) onProgress(cachedOrders.length + newOrders.length, total || '?');
    if (allKnown || !nextUrl) break;
    url = nextUrl;
  }

  const merged = newOrders.concat(cachedOrders);
  return { orders: merged, total, patientInfo, pagesChecked: page };
}

// ─── IndexedDB Cache ──────────────────────────────────────────────────────────
// DB_VER bump 4 → 5 (2026-05-21): 加 `registry` store 給 Dashboard 個案管理用。
// DB_VER bump 5 → 6 (2026-05-21): 加 `cxrTranslations` store 給健檢 CXR Tab
//   存 LLM 翻譯結果（key = ordapno;value 帶 provider/model 以便換後端時失效）。
// 既有 STORE / ENRICH_STORE / REGISTRY_STORE 不動;onupgradeneeded 用
// if (!contains) 寫法,任何舊版本升上來都會補建欠缺的 store。
var DB_NAME      = 'LabViewerCache';
var DB_VER       = 6;
var STORE        = 'records';
var ENRICH_STORE = 'enrichCache';
var REGISTRY_STORE = 'registry';
var CXR_TX_STORE = 'cxrTranslations';
var _db = null;

// 兩院的病歷號與 ordapno 各自編號、可能相同，快取鍵要帶 API 網址才不會混到另一院。
function siteKey(id) { return `${CONFIG.BASE_URL}|${id}`; }

function openDB() {
  if (_db) return Promise.resolve(_db);
  return new Promise((res, rej) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE))
        db.createObjectStore(STORE, { keyPath: 'key' });
      if (!db.objectStoreNames.contains(ENRICH_STORE))
        db.createObjectStore(ENRICH_STORE, { keyPath: 'ordapno' });
      if (!db.objectStoreNames.contains(REGISTRY_STORE))
        db.createObjectStore(REGISTRY_STORE, { keyPath: 'chartno' });
      if (!db.objectStoreNames.contains(CXR_TX_STORE))
        db.createObjectStore(CXR_TX_STORE, { keyPath: 'ordapno' });
    };
    req.onsuccess = () => { _db = req.result; res(_db); };
    req.onerror   = () => rej(req.error);
  });
}

async function cacheGet(key) {
  const db = await openDB();
  return new Promise((res, rej) => {
    const r = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    r.onsuccess = () => res(r.result || null);
    r.onerror   = () => rej(r.error);
  });
}

async function cachePut(key, payload) {
  const db = await openDB();
  return new Promise((res, rej) => {
    const r = db.transaction(STORE, 'readwrite').objectStore(STORE)
                .put({ key, payload, ts: Date.now() });
    r.onsuccess = () => res();
    r.onerror   = () => rej(r.error);
  });
}

async function enrichCacheGet(ordapno) {
  if (!ordapno) return null;
  const db = await openDB();
  return new Promise((res, rej) => {
    const r = db.transaction(ENRICH_STORE, 'readonly').objectStore(ENRICH_STORE).get(siteKey(ordapno));
    r.onsuccess = () => res(r.result ? r.result.text : null);
    r.onerror   = () => rej(r.error);
  });
}

async function enrichCachePut(ordapno, text) {
  if (!ordapno || !text) return;
  const db = await openDB();
  return new Promise((res, rej) => {
    const r = db.transaction(ENRICH_STORE, 'readwrite').objectStore(ENRICH_STORE)
                .put({ ordapno: siteKey(ordapno), text, ts: Date.now() });
    r.onsuccess = () => res();
    r.onerror   = () => rej(r.error);
  });
}

// ─── Registry (個案管理) ──────────────────────────────────────────────────
// schema: { chartno, name, enrollDate, category, lastScreenDate, notes }
//   chartno: '000000123X'
//   category: 'Early-CKD' | 'Pre-ESRD' | 'DM'  (字串;同病人可多角色,以逗號分隔)
async function registryPut(record) {
  if (!record || !record.chartno) throw new Error('registryPut: chartno required');
  const db = await openDB();
  return new Promise((res, rej) => {
    const r = db.transaction(REGISTRY_STORE, 'readwrite').objectStore(REGISTRY_STORE)
                .put({ ...record, ts: Date.now() });
    r.onsuccess = () => res();
    r.onerror   = () => rej(r.error);
  });
}

async function registryGet(chartno) {
  if (!chartno) return null;
  const db = await openDB();
  return new Promise((res, rej) => {
    const r = db.transaction(REGISTRY_STORE, 'readonly').objectStore(REGISTRY_STORE).get(chartno);
    r.onsuccess = () => res(r.result || null);
    r.onerror   = () => rej(r.error);
  });
}

async function registryList() {
  const db = await openDB();
  return new Promise((res, rej) => {
    const r = db.transaction(REGISTRY_STORE, 'readonly').objectStore(REGISTRY_STORE).getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror   = () => rej(r.error);
  });
}

async function registryRemove(chartno) {
  if (!chartno) return;
  const db = await openDB();
  return new Promise((res, rej) => {
    const r = db.transaction(REGISTRY_STORE, 'readwrite').objectStore(REGISTRY_STORE).delete(chartno);
    r.onsuccess = () => res();
    r.onerror   = () => rej(r.error);
  });
}

// ─── CXR 翻譯快取 (健檢 CXR Tab) ──────────────────────────────────────────
// key = ordapno（CXR order 的子頁面 id）。CXR 報告簽收後 immutable,但翻譯
// 結果會隨 provider/model 改變,故 value 帶 provider/model;cxr.js 取出後
// 自行比對,不符就重新呼叫 LLM 並覆寫。
// schema: { ordapno, summary, findings:[{item,status,detail}], hasAbnormal,
//           provider, model, ts }
async function cxrTxGet(ordapno) {
  if (!ordapno) return null;
  const db = await openDB();
  return new Promise((res, rej) => {
    const r = db.transaction(CXR_TX_STORE, 'readonly').objectStore(CXR_TX_STORE).get(siteKey(ordapno));
    r.onsuccess = () => res(r.result || null);
    r.onerror   = () => rej(r.error);
  });
}

async function cxrTxPut(record) {
  if (!record || !record.ordapno) return;
  const db = await openDB();
  return new Promise((res, rej) => {
    const r = db.transaction(CXR_TX_STORE, 'readwrite').objectStore(CXR_TX_STORE)
                .put({ ...record, ordapno: siteKey(record.ordapno), ts: Date.now() });
    r.onsuccess = () => res();
    r.onerror   = () => rej(r.error);
  });
}

// ─── Sub-page fetch + generic enrichment ─────────────────────────────────────
function getOpdwebBase() {
  try {
    const u = new URL(CONFIG.BASE_URL);
    u.hostname = u.hostname.replace(/^ernode\./, 'opdweb.');
    u.port = '';
    return u.origin;
  } catch { return null; }
}

function buildSubpageUrl(ordapno, chartno) {
  const base = getOpdwebBase();
  if (!base) return null;
  return `${base}/QueryReport/OpdOrderReport.aspx?OrdApNo=${ordapno}&hisnum=${chartno}&opid=${CONFIG.OPSID}`;
}

async function fetchSubpageText(url) {
  const resp = await fetch(url, { credentials: 'omit' });
  if (!resp.ok) return '';
  const html = await resp.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.body?.textContent || '';
}

function applySubpageText(order, subpageText, missingTests) {
  if (!subpageText) return false;
  const additions = [];
  for (const t of missingTests) {
    if (!t.pattern) continue;
    const mMain = subpageText.match(t.pattern);
    if (mMain && mMain[0]) {
      additions.push(mMain[0]);
      continue;
    }
    const sp = t.subpage;
    if (!sp || !sp.resultPattern) continue;
    if (sp.orderNameMatch && !sp.orderNameMatch.test(order.orderName || '')) continue;
    const mSub = subpageText.match(sp.resultPattern);
    if (mSub && mSub[1]) {
      additions.push(`${sp.synthLabel || t.id}: ${String(mSub[1]).trim()}`);
    }
  }
  if (!additions.length) return false;
  order.reportText = (order.reportText ? order.reportText + ' ; ' : '')
                   + additions.join(' ; ');
  return true;
}

async function enrichMissingValues(labOrders, chartno, manifest, opts) {
  opts = opts || {};
  const onProgress = opts.onProgress;
  const maxFetches = opts.maxFetches != null ? opts.maxFetches : 15;

  const tests = (manifest || []).filter(t => t && t.pattern instanceof RegExp);
  if (!tests.length) return;

  const presentIds = new Set();
  for (const o of labOrders) {
    if (!o.reportText) continue;
    for (const t of tests) {
      if (presentIds.has(t.id)) continue;
      if (t.pattern.test(o.reportText)) presentIds.add(t.id);
    }
  }

  const chaseTests = tests.filter(t => t.subpage && t.subpage.orderNameMatch);
  if (!chaseTests.length) return;

  function relevantTestsForOrder(o) {
    const out = [];
    for (const t of chaseTests) {
      if (t.pattern.test(o.reportText || '')) continue;
      if (t.subpage.orderNameMatch.test(o.orderName || '')) out.push(t);
    }
    return out;
  }

  const queue = [];
  for (const o of labOrders) {
    if (!o.ordapno) continue;
    const rel = relevantTestsForOrder(o);
    if (rel.length) queue.push({ order: o, tests: rel });
  }
  if (!queue.length) return;

  let fetched = 0;
  for (let i = 0; i < queue.length && fetched < maxFetches; i++) {
    const { order, tests: relTests } = queue[i];
    const url = buildSubpageUrl(order.ordapno, chartno);
    if (!url) continue;

    let text = null;
    try { text = await enrichCacheGet(order.ordapno); } catch (_) {}

    if (!text) {
      if (onProgress) onProgress(`補抓子頁面 ${fetched + 1}/${maxFetches}（candidate ${i + 1}/${queue.length}）`);
      try {
        text = await fetchSubpageText(url);
        if (text) { try { await enrichCachePut(order.ordapno, text); } catch (_) {} }
      } catch { continue; }
      fetched++;
    }
    if (!text) continue;

    applySubpageText(order, text, relTests);
  }
}

// ─── Load (cache-first + incremental) ────────────────────────────────────────
async function loadData(rawInput, forceRefresh, onProgress) {
  const chartno  = formatChartNo(rawInput);
  const cacheKey = `v5:${siteKey(chartno)}`;

  if (!forceRefresh) {
    const cached = await cacheGet(cacheKey);
    if (cached) {
      const age = Date.now() - cached.ts;

      if (age < CONFIG.CACHE_TTL_MS) {
        return { ...cached.payload, fromCache: true, cachedAt: new Date(cached.ts) };
      }

      if (cached.payload.allOrders && cached.payload.allOrders.length > 0) {
        const baseline = cached.payload.allOrders.map(o => ({ ...o }));
        const { orders: merged, total, patientInfo, pagesChecked } =
          await fetchIncremental(chartno, baseline, onProgress);

        const labAll = merged.filter(o => o.ordType === 'LAB');
        const radAll = merged.filter(o => o.ordType === 'RAD');

        try {
          const manifest = (typeof window !== 'undefined' && window.TEST_MAP) || (typeof TEST_MAP !== 'undefined' ? TEST_MAP : []);
          await enrichMissingValues(labAll, chartno, manifest, { onProgress });
        } catch (e) {
          if (typeof console !== 'undefined') console.warn('[enrichMissingValues] failed:', e);
        }

        const payload = {
          chartno,
          patientInfo:  patientInfo || cached.payload.patientInfo,
          lab:          labAll,
          rad:          radAll,
          allOrders:    merged,
          recentCount:  labAll.length + radAll.length,
          totalFetched: total || merged.length,
          fromCache:    false,
          fetchedAt:    new Date().toISOString(),
          incremental:  { pagesChecked },
        };
        if (typeof console !== 'undefined') {
          console.log(`[incremental] ${chartno}: ${pagesChecked} page(s) checked, total ${merged.length}`);
        }
        await cachePut(cacheKey, payload);
        return { ...payload, cachedAt: null };
      }
    }
  }

  const { orders: all, total, patientInfo } = await fetchAllOrders(chartno, onProgress);
  const labAll = all.filter(o => o.ordType === 'LAB');
  const radAll = all.filter(o => o.ordType === 'RAD');

  try {
    const manifest = (typeof window !== 'undefined' && window.TEST_MAP) || (typeof TEST_MAP !== 'undefined' ? TEST_MAP : []);
    await enrichMissingValues(labAll, chartno, manifest, { onProgress });
  } catch (e) {
    if (typeof console !== 'undefined') console.warn('[enrichMissingValues] failed:', e);
  }

  const payload = {
    chartno,
    patientInfo,
    lab:          labAll,
    rad:          radAll,
    allOrders:    all,
    recentCount:  labAll.length + radAll.length,
    totalFetched: total,
    fromCache:    false,
    fetchedAt:    new Date().toISOString(),
  };

  await cachePut(cacheKey, payload);
  return { ...payload, cachedAt: null };
}
