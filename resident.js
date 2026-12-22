'use strict';

// ════════════════════════════════════════════════════════════════════════════
// resident.js — 住民關注清單「點姓名」開啟的個人檢驗報告（1.5.0 新增）。
//
// 清單首頁是玉里後院區每天產生、放在院內網路資料夾的 HTML（瀏覽器以 file://
// 開啟）。首頁姓名連結到本頁：
//   chrome-extension://<固定 ID>/resident.html#c=<病歷號>&d=<報表日 YYYYMMDD>
//     &s=<ltc|acute|chronic>&w=<病房>&b=<床號>&m=<遮罩姓名>&r=<原因代碼,逗號分隔>
//     &y=<納入原因 JSON>&n=<護理紀錄 JSON [時間, 文字]>&a=<抗生素 JSON [[藥名, 第幾天]]>
//     &e=1（浮出模式：清單把本頁放進姓名旁的 iframe，只顯示檢驗值）
// 參數放 # 之後，不會出現在任何對外請求。manifest 的 web_accessible_resources
// 只對 file:///* 開放本頁，一般網站開不了。固定 ID 來自 manifest.json 的 key。
//
// 檢驗值用既有 lab-core.js loadData()（ernode、IndexedDB 快取、增量更新）即時抓取，
// 取值與排法沿用 report.js（每項最近 3 次、最新在右），參考值用 resolveRef（院區 × 時間 × 性別 × 年齡）。
// 首頁帶來的 y / n / a 只用於顯示，本頁不重算 AKI 或體重。
// ════════════════════════════════════════════════════════════════════════════

var RS_SCOPE = { ltc: '長照住民', acute: '急性精神病房', chronic: '慢性精神病房' };
var RS_REASONS = [
  ['note', '###', '護理紀錄中有至少三個連續井字號。'],
  ['ab', '抗生素', '目前使用口服抗生素。'],
  ['wound', '傷口', '有進行中的傷口照護或換藥紀錄。'],
  ['weight', '體重下降', '六個月體重下降清單。'],
  ['renal', '腎衰竭', '符合急性腎損傷的肌酸酐條件。'],
];
// 列依 v04 核准原型；id 對應 TEST_MAP。fixed：沒有值也要列出（CRP 缺測顯示「無結果」）。
var RS_ROWS = [
  { group: '腎功能', items: [{ id: 'CREAT', label: '肌酸酐 Cr' }, { id: 'eGFR', label: 'eGFR' }, { id: 'BUN', label: '尿素氮 BUN' }] },
  { group: '發炎指標', items: [{ id: 'CRP', label: 'C 反應蛋白 CRP', fixed: true }] },
  { group: '電解質', items: [{ id: 'Na', label: '鈉 Na' }, { id: 'K', label: '鉀 K' }] },
  { group: '肝功能', items: [{ id: 'GOT', label: 'AST（GOT）' }, { id: 'GPT', label: 'ALT（GPT）' }] },
  { group: '血球', items: [{ id: 'WBC', label: '白血球 WBC' }, { id: 'RBC', label: '紅血球 RBC' }, { id: 'Hb', label: '血紅素 Hb' }, { id: 'Platelet', label: '血小板 PLT' }] },
  { group: '白血球分類 (DC)', items: [{ id: 'Neut', label: '嗜中性球 Neut' }, { id: 'Lymph', label: '淋巴球 Lymph' }, { id: 'Mono', label: '單核球 Mono' }, { id: 'Eos', label: '嗜酸性球 Eos' }, { id: 'Baso', label: '嗜鹼性球 Baso' }] },
];
// 報告單有、本頁不列的分區（YC 2026-12-23）
var RS_SKIP_SECTIONS = ['腎臟病分期', '甲狀腺'];

function rsEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function rsParams() {
  const p = new URLSearchParams(location.hash.replace(/^#/, ''));
  const json = (k) => { try { return JSON.parse(p.get(k) || 'null'); } catch (_) { return null; } };
  const codes = RS_REASONS.map(r => r[0]);
  return {
    c: (p.get('c') || '').trim(),
    d: (p.get('d') || '').trim(),
    s: p.get('s') || '',
    w: p.get('w') || '',
    b: p.get('b') || '',
    m: p.get('m') || '',
    r: (p.get('r') || '').split(',').filter(x => codes.includes(x)),
    y: json('y') || {},
    n: json('n'),
    a: json('a') || [],
    e: p.get('e') === '1',
  };
}

// 與清單首頁相同的遮罩規則（vhyl_watch_rules.mask_name）：兩、三字留一字；四字以上留兩字；一字全遮。
function rsMask(name) {
  const s = Array.from(String(name || '').replace(/\s+/g, ''));
  if (s.length <= 1) return '。';
  const keep = s.length >= 4 ? 2 : 1;
  return s.slice(0, keep).join('') + '。'.repeat(s.length - keep);
}

// '20261205063000' → { date: '2026/12/05', time: '06:30' }
function rsTime(key) {
  const k = String(key || '');
  return { date: `${k.slice(0, 4)}/${k.slice(4, 6)}/${k.slice(6, 8)}`, time: k.length >= 12 ? `${k.slice(8, 10)}:${k.slice(10, 12)}` : '' };
}

function rsSetStatus(html, isError, busy) {
  const el = document.getElementById('status');
  el.innerHTML = html || '';
  el.className = 'status' + (isError ? ' error' : '') + (busy ? ' busy' : '');
}

function rsRenderHeader(prm, info) {
  document.getElementById('scope').textContent = RS_SCOPE[prm.s] || '';
  const parts = [];
  // 依 v04 核准原型：個人頁也只顯示遮罩姓名，以病歷號、病房、床號辨識。
  parts.push(`<span class="pname">${rsEsc(info && info.name ? rsMask(info.name) : prm.m)}</span>`);
  if (prm.w) parts.push(`<span>病房 <b>${rsEsc(prm.w)}</b></span>`);
  if (prm.b) parts.push(`<span>床號 <b>${rsEsc(prm.b)}</b></span>`);
  if (info) parts.push(`<span>病歷號 <b>${rsEsc(info.chartno)}</b></span>`);
  if (info && (info.gender || info.age)) parts.push(`<span>${rsEsc(info.gender || '')} ${rsEsc(info.age || '')} 歲</span>`);
  document.getElementById('ident').innerHTML = parts.join('');
  if (/^\d{8}$/.test(prm.d)) {
    document.title = `個人檢驗報告 ${prm.m}｜玉里後院區`;
  }
}

function rsRenderCards(prm) {
  const box = document.getElementById('cards');
  box.innerHTML = prm.r.map(code => {
    const def = RS_REASONS.find(r => r[0] === code);
    const why = Array.isArray(prm.y[code]) ? prm.y[code] : null;
    const val = why && why[0] ? `<div class="val">${rsEsc(why[0])}</div>` : '';
    const subs = why && Array.isArray(why[1]) ? why[1].filter(Boolean).map(s => `<small>${rsEsc(s)}</small>`).join('') : '';
    return `<div class="card ${code === 'renal' ? 'renal' : ''}"><h3>${rsEsc(def[1])}</h3>${val}${subs || (val ? '' : `<small>${rsEsc(def[2])}</small>`)}</div>`;
  }).join('');
}

function rsRenderNotes(prm) {
  const rows = [];
  if (Array.isArray(prm.n) && prm.n[1]) {
    const text = rsEsc(prm.n[1]).replace(/([#＃]{3,})/g, '<mark>$1</mark>');
    rows.push(['護理紀錄', `<small>${rsEsc(prm.n[0] || '')}</small>${text}`]);
  }
  if (Array.isArray(prm.a) && prm.a.length) {
    rows.push(['抗生素', prm.a.map(d => `${rsEsc(d[0])}<small>　${rsEsc(d[1] || '')}</small>`).join('\n')]);
  }
  if (prm.r.length) {
    rows.push(['關注原因', prm.r.map(code => RS_REASONS.find(r => r[0] === code)[1]).map(rsEsc).join('、')]);
  }
  if (/^\d{8}$/.test(prm.d)) {
    rows.push(['清單日期', rsEsc(rsTime(prm.d).date)]);
  }
  document.getElementById('notes').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  document.getElementById('notes-panel').hidden = rows.length === 0;
}

// 取值、同日去重、計算值、肝炎與分期都用 report.js 的 buildResultMap()，與列印報告單同一套：
// 每項最近 MAX_HISTORY（3）次有值的結果，日期跟著各項走，不同項目的採檢日不必相同。
function rsBuildGroups(orders, info) {
  const lab = (orders || []).filter(o => o.ordType === 'LAB');
  const who = info || { age: '', gender: '' };   // 不可傳 null：buildResultMap 會把 Cr 原值當成 eGFR
  const tests = genderFilteredTests(who.gender || '', false);
  const map = buildResultMap(lab, tests, who);
  const core = new Set();
  const groups = RS_ROWS.map(g => ({
    group: g.group,
    rows: g.items.map(it => {
      core.add(it.id);
      return { ...it, test: tests.find(t => t.id === it.id) || null, vals: map[it.id] || [] };
    }).filter(r => r.vals.length || r.fixed),
  })).filter(g => g.rows.length);
  // 其他：列印報告單上有版位的檢驗項目，有值才列，依報告單的分區與順序。
  const others = [];
  tests.forEach(t => {
    if (core.has(t.id) || t.page == null || t.kind === 'text' || RS_SKIP_SECTIONS.includes(t.section) || !(map[t.id] || []).length) return;
    let g = others.find(x => x.group === t.section);
    if (!g) others.push(g = { group: t.section, rows: [] });
    g.rows.push({ id: t.id, label: t.displayName.replace('(顯示)', ''), test: t, vals: map[t.id] });
  });
  return { groups, others };
}

function rsFlag(test, entry, info) {
  if (entry._tag) return { warning: 'hi', hi: 'hi', lo: 'lo', caution: 'mid' }[entry._tag] || '';
  const n = parseFloat(String(entry.value).replace(/^[<>]\s*/, ''));
  if (isNaN(n) || !test) return '';
  let hi = test.hi, lo = test.lo;
  if (typeof resolveRef === 'function' && test.id) {
    const g = info && info.gender === '男' ? 'M' : info && info.gender === '女' ? 'F' : null;
    const age = info ? parseInt(info.age, 10) : NaN;
    const r = resolveRef(test.id, getMachineSource(), entry.date, g, window.TEST_MAP, isNaN(age) ? null : ageAtReportCalc(age, entry.date));
    if (r) { hi = r.refHi; lo = r.refLo; }
  }
  if (hi != null && n > hi) return 'hi';
  if (lo != null && n < lo) return 'lo';
  return '';
}

// '115/12/05' → '2026/12/05'（清單用西元）
function rsAd(tw) {
  const m = String(tw || '').match(/^(\d{2,3})\/(\d+)\/(\d+)/);
  return m ? `${+m[1] + 1911}/${m[2]}/${m[3]}` : String(tw || '');
}

function rsRow(r, info) {
  const t = r.test;
  const age = info ? parseInt(info.age, 10) : NaN;
  const ref = t ? buildRefDisplay(t, (info && info.gender) || '', isNaN(age) ? null : age, (r.vals[0] || {}).date || '') : '';
  const sub = ref || (t && t.unit) || '';
  const name = `<th scope="row">${rsEsc(r.label)}${sub ? `<small>${rsEsc(sub)}</small>` : ''}</th>`;
  if (!r.vals.length) return `<tr>${name}<td class="none" colspan="${MAX_HISTORY}">${t ? '無結果' : '尚未支援'}</td></tr>`;
  const single = t && t.singleValue;
  const vals = r.vals.slice(0, single ? 1 : MAX_HISTORY).reverse();   // 較舊在左、最新在右
  const pad = single ? '' : '<td></td>'.repeat(MAX_HISTORY - vals.length);
  return `<tr>${name}${pad}` + vals.map((v, i) => {
    const f = rsFlag(t, v, info);
    const mark = v._tag ? '' : f === 'hi' ? '↑' : f === 'lo' ? '↓' : '';
    const tip = mark ? ` title="${f === 'hi' ? '高於' : '低於'}參考範圍"` : '';
    return `<td${single ? ` colspan="${MAX_HISTORY}"` : ''}${tip}><span class="v ${f}${i === vals.length - 1 ? ' last' : ''}">${rsEsc(v.value)}${mark}</span><small>${rsEsc(rsAd(v.date))}</small></td>`;
  }).join('') + '</tr>';
}

function rsRenderTrend(tr, info) {
  const box = (g) => `<section class="grp"><h3>${rsEsc(g.group)}</h3><table>${g.rows.map(r => rsRow(r, info)).join('')}</table></section>`;
  document.getElementById('trend').innerHTML = tr.groups.map(box).join('');
  document.getElementById('others').innerHTML = tr.others.map(box).join('');
  document.getElementById('others-head').hidden = !tr.others.length;
  const notes = [];
  if (!getMachineSource()) notes.push('這台電腦的小幫手還沒選「本機院區」，紅藍標示只用通用參考值；請到選項頁設定。');
  notes.push('每項列最近 3 次有結果的日期，同一天多次只列最後一次；灰底＝最新。沒有結果的項目不列（CRP 除外）。');
  notes.push('紅字↑＝高於參考範圍，藍字↓＝低於參考範圍。eGFR 依 CKD-EPI 2021 由肌酸酐計算。');
  document.getElementById('trend-foot').textContent = notes.join('　');
  document.getElementById('trend-panel').hidden = false;
  const days = [].concat(...tr.groups.concat(tr.others).map(g => g.rows.map(r => (r.vals[0] || {}).date || ''))).map(rsAd).sort();
  const last = days[days.length - 1];
  document.getElementById('latest').textContent = last ? `最近採檢 ${last}` : '查無檢驗結果';
}

// 浮出模式（清單以 iframe 嵌入，網址多 e=1）：回報內容高度、把 Esc 轉給清單。訊息不含病人資料。
function rsEmbedInit() {
  if (window.parent === window) return;
  const post = (m) => window.parent.postMessage(m, '*');   // file:// 頁的 origin 是 null，無法指定
  new ResizeObserver(() => post({ rs: 'size', h: Math.ceil(document.body.getBoundingClientRect().height) })).observe(document.body);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') post({ rs: 'close' }); });
}

async function rsLoad(prm, chartno, force) {
  rsSetStatus('正在向院內 ernode 抓取檢驗資料…', false, true);
  let data;
  try {
    data = await loadData(chartno, force, (n, total) => rsSetStatus(`正在向院內 ernode 抓取檢驗資料… ${n}／${total}`, false, true));
  } catch (e) {
    rsSetStatus(`無法取得檢驗資料：${rsEsc(e && e.message)}。請確認這台電腦在院內網路，並在小幫手選項頁設定 API 伺服器網址與 OPSID。`, true);
    return;
  }
  const info = data.patientInfo || null;
  rsRenderHeader(prm, info ? { ...info, chartno: data.chartno } : { chartno: data.chartno });
  const show = () => {
    rsRenderTrend(rsBuildGroups(data.lab, info), info);
    const when = data.fromCache && data.cachedAt ? `（使用 ${new Date(data.cachedAt).toLocaleString('zh-TW')} 的快取）` : '';
    if (when) document.getElementById('latest').textContent += when;
    if (info) rsSetStatus(`已取得檢驗資料${when}。`);
  };
  const mm = document.getElementById('mismatch');
  if (prm.m && info && info.name && rsMask(info.name) !== prm.m) {
    mm.innerHTML = `清單上的姓名是「${rsEsc(prm.m)}」，ernode 回傳的病人遮罩後是「${rsEsc(rsMask(info.name))}」，可能不是同一位。請先核對病房、床號與病歷號。<button type="button" id="show-anyway">已核對，仍要顯示</button>`;
    mm.hidden = false;
    rsSetStatus('');
    document.getElementById('show-anyway').addEventListener('click', () => { mm.hidden = true; show(); });
    return;
  }
  mm.hidden = true;
  if (!info) rsSetStatus('ernode 回傳的資料沒有姓名，無法與清單核對身分；請自行核對病歷號。', false, true);
  show();
}

document.addEventListener('DOMContentLoaded', async () => {
  const prm = rsParams();
  if (prm.e) { document.documentElement.classList.add('embed'); rsEmbedInit(); }
  rsRenderHeader(prm, null);
  rsRenderCards(prm);
  rsRenderNotes(prm);

  let chartno = '';
  try { chartno = formatChartNo(prm.c); } catch (_) { chartno = ''; }
  if (!chartno) {
    rsSetStatus('連結裡沒有可用的病歷號。請由最新的住民關注清單重新點選姓名。', true);
    return;
  }
  await loadConfig();
  await loadMachineSource();
  try {
    const res = await window.loadPatterns(false);
    if (res && res.TEST_MAP && res.source !== 'bundle') window.TEST_MAP = res.TEST_MAP;
  } catch (_) {}
  if (!CONFIG.OPSID) {
    rsSetStatus('這台電腦的小幫手還沒設定操作人員代號（OPSID）：在工具列小幫手圖示按右鍵 →「選項」填寫並儲存後，重新整理本頁。', true);
    return;
  }
  document.getElementById('refresh').addEventListener('click', () => rsLoad(prm, chartno, true));
  await rsLoad(prm, chartno, false);
});
