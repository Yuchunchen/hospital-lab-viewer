'use strict';

// 院區標準值（SITES）、loadConfig、loadMachineSource、setMachineSource、
// customSetting 都在 lab-core.js。

function $(id) { return document.getElementById(id); }

let selectedSite = null;   // 'vhtt' | 'vhyl' | null（還沒選）

function showStatus(text, color) {
  $('status').textContent = text;
  $('status').style.color = color;
}

function markSite(m) {
  selectedSite = m;
  document.querySelectorAll('[data-site]').forEach(b =>
    b.setAttribute('aria-pressed', String(b.dataset.site === m)));
}

// 選院區 → 直接帶入該院區的 API 網址與表頭（按「儲存」才生效）
document.querySelectorAll('[data-site]').forEach(b => b.addEventListener('click', () => {
  markSite(b.dataset.site);
  $('base-url').value     = SITES[selectedSite].baseUrl;
  $('report-title').value = SITES[selectedSite].reportTitle;
  showStatus('已套用，請按「儲存」', '#b9770e');
}));

// Load saved settings into the form
async function loadSettings() {
  await loadConfig();
  await loadMachineSource();
  markSite(getMachineSource());
  $('opsid').value        = CONFIG.OPSID;
  $('base-url').value     = CONFIG.BASE_URL;
  $('report-title').value = CONFIG.REPORT_TITLE;
  // 有自訂值才展開，讓使用者看得到目前不是標準值
  $('advanced').open = !!(customSetting('baseUrl', CONFIG.BASE_URL) || customSetting('reportTitle', CONFIG.REPORT_TITLE));
}

// Save settings
$('save-btn').addEventListener('click', () => {
  const opsid = $('opsid').value.trim().toUpperCase();
  if (!selectedSite) { showStatus('請選院區', '#c0392b'); return; }
  if (!opsid)        { showStatus('請輸入操作人員代號', '#c0392b'); return; }

  // 標準值存成空字串，之後一律跟著院區走；只有自訂值才存。
  const baseUrl     = customSetting('baseUrl', $('base-url').value.trim().replace(/\/+$/, ''));
  const reportTitle = customSetting('reportTitle', $('report-title').value);

  chrome.storage.sync.set({ baseUrl, opsid, reportTitle }, async () => {
    await setMachineSource(selectedSite);
    await loadSettings();
    showStatus('已儲存 ✓', '#1e8449');
    setTimeout(() => showStatus('', ''), 2000);
  });
});

document.addEventListener('DOMContentLoaded', loadSettings);
