(function () {
'use strict';

// =========================================================================
// HeartEcho v1.8.8 模块 4/4：index.js（上篇）
// 职责：多文件自动顺序加载器、自绘下拉混排笔、智能色环与Zine全屏阅读器
// =========================================================================

const LOADER_VER = '1.8.8';
const SUB_MODULES = ['he_data.js', 'he_render.js', 'he_llm.js'];

function detectExtensionBaseDir() {
  try {
    if (document.currentScript && document.currentScript.src) {
      return document.currentScript.src.replace(/\/[^/?#]+(?:\?.*)?$/, '/');
    }
  } catch (_) {}
  try {
    const st = String(new Error().stack || '');
    const m = st.match(/((?:https?:\/\/|file:\/\/|\/)[^\s()<>]+?)\/index\.js\b/i);
    if (m && m[1]) return m[1] + '/';
  } catch (_) {}
  try {
    const nodes = document.querySelectorAll('script[src*="index.js"], link[href*="style.css"]');
    for (const n of Array.from(nodes).reverse()) {
      const u = n.src || n.href || '';
      if (/heart[-_]?echo/i.test(u)) return u.replace(/\/[^/?#]+(?:\?.*)?$/, '/');
    }
  } catch (_) {}
  return '/scripts/extensions/third-party/heart-echo/';
}

function loadScriptOnce(fullUrl) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = fullUrl;
    s.async = false;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load ' + fullUrl));
    (document.head || document.documentElement).appendChild(s);
  });
}

(async function loadAllModulesAndBoot() {
  const baseDir = detectExtensionBaseDir();
  try {
    for (const file of SUB_MODULES) {
      await loadScriptOnce(`${baseDir}${file}?v=${LOADER_VER}`);
    }
    if (window.HeartEchoCore && window.HeartEchoCore.PLUGIN_ID) {
      bootHeartEchoUI(window.HeartEchoCore);
    } else {
      console.error('[HeartEcho] 子模块未正确初始化，请确认 he_data.js / he_render.js / he_llm.js 已放入同一插件目录。');
    }
  } catch (err) {
    console.error('[HeartEcho] 模块加载失败:', err);
  }
})();

function bootHeartEchoUI(HE) {
const S = HE.state;
const {
  PLUGIN_ID, PLUGIN_NAME, PLUGIN_VERSION, ICONS, THEME_LIST, FAB_THEME_PALETTE,
  SS_LAYOUTS, SS_PALETTES, SS_SIZES, BUILTIN_SS_FONTS, BUILTIN_PROMPTS, BUILTIN_SIDE_STORIES,
  DEFAULT_CLEAN_TAGS, DEFAULT_JAILBREAK_SYSTEM, DEFAULT_ASSISTANT_PREFILL, DEFAULT_CUSTOM_SKIN_TPL,
  OPENING_USER_MODES, LITERARY_SKIN_TEXT_PROTOCOL, MODERN_UI_HTML_PROTOCOL, BASE_JSON_SCHEMA,
  escapeHtml, copyTextSafe, getCtx, isValidActiveChat
} = HE;

let mainPanelBound = false;
let fabBound = false;
let lastFabHiddenState = null;

function ensureMainPanelMounted() {
  if (!document.getElementById('he-root')) mountFullPanelDOM();
  if (!mainPanelBound && document.getElementById('he-root')) {
    mainPanelBound = true;
    bindPanelEvents();
  }
}

function showFinishAlertModal(titleText, summaryPreviewText, onDirectSave, onGoInspect, onDiscard, customBtnLabel) {
  ensureMainPanelMounted();
  const alertEl = document.getElementById('he-finish-alert');
  const bodyEl = document.getElementById('he-finish-alert-body');
  if (!alertEl || !bodyEl) return;
  bodyEl.style.maxWidth = '';
  bodyEl.classList.remove('he-is-err');
  const closeSelf = () => { try { document.activeElement?.blur?.(); } catch (_) {} alertEl.classList.remove('he-open'); };

  bodyEl.innerHTML = `
    <div class="he-card-head" style="flex-wrap:nowrap;">
      <span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ICONS.spark} ${escapeHtml(titleText)}</span>
      <button type="button" class="he-btn" id="he-fin-x" title="关闭弹窗">${ICONS.close}</button>
    </div>
    <div class="he-hint" style="max-height:150px; overflow-y:auto; touch-action:pan-y; white-space:pre-wrap; background:var(--he-input-bg); padding:9px 11px; border-radius:6px; border:1px solid var(--he-border); color:var(--he-text) !important;">${escapeHtml(summaryPreviewText)}</div>
    <div class="he-row" style="justify-content:flex-end; margin-top:4px;">
      ${onDiscard ? `<button type="button" class="he-btn he-btn-danger" id="he-fin-discard"><span>放弃本次</span></button>` : ''}
      ${onGoInspect ? `<button type="button" class="he-btn" id="he-fin-inspect"><span>${escapeHtml(customBtnLabel || '打开面板查看')}</span></button>` : ''}
      ${onDirectSave
        ? `<button type="button" class="he-btn he-btn-primary" id="he-fin-save">${ICONS.check} <span>直接确认存盘</span></button>`
        : `<button type="button" class="he-btn he-btn-primary" id="he-fin-ok">${ICONS.check} <span>我知道了</span></button>`}
    </div>`;
  alertEl.classList.add('he-open');
  alertEl.onclick = e => { if (e.target === alertEl) closeSelf(); };
  bodyEl.querySelector('#he-fin-x')?.addEventListener('click', closeSelf);
  bodyEl.querySelector('#he-fin-ok')?.addEventListener('click', closeSelf);
  bodyEl.querySelector('#he-fin-save')?.addEventListener('click', () => { closeSelf(); onDirectSave(); });
  bodyEl.querySelector('#he-fin-inspect')?.addEventListener('click', () => { closeSelf(); onGoInspect(); });
  bodyEl.querySelector('#he-fin-discard')?.addEventListener('click', () => { closeSelf(); onDiscard(); });
}

function showErrorAlertModal(taskTitle, errSummary, detailHint) {
  ensureMainPanelMounted();
  const alertEl = document.getElementById('he-finish-alert');
  const bodyEl = document.getElementById('he-finish-alert-body');
  if (!alertEl || !bodyEl) return;
  bodyEl.style.maxWidth = '';
  bodyEl.classList.add('he-is-err');
  const closeSelf = () => { try { document.activeElement?.blur?.(); } catch (_) {} alertEl.classList.remove('he-open'); };

  bodyEl.innerHTML = `
    <div class="he-card-head" style="flex-wrap:nowrap; color:var(--he-danger) !important;">
      <span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--he-danger) !important;">${ICONS.alert} ${escapeHtml(taskTitle || 'AI 任务')} 执行失败</span>
      <button type="button" class="he-btn" id="he-err-x">${ICONS.close}</button>
    </div>
    <div class="he-hint" style="max-height:150px; overflow-y:auto; touch-action:pan-y; white-space:pre-wrap; background:var(--he-input-bg); padding:9px 11px; border-radius:6px; border:1px solid var(--he-danger); color:var(--he-text) !important;"><b>异常原因：</b>${escapeHtml(errSummary || '请求未成功')}\n\n${escapeHtml(detailHint || '可点击下方「查看诊断源码」核对接口返回详情或检查 API 配置。')}</div>
    <div class="he-row" style="justify-content:flex-end; margin-top:4px;">
      <button type="button" class="he-btn" id="he-err-diag">${ICONS.alert} <span>查看诊断源码</span></button>
      <button type="button" class="he-btn he-btn-primary" id="he-err-ok"><span>关闭</span></button>
    </div>`;
  alertEl.classList.add('he-open');
  alertEl.onclick = e => { if (e.target === alertEl) closeSelf(); };
  bodyEl.querySelector('#he-err-x')?.addEventListener('click', closeSelf);
  bodyEl.querySelector('#he-err-ok')?.addEventListener('click', closeSelf);
  bodyEl.querySelector('#he-err-diag')?.addEventListener('click', () => { closeSelf(); openPanel(); openDiagnosticModal(); });
}
HE.showErrorAlertModal = showErrorAlertModal;

function openCustomInputModal(titleText, descHint, defaultVal, isMultiline, placeholderStr) {
  ensureMainPanelMounted();
  return new Promise(resolve => {
    const alertEl = document.getElementById('he-finish-alert');
    const bodyEl = document.getElementById('he-finish-alert-body');
    if (!alertEl || !bodyEl) { resolve(null); return; }
    bodyEl.style.maxWidth = '';
    bodyEl.classList.remove('he-is-err');
    let done = false;
    const finish = val => {
      if (done) return;
      done = true;
      try { document.activeElement?.blur?.(); } catch (_) {}
      alertEl.classList.remove('he-open');
      resolve(val);
    };
    const fieldHtml = isMultiline
      ? `<textarea class="he-textarea" id="he-custom-inp-field" style="min-height:135px; font-size:13.5px !important;" placeholder="${escapeHtml(placeholderStr || '')}">${escapeHtml(defaultVal || '')}</textarea>`
      : `<input class="he-input" id="he-custom-inp-field" value="${escapeHtml(defaultVal || '')}" placeholder="${escapeHtml(placeholderStr || '')}" />`;

    bodyEl.innerHTML = `
      <div class="he-card-head" style="flex-wrap:nowrap;">
        <span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ICONS.edit} ${escapeHtml(titleText)}</span>
        <button type="button" class="he-btn" id="he-cinp-x" style="flex:0 0 28px !important; width:28px !important; min-width:28px !important; padding:0 !important;">${ICONS.close}</button>
      </div>
      ${descHint ? `<div class="he-hint">${escapeHtml(descHint)}</div>` : ''}
      ${fieldHtml}
      <div class="he-row" style="justify-content:flex-end; margin-top:4px;">
        <button type="button" class="he-btn" id="he-cinp-cancel"><span>取消</span></button>
        <button type="button" class="he-btn he-btn-primary" id="he-cinp-ok">${ICONS.check} <span>确定</span></button>
      </div>`;
    alertEl.classList.add('he-open');
    alertEl.onclick = e => { if (e.target === alertEl) finish(null); };
    const inp = bodyEl.querySelector('#he-custom-inp-field');
    bodyEl.querySelector('#he-cinp-x')?.addEventListener('click', () => finish(null));
    bodyEl.querySelector('#he-cinp-cancel')?.addEventListener('click', () => finish(null));
    bodyEl.querySelector('#he-cinp-ok')?.addEventListener('click', () => finish(inp ? inp.value : ''));
    if (!isMultiline && inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); finish(inp.value); } });
    setTimeout(() => inp?.focus(), 40);
  });
}

function openCustomFontManagerModal(onUpdated) {
  ensureMainPanelMounted();
  const alertEl = document.getElementById('he-finish-alert');
  const bodyEl = document.getElementById('he-finish-alert-body');
  if (!alertEl || !bodyEl) return;
  bodyEl.classList.remove('he-is-err');
  bodyEl.style.maxWidth = '580px';
  const closeSelf = () => { try { document.activeElement?.blur?.(); } catch (_) {} bodyEl.style.maxWidth = ''; alertEl.classList.remove('he-open'); };

  const curList = HE.loadImportedCustomFonts();
  bodyEl.innerHTML = `
    <div class="he-card-head" style="flex-wrap:nowrap;">
      <span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ICONS.feather} 云端字库扩展（内置17款 · 已自添 ${curList.length} 款）</span>
      <button type="button" class="he-btn" id="he-cfm-x">${ICONS.close}</button>
    </div>
    <div class="he-card" style="padding:8px 10px;">
      <div class="he-label"><span>懒人一键解析：粘贴 ZeoSeven / Google Fonts 网页上的整段 CSS 引入代码</span></div>
      <textarea class="he-textarea" id="he-cf-smart-paste" style="min-height:54px; font-family:monospace; font-size:11.5px !important;" placeholder="直接把网页复制的 @import url('https://...'); font-family: '...'; 贴进来点解析！"></textarea>
      <div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn" id="he-cf-parse-btn">${ICONS.spark} <span>自动提取填入下方</span></button></div>
      <div class="he-grid-2" style="margin-top:4px;">
        <input class="he-input" id="he-cf-name" placeholder="显示简称（如：江湖行书）" />
        <input class="he-input" id="he-cf-family" placeholder="fontFamily真名（如：Zhi Mang Xing）" />
      </div>
      <div class="he-row">
        <input class="he-input" id="he-cf-url" placeholder="CSS链接（如 https://fontsapi.zeoseven.com/.../result.css）" style="flex:1;" />
        <button type="button" class="he-btn he-btn-primary" id="he-cf-add-one">${ICONS.plus} <span>保存启用</span></button>
      </div>
    </div>
    <div class="he-card" style="padding:8px 10px;">
      <div class="he-row" style="justify-content:space-between;">
        <span class="he-hint">批量导入字库 <code>.json</code> 文件</span>
        <div class="he-row">
          <input type="file" id="he-cf-json-file" accept=".json,application/json" style="display:none !important;" />
          <button type="button" class="he-btn" id="he-cf-imp-btn">${ICONS.download} <span>选字库JSON导入</span></button>
          ${curList.length ? `<button type="button" class="he-btn he-btn-danger" id="he-cf-clear-all">${ICONS.trash} <span>清空自添</span></button>` : ''}
        </div>
      </div>
    </div>`;

  alertEl.classList.add('he-open');
  alertEl.onclick = e => { if (e.target === alertEl) closeSelf(); };
  bodyEl.querySelector('#he-cfm-x')?.addEventListener('click', closeSelf);

  bodyEl.querySelector('#he-cf-parse-btn')?.addEventListener('click', () => {
    const raw = bodyEl.querySelector('#he-cf-smart-paste')?.value || '';
    const urlM = raw.match(/https?:\/\/[^\s'")<>]+/i);
    const famM = raw.match(/font-family\s*:\s*['"]?([^;,'"\n}]+)['"]?/i);
    if (urlM && urlM[0]) bodyEl.querySelector('#he-cf-url').value = urlM[0];
    const famHit = famM ? famM[1] : '';
    if (famHit) {
      const cleanFam = famHit.trim();
      bodyEl.querySelector('#he-cf-family').value = cleanFam;
      const nameInp = bodyEl.querySelector('#he-cf-name');
      if (nameInp && !nameInp.value.trim()) nameInp.value = cleanFam.slice(0, 8);
    }
    if (urlM || famHit) HE.showToast('已自动识别提取！点「保存启用」即可', 'ok');
    else HE.showToast('未在粘贴内容中识别到链接或 font-family', 'err');
  });

  bodyEl.querySelector('#he-cf-add-one')?.addEventListener('click', () => {
    const nm = (bodyEl.querySelector('#he-cf-name')?.value || '').trim();
    const fam = (bodyEl.querySelector('#he-cf-family')?.value || '').replace(/['"]/g, '').trim();
    const url = (bodyEl.querySelector('#he-cf-url')?.value || '').trim();
    if (!nm || !fam || !url) { HE.showToast('请填写完整的显示简称、fontFamily 与 CSS 链接', 'err'); return; }
    const next = HE.loadImportedCustomFonts().slice();
    const id = 'uf_' + Date.now();
    next.push({ id, cat: 'custom', short: nm.slice(0, 8), name: '自添 · ' + nm, url, stack: `'${fam}', serif`, titleWeight: 400 });
    HE.saveImportedCustomFonts(next);
    HE.ensureCloudFontLoaded(id);
    closeSelf();
    if (typeof onUpdated === 'function') onUpdated(id);
    HE.showToast(`已添加并启用字体「${nm}」`, 'ok');
  });

  const fInp = bodyEl.querySelector('#he-cf-json-file');
  bodyEl.querySelector('#he-cf-imp-btn')?.addEventListener('click', () => fInp?.click());
  fInp?.addEventListener('change', async e => {
    const f = Array.from(e.target.files || []).shift(); if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      const rawArr = Array.isArray(parsed?.fonts) ? parsed.fonts : (Array.isArray(parsed) ? parsed : []);
      const next = HE.loadImportedCustomFonts().slice();
      const seenFam = new Set([...BUILTIN_SS_FONTS, ...next].map(x => x.stack));
      let added = 0;
      rawArr.forEach((it, idx) => {
        const fam = String(it?.fontFamily || '').replace(/['"]/g, '').trim();
        const url = String(it?.url || '').trim();
        const nm = String(it?.displayName || it?.name || '').trim();
        if (!fam || fam === 'undefined' || !url || !nm) return;
        const st = `'${fam}', serif`;
        if (seenFam.has(st)) return;
        seenFam.add(st);
        next.push({ id: 'uf_' + Date.now() + '_' + idx, cat: 'custom', short: nm.slice(0, 7), name: '自添 · ' + nm, url, stack: st, titleWeight: 400 });
        added++;
      });
      HE.saveImportedCustomFonts(next);
      closeSelf();
      if (typeof onUpdated === 'function') onUpdated();
      HE.showToast(`已导入 ${added} 款有效云端字体`, 'ok');
    } catch (_) { HE.showToast('JSON 格式解析失败', 'err'); }
  });

  bodyEl.querySelector('#he-cf-clear-all')?.addEventListener('click', () => {
    HE.saveImportedCustomFonts([]);
    const gs = S.globalSettings;
    if (!BUILTIN_SS_FONTS.some(x => x.id === gs.ssSkinFont)) gs.ssSkinFont = 'chuxia';
    if (gs.ssTitleFont !== 'same' && !BUILTIN_SS_FONTS.some(x => x.id === gs.ssTitleFont)) gs.ssTitleFont = 'same';
    HE.saveGlobalSettings();
    closeSelf();
    if (typeof onUpdated === 'function') onUpdated('chuxia');
    HE.showToast('已清空所有自添字体', 'ok');
  });
}

function openSpanBrushModal(curCfg, prefillText, onChanged) {
  ensureMainPanelMounted();
  const alertEl = document.getElementById('he-finish-alert');
  const bodyEl = document.getElementById('he-finish-alert-body');
  if (!alertEl || !bodyEl) return;
  bodyEl.classList.remove('he-is-err');
  bodyEl.style.maxWidth = '560px';

  let draftTxt = String(prefillText || '').trim();
  let pickedFont = 'zhimang';
  let ddOpen = false;
  let pickedCol = 'accent';
  let customHex = '#b84a39';
  let scaleVal = '1.5';

  const closeSelf = () => { ddOpen = false; try { document.activeElement?.blur?.(); } catch (_) {} bodyEl.style.maxWidth = ''; alertEl.classList.remove('he-open'); };

  function renderBrushModal() {
    const prevTxtInp = bodyEl.querySelector('#he-sbm-txt'); if (prevTxtInp) draftTxt = prevTxtInp.value;
    const prevScInp = bodyEl.querySelector('#he-sbm-scale'); if (prevScInp) scaleVal = prevScInp.value;
    const prevHexInp = bodyEl.querySelector('#he-sbm-hex'); if (prevHexInp) customHex = prevHexInp.value;

    const allFonts = HE.getAllAvailableSkinFonts();
    const curFontObj = allFonts.find(x => x.id === pickedFont);
    const curFontLabel = pickedFont === 'same' ? '保持段落原字体' : (curFontObj ? curFontObj.name : '江湖书 · 钟齐志莽行书');
    const rules = Array.isArray(curCfg.spanRules) ? curCfg.spanRules : [];

    const ddItemsHtml = ddOpen
      ? `<div class="he-custom-dd-list">
          <button type="button" class="he-custom-dd-opt ${pickedFont === 'same' ? 'is-on' : ''}" data-sbm-fnt="same"><span>保持段落原字体</span>${pickedFont === 'same' ? '<span>✓</span>' : ''}</button>
          ${allFonts.map(f => `<button type="button" class="he-custom-dd-opt ${pickedFont === f.id ? 'is-on' : ''}" data-sbm-fnt="${escapeHtml(f.id)}"><span>${escapeHtml(f.name)}</span>${pickedFont === f.id ? '<span>✓</span>' : ''}</button>`).join('')}
        </div>`
      : '';

    const colPillsHtml = [
      { id: 'accent', label: '强调色' }, { id: '', label: '原墨色' }, { id: 'sub', label: '浅副色' }, { id: 'custom', label: '自填#色号' }
    ].map(c => `<button type="button" class="he-pill-chip ${pickedCol === c.id ? 'is-on' : ''}" data-sbm-col="${c.id}">${c.label}</button>`).join('');

    const rulesHtml = !rules.length
      ? `<div class="he-hint">在阅读器涂选文字点「混排」，或在上方输入标题/正文词句即可单独放大换书法或罗马体！</div>`
      : rules.map((r, idx) => {
        const fo = allFonts.find(x => x.id === r.font);
        return `<div class="he-row" style="justify-content:space-between; padding:5px 8px; background:var(--he-input-bg); border:1px solid var(--he-border); border-radius:6px;"><span style="font-size:12px;"><b>「${escapeHtml(r.text.slice(0, 16))}」</b> · ${escapeHtml(fo ? fo.short : '原字体')} · ${r.scale || 1}x · ${escapeHtml(r.color || '原色')}</span><button type="button" class="he-btn he-btn-danger" data-del-span="${idx}" style="height:24px !important; min-height:24px !important; padding:0 7px !important;">${ICONS.trash}</button></div>`;
      }).join('');

    bodyEl.innerHTML = `
      <div class="he-card-head" style="flex-wrap:nowrap;">
        <span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ICONS.feather} 局部混排笔 · 单独改选中词句字体与字号</span>
        <button type="button" class="he-btn" id="he-sbm-x">${ICONS.close}</button>
      </div>
      <div class="he-card" style="padding:9px 11px; gap:7px;">
        <div class="he-label"><span>目标字词（自动带入涂选文字，也可手输）：</span></div>
        <input class="he-input" id="he-sbm-txt" value="${escapeHtml(draftTxt)}" placeholder="例：2027 / 岁除 / 唯独你" />
        <div>
          <div class="he-label"><span>选择专属字体（自绘折叠下拉框 · 关窗零残留）：</span></div>
          <div class="he-custom-dd">
            <button type="button" class="he-custom-dd-btn" id="he-sbm-dd-toggle">
              <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(curFontLabel)}</span>
              <span style="color:var(--he-accent); font-size:11px;">${ddOpen ? '收起 ▲' : '展开选字体 ▼'}</span>
            </button>
            ${ddItemsHtml}
          </div>
        </div>
        <div class="he-drawer-row">
          <span class="he-drawer-lbl">倍率</span>
          <div class="he-chip-scroll">
            <span class="he-num-chip">缩放<input type="number" step="0.1" min="0.6" max="3.5" id="he-sbm-scale" value="${escapeHtml(scaleVal)}" />x</span>
            <button type="button" class="he-pill-chip" data-quick-sc="1.3">1.3x</button>
            <button type="button" class="he-pill-chip" data-quick-sc="1.6">1.6x</button>
            <button type="button" class="he-pill-chip" data-quick-sc="2.0">2.0x</button>
            <button type="button" class="he-pill-chip" data-quick-sc="2.5">2.5x</button>
          </div>
        </div>
        <div class="he-drawer-row">
          <span class="he-drawer-lbl">颜色</span>
          <div class="he-chip-scroll">
            ${colPillsHtml}
            ${pickedCol === 'custom' ? `<input class="he-input he-inline-inp" id="he-sbm-hex" value="${escapeHtml(customHex)}" placeholder="#b84a39" style="width:82px !important; height:26px !important; padding:2px 6px !important; font-size:12px !important;" />` : ''}
          </div>
        </div>
        <div class="he-row" style="justify-content:flex-end; margin-top:2px;"><button type="button" class="he-btn he-btn-primary" id="he-sbm-add">${ICONS.check} <span>应用到该词句</span></button></div>
      </div>
      <div class="he-card" style="padding:8px 10px;">
        <div class="he-row" style="justify-content:space-between;">
          <span class="he-label" style="margin:0;">本篇已生效的局部混排 (${rules.length})</span>
          ${rules.length ? `<button type="button" class="he-btn he-btn-danger" id="he-sbm-clear-all" style="height:24px !important; min-height:24px !important;"><span>全部清除</span></button>` : ''}
        </div>
        <div style="display:flex; flex-direction:column; gap:5px; max-height:135px; overflow-y:auto; margin-top:4px;">${rulesHtml}</div>
      </div>`;

    bodyEl.querySelector('#he-sbm-x')?.addEventListener('click', closeSelf);
    bodyEl.querySelector('#he-sbm-dd-toggle')?.addEventListener('click', e => { e.stopPropagation(); ddOpen = !ddOpen; renderBrushModal(); });
    bodyEl.querySelectorAll('[data-sbm-fnt]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); pickedFont = b.getAttribute('data-sbm-fnt') || 'same'; ddOpen = false;
      if (pickedFont !== 'same') HE.ensureCloudFontLoaded(pickedFont);
      renderBrushModal();
    }));
    bodyEl.querySelectorAll('[data-sbm-col]').forEach(b => b.addEventListener('click', () => { pickedCol = b.getAttribute('data-sbm-col') || ''; renderBrushModal(); }));
    bodyEl.querySelectorAll('[data-quick-sc]').forEach(b => b.addEventListener('click', () => {
      scaleVal = b.getAttribute('data-quick-sc') || '1.5';
      const scInp = bodyEl.querySelector('#he-sbm-scale'); if (scInp) scInp.value = scaleVal;
    }));
    bodyEl.querySelector('#he-sbm-add')?.addEventListener('click', () => {
      const txt = (bodyEl.querySelector('#he-sbm-txt')?.value || '').trim();
      if (!txt) { HE.showToast('请先输入或涂选想要局部变字体的词句', 'err'); return; }
      const scaleRaw = parseFloat(bodyEl.querySelector('#he-sbm-scale')?.value);
      const scale = isNaN(scaleRaw) ? 1.5 : Math.max(0.6, Math.min(3.5, scaleRaw));
      let color = pickedCol;
      if (color === 'custom') color = (bodyEl.querySelector('#he-sbm-hex')?.value || '#b84a39').trim();
      if (pickedFont !== 'same') HE.ensureCloudFontLoaded(pickedFont);
      curCfg.spanRules = (Array.isArray(curCfg.spanRules) ? curCfg.spanRules : []).filter(x => x.text !== txt);
      curCfg.spanRules.push({ text: txt, font: pickedFont, scale, color });
      draftTxt = ''; ddOpen = false;
      if (typeof onChanged === 'function') onChanged();
      renderBrushModal();
      HE.showToast(`已为「${txt.slice(0, 10)}」套用局部混排！`, 'ok');
    });
    bodyEl.querySelectorAll('[data-del-span]').forEach(b => b.addEventListener('click', () => {
      curCfg.spanRules.splice(parseInt(b.getAttribute('data-del-span'), 10), 1);
      if (typeof onChanged === 'function') onChanged();
      renderBrushModal();
    }));
    bodyEl.querySelector('#he-sbm-clear-all')?.addEventListener('click', () => {
      curCfg.spanRules = [];
      if (typeof onChanged === 'function') onChanged();
      renderBrushModal();
      HE.showToast('已清除本篇全部局部混排', 'ok');
    });
  }

  renderBrushModal();
  alertEl.classList.add('he-open');
  alertEl.onclick = e => { if (e.target === alertEl) closeSelf(); };
}

function openCustomSkinWorkshopModal(onSavedCallback) {
  ensureMainPanelMounted();
  const alertEl = document.getElementById('he-finish-alert');
  const bodyEl = document.getElementById('he-finish-alert-body');
  if (!alertEl || !bodyEl) return;
  bodyEl.classList.remove('he-is-err');
  bodyEl.style.maxWidth = '620px';
  const gs = S.globalSettings;
  const closeSelf = () => { try { document.activeElement?.blur?.(); } catch (_) {} bodyEl.style.maxWidth = ''; alertEl.classList.remove('he-open'); };

  bodyEl.innerHTML = `
    <div class="he-card-head" style="flex-wrap:nowrap;">
      <span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ICONS.code} 自由工坊 · 自定义 HTML 模板与正则联动</span>
      <button type="button" class="he-btn" id="he-csw-x">${ICONS.close}</button>
    </div>
    <div class="he-card" style="padding:8px 10px;">
      <div class="he-row" style="justify-content:space-between;">
        <label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-csw-use-regex" ${gs.ssUseTavernRegex ? 'checked' : ''} /><span>优先交由酒馆全局正则渲染</span></label>
        <div class="he-row"><span class="he-hint">包裹标签：</span><input class="he-input he-inline-inp" id="he-csw-reg-tag" value="${escapeHtml(gs.ssRegexWrapTag || 'theater')}" style="width:90px !important; padding:3px 7px !important; font-size:12px !important;" /></div>
      </div>
    </div>
    <div class="he-hint">可用占位符：<code>{{title}}</code>、<code>{{coords}}</code>、<code>{{date}}</code>、<code>{{avatar}}</code>、<code>{{body}}</code>。</div>
    <textarea class="he-textarea" id="he-csw-tpl-ta" style="min-height:190px; font-family:monospace; font-size:12px !important;">${escapeHtml(gs.ssCustomHtmlTpl || DEFAULT_CUSTOM_SKIN_TPL)}</textarea>
    <div class="he-row" style="justify-content:space-between; margin-top:4px;">
      <button type="button" class="he-btn" id="he-csw-reset">${ICONS.undo} <span>恢复默认模板</span></button>
      <div class="he-row"><button type="button" class="he-btn" id="he-csw-cancel"><span>取消</span></button><button type="button" class="he-btn he-btn-primary" id="he-csw-save">${ICONS.check} <span>保存并启用自由工坊</span></button></div>
    </div>`;
  alertEl.classList.add('he-open');
  alertEl.onclick = e => { if (e.target === alertEl) closeSelf(); };
  bodyEl.querySelector('#he-csw-x')?.addEventListener('click', closeSelf);
  bodyEl.querySelector('#he-csw-cancel')?.addEventListener('click', closeSelf);
  bodyEl.querySelector('#he-csw-reset')?.addEventListener('click', () => { const ta = bodyEl.querySelector('#he-csw-tpl-ta'); if (ta) ta.value = DEFAULT_CUSTOM_SKIN_TPL; });
  bodyEl.querySelector('#he-csw-save')?.addEventListener('click', () => {
    gs.ssUseTavernRegex = !!bodyEl.querySelector('#he-csw-use-regex')?.checked;
    gs.ssRegexWrapTag = (bodyEl.querySelector('#he-csw-reg-tag')?.value || 'theater').trim() || 'theater';
    gs.ssCustomHtmlTpl = (bodyEl.querySelector('#he-csw-tpl-ta')?.value || '').trim() || DEFAULT_CUSTOM_SKIN_TPL;
    gs.ssSkinLayout = 'custom_tpl';
    HE.saveGlobalSettings(); closeSelf();
    if (typeof onSavedCallback === 'function') onSavedCallback();
    HE.showToast('自由工坊模板已保存生效！', 'ok');
  });
}

function openSubModal(titleText, bodyHtml, isFullZoom, onMount) {
  ensureMainPanelMounted();
  S.activeSideStoryRefreshHook = null;
  const sm = document.getElementById('he-submodal');
  const box = document.getElementById('he-submodal-box');
  const head = document.getElementById('he-submodal-title');
  const body = document.getElementById('he-submodal-body');
  if (!sm || !box || !head || !body) return;
  box.classList.toggle('he-zoom-full', !!isFullZoom);
  head.textContent = titleText;
  body.innerHTML = bodyHtml;
  sm.classList.add('he-open');
  if (typeof onMount === 'function') onMount(body);
}

function closeSubModal() {
  try { document.activeElement?.blur?.(); } catch (_) {}
  S.activeSideStoryRefreshHook = null;
  document.getElementById('he-submodal')?.classList.remove('he-open');
}

function openConfirmDialog(title, descHtml, confirmLabel, onConfirm) {
  openSubModal(`请确认 · ${title}`, `<div style="font-size:13px; line-height:1.55; color:var(--he-text);">${descHtml}</div><div class="he-row" style="justify-content:flex-end; margin-top:10px;"><button type="button" class="he-btn" id="he-cfm-cancel"><span>取消</span></button><button type="button" class="he-btn he-btn-primary" id="he-cfm-ok"><span>${escapeHtml(confirmLabel || '确认执行')}</span></button></div>`, false, body => {
    body.querySelector('#he-cfm-cancel')?.addEventListener('click', closeSubModal);
    body.querySelector('#he-cfm-ok')?.addEventListener('click', () => { closeSubModal(); onConfirm(); });
  });
}

function openMergeActsModal(d, selectedIndices, onConfirmMerge) {
  const titlesPreview = selectedIndices.map(i => `第 ${i + 1} 幕《${d.acts[i]?.title || '未命名'}》`).join(' + ');
  openSubModal(`浓缩合并勾选分幕（共 ${selectedIndices.length} 幕）`, `<div class="he-card"><div class="he-hint" style="color:var(--he-text) !important;">即将合并：<b>${escapeHtml(titlesPreview)}</b>。</div><div><div class="he-label"><span>本次合并侧重叮嘱（选填）：</span></div><textarea class="he-textarea" id="he-merge-custom-note" style="min-height:76px;"></textarea></div><div class="he-row" style="justify-content:flex-end; margin-top:4px;"><button type="button" class="he-btn" id="he-mg-cancel"><span>取消</span></button><button type="button" class="he-btn he-btn-primary" id="he-mg-ok">${ICONS.spark} <span>开始定向合并</span></button></div></div>`, false, body => {
    body.querySelector('#he-mg-cancel')?.addEventListener('click', closeSubModal);
    body.querySelector('#he-mg-ok')?.addEventListener('click', () => { const userNote = (body.querySelector('#he-merge-custom-note')?.value || '').trim(); closeSubModal(); onConfirmMerge(userNote); });
  });
}

function openPayloadPreviewModal(d) {
  const info = HE.computeEffectivePayloadPreview(d);
  const hits = HE.getTriggeredFlashbacks(d);
  const wokeActs = HE.getEffectiveActsForPrompt(d, true).filter(x => x.woke);
  openSubModal(`本轮实际发给 AI 的记忆负载预览`, `<div class="he-card" style="padding:9px 12px;"><div class="he-row" style="justify-content:space-between;"><span style="font-size:12.5px;"><b>当前状态：</b>${escapeHtml(info.modeDesc)}</span><span class="he-badge">预估约 ${info.totalTokens} Tokens</span></div><div class="he-hint">当轮唤醒：${wokeActs.length} 幕休眠旧卷 + ${hits.length} 条条件反射</div></div><textarea class="he-textarea" id="he-payload-prev-ta" readonly style="min-height:46vh; font-family:monospace; font-size:12px !important;"></textarea><div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn" id="he-prev-copy"><span>复制组装原文</span></button><button type="button" class="he-btn he-btn-primary" id="he-prev-close"><span>关闭</span></button></div>`, false, body => {
    const ta = body.querySelector('#he-payload-prev-ta'); if (ta) ta.value = info.previewText || '';
    body.querySelector('#he-prev-copy')?.addEventListener('click', async () => { if (await copyTextSafe(info.previewText || '')) HE.showToast('已复制本轮注入原文', 'ok'); });
    body.querySelector('#he-prev-close')?.addEventListener('click', closeSubModal);
  });
}

function openMindTimelineModal(d) {
  let filterChar = 'ALL';
  function renderView(body) {
    const allNodes = Array.isArray(d.mindTimeline) ? d.mindTimeline : [];
    const charNames = Array.from(new Set([...(d.profiles || []).map(p => p.name), ...allNodes.map(n => n.charName)].filter(Boolean)));
    const shown = filterChar === 'ALL' ? allNodes : allNodes.filter(n => n.charName === filterChar);
    const filterOpts = `<option value="ALL">全部角色 (${allNodes.length})</option>` + charNames.map(c => `<option value="${escapeHtml(c)}" ${c === filterChar ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('');
    const nodesHtml = !shown.length
      ? `<div class="he-hint">尚无心路演进节点。每次确认提炼新总结时会自动镌刻角色当下的心声与潜意识变化。</div>`
      : `<div class="he-timeline">` + shown.map((n, idx) => `<div class="he-timeline-node"><div class="he-row" style="justify-content:space-between;"><span style="font-size:12.5px; font-weight:600; color:var(--he-accent);">#${idx + 1} · ${escapeHtml(n.charName)} · 《${escapeHtml(n.actTitle || '阶段印记')}》</span><div class="he-row"><span class="he-badge">${escapeHtml(n.time || '')}</span><button type="button" class="he-btn he-btn-danger" data-del-tl="${escapeHtml(n.id)}" style="padding:2px 6px !important; min-height:24px !important;">${ICONS.trash}</button></div></div>${n.innerVoice ? `<div style="font-size:12.5px; color:var(--he-text);"><b>潜台词心声：</b>「${escapeHtml(n.innerVoice)}」</div>` : ''}${n.selfBase ? `<div class="he-hint" style="color:var(--he-text) !important;"><b>心境微变：</b>${escapeHtml(n.selfBase)}</div>` : ''}${n.subconscious ? `<div class="he-hint"><b>下意识双标：</b>${escapeHtml(n.subconscious)}</div>` : ''}</div>`).join('') + `</div>`;

    body.innerHTML = `<div class="he-row" style="justify-content:space-between;"><select class="he-select he-inline-sel" id="he-tl-char-sel">${filterOpts}</select><button type="button" class="he-btn he-btn-primary" id="he-tl-snap-now">${ICONS.plus} <span>定格当下心境入轴</span></button></div><div style="display:flex; flex-direction:column; gap:8px; margin-top:4px;">${nodesHtml}</div>`;
    body.querySelector('#he-tl-char-sel')?.addEventListener('change', e => { filterChar = e.target.value || 'ALL'; renderView(body); });
    body.querySelector('#he-tl-snap-now')?.addEventListener('click', async () => {
      const curProf = HE.getCurrentProfile(d);
      if (!HE.isProfileHasContent(curProf)) { HE.showToast('当前角色心智栏为空', 'err'); return; }
      const defTitle = d.acts?.length ? d.acts[d.acts.length - 1].title : '手动定格印记';
      const label = await openCustomInputModal('定格当下心境入轴', '起个阶段小标题：', defTitle, false, '');
      if (label === null) return;
      d.mindTimeline.push({ id: 'mt_' + Date.now(), time: new Date().toLocaleString(), actTitle: label.trim() || '手动定格印记', charName: curProf.name || '主控角色', innerVoice: curProf.innerVoice || '', selfBase: curProf.selfBase || '', subconscious: curProf.subconscious || '' });
      await HE.saveWorkingData(); renderView(body); HE.showToast('已镌刻至演进轴', 'ok');
    });
    body.querySelectorAll('[data-del-tl]').forEach(btn => btn.addEventListener('click', async () => {
      d.mindTimeline = (d.mindTimeline || []).filter(x => x.id !== btn.getAttribute('data-del-tl'));
      await HE.saveWorkingData(); renderView(body);
    }));
  }
  openSubModal(`心路回响演进轴`, `<div></div>`, false, body => renderView(body));
}

// =========================================================================
// 全屏阅读器（内嵌 Canvas 智能色环 + 分类双列网格 + 缩略图直删 + Zine 超清导图）
// =========================================================================

let cachedStageSelection = '';
let selectionWatcherBound = false;
let cachedWheelImageData = null;

function ensureStageSelectionWatcher() {
  if (selectionWatcherBound) return;
  selectionWatcherBound = true;
  document.addEventListener('selectionchange', () => {
    try {
      const viewer = document.getElementById('he-theater-viewer');
      if (!viewer || !viewer.classList.contains('he-open')) return;
      const sel = window.getSelection?.();
      if (!sel || !sel.rangeCount) return;
      const txt = String(sel.toString() || '').replace(/[\r\n]+/g, ' ').trim();
      if (!txt || txt.length > 48) return;
      const stage = document.getElementById('he-tv-stage');
      if (stage && (stage.contains(sel.anchorNode) || stage.contains(sel.focusNode))) cachedStageSelection = txt;
    } catch (_) {}
  });
}

function drawHueSatWheelOnCanvas(cv, curH, curS, curL) {
  if (!cv) return;
  const size = 116, r = size / 2;
  const c2d = cv.getContext('2d');
  if (!cachedWheelImageData) {
    const imgData = c2d.createImageData(size, size);
    const data = imgData.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - r + 0.5, dy = y - r + 0.5;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const idx = (y * size + x) * 4;
        if (dist > r) { data[idx + 3] = 0; continue; }
        const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
        const sat = Math.min(100, (dist / r) * 100);
        const num = parseInt(HE.hslToHex(hue, sat, 52).slice(1), 16);
        data[idx] = (num >> 16) & 255; data[idx + 1] = (num >> 8) & 255; data[idx + 2] = num & 255;
        data[idx + 3] = dist > r - 1.2 ? Math.round((r - dist) * 210) : 255;
      }
    }
    cachedWheelImageData = imgData;
  }
  c2d.clearRect(0, 0, size, size);
  c2d.putImageData(cachedWheelImageData, 0, 0);
  const rad = (curH * Math.PI) / 180;
  const dist = (Math.max(0, Math.min(100, curS)) / 100) * (r - 4);
  c2d.beginPath();
  c2d.arc(r + Math.cos(rad) * dist, r + Math.sin(rad) * dist, 5.5, 0, Math.PI * 2);
  c2d.fillStyle = HE.hslToHex(curH, curS, curL);
  c2d.fill();
  c2d.lineWidth = 2;
  c2d.strokeStyle = curL > 55 ? '#1a1a1d' : '#ffffff';
  c2d.stroke();
}

function openTheaterViewerModal(storyObj) {
  ensureMainPanelMounted();
  ensureStageSelectionWatcher();
  cachedStageSelection = '';

  const viewer = document.getElementById('he-theater-viewer');
  const titleEl = document.getElementById('he-tv-title');
  const drawerEl = document.getElementById('he-tv-skin-drawer');
  const toggleBtn = document.getElementById('he-tv-toggle-skin');
  const brushTopBtn = document.getElementById('he-tv-brush-btn');
  const bodyEl = document.getElementById('he-tv-body');
  if (!viewer || !titleEl || !bodyEl || !storyObj) return;

  const hasRawHtml = HE.storyContainsRawHtml(storyObj);
  let forceSkinView = !hasRawHtml;
  let drawerOpen = false;
  let expandPanel = '';
  let wheelTarget = 'paper';
  const savedScrollMap = { lay: 0, pal: 0, fnt: 0, tfnt: 0, sz: 0, hero: 0, bg: 0 };

  const effInit = HE.getStoryEffectiveSkinCfg(storyObj);
  let curCfg = JSON.parse(JSON.stringify(effInit.cfg));
  const getActivePalObjNow = () => HE.getStoryEffectiveSkinCfg(storyObj, curCfg).palObj;

  function syncTopModalTitle() {
    const prefix = (curCfg.showCharAttr && storyObj.charName) ? `[${storyObj.charName}] ` : '';
    titleEl.textContent = `${prefix}${storyObj.title || '番外手札'}`;
    if (brushTopBtn) {
      const cnt = Array.isArray(curCfg.spanRules) ? curCfg.spanRules.length : 0;
      brushTopBtn.style.display = forceSkinView ? 'inline-flex' : 'none';
      brushTopBtn.classList.toggle('he-btn-primary', cnt > 0);
      brushTopBtn.innerHTML = `${ICONS.edit} <span>混排${cnt ? '(' + cnt + ')' : ''}</span>`;
    }
  }
  syncTopModalTitle();

  function captureDrawerScrollPositions() {
    if (!drawerEl) return;
    drawerEl.querySelectorAll('.he-chip-scroll[data-scroll-key]').forEach(el => {
      const k = el.getAttribute('data-scroll-key'); if (k) savedScrollMap[k] = el.scrollLeft;
    });
  }

  function restoreDrawerScrollPositions(autoCenterFirstOpen) {
    if (!drawerEl) return;
    drawerEl.querySelectorAll('.he-chip-scroll[data-scroll-key]').forEach(el => {
      const k = el.getAttribute('data-scroll-key'); if (!k) return;
      if (autoCenterFirstOpen && savedScrollMap[k] === 0) {
        const activeBtn = el.querySelector('.is-on');
        if (activeBtn && activeBtn.offsetLeft > el.clientWidth * 0.65) savedScrollMap[k] = Math.max(0, activeBtn.offsetLeft - Math.round(el.clientWidth * 0.35));
      }
      el.scrollLeft = savedScrollMap[k] || 0;
    });
  }

  function persistSkinToVault() {
    const gs = S.globalSettings;
    const vault = HE.loadSideStoryVault().slice();
    const found = vault.find(x => x.id === storyObj.id);
    if (found) {
      found.skinCfg = JSON.parse(JSON.stringify(curCfg));
      if (!hasRawHtml) found.renderMode = 'skin';
      HE.saveSideStoryVault(vault);
    }
    storyObj.skinCfg = JSON.parse(JSON.stringify(curCfg));
    gs.ssSkinLayout = curCfg.layout; gs.ssSkinPalette = curCfg.palette; gs.ssCustomPalObj = curCfg.customPalObj || null;
    gs.ssSkinFont = curCfg.font; gs.ssTitleFont = curCfg.titleFont || 'same'; gs.ssSkinSize = curCfg.size;
    gs.ssShowCharAttr = !!curCfg.showCharAttr; gs.ssHeroMode = curCfg.heroMode || 'off';
    gs.ssHeroHeight = Number(curCfg.heroHeight) || 250; gs.ssHeroScale = Number(curCfg.heroScale) || 100;
    gs.ssHeroPosX = Number(curCfg.heroPosX ?? 50); gs.ssHeroPos = Number(curCfg.heroPos ?? 18);
    gs.ssHeroFeather = Number(curCfg.heroFeather ?? 55); gs.ssHeroBlur = Number(curCfg.heroBlur ?? 0);
    gs.ssHeroAssetId = curCfg.heroAssetId || ''; gs.ssBgMode = curCfg.bgMode || 'off';
    gs.ssBgOpacity = Number(curCfg.bgOpacity ?? 85); gs.ssBgScale = Number(curCfg.bgScale) || 100;
    gs.ssBgRepeat = curCfg.bgRepeat || 'repeat'; gs.ssBgAssetId = curCfg.bgAssetId || '';
    gs.ssShowHeroAvatar = curCfg.heroMode === 'avatar';
    HE.saveGlobalSettings(); syncTopModalTitle();
    if (typeof S.activeSideStoryRefreshHook === 'function') S.activeSideStoryRefreshHook();
  }

  function triggerOpenSpanBrush() {
    const liveSel = String(window.getSelection?.()?.toString() || '').replace(/[\r\n]+/g, ' ').trim();
    openSpanBrushModal(curCfg, liveSel || cachedStageSelection, () => {
      persistSkinToVault(); if (drawerOpen) renderDrawerControls(false); refreshStageOnly();
    });
  }
  if (brushTopBtn) brushTopBtn.onclick = e => { e.stopPropagation(); triggerOpenSpanBrush(); };

  function buildFontCategoryGridHtml(allFonts, curVal, attrName, includeSame) {
    const groups = [
      { key: 'song', title: '清瘦宋明 · 正文耐读' },
      { key: 'calli', title: '江湖行楷 · 手写书法' },
      { key: 'en', title: '西文花体 · 画报混排' },
      { key: 'other', title: '现代黑体 & 自添字库' }
    ];
    let html = `<div class="he-expand-box">`;
    if (includeSame) html += `<div class="he-row"><button type="button" class="he-pill-chip ${curVal === 'same' ? 'is-on' : ''}" ${attrName}="same">跟随正文字体</button></div>`;
    groups.forEach(g => {
      const items = allFonts.filter(f => (g.key === 'other' ? (f.cat === 'other' || f.cat === 'custom' || !f.cat) : f.cat === g.key));
      if (!items.length) return;
      html += `<div style="font-size:11px; color:var(--he-muted); font-weight:600; margin-top:2px;">${g.title}</div><div class="he-expand-grid">` +
        items.map(f => `<button type="button" class="he-pill-chip ${curVal === f.id ? 'is-on' : ''}" ${attrName}="${escapeHtml(f.id)}" style="justify-content:center !important;">${escapeHtml(f.short)}</button>`).join('') + `</div>`;
    });
    return html + `</div>`;
  }

  function renderDrawerControls(isFirstExpand) {
    if (!drawerEl) return;
    if (!isFirstExpand) captureDrawerScrollPositions();
    drawerEl.classList.toggle('he-open', drawerOpen);
    if (toggleBtn) {
      toggleBtn.classList.toggle('he-btn-primary', drawerOpen);
      toggleBtn.innerHTML = `${ICONS.palette} <span>${drawerOpen ? '收起' : '装帧'}</span>`;
    }
    if (!drawerOpen) return;

    if (!forceSkinView && hasRawHtml) {
      drawerEl.innerHTML = `<div class="he-row" style="justify-content:space-between; width:100%;"><span class="he-hint">当前正在浏览「AI 原版网页排版」</span><button type="button" class="he-btn he-btn-primary" id="he-tv-try-skin">${ICONS.palette} <span>试穿换肤书页/Zine画报</span></button></div>`;
      drawerEl.querySelector('#he-tv-try-skin')?.addEventListener('click', e => { e.stopPropagation(); forceSkinView = true; syncTopModalTitle(); renderDrawerControls(true); refreshStageOnly(); });
      return;
    }

    const allFonts = HE.getAllAvailableSkinFonts();
    const customPals = HE.loadCustomPalettes();
    const heroAssets = HE.loadHeroAssets();
    const bgAssets = HE.loadBgAssets();

    const layPills = SS_LAYOUTS.map(x => `<button type="button" class="he-pill-chip ${x.id === curCfg.layout ? 'is-on' : ''}" data-tv-lay="${x.id}">${escapeHtml(x.short)}</button>`).join('');
    const builtinSwatches = SS_PALETTES.map((p, idx) => `<button type="button" class="he-swatch-a ${p.id === curCfg.palette ? 'is-on' : ''}" data-tv-pal="${p.id}" title="${idx + 1}. ${escapeHtml(p.name)}" style="background:${p.paper} !important; color:${p.text} !important; -webkit-text-fill-color:${p.text} !important;">A<i style="background:${p.accent} !important;"></i></button>`).join('');
    const customSwatches = customPals.map(p => `<span class="he-asset-wrap"><button type="button" class="he-swatch-a ${p.id === curCfg.palette ? 'is-on' : ''}" data-tv-pal="${escapeHtml(p.id)}" title="${escapeHtml(p.name)}" style="background:${p.paper} !important; color:${p.text} !important; -webkit-text-fill-color:${p.text} !important;">A<i style="background:${p.accent} !important;"></i></button><button type="button" class="he-mini-del" data-del-cpal="${escapeHtml(p.id)}" title="删除此色卡">×</button></span>`).join('');

    const fntPills = allFonts.map(f => `<button type="button" class="he-pill-chip ${f.id === curCfg.font ? 'is-on' : ''}" data-tv-fnt="${escapeHtml(f.id)}">${escapeHtml(f.short)}</button>`).join('');
    const curTitleFnt = curCfg.titleFont || 'same';
    const titleFntPills = `<button type="button" class="he-pill-chip ${curTitleFnt === 'same' ? 'is-on' : ''}" data-tv-tfnt="same">同正文</button>` + allFonts.map(f => `<button type="button" class="he-pill-chip ${f.id === curTitleFnt ? 'is-on' : ''}" data-tv-tfnt="${escapeHtml(f.id)}">${escapeHtml(f.short)}</button>`).join('');
    const szPills = SS_SIZES.map(s => `<button type="button" class="he-pill-chip ${s.id === curCfg.size ? 'is-on' : ''}" data-tv-sz="${s.id}">${escapeHtml(s.short)}</button>`).join('');

    const heroThumbs = heroAssets.map(a => `<span class="he-asset-wrap"><button type="button" class="he-asset-thumb ${curCfg.heroMode === 'custom' && curCfg.heroAssetId === a.id ? 'is-on' : ''}" data-tv-hero-ast="${escapeHtml(a.id)}"><img src="${escapeHtml(a.dataUrl)}" alt=""/></button><button type="button" class="he-mini-del" data-del-hero-id="${escapeHtml(a.id)}" title="直接删除此图">×</button></span>`).join('');
    const bgThumbs = bgAssets.map(a => `<span class="he-asset-wrap"><button type="button" class="he-asset-thumb ${curCfg.bgMode === 'custom' && curCfg.bgAssetId === a.id ? 'is-on' : ''}" data-tv-bg-ast="${escapeHtml(a.id)}"><img src="${escapeHtml(a.dataUrl)}" alt=""/></button><button type="button" class="he-mini-del" data-del-bg-id="${escapeHtml(a.id)}" title="直接删除此图">×</button></span>`).join('');
    const repLabelMap = { repeat: '平铺不拉伸', cover: '单张铺满', top: '顶部单张' };

    const activePalNow = getActivePalObjNow();
    const curTargetHex = wheelTarget === 'text' ? activePalNow.text : (wheelTarget === 'accent' ? activePalNow.accent : activePalNow.paper);
    const curHsl = HE.hexToHsl(curTargetHex);

    const wheelPanelHtml = expandPanel === 'pal_wheel' ? `
      <div class="he-expand-box" id="he-wheel-panel">
        <div class="he-row" style="justify-content:space-between;">
          <div class="he-row">
            <button type="button" class="he-pill-chip ${wheelTarget === 'paper' ? 'is-on' : ''}" data-wh-target="paper">调纸底(智能配字)</button>
            <button type="button" class="he-pill-chip ${wheelTarget === 'text' ? 'is-on' : ''}" data-wh-target="text">单调字色</button>
            <button type="button" class="he-pill-chip ${wheelTarget === 'accent' ? 'is-on' : ''}" data-wh-target="accent">单调强调色</button>
          </div>
          <button type="button" class="he-btn he-btn-primary" id="he-wh-save-card" style="height:26px !important; min-height:26px !important; padding:0 9px !important;">${ICONS.plus} <span>存为色卡</span></button>
        </div>
        <div class="he-row" style="gap:14px !important; align-items:center !important; flex-wrap:nowrap !important;">
          <canvas id="he-hsl-wheel-cv" width="116" height="116" style="width:116px !important; height:116px !important; flex:0 0 116px !important; border-radius:50% !important; cursor:crosshair !important; touch-action:none !important; box-shadow:0 2px 10px rgba(0,0,0,0.35) !important;"></canvas>
          <div style="flex:1; min-width:0; display:flex; flex-direction:column; gap:8px;">
            <div class="he-row" style="justify-content:space-between;"><span class="he-hint">明度 (<span id="he-wh-l-lbl">${curHsl.l}</span>%)</span><input class="he-input he-inline-inp" id="he-wh-hex-inp" value="${escapeHtml(curTargetHex)}" style="width:86px !important; height:25px !important; padding:2px 6px !important; font-family:monospace; font-size:12px !important;" /></div>
            <input type="range" id="he-wh-l-range" min="4" max="98" value="${curHsl.l}" style="width:100% !important; accent-color:var(--he-accent) !important;" />
            <div class="he-hint">拖动圆环选色相饱和度，拉动滑块调节深浅，卡片实时预览！</div>
          </div>
        </div>
      </div>` : '';

    const layExpandHtml = expandPanel === 'lay' ? `<div class="he-expand-box"><div class="he-expand-grid">${SS_LAYOUTS.map(x => `<button type="button" class="he-pill-chip ${x.id === curCfg.layout ? 'is-on' : ''}" data-tv-lay="${x.id}" style="justify-content:center !important;">${escapeHtml(x.short)}</button>`).join('')}</div></div>` : '';
    const fntExpandHtml = expandPanel === 'fnt' ? buildFontCategoryGridHtml(allFonts, curCfg.font, 'data-tv-fnt', false) : '';
    const tfntExpandHtml = expandPanel === 'tfnt' ? buildFontCategoryGridHtml(allFonts, curTitleFnt, 'data-tv-tfnt', true) : '';

    drawerEl.innerHTML = `
      <div class="he-drawer-row">
        <span class="he-drawer-lbl">版式</span>
        <div class="he-chip-scroll" data-scroll-key="lay">${layPills}</div>
        ${curCfg.layout === 'custom_tpl' ? `<button type="button" class="he-btn he-btn-primary" id="he-tv-edit-tpl" style="height:26px !important; min-height:26px !important; padding:0 7px !important;"><span>工坊</span></button>` : ''}
        <button type="button" class="he-pill-chip ${expandPanel === 'lay' ? 'is-on' : ''}" data-tv-exp="lay">${expandPanel === 'lay' ? '收起▲' : '全部▼'}</button>
      </div>
      ${layExpandHtml}
      <div class="he-drawer-row">
        <span class="he-drawer-lbl">纸墨</span>
        <div class="he-chip-scroll" data-scroll-key="pal">${customSwatches}${builtinSwatches}</div>
        <button type="button" class="he-pill-chip ${expandPanel === 'pal_wheel' || curCfg.palette === 'custom_live' ? 'is-on' : ''}" data-tv-exp="pal_wheel">${expandPanel === 'pal_wheel' ? '收色环▲' : '🎨色环'}</button>
      </div>
      ${wheelPanelHtml}
      <div class="he-drawer-row">
        <span class="he-drawer-lbl">正文</span>
        <div class="he-chip-scroll" data-scroll-key="fnt">${fntPills}</div>
        <button type="button" class="he-pill-chip ${expandPanel === 'fnt' ? 'is-on' : ''}" data-tv-exp="fnt">${expandPanel === 'fnt' ? '收起▲' : '全部▼'}</button>
        <button type="button" class="he-btn" id="he-tv-add-font" style="height:26px !important; min-height:26px !important; padding:0 7px !important;">${ICONS.plus}<span>字库</span></button>
      </div>
      ${fntExpandHtml}
      <div class="he-drawer-row">
        <span class="he-drawer-lbl">标题</span>
        <div class="he-chip-scroll" data-scroll-key="tfnt">${titleFntPills}</div>
        <button type="button" class="he-pill-chip ${expandPanel === 'tfnt' ? 'is-on' : ''}" data-tv-exp="tfnt">${expandPanel === 'tfnt' ? '收起▲' : '全部▼'}</button>
      </div>
      ${tfntExpandHtml}
      <div class="he-drawer-row">
        <span class="he-drawer-lbl">字号</span>
        <div class="he-chip-scroll" data-scroll-key="sz">
          ${szPills}
          <button type="button" class="he-pill-chip ${(curCfg.spanRules && curCfg.spanRules.length) ? 'is-on' : ''}" id="he-tv-drawer-brush">混排笔(${(curCfg.spanRules || []).length})</button>
          <button type="button" class="he-pill-chip ${curCfg.showCharAttr ? 'is-on' : ''}" id="he-tv-toggle-attr">${curCfg.showCharAttr ? '署名:显' : '署名:隐'}</button>
          ${hasRawHtml ? `<button type="button" class="he-pill-chip is-on" id="he-tv-back-raw">切回原版HTML</button>` : ''}
        </div>
      </div>
      <div class="he-drawer-row">
        <span class="he-drawer-lbl">顶图</span>
        <div class="he-chip-scroll" data-scroll-key="hero">
          <input type="file" id="he-tv-up-hero" accept="image/*" style="display:none !important;" />
          <button type="button" class="he-pill-chip ${curCfg.heroMode === 'off' ? 'is-on' : ''}" data-tv-hmode="off">关</button>
          <button type="button" class="he-pill-chip ${curCfg.heroMode === 'avatar' ? 'is-on' : ''}" data-tv-hmode="avatar">角色头像</button>
          <button type="button" class="he-pill-chip" id="he-tv-btn-up-hero">+选顶图</button>
          ${heroThumbs}
          ${curCfg.heroMode !== 'off' ? `
            <span class="he-num-chip">缩<input type="number" id="he-tv-inp-hsc" min="50" max="300" value="${curCfg.heroScale ?? 100}" />%</span>
            <span class="he-num-chip">横X<input type="number" id="he-tv-inp-hpx" min="0" max="100" value="${curCfg.heroPosX ?? 50}" />%</span>
            <span class="he-num-chip">纵Y<input type="number" id="he-tv-inp-hp" min="0" max="100" value="${curCfg.heroPos ?? 18}" />%</span>
            <span class="he-num-chip">高<input type="number" id="he-tv-inp-hh" min="60" max="600" value="${curCfg.heroHeight}" />px</span>
            <span class="he-num-chip">羽化<input type="number" id="he-tv-inp-hf" min="0" max="95" value="${curCfg.heroFeather ?? 55}" />%</span>
            <span class="he-num-chip">柔焦<input type="number" id="he-tv-inp-hb" min="0" max="15" step="0.5" value="${curCfg.heroBlur ?? 0}" />px</span>
          ` : ''}
        </div>
      </div>
      <div class="he-drawer-row">
        <span class="he-drawer-lbl">透底</span>
        <div class="he-chip-scroll" data-scroll-key="bg">
          <input type="file" id="he-tv-up-bg" accept="image/*" style="display:none !important;" />
          <button type="button" class="he-pill-chip ${curCfg.bgMode === 'off' ? 'is-on' : ''}" data-tv-bgmode="off">纯纸无图</button>
          <button type="button" class="he-pill-chip ${curCfg.bgMode === 'tavern' ? 'is-on' : ''}" data-tv-bgmode="tavern">酒馆背景</button>
          <button type="button" class="he-pill-chip" id="he-tv-btn-up-bg">+选透底图</button>
          ${bgThumbs}
          ${curCfg.bgMode !== 'off' ? `
            <span class="he-num-chip">纸雾<input type="number" id="he-tv-inp-bgop" min="0" max="100" value="${curCfg.bgOpacity}" />%</span>
            <span class="he-num-chip">缩放<input type="number" id="he-tv-inp-bgsc" min="20" max="250" value="${curCfg.bgScale}" />%</span>
            <button type="button" class="he-pill-chip is-on" id="he-tv-cycle-bgrep">${repLabelMap[curCfg.bgRepeat] || '平铺不拉伸'}</button>
          ` : ''}
        </div>
      </div>`;

    restoreDrawerScrollPositions(!!isFirstExpand);
    drawerEl.querySelectorAll('.he-chip-scroll[data-scroll-key]').forEach(sc => sc.addEventListener('scroll', () => { const k = sc.getAttribute('data-scroll-key'); if (k) savedScrollMap[k] = sc.scrollLeft; }, { passive: true }));
    drawerEl.querySelectorAll('[data-tv-exp]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const t = b.getAttribute('data-tv-exp'); expandPanel = (expandPanel === t) ? '' : t; renderDrawerControls(false); }));

    if (expandPanel === 'pal_wheel') {
      const wheelCv = drawerEl.querySelector('#he-hsl-wheel-cv');
      const lRange = drawerEl.querySelector('#he-wh-l-range');
      const lLbl = drawerEl.querySelector('#he-wh-l-lbl');
      const hexInp = drawerEl.querySelector('#he-wh-hex-inp');
      let liveH = curHsl.h, liveS = curHsl.s, liveL = curHsl.l;
      drawHueSatWheelOnCanvas(wheelCv, liveH, liveS, liveL);

      const applyWheelHex = newHex => {
        const basePal = getActivePalObjNow();
        curCfg.customPalObj = HE.buildSmartPaletteFromPaperHex(basePal.paper, basePal, wheelTarget, newHex);
        curCfg.palette = 'custom_live';
        if (hexInp && document.activeElement !== hexInp) hexInp.value = newHex;
        if (lLbl) lLbl.textContent = String(liveL);
        drawHueSatWheelOnCanvas(wheelCv, liveH, liveS, liveL);
        refreshStageOnly();
      };

      let wheelDragging = false;
      const pickFromPointer = ev => {
        const rect = wheelCv.getBoundingClientRect();
        const r = rect.width / 2;
        const dx = ev.clientX - rect.left - r, dy = ev.clientY - rect.top - r;
        liveH = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360);
        liveS = Math.round(Math.min(100, (Math.sqrt(dx * dx + dy * dy) / r) * 100));
        applyWheelHex(HE.hslToHex(liveH, liveS, liveL));
      };
      wheelCv?.addEventListener('pointerdown', ev => { ev.stopPropagation(); wheelDragging = true; try { wheelCv.setPointerCapture(ev.pointerId); } catch (_) {} pickFromPointer(ev); });
      wheelCv?.addEventListener('pointermove', ev => { if (wheelDragging) pickFromPointer(ev); });
      const endWheelDrag = ev => { if (!wheelDragging) return; wheelDragging = false; try { wheelCv.releasePointerCapture(ev.pointerId); } catch (_) {} persistSkinToVault(); };
      wheelCv?.addEventListener('pointerup', endWheelDrag);
      wheelCv?.addEventListener('pointercancel', endWheelDrag);

      lRange?.addEventListener('input', () => { liveL = parseInt(lRange.value, 10) || 50; applyWheelHex(HE.hslToHex(liveH, liveS, liveL)); });
      lRange?.addEventListener('change', () => persistSkinToVault());
      hexInp?.addEventListener('change', () => {
        let v = (hexInp.value || '').trim();
        if (/^[0-9a-fA-F]{6}$/.test(v)) v = '#' + v;
        if (/^#[0-9a-fA-F]{3,6}$/.test(v)) {
          const parsed = HE.hexToHsl(v);
          liveH = parsed.h; liveS = parsed.s; liveL = parsed.l;
          if (lRange) lRange.value = String(liveL);
          applyWheelHex(v); persistSkinToVault();
        }
      });
      drawerEl.querySelectorAll('[data-wh-target]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); wheelTarget = b.getAttribute('data-wh-target') || 'paper'; renderDrawerControls(false); }));
      drawerEl.querySelector('#he-wh-save-card')?.addEventListener('click', e => {
        e.stopPropagation();
        const palNow = getActivePalObjNow();
        const list = HE.loadCustomPalettes().slice();
        const newId = 'cpal_' + Date.now();
        list.unshift(Object.assign({}, palNow, { id: newId, short: '自定' + (list.length + 1), name: `自定色卡 #${list.length + 1} (${palNow.paper})` }));
        HE.saveCustomPalettes(list); curCfg.palette = newId;
        persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
        HE.showToast('已存入纸墨色板！', 'ok');
      });
    }

    drawerEl.querySelectorAll('[data-tv-lay]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); curCfg.layout = b.getAttribute('data-tv-lay'); if (expandPanel === 'lay') expandPanel = '';
      persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
    }));
    drawerEl.querySelectorAll('[data-tv-pal]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); curCfg.palette = b.getAttribute('data-tv-pal');
      const hitPal = HE.getAllAvailablePalettes().find(x => x.id === curCfg.palette);
      persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
      if (hitPal) HE.showToast(`纸墨：${hitPal.short}`, 'ok', null, 1200);
    }));
    drawerEl.querySelectorAll('[data-del-cpal]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const cid = b.getAttribute('data-del-cpal');
      HE.saveCustomPalettes(HE.loadCustomPalettes().filter(x => x.id !== cid));
      if (curCfg.palette === cid) curCfg.palette = 'warm_book';
      persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
    }));
    drawerEl.querySelectorAll('[data-tv-fnt]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); curCfg.font = b.getAttribute('data-tv-fnt'); HE.ensureCloudFontLoaded(curCfg.font);
      if (expandPanel === 'fnt') expandPanel = '';
      persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
    }));
    drawerEl.querySelectorAll('[data-tv-tfnt]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); curCfg.titleFont = b.getAttribute('data-tv-tfnt') || 'same';
      if (curCfg.titleFont !== 'same') HE.ensureCloudFontLoaded(curCfg.titleFont);
      if (expandPanel === 'tfnt') expandPanel = '';
      persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
    }));
    drawerEl.querySelectorAll('[data-tv-sz]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); curCfg.size = b.getAttribute('data-tv-sz'); persistSkinToVault(); renderDrawerControls(false); refreshStageOnly(); }));
    drawerEl.querySelector('#he-tv-drawer-brush')?.addEventListener('click', e => { e.stopPropagation(); triggerOpenSpanBrush(); });
    drawerEl.querySelector('#he-tv-toggle-attr')?.addEventListener('click', e => { e.stopPropagation(); curCfg.showCharAttr = !curCfg.showCharAttr; persistSkinToVault(); renderDrawerControls(false); refreshStageOnly(); });

    drawerEl.querySelectorAll('[data-tv-hmode]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); curCfg.heroMode = b.getAttribute('data-tv-hmode');
      if (curCfg.heroMode === 'avatar' && !HE.getActiveCharacterAvatarUrl(storyObj.charName || getCtx().name2 || '')) HE.showToast('未检测到当前角色头像，可点 +选顶图', 'err');
      persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
    }));

    const bindNumLive = (sel, field, minV, maxV, defV, isFloat) => {
      const inp = drawerEl.querySelector(sel); if (!inp) return;
      inp.addEventListener('input', () => { const v = isFloat ? parseFloat(inp.value) : parseInt(inp.value, 10); if (!isNaN(v) && v >= minV && v <= maxV) { curCfg[field] = v; refreshStageOnly(); } });
      inp.addEventListener('change', () => { const v = isFloat ? parseFloat(inp.value) : parseInt(inp.value, 10); curCfg[field] = isNaN(v) ? defV : Math.max(minV, Math.min(maxV, v)); inp.value = String(curCfg[field]); persistSkinToVault(); refreshStageOnly(); });
    };
    bindNumLive('#he-tv-inp-hsc', 'heroScale', 50, 300, 100, false);
    bindNumLive('#he-tv-inp-hpx', 'heroPosX', 0, 100, 50, false);
    bindNumLive('#he-tv-inp-hp', 'heroPos', 0, 100, 18, false);
    bindNumLive('#he-tv-inp-hh', 'heroHeight', 60, 600, 250, false);
    bindNumLive('#he-tv-inp-hf', 'heroFeather', 0, 95, 55, false);
    bindNumLive('#he-tv-inp-hb', 'heroBlur', 0, 15, 0, true);
    bindNumLive('#he-tv-inp-bgop', 'bgOpacity', 0, 100, 85, false);
    bindNumLive('#he-tv-inp-bgsc', 'bgScale', 20, 250, 100, false);

    const upHeroInp = drawerEl.querySelector('#he-tv-up-hero');
    drawerEl.querySelector('#he-tv-btn-up-hero')?.addEventListener('click', e => { e.stopPropagation(); upHeroInp?.click(); });
    upHeroInp?.addEventListener('change', async e => {
      const f = Array.from(e.target.files || []).shift(); if (!f) return;
      try {
        const dataUrl = await HE.compressVisualFileToDataUrl(f);
        const list = HE.loadHeroAssets().slice(); const newId = 'hero_' + Date.now();
        list.unshift({ id: newId, dataUrl }); HE.saveHeroAssets(list);
        curCfg.heroMode = 'custom'; curCfg.heroAssetId = newId;
        persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
      } catch (_) { HE.showToast('读取顶图失败', 'err'); }
    });
    drawerEl.querySelectorAll('[data-tv-hero-ast]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const aid = b.getAttribute('data-tv-hero-ast');
      if (curCfg.heroMode === 'custom' && curCfg.heroAssetId === aid) curCfg.heroMode = 'off'; else { curCfg.heroMode = 'custom'; curCfg.heroAssetId = aid; }
      persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
    }));
    drawerEl.querySelectorAll('[data-del-hero-id]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const delId = b.getAttribute('data-del-hero-id');
      HE.saveHeroAssets(HE.loadHeroAssets().filter(x => x.id !== delId));
      if (curCfg.heroMode === 'custom' && curCfg.heroAssetId === delId) { curCfg.heroAssetId = ''; curCfg.heroMode = 'off'; }
      persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
    }));

    drawerEl.querySelectorAll('[data-tv-bgmode]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); curCfg.bgMode = b.getAttribute('data-tv-bgmode');
      if (curCfg.bgMode === 'tavern' && !HE.getActiveTavernBgUrl()) HE.showToast('未抓到酒馆背景图，可点 +选透底图', 'err');
      persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
    }));
    const upBgInp = drawerEl.querySelector('#he-tv-up-bg');
    drawerEl.querySelector('#he-tv-btn-up-bg')?.addEventListener('click', e => { e.stopPropagation(); upBgInp?.click(); });
    upBgInp?.addEventListener('change', async e => {
      const f = Array.from(e.target.files || []).shift(); if (!f) return;
      try {
        const dataUrl = await HE.compressVisualFileToDataUrl(f);
        const list = HE.loadBgAssets().slice(); const newId = 'bg_' + Date.now();
        list.unshift({ id: newId, dataUrl }); HE.saveBgAssets(list);
        curCfg.bgMode = 'custom'; curCfg.bgAssetId = newId;
        persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
      } catch (_) { HE.showToast('读取透底图失败', 'err'); }
    });
    drawerEl.querySelectorAll('[data-tv-bg-ast]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const aid = b.getAttribute('data-tv-bg-ast');
      if (curCfg.bgMode === 'custom' && curCfg.bgAssetId === aid) curCfg.bgMode = 'off'; else { curCfg.bgMode = 'custom'; curCfg.bgAssetId = aid; }
      persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
    }));
    drawerEl.querySelectorAll('[data-del-bg-id]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const delId = b.getAttribute('data-del-bg-id');
      HE.saveBgAssets(HE.loadBgAssets().filter(x => x.id !== delId));
      if (curCfg.bgMode === 'custom' && curCfg.bgAssetId === delId) { curCfg.bgAssetId = ''; curCfg.bgMode = 'off'; }
      persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
    }));

    drawerEl.querySelector('#he-tv-cycle-bgrep')?.addEventListener('click', e => {
      e.stopPropagation(); const order = ['repeat', 'cover', 'top'];
      curCfg.bgRepeat = order[(order.indexOf(curCfg.bgRepeat || 'repeat') + 1) % order.length];
      persistSkinToVault(); renderDrawerControls(false); refreshStageOnly();
    });
    drawerEl.querySelector('#he-tv-add-font')?.addEventListener('click', e => {
      e.stopPropagation(); openCustomFontManagerModal(newId => { if (newId) curCfg.font = newId; persistSkinToVault(); renderDrawerControls(false); refreshStageOnly(); });
    });
    drawerEl.querySelector('#he-tv-edit-tpl')?.addEventListener('click', e => {
      e.stopPropagation(); openCustomSkinWorkshopModal(() => { curCfg.layout = 'custom_tpl'; persistSkinToVault(); renderDrawerControls(false); refreshStageOnly(); });
    });
    drawerEl.querySelector('#he-tv-back-raw')?.addEventListener('click', e => {
      e.stopPropagation(); forceSkinView = false; syncTopModalTitle(); renderDrawerControls(false); refreshStageOnly();
    });
  }

  function refreshStageOnly() {
    HE.ensureArtisticWebFontsLoaded(curCfg.font, curCfg.titleFont, curCfg.spanRules, curCfg.layout);
    bodyEl.innerHTML = `<div id="he-tv-img-result" style="display:none; width:100%; max-width:650px; margin-bottom:12px;" class="he-card"></div><div id="he-tv-stage" style="width:100%; display:flex; justify-content:center;">${HE.renderStoryStageHtml(storyObj, forceSkinView, curCfg)}</div>`;
  }

  bodyEl.onclick = e => { const red = e.target.closest('.he-redact-bar'); if (red) { e.stopPropagation(); red.classList.toggle('is-open'); } };
  if (toggleBtn) toggleBtn.onclick = e => { e.stopPropagation(); drawerOpen = !drawerOpen; renderDrawerControls(drawerOpen); };

  renderDrawerControls(true);
  refreshStageOnly();
  viewer.classList.add('he-open');

  const imgBtn = document.getElementById('he-tv-save-img');
  const htmlBtn = document.getElementById('he-tv-save-html');
  const copyBtn = document.getElementById('he-tv-copy-txt');

  if (imgBtn) {
    imgBtn.onclick = async e => {
      e.stopPropagation();
      const stageNode = bodyEl.querySelector('#he-tv-stage .he-stage-wrap') || bodyEl.querySelector('#he-tv-stage .he-theater-sandbox') || bodyEl.querySelector('#he-tv-stage');
      const eff = HE.getStoryEffectiveSkinCfg(storyObj, curCfg);
      const outerBg = forceSkinView ? eff.palObj.bg : '#141519';
      const fontIds = [eff.cfg.font];
      if (eff.cfg.titleFont && eff.cfg.titleFont !== 'same') fontIds.push(eff.cfg.titleFont);
      if (eff.cfg.layout === 'zine_poster' || eff.cfg.layout === 'zine_qa') fontIds.push('en_cinzel');
      (eff.cfg.spanRules || []).forEach(r => { if (r?.font && r.font !== 'same') fontIds.push(r.font); });

      const origHtml = imgBtn.innerHTML;
      imgBtn.innerHTML = `<span>绘图中...</span>`;
      try {
        const dataUrl = await HE.exportElementAsPngImage(stageNode, storyObj.title || '特刊卡片', outerBg, fontIds);
        const resBox = bodyEl.querySelector('#he-tv-img-result');
        if (resBox && dataUrl) {
          resBox.style.display = 'flex';
          resBox.innerHTML = `<div class="he-card-head"><span>超清全字长图已生成！（长按下方图片即可存手机相册）</span><button type="button" class="he-btn" id="he-tv-hide-img">${ICONS.close}</button></div><img src="${dataUrl}" alt="番外长图" style="width:100%; height:auto; border-radius:6px; border:1px solid var(--he-border);" />`;
          resBox.querySelector('#he-tv-hide-img')?.addEventListener('click', ev => { ev.stopPropagation(); resBox.style.display = 'none'; });
          bodyEl.scrollTop = 0;
        }
        HE.showToast('超清全字长图已生成！长按图片可存相册', 'ok');
      } catch (err) {
        HE.downloadStandaloneHtmlCard(storyObj, forceSkinView, curCfg);
        showErrorAlertModal('生成长图受限', '已自动为您导出独立 .html 纪念卡！', String(err?.message || err));
      } finally {
        imgBtn.innerHTML = origHtml;
      }
    };
  }
  if (htmlBtn) htmlBtn.onclick = e => { e.stopPropagation(); HE.downloadStandaloneHtmlCard(storyObj, forceSkinView, curCfg); HE.showToast('已导出独立 .html 纪念卡', 'ok'); };
  if (copyBtn) copyBtn.onclick = async e => {
    e.stopPropagation();
    const txt = forceSkinView ? HE.normalizeTextForSkinEngine(storyObj.content || '') : HE.extractPlainTextFromHtml(storyObj.content || '');
    if (await copyTextSafe(txt || storyObj.content || '')) HE.showToast('已复制正文', 'ok');
  };
}

function closeTheaterViewerModal() {
  try { document.activeElement?.blur?.(); } catch (_) {}
  document.getElementById('he-theater-viewer')?.classList.remove('he-open');
}

function openSideStoryWbPickerModal(d, fromSummaryTab) {
  const books = HE.getFastWorldBookNamesList();
  if (!books.length) { HE.showToast('未检测到可用的世界书', 'err'); return; }
  const bound = HE.getCharacterBoundWorldBook();
  books.sort((a, b) => (a === bound ? -1 : (b === bound ? 1 : a.localeCompare(b))));
  let curBook = bound || books[0];
  let entries = [];
  const pickedMap = new Map((d.ssPickedWbEntries || []).map(it => [it.key, it]));

  openSubModal(`勾选本卡世界书前史/补充人设`, `<div class="he-row" style="justify-content:space-between;"><select class="he-select he-inline-sel" id="he-sswb-book-sel" style="max-width:240px !important;">${books.map(b => `<option value="${escapeHtml(b)}" ${b === curBook ? 'selected' : ''}>${escapeHtml(b)}${b === bound ? ' (绑定)' : ''}</option>`).join('')}</select><div class="he-row"><button type="button" class="he-btn" id="he-sswb-cancel">${ICONS.back} <span>返回</span></button><button type="button" class="he-btn he-btn-danger" id="he-sswb-clear"><span>清空</span></button><button type="button" class="he-btn he-btn-primary" id="he-sswb-done">${ICONS.check} <span>保存返回</span></button></div></div><input class="he-input" id="he-sswb-filter" placeholder="输入关键词过滤条目名称..." /><div id="he-sswb-list" style="display:flex; flex-direction:column; gap:6px; max-height:52vh; overflow-y:auto; touch-action:pan-y !important;"></div>`, false, body => {
    const listEl = body.querySelector('#he-sswb-list');
    const filterInp = body.querySelector('#he-sswb-filter');
    const loadBook = async bName => {
      curBook = bName; listEl.innerHTML = `<div class="he-hint">正在读取《${escapeHtml(bName)}》...</div>`;
      entries = await HE.fetchEntriesOfWorldBook(bName); renderList();
    };
    const renderList = () => {
      const q = (filterInp?.value || '').trim().toLowerCase();
      const shown = entries.filter(e => !q || e.name.toLowerCase().includes(q) || e.content.toLowerCase().includes(q));
      listEl.innerHTML = shown.map((ent, idx) => {
        const k = `${curBook}::${ent.name}`;
        return `<label class="he-card" style="cursor:pointer; padding:8px 10px;"><div class="he-row"><input type="checkbox" class="he-sswb-chk" data-idx="${idx}" data-k="${escapeHtml(k)}" ${pickedMap.has(k) ? 'checked' : ''} /><b>${escapeHtml(ent.name)}</b>${ent.disabled ? '<span class="he-badge">未启用</span>' : ''}</div><div class="he-hint">${escapeHtml(ent.content.slice(0, 80))}...</div></label>`;
      }).join('') || `<div class="he-hint">无匹配条目</div>`;
      listEl.querySelectorAll('.he-sswb-chk').forEach(chk => chk.addEventListener('change', () => {
        const ent = shown[parseInt(chk.getAttribute('data-idx'), 10)];
        const k = chk.getAttribute('data-k');
        if (!ent || !k) return;
        if (chk.checked) pickedMap.set(k, { key: k, name: ent.name, content: ent.content }); else pickedMap.delete(k);
      }));
    };
    loadBook(curBook);
    body.querySelector('#he-sswb-book-sel')?.addEventListener('change', e => loadBook(e.target.value));
    filterInp?.addEventListener('input', renderList);
    body.querySelector('#he-sswb-cancel')?.addEventListener('click', () => { if (fromSummaryTab) closeSubModal(); else openSideStoryModal(d); });
    body.querySelector('#he-sswb-clear')?.addEventListener('click', () => { pickedMap.clear(); renderList(); });
    body.querySelector('#he-sswb-done')?.addEventListener('click', async () => {
      d.ssPickedWbEntries = Array.from(pickedMap.values());
      await HE.saveWorkingData();
      if (fromSummaryTab) { closeSubModal(); renderSingleTabLazy('npcs', true); } else openSideStoryModal(d);
    });
  });
}

function pickRandomBlindSideStoryPreset() {
  const gs = S.globalSettings;
  const all = HE.getAllSideStoryPresets();
  const poolIds = Array.isArray(gs.ssBlindPool) && gs.ssBlindPool.length ? new Set(gs.ssBlindPool) : null;
  const candidates = poolIds ? all.filter(p => poolIds.has(p.id)) : all;
  const list = candidates.length ? candidates : all;
  return list[Math.floor(Math.random() * list.length)] || BUILTIN_SIDE_STORIES[0];
}

async function executeSideStoryGeneration(d, presetObj, extraNote, attachContext, onBtnProgress, isAutoTrigger) {
  if (S.isSummarizing) { if (!isAutoTrigger) HE.showToast('已有生成任务运行中', 'err'); return null; }
  const gs = S.globalSettings;
  const sysInstruction = String(presetObj?.content || '').trim();
  const rMode = presetObj?.renderMode || (presetObj?.htmlMode === false ? 'skin' : 'html');
  const isSkinMode = rMode === 'skin';
  if (!sysInstruction) return null;

  const ctx = getCtx();
  const rt = S.remoteEditTarget;
  const curCharName = rt ? rt.charName : (HE.getCurrentProfile(d)?.name && HE.getCurrentProfile(d).name !== '主控角色' ? HE.getCurrentProfile(d).name : (ctx.name2 || '角色'));
  const curChatId = rt ? rt.chatId : (ctx.chatId || '');
  const tplShortName = String(presetObj?.name || '特刊').replace(/^\[.*?\]\s*/, '').slice(0, 14);
  const floorDepth = Math.max(0, Math.min(200, parseInt(gs.ssContextFloors, 10) ?? 15));

  const ctxBlocks = [];
  // ★ 自动挂载存档厚度诊断探针，让跨年特刊与番外根据高楼/新开局自适应不瞎编！
  ctxBlocks.push(HE.buildArchiveDepthContextHint(d));

  if (d.ssAttachCardDesc !== false) {
    const bio = HE.getActiveCharacterBaseBio(); if (bio) ctxBlocks.push(`【角色卡原始基础人设】\n${bio}`);
  }
  if (d.ssAttachUserPersona !== false) {
    const uBio = HE.getActiveUserPersonaBio(); if (uBio) ctxBlocks.push(`【酒馆主控(User)面具设定】\n${uBio}`);
  }
  if (Array.isArray(d.ssPickedWbEntries) && d.ssPickedWbEntries.length) {
    ctxBlocks.push(`【精选世界书补充设定】\n` + d.ssPickedWbEntries.map(e => `• [${e.name}]：${e.content}`).join('\n'));
  }
  if (attachContext !== false) {
    ctxBlocks.push(`【当前角色(${curCharName})心智与记忆档案】\n${HE.buildFormattedPromptBlock(d, false, false)}`);
    if (isValidActiveChat() && floorDepth > 0) {
      const total = (ctx.chat || []).length;
      const slice = HE.extractChatSliceText(Math.max(0, total - floorDepth), Math.max(0, total - 1), '');
      if (slice.text) ctxBlocks.push(`【最近 ${floorDepth} 楼现场对话片段】\n${slice.text}`);
    }
  }
  if (extraNote) ctxBlocks.push(`【本次特别命题与细节叮嘱（最高优先级）】：${extraNote}`);
  const userCtxText = ctxBlocks.join('\n\n') || '请依据创作主题开始设计。';

  const styleAddon = (gs.enableSideStoryStyle !== false && gs.sideStoryStylePrompt?.trim())
    ? `\n\n【行文文风与去八股审美要求】：\n${gs.sideStoryStylePrompt.trim()}`
    : '';

  S.isSummarizing = true;
  HE.updateFabBusyBadge(true, isAutoTrigger ? '盲盒特刊' : '写特刊');

  const sys = (isSkinMode
    ? `${LITERARY_SKIN_TEXT_PROTOCOL}\n\n【本次创作主题要求】：\n${sysInstruction}`
    : `${MODERN_UI_HTML_PROTOCOL}\n\n【本次创作主题与现代UI载体要求】：\n${sysInstruction}`) + styleAddon;

  const res = await HE.callCleanLLM(sys, userCtxText, len => {
    HE.updateFabBusyBadge(true, `${len}字`);
    if (typeof onBtnProgress === 'function') onBtnProgress(len);
  }, true, `${curCharName}·《${tplShortName}》`);

  S.isSummarizing = false;
  HE.updateFabBusyBadge(false);
  if (!res?.text) {
    if (typeof S.activeSideStoryRefreshHook === 'function') S.activeSideStoryRefreshHook();
    return null;
  }

  const stripped = HE.stripModelReasoningBlocks(res.text);
  const { title: aiTitle, body: cleanBody, meta: aiMeta } = HE.extractAiCustomTitle(stripped, extraNote ? extraNote.slice(0, 18) : tplShortName);
  const initSkinCfg = {
    layout: presetObj?.defLayout || gs.ssSkinLayout || 'zine_poster',
    palette: presetObj?.defPalette || gs.ssSkinPalette || 'warm_book',
    customPalObj: gs.ssCustomPalObj || null,
    font: gs.ssSkinFont || 'chuxia', titleFont: gs.ssTitleFont || 'same', size: gs.ssSkinSize || 'md',
    showCharAttr: !!gs.ssShowCharAttr, heroMode: gs.ssHeroMode || 'off',
    heroHeight: Number(gs.ssHeroHeight) || 250, heroScale: Number(gs.ssHeroScale) || 100,
    heroPosX: Number(gs.ssHeroPosX ?? 50), heroPos: Number(gs.ssHeroPos ?? 18),
    heroFeather: Number(gs.ssHeroFeather ?? 55), heroBlur: Number(gs.ssHeroBlur ?? 0), heroAssetId: gs.ssHeroAssetId || '',
    bgMode: gs.ssBgMode || 'off', bgOpacity: Number(gs.ssBgOpacity ?? 85),
    bgScale: Number(gs.ssBgScale) || 100, bgRepeat: gs.ssBgRepeat || 'repeat', bgAssetId: gs.ssBgAssetId || '',
    spanRules: []
  };

  const savedStory = HE.addStoryToGlobalVault({
    charName: curCharName, chatId: curChatId, templateName: tplShortName,
    renderMode: isSkinMode ? 'skin' : 'html', htmlMode: !isSkinMode, skinCfg: initSkinCfg, meta: aiMeta,
    title: aiTitle, time: new Date().toLocaleString(), content: cleanBody
  });

  if (isValidActiveChat()) {
    d.lastSideStoryFloor = Math.max(0, (ctx.chat || []).length - 1);
    await HE.saveWorkingData(false);
  }
  if (typeof S.activeSideStoryRefreshHook === 'function') S.activeSideStoryRefreshHook();
  HE.flashFabDoneCheckmark();
  HE.showToast(`《${aiTitle}》已成刊 · 点此赏阅`, 'ok', () => openTheaterViewerModal(savedStory), 5000);
  return savedStory;
}
// === [index.js 上篇结束，紧接下方粘贴下篇即可闭合] ===
  // === [index.js 中篇起点：紧接上篇末尾粘贴（番外总馆跨年特刊台 ~ 整机备份中心）] ===

function openSideStoryModal(d) {
  const ctx = getCtx();
  const rt = S.remoteEditTarget;
  const activeCharDefault = rt
    ? rt.charName
    : (HE.getCurrentProfile(d)?.name && HE.getCurrentProfile(d).name !== '主控角色' ? HE.getCurrentProfile(d).name : (ctx.name2 || ''));
  const activeChatId = rt ? rt.chatId : (ctx.chatId || '');
  const vaultInit = HE.loadSideStoryVault();
  const hasCurrentCharStories = activeCharDefault && vaultInit.some(s => s.charName === activeCharDefault);

  let attachContext = true;
  let vaultTab = 'all';
  let charFilter = hasCurrentCharStories ? activeCharDefault : 'ALL';
  let onlyCurrentChat = false;
  let searchKw = '';
  let pageLimit = 15;
  let batchMode = false;
  const selectedBatchIds = new Set();

  const NY_QUICK_LIST = [
    { id: 'ss_ny_zine', label: '✦ 岁末Zine画报' },
    { id: 'ss_ny_qa', label: '✦ 微醺十二问Q&A' },
    { id: 'ss_ny_seasons', label: '✦ 四时寄物笺' },
    { id: 'ss_ny_ancient', label: '✦ 古风守岁帖' },
    { id: 'ss_ny_meta', label: '✦ 跨次元Meta信' }
  ];

  function renderBox(body) {
    const gs = S.globalSettings;
    const prevNoteEl = body.querySelector('#he-ss-extra-note');
    if (prevNoteEl) S.ssDraftExtraNote = prevNoteEl.value;

    const allPresets = HE.getAllSideStoryPresets();
    const allFonts = HE.getAllAvailableSkinFonts();
    const allPals = HE.getAllAvailablePalettes();
    const curPrm = allPresets.find(p => p.id === gs.activeSideStoryId) || BUILTIN_SIDE_STORIES[0];
    const promptText = curPrm.builtin ? curPrm.content : (gs.customSideStoryPrompt || curPrm.content);
    const curRenderMode = gs.customSideStoryRenderMode || curPrm.renderMode || 'skin';
    const isSkinMode = curRenderMode === 'skin';
    const wbPickedCnt = Array.isArray(d.ssPickedWbEntries) ? d.ssPickedWbEntries.length : 0;

    const actsCnt = Array.isArray(d?.acts) ? d.acts.filter(a => a && a.summary).length : 0;
    const chatLen = isValidActiveChat() ? (ctx.chat || []).length : 0;
    const depthBadgeTxt = (actsCnt >= 2 || chatLen >= 28)
      ? `长线羁绊档 (${actsCnt}幕/${chatLen}楼) · 自动抽名场面`
      : `初逢浅存档 (${chatLen}楼) · 自动写序章与新岁期许`;

    const nyQuickPillsHtml = NY_QUICK_LIST.map(it => `<button type="button" class="he-pill-chip ${curPrm.id === it.id ? 'is-on' : ''}" data-ny-quick="${it.id}">${escapeHtml(it.label)}</button>`).join('');

    const vault = HE.loadSideStoryVault();
    const starredTotal = vault.filter(s => s.starred).length;
    const unstarredTotal = vault.length - starredTotal;
    const allCharsInVault = Array.from(new Set([activeCharDefault, ...vault.map(s => s.charName)].filter(Boolean)));
    if (charFilter !== 'ALL' && !allCharsInVault.includes(charFilter)) charFilter = 'ALL';

    const filteredList = vault.filter(st => {
      if (vaultTab === 'starred' && !st.starred) return false;
      if (charFilter !== 'ALL' && st.charName !== charFilter) return false;
      if (onlyCurrentChat && activeChatId && st.chatId !== activeChatId) return false;
      if (searchKw) {
        const q = searchKw.toLowerCase();
        if (!`${st.charName || ''} ${st.title || ''} ${st.templateName || ''} ${st.chatId || ''}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    const visibleSlice = filteredList.slice(0, pageLimit);
    const hasMore = filteredList.length > pageLimit;

    const selHtml = allPresets.map(p => `<option value="${escapeHtml(p.id)}" ${p.id === curPrm.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('');
    const layOpts = SS_LAYOUTS.map(x => `<option value="${x.id}" ${x.id === gs.ssSkinLayout ? 'selected' : ''}>${escapeHtml(x.name)}</option>`).join('');
    const palOpts = allPals.map(x => `<option value="${escapeHtml(x.id)}" ${x.id === gs.ssSkinPalette ? 'selected' : ''}>${escapeHtml(x.name)}</option>`).join('');
    const fntOpts = allFonts.map(x => `<option value="${escapeHtml(x.id)}" ${x.id === gs.ssSkinFont ? 'selected' : ''}>${escapeHtml(x.name)}</option>`).join('');

    const blindSet = new Set(Array.isArray(gs.ssBlindPool) && gs.ssBlindPool.length ? gs.ssBlindPool : allPresets.map(p => p.id));
    const blindPoolChecksHtml = allPresets.map(p => `<label class="he-mod-chk-label"><input type="checkbox" class="he-ss-pool-chk" value="${escapeHtml(p.id)}" ${blindSet.has(p.id) ? 'checked' : ''} /><span>${escapeHtml(p.name.replace(/^\[.*?\]\s*/, ''))}</span></label>`).join('');

    const charFilterOpts = `<option value="ALL" ${charFilter === 'ALL' ? 'selected' : ''}>全部角色总馆 (${vault.length})</option>` +
      allCharsInVault.map(cn => `<option value="${escapeHtml(cn)}" ${charFilter === cn ? 'selected' : ''}>角色：${escapeHtml(cn)} (${vault.filter(s => s.charName === cn).length})</option>`).join('');

    const archiveHtml = !visibleSlice.length
      ? `<div class="he-hint">当前筛选条件下暂无特刊或番外。点上方「✦ 跨年特刊」快捷胶囊即可一键生成 Zine 杂志画报或私密十二问！</div>`
      : visibleSlice.map((st, idx) => {
        const shortBranch = st.chatId ? String(st.chatId).slice(-10) : '';
        const isChecked = selectedBatchIds.has(st.id) ? 'checked' : '';
        return `
          <details class="he-fold he-ss-item-fold" data-ss-id="${escapeHtml(st.id)}" ${idx === 0 && !batchMode ? 'open' : ''}>
            <summary>
              <span style="display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap; flex:1; min-width:0;">
                ${batchMode ? `<input type="checkbox" class="he-ss-batch-chk" data-id="${escapeHtml(st.id)}" ${isChecked} onclick="event.stopPropagation();" />` : ''}
                <button type="button" class="he-star-btn ${st.starred ? 'is-starred' : ''}" data-ss-star="${escapeHtml(st.id)}">${st.starred ? ICONS.starFill : ICONS.star}</button>
                <span class="he-char-tag">${escapeHtml(st.charName || '角色')}</span>
                <span style="word-break:break-all;">${escapeHtml(st.title || '番外手札')}</span>
                ${st.templateName ? `<span class="he-badge">${escapeHtml(st.templateName)}</span>` : ''}
                <small style="color:var(--he-muted); font-weight:normal;">${escapeHtml(st.time || '')}${shortBranch ? ' · #' + escapeHtml(shortBranch) : ''}</small>
              </span>
            </summary>
            <div class="he-fold-form">
              <div class="he-ss-preview-wrap" id="he-ss-slot-${escapeHtml(st.id)}">${idx === 0 && !batchMode ? HE.renderStoryStageHtml(st) : ''}</div>
              <div class="he-row" style="justify-content:space-between; margin-top:4px;">
                <div class="he-row">
                  <button type="button" class="he-btn he-btn-primary" data-ss-full="${escapeHtml(st.id)}">${ICONS.palette} <span>全屏阅读 / Zine装帧存图</span></button>
                  <button type="button" class="he-btn" data-ss-follow="${escapeHtml(st.id)}">${ICONS.spark} <span>追问彩蛋</span></button>
                  <button type="button" class="he-btn" data-ss-rename="${escapeHtml(st.id)}">${ICONS.edit} <span>改名</span></button>
                </div>
                <div class="he-row">
                  <button type="button" class="he-btn" data-ss-html="${escapeHtml(st.id)}">${ICONS.download} <span>存HTML</span></button>
                  <button type="button" class="he-btn" data-ss-copy="${escapeHtml(st.id)}"><span>复制字</span></button>
                  <button type="button" class="he-btn he-btn-danger" data-ss-del="${escapeHtml(st.id)}">${ICONS.trash}</button>
                </div>
              </div>
            </div>
          </details>`;
      }).join('') + (hasMore ? `<button type="button" class="he-btn" id="he-ss-load-more" style="width:100% !important;"><span>展开更多记录（剩余 ${filteredList.length - pageLimit} 篇）</span></button>` : '');

    body.innerHTML = `
      <div class="he-card">
        <div class="he-card-head">
          <span>心动番外 & 岁末特刊台</span>
          <div class="he-row">
            <button type="button" class="he-btn" id="he-ss-open-fonts">${ICONS.feather} <span>字库</span></button>
            <button type="button" class="he-btn" id="he-ss-open-workshop">${ICONS.code} <span>工坊</span></button>
            <button type="button" class="he-btn he-btn-primary" id="he-ss-save-prm"><span>存指令</span></button>
            <button type="button" class="he-btn" id="he-ss-new-prm">${ICONS.plus} <span>新建</span></button>
            <button type="button" class="he-btn he-btn-danger" id="he-ss-del-prm">${ICONS.trash}</button>
          </div>
        </div>
        <div style="background:var(--he-input-bg); border:1px solid var(--he-border); border-radius:7px; padding:7px 9px; display:flex; flex-direction:column; gap:5px;">
          <div class="he-row" style="justify-content:space-between;">
            <span style="font-size:11.5px; font-weight:600; color:var(--he-accent);">✦ 岁末新元 · 非数字化跨年特刊一键台</span>
            <span class="he-badge">${escapeHtml(depthBadgeTxt)}</span>
          </div>
          <div class="he-chip-scroll">${nyQuickPillsHtml}</div>
        </div>
        <select class="he-select" id="he-ss-preset-sel">${selHtml}</select>
        <div class="he-row" style="justify-content:space-between; background:var(--he-input-bg); padding:7px 9px; border-radius:6px; border:1px solid var(--he-border);">
          <div class="he-row">
            <span class="he-label" style="margin:0;">生成样式：</span>
            <select class="he-select he-inline-sel" id="he-ss-render-mode" style="padding:4px 8px !important; max-width:260px !important;">
              <option value="skin" ${isSkinMode ? 'selected' : ''}>Zine画报 / 换肤书页 (支持色环/缩放构图/超清导图)</option>
              <option value="html" ${!isSkinMode ? 'selected' : ''}>AI 自由画网页 (论坛盖楼/手机备忘录)</option>
            </select>
          </div>
          ${isSkinMode ? `<div class="he-row"><select class="he-select he-inline-sel" id="he-ss-def-lay" style="padding:4px 8px !important; max-width:145px !important;">${layOpts}</select><select class="he-select he-inline-sel" id="he-ss-def-pal" style="padding:4px 8px !important; max-width:140px !important;">${palOpts}</select><select class="he-select he-inline-sel" id="he-ss-def-fnt" style="padding:4px 8px !important; max-width:140px !important;">${fntOpts}</select></div>` : ''}
        </div>
        <div class="he-label"><span>${curPrm.builtin ? '当前玩法指令（内置只读，点右侧放大修改可另存）' : '当前玩法指令'}</span><button type="button" class="he-zoom-icon-btn" id="he-ss-zoom-prm">${ICONS.max}</button></div>
        <textarea class="he-textarea" id="he-ss-prompt-ta" ${curPrm.builtin ? 'readonly' : ''} style="min-height:62px;">${escapeHtml(promptText)}</textarea>
        <input class="he-input" id="he-ss-extra-note" value="${escapeHtml(S.ssDraftExtraNote)}" placeholder="跨年私语或临时情境补充（例：窗外在放烟花 / 问答尺度再大胆直球一点 / 三次元年底很忙求安慰）" />
        <div class="he-mod-checks" style="align-items:center;">
          <span class="he-mod-chk-label"><input type="checkbox" id="he-ss-attach-ctx" ${attachContext ? 'checked' : ''} /><span>带记忆与近</span><input type="number" class="he-input he-inline-inp" id="he-ss-ctx-floors" min="0" max="200" value="${gs.ssContextFloors ?? 15}" style="width:52px !important; padding:2px 5px !important; font-size:12px !important; text-align:center;" /><span>楼正文</span></span>
          <label class="he-mod-chk-label"><input type="checkbox" id="he-ss-card-desc" ${d.ssAttachCardDesc !== false ? 'checked' : ''} /> 角色人设</label>
          <label class="he-mod-chk-label"><input type="checkbox" id="he-ss-user-persona" ${d.ssAttachUserPersona !== false ? 'checked' : ''} /> 绑定面具</label>
          <button type="button" class="he-btn ${wbPickedCnt ? 'he-btn-primary' : ''}" id="he-ss-pick-wb-btn">${ICONS.book} <span>世界书 (${wbPickedCnt})</span></button>
        </div>
        <details class="he-fold">
          <summary><span>${ICONS.dice} 盲盒池 & 定时自动生成设置（${gs.ssAutoMode === 'auto' ? '每满' + gs.ssAutoInterval + '楼自动写' : '纯手动'}）</span></summary>
          <div class="he-fold-form">
            <div class="he-mod-checks">${blindPoolChecksHtml}</div>
            <div class="he-row" style="margin-top:4px;"><select class="he-select he-inline-sel" id="he-ss-auto-mode"><option value="off" ${gs.ssAutoMode !== 'auto' ? 'selected' : ''}>关闭自动生成</option><option value="auto" ${gs.ssAutoMode === 'auto' ? 'selected' : ''}>每满 N 楼自动抽盲盒</option></select><span class="he-label">间隔 N：</span><input class="he-input he-inline-inp" type="number" id="he-ss-auto-int" value="${gs.ssAutoInterval || 30}" /></div>
          </div>
        </details>
        <details class="he-fold">
          <summary><span>${ICONS.feather} 番外全局文笔调料盒（文风与去八股）</span></summary>
          <div class="he-fold-form">
            <div class="he-row" style="justify-content:space-between;"><label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-ss-enable-style" ${gs.enableSideStoryStyle !== false ? 'checked' : ''} /><span>启用文风要求</span></label><div class="he-row"><button type="button" class="he-btn" id="he-ss-imp-preset"><span>从预设导入</span></button><button type="button" class="he-btn he-btn-primary" id="he-ss-save-style"><span>保存调料盒</span></button></div></div>
            <div class="he-label"><span>文风词条内容</span><button type="button" class="he-zoom-icon-btn" id="he-ss-zoom-style">${ICONS.max}</button></div>
            <textarea class="he-textarea" id="he-ss-style-ta" style="min-height:60px;">${escapeHtml(gs.sideStoryStylePrompt || '')}</textarea>
          </div>
        </details>
        <div class="he-row" style="justify-content:flex-end;">
          <button type="button" class="he-btn he-btn-danger" id="he-ss-abort-btn" style="display:${S.isSummarizing ? 'inline-flex' : 'none'};">${ICONS.stop} <span>停止</span></button>
          <button type="button" class="he-btn" id="he-ss-blind-btn">${ICONS.dice} <span>随机盲盒</span></button>
          <button type="button" class="he-btn he-btn-primary" id="he-ss-run-btn">${ICONS.spark} <span>${S.isSummarizing ? '生成中...' : '开始生成特刊'}</span></button>
        </div>
      </div>
      <div class="he-card">
        <div class="he-card-head">
          <div class="he-row">
            <button type="button" class="he-btn ${vaultTab === 'all' ? 'he-btn-primary' : ''}" id="he-vt-all"><span>最近 (${unstarredTotal}/100)</span></button>
            <button type="button" class="he-btn ${vaultTab === 'starred' ? 'he-btn-primary' : ''}" id="he-vt-star">${ICONS.starFill} <span>星标 (${starredTotal})</span></button>
          </div>
          <button type="button" class="he-btn ${batchMode ? 'he-btn-primary' : ''}" id="he-vt-batch-toggle">${ICONS.listCheck} <span>${batchMode ? '退出批量' : '批量/导存'}</span></button>
        </div>
        <div class="he-row" style="justify-content:space-between;">
          <select class="he-select he-inline-sel" id="he-vt-char-sel" style="max-width:190px !important;">${charFilterOpts}</select>
          <label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-vt-only-chat" ${onlyCurrentChat ? 'checked' : ''} /><span>仅本分支</span></label>
          <input class="he-input" id="he-vt-search" value="${escapeHtml(searchKw)}" placeholder="搜标题/角色..." style="flex:1; min-width:110px !important;" />
        </div>
        ${batchMode ? `<div class="he-card" style="padding:8px 10px;"><div class="he-row" style="justify-content:space-between;"><div class="he-row"><button type="button" class="he-btn" id="he-vt-sel-all"><span>全选</span></button><button type="button" class="he-btn he-btn-primary" id="he-vt-batch-star">${ICONS.starFill} <span>加星标</span></button><button type="button" class="he-btn he-btn-danger" id="he-vt-batch-del">${ICONS.trash} <span>删勾选(${selectedBatchIds.size})</span></button></div><div class="he-row"><input type="file" id="he-vt-imp-file" accept=".json,application/json" style="display:none !important;" /><button type="button" class="he-btn" id="he-vt-exp-btn">${ICONS.download} <span>导出包</span></button><button type="button" class="he-btn he-btn-primary" id="he-vt-imp-btn">${ICONS.plus} <span>导入包</span></button></div></div></div>` : ''}
        <div style="display:flex; flex-direction:column; gap:8px;">${archiveHtml}</div>
      </div>`;

    S.activeSideStoryRefreshHook = () => { if (document.body.contains(body)) renderBox(body); };

    const switchPresetById = pid => {
      S.ssDraftExtraNote = body.querySelector('#he-ss-extra-note')?.value ?? S.ssDraftExtraNote;
      const found = HE.getAllSideStoryPresets().find(p => p.id === pid);
      if (found) {
        gs.activeSideStoryId = found.id; gs.customSideStoryPrompt = found.content;
        gs.customSideStoryRenderMode = found.renderMode || 'skin';
        if (found.defLayout) gs.ssSkinLayout = found.defLayout;
        if (found.defPalette) gs.ssSkinPalette = found.defPalette;
        HE.saveGlobalSettings(); renderBox(body);
      }
    };

    body.querySelectorAll('[data-ny-quick]').forEach(b => b.addEventListener('click', () => switchPresetById(b.getAttribute('data-ny-quick'))));
    body.querySelector('#he-ss-preset-sel')?.addEventListener('change', e => switchPresetById(e.target.value));

    body.querySelector('#he-ss-open-fonts')?.addEventListener('click', () => {
      S.ssDraftExtraNote = body.querySelector('#he-ss-extra-note')?.value ?? S.ssDraftExtraNote;
      openCustomFontManagerModal(newId => { if (newId) { gs.ssSkinFont = newId; HE.saveGlobalSettings(); } renderBox(body); });
    });
    body.querySelector('#he-ss-open-workshop')?.addEventListener('click', () => {
      S.ssDraftExtraNote = body.querySelector('#he-ss-extra-note')?.value ?? S.ssDraftExtraNote;
      openCustomSkinWorkshopModal(() => renderBox(body));
    });
    body.querySelector('#he-ss-extra-note')?.addEventListener('input', e => { S.ssDraftExtraNote = e.target.value; });
    body.querySelector('#he-ss-ctx-floors')?.addEventListener('change', e => {
      const n = parseInt(e.target.value, 10);
      gs.ssContextFloors = isNaN(n) ? 15 : Math.max(0, Math.min(200, n));
      e.target.value = String(gs.ssContextFloors); HE.saveGlobalSettings();
    });
    body.querySelector('#he-ss-ctx-floors')?.addEventListener('click', e => e.stopPropagation());
    body.querySelector('#he-ss-render-mode')?.addEventListener('change', e => {
      gs.customSideStoryRenderMode = e.target.value || 'skin';
      if (!curPrm.builtin) { const t = gs.sideStoryPresets.find(p => p.id === curPrm.id); if (t) t.renderMode = gs.customSideStoryRenderMode; }
      HE.saveGlobalSettings(); renderBox(body);
    });
    body.querySelector('#he-ss-def-lay')?.addEventListener('change', e => { gs.ssSkinLayout = e.target.value; HE.saveGlobalSettings(); renderBox(body); });
    body.querySelector('#he-ss-def-pal')?.addEventListener('change', e => { gs.ssSkinPalette = e.target.value; HE.saveGlobalSettings(); renderBox(body); });
    body.querySelector('#he-ss-def-fnt')?.addEventListener('change', e => { gs.ssSkinFont = e.target.value; HE.ensureCloudFontLoaded(gs.ssSkinFont); HE.saveGlobalSettings(); renderBox(body); });

    body.querySelectorAll('.he-ss-item-fold').forEach(fold => fold.addEventListener('toggle', () => {
      if (!fold.open) return;
      const sid = fold.getAttribute('data-ss-id');
      const slot = body.querySelector(`#he-ss-slot-${CSS.escape(sid)}`);
      const found = HE.loadSideStoryVault().find(x => x.id === sid);
      if (slot && !slot.innerHTML && found) slot.innerHTML = HE.renderStoryStageHtml(found);
    }));
    body.querySelectorAll('[data-ss-star]').forEach(btn => btn.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      const list = HE.loadSideStoryVault().slice(); const target = list.find(x => x.id === btn.getAttribute('data-ss-star'));
      if (target) { target.starred = !target.starred; HE.saveSideStoryVault(list); renderBox(body); }
    }));
    body.querySelector('#he-vt-all')?.addEventListener('click', () => { vaultTab = 'all'; pageLimit = 15; renderBox(body); });
    body.querySelector('#he-vt-star')?.addEventListener('click', () => { vaultTab = 'starred'; pageLimit = 15; renderBox(body); });
    body.querySelector('#he-vt-char-sel')?.addEventListener('change', e => { charFilter = e.target.value || 'ALL'; pageLimit = 15; renderBox(body); });
    body.querySelector('#he-vt-only-chat')?.addEventListener('change', e => { onlyCurrentChat = !!e.target.checked; pageLimit = 15; renderBox(body); });
    body.querySelector('#he-vt-search')?.addEventListener('input', e => {
      searchKw = e.target.value || ''; pageLimit = 15; renderBox(body);
      const inp = body.querySelector('#he-vt-search'); if (inp) { inp.focus(); inp.setSelectionRange(searchKw.length, searchKw.length); }
    });
    body.querySelector('#he-ss-load-more')?.addEventListener('click', () => { pageLimit += 15; renderBox(body); });
    body.querySelector('#he-vt-batch-toggle')?.addEventListener('click', () => { batchMode = !batchMode; selectedBatchIds.clear(); renderBox(body); });
    body.querySelectorAll('.he-ss-batch-chk').forEach(chk => chk.addEventListener('change', () => {
      const id = chk.getAttribute('data-id'); if (chk.checked) selectedBatchIds.add(id); else selectedBatchIds.delete(id);
      const delSpan = body.querySelector('#he-vt-batch-del span'); if (delSpan) delSpan.textContent = `删勾选(${selectedBatchIds.size})`;
    }));
    body.querySelector('#he-vt-sel-all')?.addEventListener('click', () => { visibleSlice.forEach(s => selectedBatchIds.add(s.id)); renderBox(body); });
    body.querySelector('#he-vt-batch-star')?.addEventListener('click', () => {
      if (!selectedBatchIds.size) return;
      const list = HE.loadSideStoryVault().slice(); list.forEach(s => { if (selectedBatchIds.has(s.id)) s.starred = true; });
      HE.saveSideStoryVault(list); selectedBatchIds.clear(); renderBox(body);
    });
    body.querySelector('#he-vt-batch-del')?.addEventListener('click', () => {
      if (!selectedBatchIds.size) return;
      openConfirmDialog('批量删除番外', `确定删除勾选的 <b>${selectedBatchIds.size}</b> 篇吗？`, '确认删除', () => {
        HE.saveSideStoryVault(HE.loadSideStoryVault().filter(s => !selectedBatchIds.has(s.id)));
        selectedBatchIds.clear(); openSideStoryModal(d);
      });
    });
    body.querySelector('#he-vt-exp-btn')?.addEventListener('click', () => {
      const exportTarget = selectedBatchIds.size ? HE.loadSideStoryVault().filter(s => selectedBatchIds.has(s.id)) : filteredList;
      if (!exportTarget.length) return;
      const blob = new Blob([JSON.stringify({ backupType: 'heart_echo_sidestories_v1', exportedAt: new Date().toLocaleString(), count: exportTarget.length, stories: exportTarget }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `心语特刊合集_${exportTarget.length}篇_${Date.now()}.json`;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 300);
    });
    const impFile = body.querySelector('#he-vt-imp-file');
    body.querySelector('#he-vt-imp-btn')?.addEventListener('click', () => impFile?.click());
    impFile?.addEventListener('change', async e => {
      const f = Array.from(e.target.files || []).shift(); if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        const arr = Array.isArray(parsed?.stories) ? parsed.stories : (Array.isArray(parsed) ? parsed : []);
        const vaultCur = HE.loadSideStoryVault().slice(); const idSet = new Set(vaultCur.map(x => x.id)); let addCnt = 0;
        arr.forEach(it => { if (it && it.content && !idSet.has(it.id)) { idSet.add(it.id || ('imp_' + Date.now() + addCnt)); vaultCur.push(Object.assign({ id: 'imp_' + Date.now() + '_' + addCnt, ts: Date.now() }, it)); addCnt++; } });
        HE.saveSideStoryVault(vaultCur); renderBox(body); HE.showToast(`导入 ${addCnt} 篇！`, 'ok');
      } catch (_) { HE.showToast('文件解析失败', 'err'); }
    });

    const syncBlindPool = () => { const picked = []; body.querySelectorAll('.he-ss-pool-chk:checked').forEach(c => picked.push(c.value)); gs.ssBlindPool = picked; HE.saveGlobalSettings(); };
    body.querySelectorAll('.he-ss-pool-chk').forEach(c => c.addEventListener('change', syncBlindPool));
    body.querySelector('#he-ss-auto-mode')?.addEventListener('change', e => { gs.ssAutoMode = e.target.value || 'off'; HE.saveGlobalSettings(); renderBox(body); });
    body.querySelector('#he-ss-auto-int')?.addEventListener('change', e => { gs.ssAutoInterval = Math.max(5, parseInt(e.target.value, 10) || 30); HE.saveGlobalSettings(); });
    body.querySelector('#he-ss-abort-btn')?.addEventListener('click', () => { HE.abortCurrentLLMTask(); renderBox(body); });

    body.querySelector('#he-ss-zoom-prm')?.addEventListener('click', async () => {
      const ta = body.querySelector('#he-ss-prompt-ta'); if (!ta) return;
      S.ssDraftExtraNote = body.querySelector('#he-ss-extra-note')?.value ?? S.ssDraftExtraNote;
      const edited = await openCustomInputModal(`编辑指令 · ${curPrm.name}`, curPrm.builtin ? '修改后将自动另存为新玩法：' : '', ta.value, true, '');
      if (edited === null) return;
      if (curPrm.builtin) {
        if (edited.trim() === curPrm.content.trim()) return;
        const newId = 'ss_user_' + Date.now();
        gs.sideStoryPresets.push({ id: newId, builtin: false, renderMode: curRenderMode, name: '定制·' + curPrm.name.replace(/^\[.*?\]\s*/, ''), content: edited });
        gs.activeSideStoryId = newId; gs.customSideStoryPrompt = edited;
        HE.saveGlobalSettings(); renderBox(body);
      } else {
        ta.value = edited; const target = gs.sideStoryPresets.find(p => p.id === curPrm.id);
        if (target) target.content = edited; gs.customSideStoryPrompt = edited; HE.saveGlobalSettings();
      }
    });
    body.querySelector('#he-ss-zoom-style')?.addEventListener('click', async () => {
      const ta = body.querySelector('#he-ss-style-ta'); if (!ta) return;
      const edited = await openCustomInputModal('编辑文风调料盒', '', ta.value, true, '');
      if (edited !== null) { ta.value = edited; gs.sideStoryStylePrompt = edited; HE.saveGlobalSettings(); }
    });

    body.querySelector('#he-ss-attach-ctx')?.addEventListener('change', e => { attachContext = !!e.target.checked; });
    body.querySelector('#he-ss-card-desc')?.addEventListener('change', async e => { d.ssAttachCardDesc = !!e.target.checked; await HE.saveWorkingData(); });
    body.querySelector('#he-ss-user-persona')?.addEventListener('change', async e => { d.ssAttachUserPersona = !!e.target.checked; await HE.saveWorkingData(); });
    body.querySelector('#he-ss-pick-wb-btn')?.addEventListener('click', () => { S.ssDraftExtraNote = body.querySelector('#he-ss-extra-note')?.value ?? S.ssDraftExtraNote; openSideStoryWbPickerModal(d, false); });
    body.querySelector('#he-ss-enable-style')?.addEventListener('change', e => { gs.enableSideStoryStyle = !!e.target.checked; HE.saveGlobalSettings(); });
    body.querySelector('#he-ss-save-style')?.addEventListener('click', e => {
      gs.sideStoryStylePrompt = body.querySelector('#he-ss-style-ta')?.value || '';
      gs.enableSideStoryStyle = !!body.querySelector('#he-ss-enable-style')?.checked;
      HE.saveGlobalSettings(); HE.flashButtonSaved(e.currentTarget, '已保存');
    });
    body.querySelector('#he-ss-imp-preset')?.addEventListener('click', () => { gs.sideStoryStylePrompt = body.querySelector('#he-ss-style-ta')?.value || ''; openImportStPresetModal('sidestyle'); });
    body.querySelector('#he-ss-new-prm')?.addEventListener('click', async () => {
      const name = await openCustomInputModal('新建番外玩法', '请输入新模板名称：', '自定义特刊玩法', false, '');
      if (!name || !name.trim()) return;
      const baseVal = body.querySelector('#he-ss-prompt-ta')?.value || ''; const rMode = body.querySelector('#he-ss-render-mode')?.value || 'skin';
      const newId = 'ss_user_' + Date.now();
      gs.sideStoryPresets.push({ id: newId, builtin: false, renderMode: rMode, name: name.trim(), content: baseVal });
      gs.activeSideStoryId = newId; gs.customSideStoryPrompt = baseVal; gs.customSideStoryRenderMode = rMode;
      HE.saveGlobalSettings(); renderBox(body);
    });
    body.querySelector('#he-ss-save-prm')?.addEventListener('click', async () => {
      const curVal = body.querySelector('#he-ss-prompt-ta')?.value || ''; const rMode = body.querySelector('#he-ss-render-mode')?.value || 'skin';
      if (curPrm.builtin) {
        const copyName = await openCustomInputModal('另存为专属玩法', '请输入新名称：', curPrm.name.replace(/^\[.*?\]\s*/, '定制·'), false, '');
        if (!copyName || !copyName.trim()) return;
        const newId = 'ss_user_' + Date.now();
        gs.sideStoryPresets.push({ id: newId, builtin: false, renderMode: rMode, name: copyName.trim(), content: curVal });
        gs.activeSideStoryId = newId; gs.customSideStoryPrompt = curVal; gs.customSideStoryRenderMode = rMode;
        HE.saveGlobalSettings(); renderBox(body); return;
      }
      const target = gs.sideStoryPresets.find(p => p.id === curPrm.id);
      if (target) { target.content = curVal; target.renderMode = rMode; gs.customSideStoryPrompt = curVal; gs.customSideStoryRenderMode = rMode; HE.saveGlobalSettings(); HE.showToast('已保存玩法', 'ok'); }
    });
    body.querySelector('#he-ss-del-prm')?.addEventListener('click', () => {
      if (curPrm.builtin) { HE.showToast('内置模板不可删除', 'err'); return; }
      gs.sideStoryPresets = gs.sideStoryPresets.filter(p => p.id !== curPrm.id);
      gs.activeSideStoryId = BUILTIN_SIDE_STORIES[0].id; gs.customSideStoryPrompt = BUILTIN_SIDE_STORIES[0].content; gs.customSideStoryRenderMode = 'skin';
      HE.saveGlobalSettings(); renderBox(body);
    });

    body.querySelector('#he-ss-run-btn')?.addEventListener('click', async () => {
      const flInp = body.querySelector('#he-ss-ctx-floors');
      if (flInp) gs.ssContextFloors = Math.max(0, Math.min(200, parseInt(flInp.value, 10) || 15));
      gs.sideStoryStylePrompt = body.querySelector('#he-ss-style-ta')?.value ?? gs.sideStoryStylePrompt;
      HE.saveGlobalSettings();
      const runBtn = body.querySelector('#he-ss-run-btn');
      const customObj = { name: curPrm.name, renderMode: body.querySelector('#he-ss-render-mode')?.value || 'skin', defLayout: gs.ssSkinLayout, defPalette: gs.ssSkinPalette, content: (body.querySelector('#he-ss-prompt-ta')?.value || '').trim() };
      const extra = (body.querySelector('#he-ss-extra-note')?.value || '').trim(); S.ssDraftExtraNote = extra;
      if (runBtn) runBtn.innerHTML = `${ICONS.spark} <span>创作中...</span>`;
      const okStory = await executeSideStoryGeneration(d, customObj, extra, attachContext, len => { if (runBtn && document.body.contains(runBtn)) runBtn.innerHTML = `${ICONS.spark} <span>${len}字...</span>`; }, false);
      if (okStory) S.ssDraftExtraNote = '';
    });

    body.querySelector('#he-ss-blind-btn')?.addEventListener('click', async () => {
      syncBlindPool();
      const flInp = body.querySelector('#he-ss-ctx-floors');
      if (flInp) gs.ssContextFloors = Math.max(0, Math.min(200, parseInt(flInp.value, 10) || 15));
      gs.sideStoryStylePrompt = body.querySelector('#he-ss-style-ta')?.value ?? gs.sideStoryStylePrompt;
      HE.saveGlobalSettings();
      const pickedPreset = pickRandomBlindSideStoryPreset(); const blindBtn = body.querySelector('#he-ss-blind-btn');
      const extra = (body.querySelector('#he-ss-extra-note')?.value || '').trim(); S.ssDraftExtraNote = extra;
      HE.showToast(`盲盒抽中：${pickedPreset.name.replace(/^\[.*?\]\s*/, '')}`, 'ok');
      if (blindBtn) blindBtn.innerHTML = `${ICONS.dice} <span>生成中...</span>`;
      const okStory = await executeSideStoryGeneration(d, pickedPreset, extra, attachContext, len => { if (blindBtn && document.body.contains(blindBtn)) blindBtn.innerHTML = `${ICONS.dice} <span>${len}字...</span>`; }, false);
      if (okStory) S.ssDraftExtraNote = '';
    });

    const findById = sid => HE.loadSideStoryVault().find(x => x.id === sid);
    body.querySelectorAll('[data-ss-full]').forEach(b => b.addEventListener('click', () => { const st = findById(b.getAttribute('data-ss-full')); if (st) openTheaterViewerModal(st); }));
    body.querySelectorAll('[data-ss-rename]').forEach(b => b.addEventListener('click', async () => {
      const list = HE.loadSideStoryVault().slice(); const st = list.find(x => x.id === b.getAttribute('data-ss-rename')); if (!st) return;
      const newT = await openCustomInputModal('修改特刊标题', '', st.title || '', false, '');
      if (newT !== null && newT.trim()) { st.title = newT.trim(); HE.saveSideStoryVault(list); renderBox(body); }
    }));
    body.querySelectorAll('[data-ss-html]').forEach(b => b.addEventListener('click', () => { const st = findById(b.getAttribute('data-ss-html')); if (st) HE.downloadStandaloneHtmlCard(st); }));
    body.querySelectorAll('[data-ss-copy]').forEach(b => b.addEventListener('click', async () => {
      const st = findById(b.getAttribute('data-ss-copy')); if (!st) return;
      const plain = !HE.storyContainsRawHtml(st) ? HE.normalizeTextForSkinEngine(st.content) : HE.extractPlainTextFromHtml(st.content);
      if (await copyTextSafe(plain || st.content || '')) HE.showToast('已复制纯文本', 'ok');
    }));
    body.querySelectorAll('[data-ss-del]').forEach(b => b.addEventListener('click', () => { HE.saveSideStoryVault(HE.loadSideStoryVault().filter(x => x.id !== b.getAttribute('data-ss-del'))); renderBox(body); }));
    body.querySelectorAll('[data-ss-follow]').forEach(b => b.addEventListener('click', async () => {
      if (S.isSummarizing) return;
      const list = HE.loadSideStoryVault().slice(); const st = list.find(x => x.id === b.getAttribute('data-ss-follow')); if (!st) return;
      const ask = await openCustomInputModal(`追问彩蛋 · 《${st.title || '番外'}》`, '输入你想探查的后续或背面涂改痕迹：', '翻看纸页背面被涂掉的一行小字与TA写完后的隐秘反应', true, '');
      if (!ask || !ask.trim()) return;
      S.isSummarizing = true; HE.updateFabBusyBadge(true, '续写彩蛋'); b.innerHTML = `<span>续写中...</span>`;
      const isStSkin = !HE.storyContainsRawHtml(st);
      const sys = isStSkin ? `请针对追问续写一段 250~550 字纯文本彩蛋补遗（可用 ~~划掉的字~~ 与 [批：心理批注]，严禁输出HTML标签）。` : `请针对追问设计一段内联 style HTML 彩蛋补遗卡片（250~550字，严禁 <script>）。`;
      const prevPlain = isStSkin ? HE.normalizeTextForSkinEngine(st.content) : HE.extractPlainTextFromHtml(st.content);
      const res = await HE.callCleanLLM(sys, `【角色(${st.charName || ''})心智】\n${HE.buildDynamicControlBlock(d, false, false)}\n\n【原特刊摘要】\n${prevPlain.slice(0, 1200)}\n\n【追问】\n${ask.trim()}`, len => HE.updateFabBusyBadge(true, `${len}字`), true, '特刊彩蛋续写');
      S.isSummarizing = false; HE.updateFabBusyBadge(false);
      if (!res?.text) { if (typeof S.activeSideStoryRefreshHook === 'function') S.activeSideStoryRefreshHook(); return; }
      const appendix = HE.stripModelReasoningBlocks(res.text).replace(/<!--\s*(?:TITLE|COORDS|TAGS|EPIGRAPH|AMBIENT)\s*[:：][\s\S]*?-->/gi, '').trim();
      st.content = isStSkin ? `${st.content}\n\n### ✦ 追问彩蛋 · ${ask.trim().slice(0, 18)}\n\n${appendix}` : `${st.content}\n<div style="margin-top:14px;">${appendix}</div>`;
      HE.saveSideStoryVault(list); if (typeof S.activeSideStoryRefreshHook === 'function') S.activeSideStoryRefreshHook();
      HE.flashFabDoneCheckmark(); HE.showToast(`彩蛋已追加 · 点此查看`, 'ok', () => openTheaterViewerModal(st), 4500);
    }));
  }
  openSubModal(`心动番外 & 岁末特刊总馆`, `<div></div>`, false, body => {
    body.addEventListener('click', e => { const red = e.target.closest('.he-redact-bar'); if (red) { e.stopPropagation(); red.classList.toggle('is-open'); } });
    renderBox(body);
  });
}

function openThemePickerModal() {
  const cur = S.globalSettings.theme || 'auto';
  const itemsHtml = THEME_LIST.map(t => {
    const pal = FAB_THEME_PALETTE[t.id]; const isCur = t.id === cur;
    const dotStyle = pal ? `background:${pal.bg}; border:2px solid ${pal.fg};` : 'background:#20242d; border:2px solid #c8a45f;';
    return `<button type="button" class="he-btn ${isCur ? 'he-btn-primary' : ''}" data-pick-theme="${escapeHtml(t.id)}" style="width:100% !important; justify-content:space-between !important; padding:9px 12px !important;"><span style="display:inline-flex; align-items:center; gap:8px;"><span style="width:14px; height:14px; border-radius:50%; display:inline-block; ${dotStyle}"></span><span>${escapeHtml(t.name)}</span></span><span>${isCur ? '当前使用' : '切换'}</span></button>`;
  }).join('');
  openSubModal('选择界面主题', `<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(185px, 1fr)); gap:8px;">${itemsHtml}</div>`, false, body => {
    body.querySelectorAll('[data-pick-theme]').forEach(b => b.addEventListener('click', () => {
      S.globalSettings.theme = b.getAttribute('data-pick-theme') || 'auto';
      HE.saveGlobalSettings(); applyThemeClass(); closeSubModal();
    }));
  });
}

function openImportStPresetModal(targetType) {
  const gs = S.globalSettings;
  const isRef = targetType === 'extraref', isSideStyle = targetType === 'sidestyle', isPostJb = targetType === 'postjb';
  const { names: presetNames, activeName } = HE.getFastPresetNamesList();
  let selectedPreset = activeName, currentItems = [];
  openSubModal(isSideStyle ? '导入预设文风词' : (isRef ? '勾选预设参考条目' : (isPostJb ? '吸取尾部后置破限' : '吸取头部前置破限')), `<div id="he-prm-step-bar" class="he-row" style="justify-content:space-between;"></div><input class="he-input" id="he-prm-filter" placeholder="输入关键词过滤..." /><div id="he-prm-stage" style="display:flex; flex-direction:column; gap:6px; max-height:50vh; overflow-y:auto; touch-action:pan-y !important;"></div><div class="he-row" id="he-prm-actions" style="justify-content:flex-end; margin-top:6px; display:none;">${isSideStyle ? `<button type="button" class="he-btn" id="he-imp-prm-back-ss">${ICONS.back} <span>返回</span></button>` : ''}<button type="button" class="he-btn" id="he-imp-prm-append"><span>追加</span></button><button type="button" class="he-btn he-btn-primary" id="he-imp-prm-replace"><span>覆盖写入</span></button></div>`, false, body => {
    let step = presetNames.length > 1 ? 1 : 2;
    const bar = body.querySelector('#he-prm-step-bar'), filterInp = body.querySelector('#he-prm-filter'), stage = body.querySelector('#he-prm-stage'), actRow = body.querySelector('#he-prm-actions');
    const enterPresetStep2 = async pName => {
      selectedPreset = pName; filterInp.value = ''; step = 2;
      stage.innerHTML = `<div class="he-hint">正在读取《${escapeHtml(pName)}》...</div>`;
      currentItems = await HE.fetchPromptsOfSinglePreset(pName, pName === activeName); renderStage();
    };
    const renderStage = () => {
      const q = (filterInp?.value || '').trim().toLowerCase();
      if (step === 1) {
        actRow.style.display = 'none';
        bar.innerHTML = `<span class="he-hint">选择一套预设（共 ${presetNames.length} 套）</span>${isSideStyle ? `<button type="button" class="he-btn" id="he-prm-back-ss-top">${ICONS.back} <span>返回</span></button>` : ''}`;
        bar.querySelector('#he-prm-back-ss-top')?.addEventListener('click', () => openSideStoryModal(HE.getWorkingData()));
        stage.innerHTML = presetNames.filter(n => !q || n.toLowerCase().includes(q)).map(n => `<div class="he-card he-shelf-card-click" data-pick-preset="${escapeHtml(n)}" style="padding:9px 12px;"><div class="he-row" style="justify-content:space-between;"><b>${escapeHtml(n)}</b><span class="he-badge">${n === activeName ? '当前启用 →' : '读取 →'}</span></div></div>`).join('') || `<div class="he-hint">无匹配预设</div>`;
        stage.querySelectorAll('[data-pick-preset]').forEach(card => card.addEventListener('click', () => enterPresetStep2(card.getAttribute('data-pick-preset'))));
      } else {
        actRow.style.display = 'flex';
        bar.innerHTML = `<span class="he-hint">已选：<b>${escapeHtml(selectedPreset)}</b></span>${presetNames.length > 1 ? `<button type="button" class="he-btn" id="he-prm-back-btn">${ICONS.back} <span>换预设</span></button>` : ''}`;
        bar.querySelector('#he-prm-back-btn')?.addEventListener('click', () => { filterInp.value = ''; step = 1; renderStage(); });
        stage.innerHTML = currentItems.map((it, idx) => ({ it, idx })).filter(x => !q || x.it.name.toLowerCase().includes(q) || x.it.content.toLowerCase().includes(q)).map(({ it, idx }) => `<label class="he-card" style="cursor:pointer; padding:8px 10px;"><div class="he-row"><input type="checkbox" class="he-st-prm-chk" data-idx="${idx}" /><b>${escapeHtml(it.name)}</b></div><div class="he-hint">${escapeHtml(it.content.slice(0, 85))}...</div></label>`).join('') || `<div class="he-hint">未找到匹配条目</div>`;
      }
    };
    if (step === 2) enterPresetStep2(selectedPreset); else renderStage();
    filterInp?.addEventListener('input', renderStage);
    body.querySelector('#he-imp-prm-back-ss')?.addEventListener('click', () => openSideStoryModal(HE.getWorkingData()));
    const doSavePicked = appendMode => {
      const picked = []; stage.querySelectorAll('.he-st-prm-chk:checked').forEach(chk => { const it = currentItems[parseInt(chk.getAttribute('data-idx'), 10)]; if (it) picked.push(it.content); });
      if (!picked.length) { HE.showToast('请至少勾选 1 个条目', 'err'); return; }
      const joined = picked.join('\n\n');
      if (isSideStyle) { const old = (gs.sideStoryStylePrompt || '').trim(); gs.sideStoryStylePrompt = (appendMode && old) ? (old + '\n\n' + joined) : joined; gs.enableSideStoryStyle = true; HE.saveGlobalSettings(); openSideStoryModal(HE.getWorkingData()); return; }
      if (isRef) { const old = (gs.extraRefPrompt || '').trim(); gs.extraRefPrompt = (appendMode && old) ? (old + '\n\n' + joined) : joined; gs.enableExtraRef = true; }
      else if (isPostJb) { const old = (gs.postJailbreakPrompt || '').trim(); gs.postJailbreakPrompt = (appendMode && old) ? (old + '\n\n' + joined) : joined; gs.enablePostJailbreak = true; }
      else { const old = (gs.jailbreakPrompt || '').trim(); gs.jailbreakPrompt = (appendMode && old) ? (old + '\n\n' + joined) : joined; gs.enableJailbreak = true; }
      HE.saveGlobalSettings(); closeSubModal(); S.renderedTabsSet.delete('settings'); renderPanelFromData();
    };
    body.querySelector('#he-imp-prm-append')?.addEventListener('click', () => doSavePicked(true));
    body.querySelector('#he-imp-prm-replace')?.addEventListener('click', () => doSavePicked(false));
  });
}

function openImportWorldBookEntriesModal() {
  const gs = S.globalSettings;
  const books = HE.getFastWorldBookNamesList();
  if (!books.length) { HE.showToast('未检测到可用世界书', 'err'); return; }
  const bound = HE.getCharacterBoundWorldBook();
  books.sort((a, b) => (a === bound ? -1 : (b === bound ? 1 : a.localeCompare(b))));
  let selectedBook = '', currentEntries = [];
  openSubModal(`勾选世界书参考条目`, `<div id="he-wb-step-bar" class="he-row" style="justify-content:space-between;"></div><input class="he-input" id="he-wb-filter" placeholder="搜索世界书或条目..." /><div id="he-wb-stage" style="display:flex; flex-direction:column; gap:6px; max-height:50vh; overflow-y:auto; touch-action:pan-y !important;"></div><div class="he-row" id="he-wb-actions" style="justify-content:flex-end; margin-top:6px; display:none;"><button type="button" class="he-btn" id="he-imp-wb-append"><span>追加</span></button><button type="button" class="he-btn he-btn-primary" id="he-imp-wb-replace"><span>覆盖写入</span></button></div>`, false, body => {
    let step = 1;
    const bar = body.querySelector('#he-wb-step-bar'), filterInp = body.querySelector('#he-wb-filter'), stage = body.querySelector('#he-wb-stage'), actRow = body.querySelector('#he-wb-actions');
    const renderBookList = () => {
      const q = (filterInp?.value || '').trim().toLowerCase(); actRow.style.display = 'none';
      bar.innerHTML = `<span class="he-hint">选择世界书（共 ${books.length} 本）</span>`;
      stage.innerHTML = books.filter(b => !q || b.toLowerCase().includes(q)).slice(0, 80).map(b => `<div class="he-card he-shelf-card-click" data-pick-wb="${escapeHtml(b)}" style="padding:9px 12px;"><div class="he-row" style="justify-content:space-between;"><b>${escapeHtml(b)}</b><span class="he-badge">${b === bound ? '当前绑定 →' : '读取 →'}</span></div></div>`).join('') || `<div class="he-hint">无匹配世界书</div>`;
      stage.querySelectorAll('[data-pick-wb]').forEach(card => card.addEventListener('click', async () => {
        selectedBook = card.getAttribute('data-pick-wb'); filterInp.value = ''; step = 2;
        stage.innerHTML = `<div class="he-hint">正在读取《${escapeHtml(selectedBook)}》...</div>`;
        currentEntries = await HE.fetchEntriesOfWorldBook(selectedBook); renderEntriesList();
      }));
    };
    const renderEntriesList = () => {
      const q = (filterInp?.value || '').trim().toLowerCase(); actRow.style.display = 'flex';
      bar.innerHTML = `<span class="he-hint">已选：<b>${escapeHtml(selectedBook)}</b></span><button type="button" class="he-btn" id="he-wb-back-btn">${ICONS.back} <span>换书</span></button>`;
      bar.querySelector('#he-wb-back-btn')?.addEventListener('click', () => { filterInp.value = ''; step = 1; renderBookList(); });
      stage.innerHTML = currentEntries.map((ent, idx) => ({ ent, idx })).filter(x => !q || x.ent.name.toLowerCase().includes(q) || x.ent.content.toLowerCase().includes(q)).map(({ ent, idx }) => `<label class="he-card" style="cursor:pointer; padding:8px 10px;"><div class="he-row"><input type="checkbox" class="he-wb-ent-chk" data-idx="${idx}" /><b>${escapeHtml(ent.name)}</b></div><div class="he-hint">${escapeHtml(ent.content.slice(0, 85))}...</div></label>`).join('') || `<div class="he-hint">无匹配条目</div>`;
    };
    renderBookList(); filterInp?.addEventListener('input', () => { if (step === 1) renderBookList(); else renderEntriesList(); });
    const applyPicked = appendMode => {
      const picked = []; stage.querySelectorAll('.he-wb-ent-chk:checked').forEach(chk => { const ent = currentEntries[parseInt(chk.getAttribute('data-idx'), 10)]; if (ent) picked.push(`【${ent.name}】\n${ent.content}`); });
      if (!picked.length) return;
      const joined = picked.join('\n\n'); const oldVal = (gs.extraRefPrompt || '').trim();
      gs.extraRefPrompt = (appendMode && oldVal) ? (oldVal + '\n\n' + joined) : joined; gs.enableExtraRef = true;
      HE.saveGlobalSettings(); closeSubModal(); S.renderedTabsSet.delete('settings'); renderPanelFromData();
    };
    body.querySelector('#he-imp-wb-append')?.addEventListener('click', () => applyPicked(true));
    body.querySelector('#he-imp-wb-replace')?.addEventListener('click', () => applyPicked(false));
  });
}

function openDiagnosticModal() {
  let activeIdx = 0;
  function renderLogItem(body) {
    const wrap = body.querySelector('#he-diag-detail-wrap'); if (!wrap) return;
    if (!S.diagnosticLogs.length) { wrap.innerHTML = `<div class="he-hint">本次打开酒馆后尚未发起过独立 API 请求。</div>`; return; }
    const item = S.diagnosticLogs[activeIdx] || S.diagnosticLogs[0];
    const rawShow = item.rawText || item.errorDetail || '（无返回字符）';
    wrap.innerHTML = `<div class="he-card" style="padding:8px 11px;"><div class="he-row" style="justify-content:space-between;"><span style="font-size:12px;"><b>${escapeHtml(item.time)}</b> · <code>${escapeHtml(item.model || '')}</code></span><button type="button" class="he-btn" id="he-diag-copy-raw"><span>复制返回</span></button></div><div class="he-hint">状态：<b>${escapeHtml(item.status)}</b></div>${item.errorDetail ? `<div class="he-hint" style="color:var(--he-danger) !important;">${escapeHtml(item.errorDetail)}</div>` : ''}</div><details class="he-fold" open><summary>查看原始源码</summary><div class="he-fold-body" style="font-family:monospace; font-size:11.5px;">${escapeHtml(rawShow)}</div></details>`;
    wrap.querySelector('#he-diag-copy-raw')?.addEventListener('click', async () => { if (await copyTextSafe(rawShow)) HE.showToast('已复制源码', 'ok'); });
  }
  const tabsHtml = S.diagnosticLogs.length ? `<div class="he-row">` + S.diagnosticLogs.map((l, idx) => `<button type="button" class="he-btn ${idx === 0 ? 'he-btn-primary' : ''}" data-diag-idx="${idx}"><span>#${idx + 1} (${escapeHtml(l.time)})</span></button>`).join('') + `</div>` : '';
  openSubModal(`API 诊断记录`, `${tabsHtml}<div id="he-diag-detail-wrap" style="display:flex; flex-direction:column; gap:7px;"></div>`, false, body => {
    renderLogItem(body);
    body.querySelectorAll('[data-diag-idx]').forEach(btn => btn.addEventListener('click', () => {
      activeIdx = parseInt(btn.getAttribute('data-diag-idx'), 10) || 0;
      body.querySelectorAll('[data-diag-idx]').forEach((b, i) => b.classList.toggle('he-btn-primary', i === activeIdx));
      renderLogItem(body);
    }));
  });
}

function openHistoryModal(d) {
  function renderContent(body) {
    const listHtml = !d.history.length ? `<div class="he-hint">当前暂无历史快照（上限保留最近 8 个版本）。</div>` : d.history.map((h, idx) => {
      const actsArr = Array.isArray(h.acts) ? h.acts : [];
      const lastAct = actsArr.length ? actsArr[actsArr.length - 1] : null;
      const actBrief = lastAct ? `最新第${actsArr.length}幕《${lastAct.title || '未命名'}》：${(lastAct.summary || '').slice(0, 80)}...` : '（尚无分幕卷宗）';
      const fullActsDetail = actsArr.map((a, i) => `【第${i + 1}幕 · ${a.title || ''}】\n${a.summary || ''}`).join('\n\n') || '无分幕卷宗';
      return `<div class="he-card"><div class="he-card-head"><span>版本 #${idx + 1} · ${escapeHtml(h.reason)}</span><span class="he-badge">${escapeHtml(h.time)} · 共${actsArr.length}幕</span></div><div class="he-hint" style="color:var(--he-text) !important;"><b>摘要：</b>${escapeHtml(actBrief)}</div><details class="he-fold"><summary>展开查看完整分幕</summary><div class="he-fold-body">${escapeHtml(fullActsDetail)}</div></details><div class="he-row" style="justify-content:space-between; margin-top:2px;"><button type="button" class="he-btn he-btn-danger" data-del-hist="${idx}">${ICONS.trash} <span>删除</span></button><button type="button" class="he-btn he-btn-primary" data-restore-idx="${idx}"><span>恢复到此版本</span></button></div></div>`;
    }).join('');
    body.innerHTML = `<div class="he-row" style="justify-content:space-between;"><span class="he-hint">已存 ${d.history.length} / 8 个历史版本</span>${d.history.length ? `<button type="button" class="he-btn he-btn-danger" id="he-clear-all-hist">${ICONS.trash} <span>清空全部</span></button>` : ''}</div><div style="display:flex; flex-direction:column; gap:8px;">${listHtml}</div>`;
    body.querySelector('#he-clear-all-hist')?.addEventListener('click', () => openConfirmDialog('清空历史时光机', '确定清空全部历史备份吗？', '确认清空', async () => { d.history = []; await HE.saveWorkingData(); }));
    body.querySelectorAll('[data-del-hist]').forEach(btn => btn.addEventListener('click', async () => { d.history.splice(parseInt(btn.getAttribute('data-del-hist'), 10), 1); await HE.saveWorkingData(); renderContent(body); }));
    body.querySelectorAll('[data-restore-idx]').forEach(btn => btn.addEventListener('click', async () => {
      const idx = parseInt(btn.getAttribute('data-restore-idx'), 10); const targetSnap = d.history[idx]; if (!targetSnap) return;
      collectFormToData(); const currentBackup = HE.makeDataSnapshotObject(d, '切换历史前自动留存');
      d.history.splice(idx, 1); d.history.unshift(currentBackup); if (d.history.length > 8) d.history.length = 8;
      d.profiles = JSON.parse(JSON.stringify(targetSnap.profiles || d.profiles));
      d.userNote = JSON.parse(JSON.stringify(targetSnap.userNote || d.userNote));
      d.secretLedger = JSON.parse(JSON.stringify(targetSnap.secretLedger || d.secretLedger));
      d.acts = JSON.parse(JSON.stringify(targetSnap.acts || [])).map(HE.normalizeActMode);
      d.snapshot = JSON.parse(JSON.stringify(targetSnap.snapshot || d.snapshot));
      d.npcs = targetSnap.npcs || '';
      if (typeof targetSnap.affectionBoost === 'boolean') d.affectionBoost = targetSnap.affectionBoost;
      if (Array.isArray(targetSnap.mindTimeline)) d.mindTimeline = JSON.parse(JSON.stringify(targetSnap.mindTimeline));
      if (Array.isArray(targetSnap.flashbacks)) d.flashbacks = JSON.parse(JSON.stringify(targetSnap.flashbacks));
      if (Array.isArray(targetSnap.todoList)) d.todoList = JSON.parse(JSON.stringify(targetSnap.todoList));
      await HE.saveWorkingData(); closeSubModal(); S.renderedTabsSet.clear(); renderPanelFromData(); HE.showToast('已恢复至所选历史版本', 'ok');
    }));
  }
  openSubModal(`历史版本时光机`, `<div></div>`, false, body => renderContent(body));
}

function openFieldZoomEditor(targetEl, labelTitle) {
  if (!targetEl) return;
  openSubModal(`单框精修 · ${labelTitle || '编辑内容'}`, `<textarea class="he-textarea" id="he-zoom-textarea" style="flex:1; height:100%; min-height:60vh; font-size:14px !important; line-height:1.6 !important;"></textarea><div class="he-row" style="justify-content:space-between;"><span class="he-hint" id="he-zoom-counter">0 字</span><div class="he-row"><button type="button" class="he-btn" id="he-zoom-cancel"><span>取消</span></button><button type="button" class="he-btn he-btn-primary" id="he-zoom-save"><span>写回并保存</span></button></div></div>`, true, body => {
    const ta = body.querySelector('#he-zoom-textarea'), cnt = body.querySelector('#he-zoom-counter');
    ta.value = targetEl.value || ''; cnt.textContent = `当前共 ${ta.value.length} 字`;
    ta.addEventListener('input', () => { cnt.textContent = `当前共 ${ta.value.length} 字`; });
    body.querySelector('#he-zoom-cancel')?.addEventListener('click', closeSubModal);
    body.querySelector('#he-zoom-save')?.addEventListener('click', async () => {
      targetEl.value = ta.value; closeSubModal(); collectFormToData(); HE.saveGlobalSettings(); await HE.saveWorkingData(); refreshHeaderBadgesOnly();
    });
    setTimeout(() => ta.focus(), 40);
  });
}

function openWorldBookModal(contentText, charName) {
  const books = HE.getFastWorldBookNamesList(), boundBook = HE.getCharacterBoundWorldBook();
  const optionsHtml = books.length ? books.map(b => `<option value="${escapeHtml(b)}" ${b === boundBook ? 'selected' : ''}>${escapeHtml(b)}${b === boundBook ? ' (当前绑定)' : ''}</option>`).join('') : `<option value="">未检测到已有世界书</option>`;
  openSubModal(`世界书同步 · ${charName || '记忆'}`, `<div class="he-card"><div class="he-card-head"><span>写入已有世界书</span></div><select class="he-select" id="he-wb-target">${optionsHtml}</select><div class="he-grid-2"><input class="he-input" id="he-wb-title" value="[心语回响] ${escapeHtml(charName || '角色')} 动态记忆" /><select class="he-select" id="he-wb-constant"><option value="true">蓝灯常驻</option><option value="false">绿灯关键词触发</option></select></div><input class="he-input" id="he-wb-keys" value="${escapeHtml(charName || '记忆')}, 回忆, 过往" /><div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn" id="he-wb-append"><span>追加新条目</span></button><button type="button" class="he-btn he-btn-primary" id="he-wb-overwrite"><span>覆盖[心语回响]条目</span></button></div></div><div class="he-card"><div class="he-row"><button type="button" class="he-btn he-btn-primary" id="he-wb-dl-json"><span>下载世界书 (.json)</span></button><button type="button" class="he-btn" id="he-wb-copy-raw"><span>复制记忆全文</span></button></div></div>`, false, body => {
    const runInject = async overwrite => {
      const target = body.querySelector('#he-wb-target')?.value; if (!target) return;
      if (await HE.injectIntoExistingWorldBook(target, contentText, body.querySelector('#he-wb-title')?.value || '[心语回响]', body.querySelector('#he-wb-constant')?.value === 'true', body.querySelector('#he-wb-keys')?.value || '', overwrite)) { closeSubModal(); HE.showToast(`已写入世界书【${target}】`, 'ok'); }
    };
    body.querySelector('#he-wb-overwrite')?.addEventListener('click', () => runInject(true));
    body.querySelector('#he-wb-append')?.addEventListener('click', () => runInject(false));
    body.querySelector('#he-wb-dl-json')?.addEventListener('click', () => { HE.downloadWorldBookJsonFile(charName, contentText); closeSubModal(); });
    body.querySelector('#he-wb-copy-raw')?.addEventListener('click', async () => { if (await copyTextSafe(contentText)) { closeSubModal(); HE.showToast('已复制记忆全文', 'ok'); } });
  });
}

function openFloorManageModal(d) {
  if (S.remoteEditTarget || !isValidActiveChat()) { HE.showToast('请先进入角色聊天窗口', 'err'); return; }
  const ctx = getCtx(), total = ctx.chat.length, mounted = HE.findMountedSummaryFloors(), isHybridDefault = d.injectMode === 'hybrid';
  const actsCheckHtml = !(d.acts && d.acts.length) ? `<div class="he-hint">当前尚无分幕卷宗。</div>` : `<div class="he-mod-checks">` + d.acts.map((a, idx) => `<label class="he-mod-chk-label"><input type="checkbox" class="he-fl-act-sync-chk" data-idx="${idx}" ${a.sendMode === 'always' ? 'checked' : ''} /><span>第 ${idx + 1} 幕《${escapeHtml((a.title || '未命名').slice(0, 14))}》</span></label>`).join('') + `</div>`;
  const mountedRowsHtml = !mounted.length ? `<div class="he-hint">当前尚无已插入的总结楼层。</div>` : mounted.map(fIdx => `<div class="he-card" style="padding:8px 10px;"><div class="he-row" style="justify-content:space-between;"><span><b>第 ${fIdx} 楼</b> ${ctx.chat[fIdx]?.is_system ? '(已隐藏)' : '(显示中)'}</span><div class="he-row"><button type="button" class="he-btn he-btn-primary" data-floor-replace="${fIdx}"><span>更新</span></button><button type="button" class="he-btn he-btn-danger" data-floor-del="${fIdx}">${ICONS.trash} <span>单删</span></button></div></div></div>`).join('');

  openSubModal(`楼层挂载管理（共 ${total} 楼）`, `<div class="he-card"><div class="he-card-head"><span>已挂载总结楼层</span></div><div style="display:flex; flex-direction:column; gap:6px;">${mountedRowsHtml}</div></div><div class="he-card"><div class="he-card-head"><span>常驻插楼的分幕开关</span></div>${actsCheckHtml}<label class="he-row" style="font-size:12px; cursor:pointer; margin-top:4px;"><input type="checkbox" id="he-fl-hybrid-only-acts" ${isHybridDefault ? 'checked' : ''} /><span>启用「故事插楼 + 状态后台喂」</span></label><div class="he-row" style="justify-content:space-between; margin-top:6px;"><button type="button" class="he-btn he-btn-primary" id="he-fl-insert-end">${ICONS.send} <span>插在末尾（第 ${total} 楼）</span></button><div class="he-row"><span class="he-label">或第</span><input class="he-input he-inline-inp" id="he-fl-custom-idx" type="number" min="0" max="${total}" placeholder="楼号" /><span class="he-label">楼：</span><button type="button" class="he-btn" id="he-fl-insert-custom">${ICONS.layers} <span>插入</span></button></div></div></div>`, false, body => {
    const getOnlyActsFlag = () => !!body.querySelector('#he-fl-hybrid-only-acts')?.checked;
    body.querySelectorAll('.he-fl-act-sync-chk').forEach(chk => chk.addEventListener('change', async () => {
      const idx = parseInt(chk.getAttribute('data-idx'), 10);
      if (d.acts[idx]) { d.acts[idx].sendMode = chk.checked ? 'always' : 'keyword'; d.acts[idx].includeInSend = !!chk.checked; S.renderedTabsSet.delete('acts'); await HE.saveWorkingData(); refreshHeaderBadgesOnly(); }
    }));
    body.querySelectorAll('[data-floor-replace]').forEach(btn => btn.addEventListener('click', async () => {
      const fIdx = parseInt(btn.getAttribute('data-floor-replace'), 10); if (!ctx.chat[fIdx]) return;
      const onlyActs = getOnlyActsFlag(); HE.saveEmergencyFloorBackup('更新第' + fIdx + '楼');
      const newHtml = HE.buildFormattedPromptBlock(d, true, onlyActs); ctx.chat[fIdx].mes = newHtml; HE.invalidateMountedCache(); HE.syncSingleFloorDomText(fIdx, newHtml);
      d.injectMode = onlyActs ? 'hybrid' : 'floor'; await HE.saveWorkingData(true); closeSubModal(); renderPanelFromData();
    }));
    body.querySelectorAll('[data-floor-del]').forEach(btn => btn.addEventListener('click', () => {
      const fIdx = parseInt(btn.getAttribute('data-floor-del'), 10);
      openConfirmDialog(`单删第 ${fIdx} 楼`, `确定单独抽走第 <b>${fIdx}</b> 楼总结块吗？`, '确认单删', async () => {
        if (!ctx.chat[fIdx]) return; HE.saveEmergencyFloorBackup('单删第' + fIdx + '楼'); ctx.chat.splice(fIdx, 1); HE.invalidateMountedCache(); HE.removeSingleFloorDom(fIdx);
        if (d.lastSummarizedFloor >= fIdx) d.lastSummarizedFloor = Math.max(-1, d.lastSummarizedFloor - 1);
        await HE.saveWorkingData(true); refreshHeaderBadgesOnly();
      });
    }));
    const doInsertAt = async targetPos => {
      const onlyActs = getOnlyActsFlag(), oldLen = ctx.chat.length; HE.saveEmergencyFloorBackup('插入总结楼于' + targetPos);
      const msgObj = { name: PLUGIN_NAME, is_user: false, is_system: false, send_date: new Date().toISOString(), mes: HE.buildFormattedPromptBlock(d, true, onlyActs), extra: { api: 'manual', model: PLUGIN_ID } };
      const safePos = Math.max(0, Math.min(oldLen, targetPos)); HE.insertMessageAtPositionSafe(safePos, msgObj);
      if (safePos >= oldLen && d.lastSummarizedFloor === oldLen - 1) d.lastSummarizedFloor = safePos;
      d.injectMode = onlyActs ? 'hybrid' : 'floor'; await HE.saveWorkingData(true); closeSubModal(); renderPanelFromData();
    };
    body.querySelector('#he-fl-insert-end')?.addEventListener('click', () => doInsertAt(ctx.chat.length));
    body.querySelector('#he-fl-insert-custom')?.addEventListener('click', () => {
      const raw = body.querySelector('#he-fl-custom-idx')?.value;
      if (raw !== '' && !isNaN(parseInt(raw, 10))) doInsertAt(parseInt(raw, 10));
    });
  });
}

function openBackupModal(d) {
  const buildFullPayload = includeKey => {
    const clonedSet = JSON.parse(JSON.stringify(S.globalSettings));
    if (!includeKey) { clonedSet.apiKey = ''; if (Array.isArray(clonedSet.apiPresets)) clonedSet.apiPresets.forEach(p => { p.apiKey = ''; }); }
    return {
      backupType: 'heart_echo_full_v1', version: PLUGIN_VERSION, exportedAt: new Date().toLocaleString(),
      globalSettings: clonedSet, customFonts: HE.loadImportedCustomFonts(), customPalettes: HE.loadCustomPalettes(),
      heroAssets: HE.loadHeroAssets(), bgAssets: HE.loadBgAssets(),
      shelf: HE.loadShelf(), sideStoryVault: HE.loadSideStoryVault(), currentChatData: isValidActiveChat() ? HE.getWorkingData() : null
    };
  };
  const buildChatPayload = () => ({ backupType: 'heart_echo_chat_v1', version: PLUGIN_VERSION, exportedAt: new Date().toLocaleString(), charName: S.remoteEditTarget ? S.remoteEditTarget.charName : (getCtx().name2 || '角色'), currentChatData: HE.getWorkingData() });
  const downloadJson = (obj, prefix) => {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${prefix}_${Date.now()}.json`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 300);
  };
  const applyImportedJson = rawStr => {
    let parsed = null; try { parsed = JSON.parse(String(rawStr || '').trim()); } catch (_) { HE.showToast('非合法 JSON', 'err'); return; }
    if (!parsed || typeof parsed !== 'object') return;
    const isFull = parsed.backupType === 'heart_echo_full_v1', isSSOnly = parsed.backupType === 'heart_echo_sidestories_v1';
    if (isSSOnly && Array.isArray(parsed.stories)) {
      const vaultCur = HE.loadSideStoryVault().slice(); const idSet = new Set(vaultCur.map(x => x.id)); let addCnt = 0;
      parsed.stories.forEach(it => { if (it && it.content && !idSet.has(it.id)) { idSet.add(it.id || ('imp_' + Date.now() + addCnt)); vaultCur.push(Object.assign({ id: 'imp_' + Date.now() + '_' + addCnt, ts: Date.now() }, it)); addCnt++; } });
      HE.saveSideStoryVault(vaultCur); HE.showToast(`已导入合并 ${addCnt} 篇特刊！`, 'ok'); return;
    }
    openConfirmDialog('恢复备份数据', isFull ? `检测到<b>全量整机备份</b>，将合并恢复书架、番外特刊、色卡、画库与设置。确定恢复吗？` : `确定导入单窗记忆到当前窗口吗？`, '确认恢复', async () => {
      if (isFull) {
        if (Array.isArray(parsed.customFonts)) { const curF = HE.loadImportedCustomFonts().slice(); const seen = new Set(curF.map(x => x.stack)); parsed.customFonts.forEach(f => { if (f?.stack && !seen.has(f.stack)) { seen.add(f.stack); curF.push(f); } }); HE.saveImportedCustomFonts(curF); }
        if (Array.isArray(parsed.customPalettes)) { const curP = HE.loadCustomPalettes().slice(); const ids = new Set(curP.map(x => x.id)); parsed.customPalettes.forEach(p => { if (p?.id && p?.paper && !ids.has(p.id)) curP.push(p); }); HE.saveCustomPalettes(curP); }
        if (Array.isArray(parsed.heroAssets)) { const curH = HE.loadHeroAssets().slice(); const ids = new Set(curH.map(x => x.id)); parsed.heroAssets.forEach(h => { if (h?.id && h?.dataUrl && !ids.has(h.id)) curH.push(h); }); HE.saveHeroAssets(curH); }
        if (Array.isArray(parsed.bgAssets)) { const curB = HE.loadBgAssets().slice(); const ids = new Set(curB.map(x => x.id)); parsed.bgAssets.forEach(b => { if (b?.id && b?.dataUrl && !ids.has(b.id)) curB.push(b); }); HE.saveBgAssets(curB); }
        if (parsed.globalSettings) {
          const keepKey = S.globalSettings.apiKey, keepPre = S.globalSettings.apiPresets;
          S.globalSettings = Object.assign(HE.createDefaultSettings(), parsed.globalSettings);
          if (!S.globalSettings.apiKey && keepKey) S.globalSettings.apiKey = keepKey;
          if ((!Array.isArray(S.globalSettings.apiPresets) || !S.globalSettings.apiPresets.some(p => p.apiKey)) && Array.isArray(keepPre) && keepPre.length) S.globalSettings.apiPresets = keepPre;
          lastFabHiddenState = null; HE.saveGlobalSettings(); HE.loadGlobalSettings(); applyThemeClass(); applyFabPosition(true);
        }
        if (parsed.shelf && typeof parsed.shelf === 'object') HE.saveShelfToStorage(Object.assign(HE.loadShelf(), parsed.shelf));
        if (Array.isArray(parsed.sideStoryVault)) { const vc = HE.loadSideStoryVault().slice(); const ids = new Set(vc.map(x => x.id)); parsed.sideStoryVault.forEach(it => { if (it?.content && !ids.has(it.id)) { ids.add(it.id); vc.push(it); } }); HE.saveSideStoryVault(vc); }
        if (parsed.currentChatData && isValidActiveChat()) { HE.pushHistorySnapshot(d, '导入前备份'); Object.assign(d, HE.normalizeDataShape(parsed.currentChatData, getCtx().name2 || '主控角色', getCtx().chatId)); await HE.saveWorkingData(); }
      } else {
        if (!isValidActiveChat() && !S.remoteEditTarget) return;
        HE.pushHistorySnapshot(d, '导入前备份'); Object.assign(d, HE.normalizeDataShape(parsed.currentChatData || parsed, parsed.charName || getCtx().name2 || '主控角色', getCtx().chatId)); await HE.saveWorkingData();
      }
      S.renderedTabsSet.clear(); renderPanelFromData(); HE.showToast('备份已成功恢复！', 'ok');
    });
  };
  openSubModal(`数据备份与迁移中心`, `<div class="he-card"><div class="he-card-head"><span>一、导出备份（含书架+特刊+色卡+双画库）</span></div><label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-bak-inc-key" /><span>包含 API 密钥（分享勿勾！）</span></label><div class="he-row"><button type="button" class="he-btn he-btn-primary" id="he-bak-dl-full">${ICONS.shelf} <span>导出全量备份</span></button><button type="button" class="he-btn" id="he-bak-dl-chat">${ICONS.book} <span>仅导出本窗记忆</span></button><button type="button" class="he-btn" id="he-bak-copy-full"><span>复制备份码</span></button></div></div><div class="he-card"><div class="he-card-head"><span>二、导入恢复</span></div><div class="he-row"><input type="file" id="he-bak-file" accept=".json,application/json" style="display:none !important;" /><button type="button" class="he-btn he-btn-primary" id="he-bak-pick-file">${ICONS.plus} <span>选择 .json 文件导入</span></button></div><details class="he-fold" style="margin-top:4px;"><summary>点此粘贴备份码文本恢复</summary><div class="he-fold-form"><textarea class="he-textarea" id="he-bak-paste-ta" style="min-height:80px; font-family:monospace; font-size:11.5px !important;"></textarea><div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn he-btn-primary" id="he-bak-paste-go"><span>解析恢复</span></button></div></div></details></div>`, false, body => {
    body.querySelector('#he-bak-dl-full')?.addEventListener('click', () => downloadJson(buildFullPayload(!!body.querySelector('#he-bak-inc-key')?.checked), '心语回响_全量备份'));
    body.querySelector('#he-bak-dl-chat')?.addEventListener('click', () => downloadJson(buildChatPayload(), '心语回响_单窗记忆'));
    body.querySelector('#he-bak-copy-full')?.addEventListener('click', async () => { if (await copyTextSafe(JSON.stringify(buildFullPayload(!!body.querySelector('#he-bak-inc-key')?.checked)))) HE.showToast('已复制备份码', 'ok'); });
    const fileInp = body.querySelector('#he-bak-file'); body.querySelector('#he-bak-pick-file')?.addEventListener('click', () => fileInp?.click());
    fileInp?.addEventListener('change', async e => { const f = Array.from(e.target.files || []).shift(); if (f) applyImportedJson(await f.text()); });
    body.querySelector('#he-bak-paste-go')?.addEventListener('click', () => { const txt = body.querySelector('#he-bak-paste-ta')?.value || ''; if (txt.trim()) applyImportedJson(txt); });
  });
}
// === [index.js 中篇到此完整结束！回复“继续”获取最后收官下篇] ===
  // === [index.js 下篇起点：紧接中篇末尾粘贴（主界面挂载、核心业务与启动闭合）] ===

function zoomBtnHtml(targetId, title) {
  return `<button type="button" class="he-zoom-icon-btn" data-act="zoom-field" data-target="${targetId}" data-title="${escapeHtml(title)}" title="放大编辑">${ICONS.max}</button>`;
}

function footerDivBtnHtml(actName, iconSvg, labelStr, isPrimary) {
  const inlineLock = 'display:inline-flex !important; align-items:center !important; justify-content:center !important; gap:5px !important; flex:0 0 auto !important; flex-shrink:0 !important; width:auto !important; min-width:max-content !important; max-width:none !important; height:30px !important; padding:0 11px !important; margin:0 !important; border-radius:6px !important; font-size:12px !important; line-height:1 !important; white-space:nowrap !important; cursor:pointer !important; user-select:none !important; -webkit-user-select:none !important; box-sizing:border-box !important; overflow:visible !important;';
  return `<div role="button" tabindex="0" class="he-fbtn ${isPrimary ? 'he-fbtn-pri' : ''}" data-act="${actName}" style="${inlineLock}">${iconSvg}<span style="white-space:nowrap !important; pointer-events:none !important;">${escapeHtml(labelStr)}</span></div>`;
}

function mountFabOnly() {
  HE.injectFailsafeCoreStyles();
  document.getElementById('he-fab-stop')?.remove();
  HE.ensureToastWrap();
  if (!document.getElementById('he-fab') && document.body) {
    const fabEl = document.createElement('div');
    fabEl.id = 'he-fab';
    fabEl.title = '心语回响';
    fabEl.innerHTML = `${ICONS.echo}<span id="he-fab-badge"></span>`;
    fabEl.setAttribute('style', 'position:fixed !important; top:42vh !important; right:14px !important; width:44px !important; height:44px !important; min-width:44px !important; min-height:44px !important; border-radius:50% !important; display:flex !important; visibility:visible !important; opacity:1 !important; overflow:visible !important; pointer-events:auto !important; align-items:center !important; justify-content:center !important; z-index:2000010 !important; background:#221c1c !important; color:#cfa39b !important; border:1.5px solid #cfa39b !important; box-shadow:0 4px 16px rgba(0,0,0,0.6) !important; cursor:pointer !important; touch-action:none !important;');
    document.body.appendChild(fabEl);
  }
  applyThemeClass();
  applyFabPosition(true);
}

function mountFullPanelDOM() {
  if (document.getElementById('he-root')) return;
  mountFabOnly();
  const root = document.createElement('div');
  root.id = 'he-root';
  const scopedSt = document.createElement('style');
  scopedSt.textContent = HE.CORE_FAILSAFE_CSS;

  root.innerHTML = `
    <div id="he-finish-alert"><div class="he-finish-box" id="he-finish-alert-body"></div></div>
    <div id="he-theater-viewer">
      <div class="he-theater-viewer-box">
        <div class="he-sub-header">
          <div class="he-sub-title" id="he-tv-title">番外特刊</div>
          <div class="he-row" style="flex:0 0 auto !important; flex-wrap:nowrap !important; gap:4px !important;">
            <button type="button" class="he-btn" id="he-tv-brush-btn" title="涂选文字单独改字体字号">${ICONS.edit} <span>混排</span></button>
            <button type="button" class="he-btn" id="he-tv-toggle-skin" title="展开装帧与色环">${ICONS.palette} <span>装帧</span></button>
            <button type="button" class="he-btn he-btn-primary" id="he-tv-save-img" title="秒出超清长图">${ICONS.image} <span>长图</span></button>
            <button type="button" class="he-btn" id="he-tv-save-html"><span>HTML</span></button>
            <button type="button" class="he-btn" id="he-tv-copy-txt"><span>复制</span></button>
            <button type="button" class="he-btn" id="he-tv-close">${ICONS.close}</button>
          </div>
        </div>
        <div id="he-tv-skin-drawer"></div>
        <div class="he-theater-viewer-body" id="he-tv-body"></div>
      </div>
    </div>
    <div id="he-backdrop">
      <div id="he-panel" role="dialog" aria-label="心语回响面板">
        <div class="he-header">
          <div class="he-header-top">
            <div class="he-title-wrap">
              ${ICONS.echo}
              <span style="border:0 !important; background:none !important; padding:0 !important;">心语回响 v${PLUGIN_VERSION}</span>
              <div class="he-badge" id="he-char-badge">未选聊天</div>
              <div class="he-badge" id="he-mounted-badge" style="color:var(--he-accent) !important;">全后台隐形喂AI</div>
            </div>
            <div class="he-win-btns">
              <div role="button" tabindex="0" class="he-fbtn" data-act="toggle-fullscreen" id="he-fs-btn" style="display:inline-flex !important; align-items:center !important; justify-content:center !important; width:30px !important; min-width:30px !important; height:30px !important; padding:0 !important; border-radius:6px !important; cursor:pointer !important;">${ICONS.max}</div>
              <div role="button" tabindex="0" class="he-fbtn" data-act="close-panel" style="display:inline-flex !important; align-items:center !important; justify-content:center !important; width:30px !important; min-width:30px !important; height:30px !important; padding:0 !important; border-radius:6px !important; cursor:pointer !important;">${ICONS.close}</div>
            </div>
          </div>
          <div class="he-header-bar" style="display:flex !important; flex-wrap:wrap !important; align-items:center !important; justify-content:space-between !important; gap:6px !important;">
            <div class="he-header-bar-group" style="display:flex !important; flex-wrap:wrap !important; align-items:center !important; gap:6px !important;">
              <div role="button" tabindex="0" class="he-fbtn" data-act="open-theme-picker" id="he-theme-btn" style="display:inline-flex !important; align-items:center !important; justify-content:center !important; gap:5px !important; flex:0 0 auto !important; width:auto !important; min-width:max-content !important; height:30px !important; padding:0 11px !important; border-radius:6px !important; font-size:12px !important; line-height:1 !important; white-space:nowrap !important; cursor:pointer !important;">${ICONS.palette}<span id="he-theme-btn-text">主题: 跟随酒馆</span></div>
              ${footerDivBtnHtml('open-shelf', ICONS.shelf, '角色书架', false)}
              ${footerDivBtnHtml('open-side-story', ICONS.drama, '✦番外与跨年馆', true)}
            </div>
            <div class="he-header-bar-group" style="display:flex !important; flex-wrap:wrap !important; align-items:center !important; gap:6px !important;">
              ${footerDivBtnHtml('open-history', ICONS.undo, '历史时光机', false)}
              ${footerDivBtnHtml('open-diag', ICONS.alert, '诊断记录', false)}
            </div>
          </div>
        </div>
        <div id="he-remote-banner"><span id="he-remote-banner-text">正在跨窗编辑书架存档</span><button type="button" class="he-btn he-btn-primary" data-act="exit-remote-edit"><span>退出跨窗编辑</span></button></div>
        <div class="he-tabs">
          <button type="button" class="he-tab" data-act="switch-tab" data-tab="mind">① 双生心智</button>
          <button type="button" class="he-tab" data-act="switch-tab" data-tab="secret">② 暗线与铁律</button>
          <button type="button" class="he-tab he-active" data-act="switch-tab" data-tab="acts">③ 分幕卷宗</button>
          <button type="button" class="he-tab" data-act="switch-tab" data-tab="snapshot">④ 切口与行囊</button>
          <button type="button" class="he-tab" data-act="switch-tab" data-tab="npcs">⑤ 总结与楼层</button>
          <button type="button" class="he-tab" data-act="switch-tab" data-tab="opening">${ICONS.feather} 开场白工坊</button>
          <button type="button" class="he-tab" data-act="switch-tab" data-tab="settings">设置与预设</button>
        </div>
        <div class="he-body" id="he-body">
          <div class="he-pane" data-pane="mind">
            <div class="he-subtabs" id="he-char-subtabs"></div>
            <div class="he-card">
              <div class="he-card-head">
                <div class="he-row"><span>角色名：</span><input class="he-input he-inline-inp" id="he-f-profName" style="width:130px !important;" /><label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-f-profPresent" /><span>当前在场</span></label></div>
                <div class="he-row"><button type="button" class="he-btn" data-act="toggle-prof-lock" id="he-lock-profBtn"></button><button type="button" class="he-btn he-btn-danger" data-act="delete-prof">${ICONS.trash}</button></div>
              </div>
              <div style="background:var(--he-input-bg); padding:7px 10px; border-radius:6px; border:1px solid var(--he-border);">
                <div class="he-row" style="justify-content:space-between;"><span class="he-label" style="margin:0;">${ICONS.echo} 状态栏好感防扣基准锁：</span><button type="button" class="he-btn" data-act="grab-latest-affection" style="height:24px !important; min-height:24px !important; padding:0 8px !important;">${ICONS.zap} <span>一键抓末楼数值</span></button></div>
                <div class="he-row" style="margin-top:5px; justify-content:space-between;"><input class="he-input" id="he-f-affectionNote" placeholder="例：好感度 69 / 100（严禁AI倒扣）" style="flex:1; min-width:170px !important;" /><label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-f-affectionBoost" /><span>专治新模型抠门压分</span></label></div>
              </div>
              <div><div class="he-label"><span>${ICONS.compass} 角色独立事业 / 个人主线动态</span>${zoomBtnHtml('he-f-careerLine', '角色独立事业与主线')}</div><textarea class="he-textarea" id="he-f-careerLine" style="min-height:54px;"></textarea></div>
              <div><div class="he-label"><span>此刻潜台词心声</span>${zoomBtnHtml('he-f-innerVoice', '潜台词心声')}</div><input class="he-input" id="he-f-innerVoice" /></div>
              <div class="he-grid-2">
                <div><div class="he-label"><span>当下最新心境与防线微变</span>${zoomBtnHtml('he-f-selfBase', '当下最新心境')}</div><textarea class="he-textarea" id="he-f-selfBase"></textarea></div>
                <div><div class="he-label"><span>对 User 表层认知</span>${zoomBtnHtml('he-f-surfaceView', '表层认知')}</div><textarea class="he-textarea" id="he-f-surfaceView"></textarea></div>
              </div>
              <div><div class="he-label"><span>潜意识态度与行为细节</span>${zoomBtnHtml('he-f-subconscious', '潜意识态度')}</div><textarea class="he-textarea" id="he-f-subconscious"></textarea></div>
              <div><div class="he-label"><span>常驻核心触动心理钢印（上限8条 · ★永久保留）</span>${zoomBtnHtml('he-f-anchors', '核心触动心理钢印')}</div><textarea class="he-textarea" id="he-f-anchors"></textarea></div>
              <details class="he-fold" id="he-flashback-fold">
                <summary><span>${ICONS.zap} 条件反射与旧日闪回库 <small id="he-fb-count-tip" style="color:var(--he-muted); font-weight:normal;"></small></span></summary>
                <div class="he-fold-form"><div class="he-row"><input class="he-input" id="he-fb-kw-inp" placeholder="触发词" style="flex:1; min-width:120px !important;" /><input class="he-input" id="he-fb-txt-inp" placeholder="下意识肌肉记忆或闪回反应..." style="flex:2; min-width:160px !important;" /><button type="button" class="he-btn he-btn-primary" data-act="add-flashback">${ICONS.plus} <span>钉入</span></button></div><div id="he-fb-list-wrap" class="he-todo-list"></div></div>
              </details>
            </div>
            <div class="he-card">
              <div class="he-card-head"><span>关系演绎分寸引擎（与好感数值脱钩 · 1~2档绝不压分）</span></div>
              <div class="he-gear-group" id="he-init-gear-group">
                <button type="button" class="he-gear-btn" data-act="set-init-gear" data-gear="1">① 自然流淌<small>细腻分寸/宽松涨分</small></button>
                <button type="button" class="he-gear-btn" data-act="set-init-gear" data-gear="2">② 蓄谋暗宠靠近<small>主动关怀/心动涨分</small></button>
                <button type="button" class="he-gear-btn" data-act="set-init-gear" data-gear="3">③ 单向焦灼吃味<small>患得患失/撬慢热心防</small></button>
                <button type="button" class="he-gear-btn" data-act="set-init-gear" data-gear="4">④ 主动破局锁死<small>保禁忌张力/破99封顶</small></button>
              </div>
            </div>
            <div class="he-card">
              <div class="he-card-head"><span>User 扮演立场备注与防口头复读机锁</span><button type="button" class="he-btn" data-act="toggle-lock" data-lock="userNote" id="he-lock-userNote"></button></div>
              <div class="he-grid-2">
                <div><div class="he-label"><span>User 对角色真实情感分寸</span>${zoomBtnHtml('he-f-userAttitude', 'User真实情感分寸')}</div><textarea class="he-textarea" id="he-f-userAttitude"></textarea></div>
                <div><div class="he-label"><span>User 人设底线与伪装备注</span>${zoomBtnHtml('he-f-userBottomLine', 'User人设底线')}</div><textarea class="he-textarea" id="he-f-userBottomLine"></textarea></div>
              </div>
              <div class="he-gear-group-2" id="he-action-lock-group">
                <button type="button" class="he-gear-btn" data-act="set-action-lock" data-val="normal">常规自然演进<small>按剧情自然反应</small></button>
                <button type="button" class="he-gear-btn" data-act="set-action-lock" data-val="substantive">强力破局：禁口头挡刀复读<small>强制实质行动，禁空喊口号</small></button>
              </div>
            </div>
          </div>
          <div class="he-pane" data-pane="secret">
            <div class="he-card">
              <div class="he-card-head"><span>通用伏笔 / 掉马 / 筹备事件四档推进器</span></div>
              <div class="he-gear-group" id="he-gear-group">
                <button type="button" class="he-gear-btn" data-act="set-gear" data-gear="1">① 埋种潜伏期<small>完全保密不提</small></button>
                <button type="button" class="he-gear-btn" data-act="set-gear" data-gear="2">② 重影/暗中铺垫<small>制造恍惚与氛围暗示</small></button>
                <button type="button" class="he-gear-btn" data-act="set-gear" data-gear="3">③ 违和/蓄势待发<small>察觉破绽频繁试探</small></button>
                <button type="button" class="he-gear-btn" data-act="set-gear" data-gear="4">④ 本回合立即引爆<small>彻底揭穿/正面爆发</small></button>
              </div>
              <div class="he-grid-2">
                <div><div class="he-label"><span>客观真相 / 马甲暗线</span>${zoomBtnHtml('he-f-truthAndMask', '客观真相与暗线')}</div><textarea class="he-textarea" id="he-f-truthAndMask"></textarea></div>
                <div><div class="he-label"><span>角色当前已掌握线索</span>${zoomBtnHtml('he-f-charClues', '已掌握线索')}</div><textarea class="he-textarea" id="he-f-charClues"></textarea></div>
              </div>
            </div>
            <div class="he-card"><div class="he-card-head"><span>不可逆物理 / 战力上限 / 已痊愈伤病黑名单</span><div class="he-row">${zoomBtnHtml('he-f-hardFacts', '防吃书黑名单')}<button type="button" class="he-btn" data-act="toggle-lock" data-lock="hardFacts" id="he-lock-hardFacts"></button></div></div><textarea class="he-textarea" id="he-f-hardFacts"></textarea></div>
          </div>
          <div class="he-pane he-active" data-pane="acts">
            <div class="he-card">
              <div class="he-card-head">
                <div class="he-row"><span>分幕故事与原话典藏库</span><span class="he-badge" id="he-acts-mount-tip" style="color:var(--he-accent) !important;">全后台隐形喂AI</span></div>
                <div class="he-row"><button type="button" class="he-btn" data-act="gen-missing-act-kws">${ICONS.zap} <span>补齐唤醒词</span></button><button type="button" class="he-btn" data-act="open-floor-mgr">${ICONS.send} <span>插楼</span></button><button type="button" class="he-btn" data-act="add-act">${ICONS.plus} <span>添一幕</span></button><button type="button" class="he-btn he-btn-primary" data-act="merge-selected-acts">${ICONS.spark} <span>合并勾选幕</span></button></div>
              </div>
              <div id="he-acts-list" style="display:flex; flex-direction:column; gap:8px;"></div>
            </div>
          </div>
          <div class="he-pane" data-pane="snapshot">
            <div class="he-card">
              <div class="he-card-head"><span>当时情况 · 切口现场与随身行囊</span></div>
              <div><div class="he-label"><span>切口场景、空气氛围与未说完的话头</span>${zoomBtnHtml('he-f-sceneBridge', '切口场景')}</div><textarea class="he-textarea" id="he-f-sceneBridge"></textarea></div>
              <div><div class="he-label"><span>当下衣着完好度与真实身体微状态</span>${zoomBtnHtml('he-f-attireAndBody', '衣着与身体微状态')}</div><textarea class="he-textarea" id="he-f-attireAndBody"></textarea></div>
              <div><div class="he-label"><span>随身关键道具、信物与重要物资状态</span>${zoomBtnHtml('he-f-itemsAndTodos', '随身道具与信物')}</div><textarea class="he-textarea" id="he-f-itemsAndTodos"></textarea></div>
            </div>
            <div class="he-card">
              <div class="he-card-head"><span>未完约定 & 长线 Flag「全自动追踪匣」</span></div>
              <details class="he-fold" id="he-todo-active-fold" open><summary><span id="he-todo-active-summary">待兑现约定 / 活跃 Flag (0)</span></summary><div class="he-fold-form"><div class="he-row"><input class="he-input" id="he-todo-inp" placeholder="随手补一条长线Flag..." style="flex:1;" /><button type="button" class="he-btn he-btn-primary" data-act="add-todo">${ICONS.plus} <span>补一条</span></button></div><div id="he-todo-active-list" class="he-todo-list"></div></div></details>
              <details class="he-fold" id="he-todo-done-fold"><summary><span id="he-todo-done-summary">已兑现 / 已归档约定夹 (0)</span></summary><div class="he-fold-form"><div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn he-btn-danger" data-act="clear-done-todos">${ICONS.trash} <span>清空已归档</span></button></div><div id="he-todo-done-list" class="he-todo-list"></div></div></details>
            </div>
          </div>
          <div class="he-pane" data-pane="npcs">
            <div class="he-card">
              <div class="he-card-head"><span>AI 提炼总结范围</span><div class="he-row"><button type="button" class="he-btn he-btn-primary" data-act="fill-new-floors"><span>填入上次后新增</span></button><button type="button" class="he-btn" data-act="fill-visible-floors"><span>填入当前未隐藏</span></button></div></div>
              <div class="he-hint" id="he-last-sum-hint">上次总结截止记录：暂无</div>
              <div class="he-grid-2">
                <div><div class="he-label"><span>起始楼层 ~ 结束楼层</span></div><div class="he-row"><input class="he-input" id="he-sum-start" placeholder="起始楼(0)" style="width:47% !important;" /><input class="he-input" id="he-sum-end" placeholder="结束楼(最新)" style="width:47% !important;" /></div></div>
                <div><div class="he-label"><span>额外跳过的废楼号</span></div><input class="he-input" id="he-sum-skip" placeholder="例: 15, 22-26" /></div>
              </div>
              <div><div class="he-label"><span>本次总结额外润色叮嘱</span></div><input class="he-input" id="he-sum-note" /></div>
              <div class="he-mod-checks">
                <label class="he-mod-chk-label"><input type="checkbox" id="he-sum-persona-bio" /> 带入原卡人设与面具</label>
                <button type="button" class="he-btn" data-act="pick-chat-wb-bio" id="he-sum-wb-bio-btn">${ICONS.book} <span>世界书补充 (0)</span></button>
                <label class="he-mod-chk-label"><input type="checkbox" id="he-sum-inc-old-acts" /> 带入既有旧分幕</label>
                <label class="he-mod-chk-label"><input type="checkbox" id="he-sum-mute-prev-acts" /> 旧幕自动转休眠</label>
                <label class="he-mod-chk-label"><input type="checkbox" id="he-auto-create-char" /> 自动建新角色子卡</label>
              </div>
              <details class="he-fold"><summary><span>${ICONS.shield} 状态栏净化与好感自动打捞器</span></summary><div class="he-fold-form"><label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-set-enableCleanTags" /><span>剥离以下标签排版（剥离前自动打捞最新好感度防丢）：</span></label><input class="he-input" id="he-set-cleanTags" /></div></details>
              <details class="he-fold"><summary><span>${ICONS.download} 旧档迁移：解析聊天内「历史总结楼」入库</span></summary><div class="he-fold-form"><div class="he-row"><span class="he-label">所在楼层号：</span><input class="he-input he-inline-inp" type="number" id="he-absorb-floor-idx" /><button type="button" class="he-btn he-btn-primary" data-act="run-absorb-floor">${ICONS.spark} <span>解析导入</span></button></div></div></details>
            </div>
            <div class="he-card">
              <div class="he-card-head"><span>按需勾选要发送/插入的记忆模块</span></div>
              <div class="he-mod-checks">
                <label class="he-mod-chk-label"><input type="checkbox" id="he-mod-acts" /> ① 分幕故事卷宗</label>
                <label class="he-mod-chk-label"><input type="checkbox" id="he-mod-mind" /> ② 角色心智与好感基准</label>
                <label class="he-mod-chk-label"><input type="checkbox" id="he-mod-userNote" /> ③ User立场备注</label>
                <label class="he-mod-chk-label"><input type="checkbox" id="he-mod-secret" /> ④ 暗线与防吃书铁律</label>
                <label class="he-mod-chk-label"><input type="checkbox" id="he-mod-snapshot" /> ⑤ 切口/道具/约定/NPC</label>
              </div>
            </div>
            <details class="he-fold"><summary><span>${ICONS.scalpel} 末楼「OOC 急诊手术刀」</span></summary><div class="he-fold-form"><textarea class="he-textarea" id="he-scalpel-note" style="min-height:62px;" placeholder="输入纠偏重写指令..."></textarea><div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn he-btn-primary" data-act="run-last-floor-scalpel">${ICONS.scalpel} <span>重写最新一楼（存为新滑动页）</span></button></div></div></details>
            <div class="he-card"><div class="he-card-head"><span>自由隐藏 / 恢复显示聊天楼层</span></div><div class="he-row"><span class="he-label">从第</span><input class="he-input he-inline-inp" id="he-hide-start" value="1" /><span class="he-label">楼 到 第</span><input class="he-input he-inline-inp" id="he-hide-end" /><span class="he-label">楼：</span><button type="button" class="he-btn he-btn-primary" data-act="hide-floors">${ICONS.eyeOff} <span>隐藏楼层</span></button><button type="button" class="he-btn" data-act="unhide-floors">${ICONS.eye} <span>恢复显示</span></button></div><div class="he-hint" id="he-floor-count-hint"></div></div>
            <div class="he-card"><div class="he-card-head"><span>重要配角与 NPC 名册</span>${zoomBtnHtml('he-f-npcs', '重要配角与NPC')}</div><textarea class="he-textarea" id="he-f-npcs"></textarea></div>
          </div>
          <div class="he-pane" data-pane="opening">
            <div class="he-card">
              <div class="he-card-head"><span>${ICONS.feather} 模块一：原生管线直入第 0 楼开场白生成</span></div>
              <div><div class="he-label"><span>开场白构想指导</span>${zoomBtnHtml('he-op-guidance', '开场白构想指导')}</div><textarea class="he-textarea" id="he-op-guidance" style="min-height:95px;"></textarea></div>
              <div class="he-gear-group" id="he-op-scale-group">
                <button type="button" class="he-gear-btn" data-act="set-op-scale" data-scale="1">① 纯角色视角<small>完全留白不写User</small></button>
                <button type="button" class="he-gear-btn" data-act="set-op-scale" data-scale="2">② 自然融入+留白<small>写处境状态，不替开口</small></button>
                <button type="button" class="he-gear-btn" data-act="set-op-scale" data-scale="3">③ 贴合性格微应<small>按人设微词或默然</small></button>
                <button type="button" class="he-gear-btn" data-act="set-op-scale" data-scale="4">④ 熟稔双人交锋<small>简短互动推至切口</small></button>
              </div>
              <div class="he-row" style="justify-content:space-between;"><label class="he-mod-chk-label"><input type="checkbox" id="he-op-keepStatus" /> 保留预设状态栏与小剧场</label><div class="he-row"><input class="he-input he-inline-inp" id="he-op-words" style="width:120px !important;" /><button type="button" class="he-btn he-btn-primary" data-act="run-opening">${ICONS.spark} <span>生成至第 0 楼</span></button></div></div>
            </div>
            <div class="he-card"><div class="he-card-head"><span>${ICONS.edit} 模块二：当前第 0 楼开场白「一键定向润色」</span></div><textarea class="he-textarea" id="he-op-polishNote" style="min-height:66px;"></textarea><div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn he-btn-primary" data-act="polish-floor-zero">${ICONS.spark} <span>定向润色当前第 0 楼</span></button></div></div>
          </div>
          <div class="he-pane" data-pane="shelf"><div class="he-card"><div class="he-card-head"><span id="he-shelf-breadcrumb">角色记忆书架</span><button type="button" class="he-btn" data-act="shelf-back" id="he-shelf-back-btn" style="display:none;">${ICONS.back} <span>返回角色列表</span></button></div><input class="he-input" id="he-shelf-search" placeholder="搜索角色名或分支关键词..." /><div id="he-shelf-list" style="display:flex; flex-direction:column; gap:8px; margin-top:4px;"></div></div></div>
          <div class="he-pane" data-pane="settings">
            <div class="he-card">
              <div class="he-card-head"><span>独立 API 配置预设（建议 Base URL 以 /v1 结尾）</span><div class="he-row"><select class="he-select he-inline-sel" id="he-api-preset-select" style="min-width:130px !important;"></select><button type="button" class="he-btn he-btn-primary" data-act="update-api-preset"><span>存预设</span></button><button type="button" class="he-btn" data-act="new-api-preset"><span>新建</span></button><button type="button" class="he-btn he-btn-danger" data-act="del-api-preset">${ICONS.trash}</button></div></div>
              <div class="he-grid-2"><div><div class="he-label"><span>API Base URL</span></div><input class="he-input" id="he-set-baseUrl" placeholder="https://api.example.com/v1" /></div><div><div class="he-label"><span>API Key</span></div><input class="he-input" type="password" id="he-set-apiKey" placeholder="sk-..." /></div></div>
              <div class="he-row"><input class="he-input" id="he-set-model" placeholder="模型名称（可手填）" style="flex:1;" /><button type="button" class="he-btn" data-act="fetch-models"><span>拉取模型</span></button></div>
              <div id="he-model-select-wrap" style="display:none;"><select class="he-select" id="he-model-select"></select></div>
              <div class="he-row" style="justify-content:space-between; margin-top:4px;"><label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-set-stream" /><span>流式保活</span></label><div class="he-row"><span class="he-label">推理：</span><select class="he-select he-inline-sel" id="he-set-effort"><option value="auto">自动(auto)</option><option value="">不传</option><option value="low">low</option><option value="medium">medium</option><option value="high">high</option></select></div><div class="he-row"><span class="he-label">超时(s)：</span><input class="he-input he-inline-inp" type="number" id="he-set-timeout" style="width:64px !important;" /><span class="he-label">最大Tok：</span><input class="he-input he-inline-inp" type="number" id="he-set-maxTokens" style="width:68px !important;" /></div></div>
            </div>
            <div class="he-card">
              <div class="he-card-head"><span>${ICONS.shield} 头尾双破限与防拒答护甲</span><button type="button" class="he-btn" data-act="reset-default-jb">${ICONS.undo} <span>恢复默认</span></button></div>
              <div class="he-label"><label class="he-row" style="cursor:pointer; color:var(--he-text); font-weight:600;"><input type="checkbox" id="he-set-enableJb" /><span>① 头部前置破限词</span></label><div class="he-row"><button type="button" class="he-btn he-btn-primary" data-act="import-st-jb" style="padding:2px 8px !important; min-height:24px !important;"><span>吸取头部</span></button>${zoomBtnHtml('he-set-jbPrompt', '头部前置破限词')}</div></div>
              <textarea class="he-textarea" id="he-set-jbPrompt" style="min-height:54px;"></textarea>
              <div class="he-label" style="margin-top:4px;"><label class="he-row" style="cursor:pointer; color:var(--he-text); font-weight:600;"><input type="checkbox" id="he-set-enablePostJb" /><span>② 尾部后置破限词</span></label><div class="he-row"><button type="button" class="he-btn he-btn-primary" data-act="import-st-postjb" style="padding:2px 8px !important; min-height:24px !important;"><span>吸取尾部</span></button>${zoomBtnHtml('he-set-postJbPrompt', '尾部后置破限词')}</div></div>
              <textarea class="he-textarea" id="he-set-postJbPrompt" style="min-height:52px;"></textarea>
              <div class="he-row" style="margin-top:4px;"><label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-set-enablePrefill" /><span>③ 启用 Assistant 开头预填充</span></label></div>
              <input class="he-input" id="he-set-prefillText" />
            </div>
            <div class="he-card"><div class="he-card-head"><label class="he-row" style="cursor:pointer;"><input type="checkbox" id="he-set-enableExtraRef" /><span>启用全局总结附加参考</span></label><div class="he-row"><button type="button" class="he-btn" data-act="import-st-ref"><span>选预设</span></button><button type="button" class="he-btn he-btn-primary" data-act="import-wb-ref">${ICONS.book} <span>选世界书</span></button></div></div><div id="he-extra-ref-wrap" style="display:none;"><div class="he-label"><span>附加参考内容</span>${zoomBtnHtml('he-set-extraRefPrompt', '附加参考提示词')}</div><textarea class="he-textarea" id="he-set-extraRefPrompt" style="min-height:68px;"></textarea></div></div>
            <div class="he-card"><div class="he-card-head"><span>定时自动总结触发设置</span></div><div class="he-row"><select class="he-select he-inline-sel" id="he-set-autoMode"><option value="off">纯手动（关闭定时）</option><option value="remind">每满 N 楼：胶囊提醒</option><option value="auto">每满 N 楼：后台自动提炼</option></select><span class="he-label">间隔 N：</span><input class="he-input he-inline-inp" type="number" id="he-set-autoInterval" /></div></div>
            <div class="he-card"><div class="he-card-head"><span>总结提示词预设库</span><div class="he-row"><select class="he-select he-inline-sel" id="he-prompt-preset-select" style="min-width:160px !important;"></select><button type="button" class="he-btn he-btn-primary" data-act="update-prompt-preset"><span>保存</span></button><button type="button" class="he-btn" data-act="copy-prompt-preset"><span>新建副本</span></button><button type="button" class="he-btn he-btn-danger" data-act="del-prompt-preset">${ICONS.trash}</button></div></div><div class="he-label"><span id="he-prompt-readonly-tip">系统总结提示词</span>${zoomBtnHtml('he-set-prompt', '系统总结提示词')}</div><textarea class="he-textarea" id="he-set-prompt" style="min-height:120px;"></textarea></div>
            <div class="he-card"><div class="he-card-head"><span>数据备份与迁移（含特刊总馆、色卡、双画库与字库）</span><button type="button" class="he-btn he-btn-primary" data-act="open-backup-mgr">${ICONS.shelf} <span>打开备份中心</span></button></div></div>
          </div>
        </div>
        <div class="he-footer">
          <div class="he-footer-left">
            <select class="he-select he-inline-sel" id="he-f-injectMode"><option value="silent">全后台隐形喂AI</option><option value="hybrid">故事插楼+状态后台喂</option><option value="floor">传统全插进楼层</option><option value="none">只存仓库不发给AI</option></select>
            <button type="button" class="he-tok-pill" data-act="open-payload-preview" id="he-tok-pill">${ICONS.eye} <span id="he-tok-pill-text">约 0 Tok · 预览</span></button>
            <button type="button" class="he-btn he-btn-danger" data-act="abort-task" id="he-footer-abort-btn" style="display:none; padding:3px 9px !important; min-height:26px !important;">${ICONS.stop} <span>停止生成</span></button>
            <span class="he-status-bar" id="he-status-text">就绪</span>
          </div>
          <div class="he-row" id="he-footer-preview-btns" style="display:none;"><button type="button" class="he-btn he-btn-primary" data-act="confirm-preview">${ICONS.check} <span>确认应用预览</span></button><button type="button" class="he-btn he-btn-danger" data-act="cancel-preview"><span>放弃预览</span></button></div>
          <div class="he-row" style="display:flex !important; flex-wrap:wrap !important; align-items:center !important; gap:6px !important;">
            ${footerDivBtnHtml('run-summary', ICONS.spark, '提炼总结', true)}
            ${footerDivBtnHtml('open-floor-mgr', ICONS.send, '楼层', false)}
            ${footerDivBtnHtml('open-lore-sync', ICONS.book, '世界书', false)}
            ${footerDivBtnHtml('save-all', ICONS.check, '保存改动', true)}
          </div>
        </div>
      </div>
    </div>
    <div id="he-submodal"><div class="he-submodal-box" id="he-submodal-box"><div class="he-sub-header"><div class="he-sub-title" id="he-submodal-title"></div><button type="button" class="he-btn" id="he-submodal-close">${ICONS.close}</button></div><div class="he-submodal-body" id="he-submodal-body"></div></div></div>`;

  root.prepend(scopedSt);
  (document.body || document.documentElement).appendChild(root);
  applyThemeClass();
}

function mountExtensionMenuEntries() {
  try {
    const extMenu = document.getElementById('extensionsMenu');
    if (extMenu && !document.getElementById('he-wand-item')) {
      const item = document.createElement('div');
      item.id = 'he-wand-item';
      item.className = 'list-group-item flex-container flexGap5 interactable';
      item.innerHTML = `${ICONS.echo} <span>心语回响</span>`;
      item.addEventListener('click', () => openPanel());
      extMenu.appendChild(item);
    }
    const extSettings = document.getElementById('extensions_settings');
    if (extSettings && !document.getElementById('he-ext-settings-drawer')) {
      const box = document.createElement('div');
      box.id = 'he-ext-settings-drawer';
      box.className = 'inline-drawer';
      box.innerHTML = `<div class="inline-drawer-toggle inline-drawer-header"><b>${PLUGIN_NAME} (HeartEcho v${PLUGIN_VERSION})</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div><div class="inline-drawer-content" style="padding:8px 0;"><div style="display:flex; gap:8px; flex-wrap:wrap;"><button type="button" class="menu_button" id="he-ext-open-btn">打开心语回响主面板</button><button type="button" class="menu_button" id="he-ext-reset-fab">重置悬浮球位置</button><button type="button" class="menu_button" id="he-ext-toggle-fab">显示/隐藏悬浮球</button></div></div>`;
      extSettings.appendChild(box);
      document.getElementById('he-ext-open-btn')?.addEventListener('click', () => openPanel());
      document.getElementById('he-ext-reset-fab')?.addEventListener('click', () => {
        S.globalSettings.fabPos = { side: 'right', right: 16, bottom: 210, docked: false };
        S.globalSettings.showFab = true; lastFabHiddenState = null;
        HE.saveGlobalSettings(); applyFabPosition(true); HE.showToast('悬浮球已重置回屏幕右侧', 'ok');
      });
      document.getElementById('he-ext-toggle-fab')?.addEventListener('click', () => {
        S.globalSettings.showFab = !S.globalSettings.showFab; lastFabHiddenState = null;
        HE.saveGlobalSettings(); applyFabPosition(true);
      });
    }
  } catch (_) {}
}

function applyThemeClass() {
  const root = document.getElementById('he-root'), fab = document.getElementById('he-fab'), toastWrap = document.getElementById('he-toast-wrap'), btnTxt = document.getElementById('he-theme-btn-text');
  const cur = S.globalSettings.theme || 'auto';
  [root, fab, toastWrap].forEach(el => {
    if (!el) return;
    THEME_LIST.forEach(t => { if (t.id !== 'auto') el.classList.remove('he-theme-' + t.id); });
    if (cur !== 'auto') el.classList.add('he-theme-' + cur);
  });
  if (fab) {
    const pal = FAB_THEME_PALETTE[cur];
    if (pal) { fab.style.setProperty('background', pal.bg, 'important'); fab.style.setProperty('color', pal.fg, 'important'); fab.style.setProperty('border-color', pal.fg, 'important'); }
    else { fab.style.setProperty('background', 'var(--SmartThemeChatTintColor, #221c1c)', 'important'); fab.style.setProperty('color', 'var(--SmartThemeQuoteColor, #cfa39b)', 'important'); fab.style.setProperty('border-color', 'var(--SmartThemeQuoteColor, #cfa39b)', 'important'); }
  }
  if (btnTxt) btnTxt.textContent = (THEME_LIST.find(t => t.id === cur) || THEME_LIST[0]).name;
}

function isAnyOverlayBlockingFab() {
  return !!(document.getElementById('he-backdrop')?.classList.contains('he-open') || document.getElementById('he-submodal')?.classList.contains('he-open') || document.getElementById('he-theater-viewer')?.classList.contains('he-open') || document.getElementById('he-finish-alert')?.classList.contains('he-open'));
}

function applyFabPosition(forceLayout) {
  const fab = document.getElementById('he-fab'); if (!fab) return;
  if (document.body && fab.parentNode !== document.body) document.body.appendChild(fab);
  if (S.globalSettings.showFab === false) { fab.classList.add('he-hidden'); fab.style.setProperty('display', 'none', 'important'); lastFabHiddenState = true; return; }
  if (isAnyOverlayBlockingFab()) {
    if (lastFabHiddenState !== 'modal') { lastFabHiddenState = 'modal'; fab.style.setProperty('opacity', '0', 'important'); fab.style.setProperty('pointer-events', 'none', 'important'); }
    return;
  }
  if (lastFabHiddenState === false && forceLayout === false) return;
  lastFabHiddenState = false;

  fab.classList.remove('he-hidden', 'he-dock-left', 'he-dock-right');
  fab.style.setProperty('display', 'flex', 'important'); fab.style.setProperty('visibility', 'visible', 'important');
  fab.style.setProperty('pointer-events', 'auto', 'important'); fab.style.setProperty('overflow', 'visible', 'important');
  fab.style.setProperty('position', 'fixed', 'important'); fab.style.setProperty('width', '44px', 'important');
  fab.style.setProperty('height', '44px', 'important'); fab.style.setProperty('z-index', '2000010', 'important');
  fab.style.removeProperty('transform');

  const pos = S.globalSettings.fabPos || { side: 'right', right: 16, bottom: 210, docked: false };
  const winW = window.innerWidth || 380, winH = window.innerHeight || 760;
  const safeTop = (typeof pos.top === 'number' && !isNaN(pos.top)) ? Math.max(8, Math.min(winH - 52, pos.top)) : Math.max(8, Math.min(winH - 52, winH - (isNaN(Number(pos.bottom)) ? 210 : Number(pos.bottom)) - 44));
  fab.style.setProperty('bottom', 'auto', 'important'); fab.style.setProperty('top', Math.round(safeTop) + 'px', 'important');

  if (pos.docked) {
    fab.style.setProperty('opacity', '0.78', 'important');
    if (pos.side === 'left') { fab.classList.add('he-dock-left'); fab.style.setProperty('border-radius', '8px 50% 50% 8px', 'important'); fab.style.setProperty('left', '-20px', 'important'); fab.style.setProperty('right', 'auto', 'important'); }
    else { fab.classList.add('he-dock-right'); fab.style.setProperty('border-radius', '50% 8px 8px 50%', 'important'); fab.style.setProperty('right', '-20px', 'important'); fab.style.setProperty('left', 'auto', 'important'); }
  } else {
    fab.style.setProperty('opacity', '1', 'important'); fab.style.setProperty('border-radius', '50%', 'important');
    if (pos.side === 'left') { const rawL = pos.left !== undefined ? Number(pos.left) : 14; fab.style.setProperty('left', Math.round(Math.max(0, Math.min(winW - 44, isNaN(rawL) ? 14 : rawL))) + 'px', 'important'); fab.style.setProperty('right', 'auto', 'important'); }
    else { const rawR = pos.right !== undefined ? Number(pos.right) : 14; fab.style.setProperty('right', Math.round(Math.max(0, Math.min(winW - 44, isNaN(rawR) ? 14 : rawR))) + 'px', 'important'); fab.style.setProperty('left', 'auto', 'important'); }
  }
}

function scheduleTokenPillRefresh() {
  if (S.tokenDebounceTimer) clearTimeout(S.tokenDebounceTimer);
  S.tokenDebounceTimer = setTimeout(() => {
    S.tokenDebounceTimer = null;
    if (!document.getElementById('he-backdrop')?.classList.contains('he-open')) return;
    const tokPill = document.getElementById('he-tok-pill'), tokText = document.getElementById('he-tok-pill-text');
    if (tokPill && tokText) {
      const info = HE.computeEffectivePayloadPreview(HE.getWorkingData());
      tokText.textContent = `约 ${info.totalTokens} Tok · 预览`;
      tokPill.classList.toggle('he-tok-warn', info.totalTokens > 1500);
    }
  }, 220);
}

function refreshHeaderBadgesOnly() {
  if (!document.getElementById('he-root')) return;
  const ctx = getCtx(), validChat = isValidActiveChat(), d = HE.getWorkingData();
  const totalFloors = validChat ? (ctx.chat || []).length : 0;
  const visibleFloors = HE.findMountedSummaryFloors().filter(idx => ctx.chat?.[idx] && !ctx.chat[idx].is_system);
  const flLabel = !visibleFloors.length ? '' : (visibleFloors.length <= 2 ? `第${visibleFloors.join(',')}楼` : `共${visibleFloors.length}处`);

  let mountStr = '未进入聊天';
  if (S.remoteEditTarget) mountStr = '书架跨窗编辑中';
  else if (validChat) {
    if (d.injectMode === 'none') mountStr = '只存仓库·未发给AI';
    else if (d.injectMode === 'hybrid') mountStr = visibleFloors.length ? `${flLabel}存幕+状态后台喂` : '状态与分幕后台喂AI';
    else if (d.injectMode === 'floor') mountStr = visibleFloors.length ? `传统${flLabel}生效中` : '旧楼已藏·后台自动接管';
    else mountStr = '全后台隐形喂AI中';
  }

  const charBadge = document.getElementById('he-char-badge');
  if (charBadge) charBadge.textContent = S.remoteEditTarget ? `跨窗: ${S.remoteEditTarget.charName}` : (validChat ? `${ctx.name2 || '当前角色'} (${totalFloors}楼)` : '欢迎页');
  const mountedBadge = document.getElementById('he-mounted-badge'); if (mountedBadge) mountedBadge.textContent = mountStr;
  const actsMountTip = document.getElementById('he-acts-mount-tip'); if (actsMountTip) actsMountTip.textContent = mountStr;

  const remoteBanner = document.getElementById('he-remote-banner'), remoteText = document.getElementById('he-remote-banner-text');
  if (remoteBanner && remoteText) {
    remoteBanner.style.display = S.remoteEditTarget ? 'flex' : 'none';
    if (S.remoteEditTarget) remoteText.textContent = `正在跨窗编辑书架存档：【${S.remoteEditTarget.charName} · ${S.remoteEditTarget.chatId}】`;
  }
  const footerPrevBtns = document.getElementById('he-footer-preview-btns');
  if (footerPrevBtns) footerPrevBtns.style.display = S.isInPreviewState ? 'inline-flex' : 'none';
  HE.syncAbortButtonsVisibility();
  scheduleTokenPillRefresh();
}

function renderSingleTabLazy(tabName, forceRefresh) {
  if (!document.getElementById('he-root')) return;
  if (!forceRefresh && S.renderedTabsSet.has(tabName) && tabName !== 'shelf') { refreshHeaderBadgesOnly(); return; }
  const ctx = getCtx(), validChat = isValidActiveChat(), d = HE.getWorkingData(), prof = HE.getCurrentProfile(d), gs = S.globalSettings;
  const totalFloors = validChat ? (ctx.chat || []).length : 0;
  const setVal = (id, val) => { const el = document.getElementById(id); if (el && el.value !== String(val ?? '')) el.value = val ?? ''; };
  const setChk = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };

  setVal('he-f-injectMode', d.injectMode || 'silent');
  applyThemeClass(); refreshHeaderBadgesOnly();

  if (tabName === 'mind') {
    renderCharSubtabs(d);
    setVal('he-f-profName', prof.name); setChk('he-f-profPresent', prof.present !== false);
    setVal('he-f-affectionNote', prof.affectionNote || ''); setChk('he-f-affectionBoost', d.affectionBoost !== false);
    const profLockBtn = document.getElementById('he-lock-profBtn');
    if (profLockBtn) { profLockBtn.innerHTML = prof.locked ? `${ICONS.lock} <span>已锁死防改</span>` : `${ICONS.unlock} <span>随总结更新</span>`; profLockBtn.classList.toggle('he-btn-primary', !!prof.locked); }
    setVal('he-f-careerLine', prof.careerLine || ''); setVal('he-f-innerVoice', prof.innerVoice);
    setVal('he-f-selfBase', prof.selfBase); setVal('he-f-surfaceView', prof.surfaceView);
    setVal('he-f-subconscious', prof.subconscious); setVal('he-f-anchors', prof.anchors);
    setVal('he-f-userAttitude', d.userNote.attitude); setVal('he-f-userBottomLine', d.userNote.bottomLine);
    renderFlashbacksList(d);
    const uBtn = document.getElementById('he-lock-userNote');
    if (uBtn) { uBtn.innerHTML = d.locks.userNote ? `${ICONS.lock} <span>已锁定防改</span>` : `${ICONS.unlock} <span>随总结微调</span>`; uBtn.classList.toggle('he-btn-primary', !!d.locks.userNote); }
    document.querySelectorAll('#he-init-gear-group .he-gear-btn').forEach(btn => btn.classList.toggle('he-active', parseInt(btn.getAttribute('data-gear'), 10) === (d.initiativeGear || 1)));
    document.querySelectorAll('#he-action-lock-group .he-gear-btn').forEach(btn => btn.classList.toggle('he-active', btn.getAttribute('data-val') === (d.actionLock || 'normal')));
  } else if (tabName === 'secret') {
    setVal('he-f-truthAndMask', d.secretLedger.truthAndMask); setVal('he-f-charClues', d.secretLedger.charClues); setVal('he-f-hardFacts', d.secretLedger.hardFacts);
    const hBtn = document.getElementById('he-lock-hardFacts');
    if (hBtn) { hBtn.innerHTML = d.locks.hardFacts ? `${ICONS.lock} <span>已锁定防改</span>` : `${ICONS.unlock} <span>随总结微调</span>`; hBtn.classList.toggle('he-btn-primary', !!d.locks.hardFacts); }
    document.querySelectorAll('#he-gear-group .he-gear-btn').forEach(btn => btn.classList.toggle('he-active', parseInt(btn.getAttribute('data-gear'), 10) === (d.secretGear || 2)));
  } else if (tabName === 'acts') {
    renderActsList(d);
  } else if (tabName === 'snapshot') {
    setVal('he-f-sceneBridge', d.snapshot.sceneBridge); setVal('he-f-attireAndBody', d.snapshot.attireAndBody); setVal('he-f-itemsAndTodos', d.snapshot.itemsAndTodos);
    renderTodoLists(d);
  } else if (tabName === 'npcs') {
    const lastHint = document.getElementById('he-last-sum-hint');
    if (lastHint) {
      if (!validChat) lastHint.textContent = '提示：请先进入角色聊天窗口后再提炼总结。';
      else {
        const cleanNext = HE.computeCleanNextStartFloor(d);
        const statusTxt = d.lastSummarizedFloor >= 0 ? `上次截止：第 ${d.lastSummarizedFloor} 楼 · 新增建议从第 ${Math.min(cleanNext, Math.max(0, totalFloors - 1))} 楼起` : `当前尚未记录截止楼层（共 ${totalFloors} 楼）`;
        lastHint.innerHTML = `<span>${escapeHtml(statusTxt)}</span> <button type="button" class="he-btn" data-act="reset-last-floor" style="padding:1px 7px !important; min-height:22px !important; font-size:11px !important; margin-left:6px !important;"><span>改截止楼</span></button>`;
      }
    }
    setChk('he-sum-persona-bio', d.sumAttachPersonaBio !== false); setChk('he-sum-inc-old-acts', d.sumIncludeOldActs !== false);
    setChk('he-sum-mute-prev-acts', !!d.sumMutePrevActs); setChk('he-auto-create-char', !!d.autoCreateCharCards);
    setChk('he-set-enableCleanTags', gs.enableCleanTags !== false); setVal('he-set-cleanTags', gs.cleanTags ?? DEFAULT_CLEAN_TAGS);
    const wbBioBtn = document.getElementById('he-sum-wb-bio-btn');
    if (wbBioBtn) { const wbCnt = Array.isArray(d.ssPickedWbEntries) ? d.ssPickedWbEntries.length : 0; wbBioBtn.classList.toggle('he-btn-primary', wbCnt > 0); wbBioBtn.innerHTML = `${ICONS.book} <span>世界书补充 (${wbCnt})</span>`; }
    const absorbInp = document.getElementById('he-absorb-floor-idx');
    if (validChat && absorbInp && !absorbInp.value) { const chatArr = ctx.chat || []; for (let k = chatArr.length - 1; k >= 0; k--) { if (HE.isSummaryFloorMessage(chatArr[k])) { absorbInp.value = String(k); break; } } }
    const floorHint = document.getElementById('he-floor-count-hint');
    if (floorHint) {
      floorHint.textContent = validChat ? `当前共 ${totalFloors} 楼。建议保留最后 6~8 楼可见防状态栏断链。` : `未进入聊天窗口。`;
      const hideEndEl = document.getElementById('he-hide-end');
      if (validChat && hideEndEl && !hideEndEl.value && totalFloors > 10) hideEndEl.value = String(Math.max(1, totalFloors - 8));
    }
    const mods = d.sendModules || {};
    setChk('he-mod-acts', mods.acts !== false); setChk('he-mod-mind', mods.mind !== false); setChk('he-mod-userNote', mods.userNote !== false); setChk('he-mod-secret', mods.secret !== false); setChk('he-mod-snapshot', mods.snapshot !== false);
    setVal('he-f-npcs', d.npcs);
  } else if (tabName === 'opening') {
    const op = d.openingDraft || {};
    setVal('he-op-guidance', op.guidance || ''); setVal('he-op-words', op.wordTarget ?? '800-1500字');
    setVal('he-op-polishNote', op.polishNote || ''); setChk('he-op-keepStatus', !!op.keepStatusTheater);
    document.querySelectorAll('#he-op-scale-group .he-gear-btn').forEach(btn => btn.classList.toggle('he-active', parseInt(btn.getAttribute('data-scale'), 10) === (op.userScale || 2)));
  } else if (tabName === 'settings') {
    setVal('he-set-baseUrl', gs.baseUrl); setVal('he-set-apiKey', gs.apiKey); setVal('he-set-model', gs.model);
    setChk('he-set-stream', gs.streamMode !== false); setVal('he-set-effort', gs.reasoningEffort ?? 'auto');
    setVal('he-set-timeout', gs.timeoutSec || 600); setVal('he-set-maxTokens', gs.maxTokens ?? 0);
    setChk('he-set-enableJb', gs.enableJailbreak !== false); setVal('he-set-jbPrompt', gs.jailbreakPrompt);
    setChk('he-set-enablePostJb', !!gs.enablePostJailbreak); setVal('he-set-postJbPrompt', gs.postJailbreakPrompt || '');
    setChk('he-set-enablePrefill', !!gs.enablePrefill); setVal('he-set-prefillText', gs.prefillText);
    setChk('he-set-enableExtraRef', !!gs.enableExtraRef); setVal('he-set-extraRefPrompt', gs.extraRefPrompt || '');
    const refWrap = document.getElementById('he-extra-ref-wrap'); if (refWrap) refWrap.style.display = gs.enableExtraRef ? 'block' : 'none';
    setVal('he-set-autoMode', gs.autoMode || 'off'); setVal('he-set-autoInterval', gs.autoInterval || 50);
    const apiSel = document.getElementById('he-api-preset-select');
    if (apiSel) apiSel.innerHTML = `<option value="">-- 选择预设 --</option>` + gs.apiPresets.map(p => `<option value="${escapeHtml(p.id)}" ${p.id === gs.activeApiPresetId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('');
    const allPrompts = HE.getAllPromptPresets(), curPrm = allPrompts.find(p => p.id === gs.activePromptId) || BUILTIN_PROMPTS[0];
    const prmSel = document.getElementById('he-prompt-preset-select');
    if (prmSel) prmSel.innerHTML = allPrompts.map(p => `<option value="${escapeHtml(p.id)}" ${p.id === curPrm.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('');
    const prmTextarea = document.getElementById('he-set-prompt'), prmTip = document.getElementById('he-prompt-readonly-tip');
    if (prmTextarea) { prmTextarea.value = curPrm.builtin ? curPrm.content : (gs.customPrompt || curPrm.content); prmTextarea.readOnly = !!curPrm.builtin; }
    if (prmTip) prmTip.textContent = curPrm.builtin ? '内置默认提示词（只读，点「新建副本」可自由修改）' : `正在编辑：${curPrm.name}`;
  } else if (tabName === 'shelf') {
    renderShelfView();
  }
  S.renderedTabsSet.add(tabName);
}

function renderPanelFromData() { S.renderedTabsSet.clear(); renderSingleTabLazy(S.currentTab, true); }

function fastSwitchTab(tabName) {
  ensureMainPanelMounted();
  const root = document.getElementById('he-root'); if (!root) return;
  S.currentTab = tabName || 'acts';
  root.querySelectorAll('.he-tab').forEach(t => t.classList.toggle('he-active', t.getAttribute('data-tab') === S.currentTab));
  root.querySelectorAll('.he-pane').forEach(p => p.classList.toggle('he-active', p.getAttribute('data-pane') === S.currentTab));
  renderSingleTabLazy(S.currentTab, false);
}

function openPanel() {
  ensureMainPanelMounted();
  document.getElementById('he-backdrop')?.classList.add('he-open');
  applyFabPosition(false);
  requestAnimationFrame(() => { renderSingleTabLazy(S.currentTab, true); HE.checkAndApplyPendingShelfSync(); });
}
HE.openPanel = openPanel;

function closePanel() {
  if (!document.getElementById('he-root')) return;
  try { document.activeElement?.blur?.(); } catch (_) {}
  collectFormToData();
  document.getElementById('he-backdrop')?.classList.remove('he-open');
  applyFabPosition(false);
}

function toggleFullscreen() {
  S.isFullscreen = !S.isFullscreen;
  document.getElementById('he-backdrop')?.classList.toggle('he-fullscreen', S.isFullscreen);
  document.getElementById('he-panel')?.classList.toggle('he-fullscreen', S.isFullscreen);
  const btn = document.getElementById('he-fs-btn'); if (btn) btn.innerHTML = S.isFullscreen ? ICONS.min : ICONS.max;
}

function renderCharSubtabs(d) {
  const bar = document.getElementById('he-char-subtabs'); if (!bar) return;
  const pills = d.profiles.map((p, idx) => `<button type="button" class="he-char-pill ${idx === d.activeCharIdx ? 'he-active' : ''}" data-act="select-prof" data-idx="${idx}"><span class="he-dot ${p.present !== false ? 'on' : 'off'}"></span><span>${escapeHtml(p.name || ('角色' + (idx + 1)))}</span></button>`).join('');
  bar.innerHTML = `<div class="he-subtabs-left"><span class="he-label" style="margin:0;">角色卡：</span>${pills}<button type="button" class="he-btn" data-act="add-prof">${ICONS.plus} <span>添加角色</span></button></div><button type="button" class="he-btn he-btn-primary" data-act="open-mind-timeline">${ICONS.timeline} <span>演进轴 (${(d.mindTimeline || []).length})</span></button>`;
}

function renderFlashbacksList(d) {
  const wrap = document.getElementById('he-fb-list-wrap'), tip = document.getElementById('he-fb-count-tip');
  const list = Array.isArray(d.flashbacks) ? d.flashbacks : [], hits = HE.getTriggeredFlashbacks(d);
  if (tip) tip.textContent = list.length ? `(已收 ${list.length} 条 · 当轮唤醒 ${hits.length} 条)` : `(总结自动捕捉)`;
  if (!wrap) return;
  if (!list.length) { wrap.innerHTML = `<div class="he-hint">暂无条件反射闪回，提炼总结时会自动捕捉存入此处。</div>`; return; }
  const hitIds = new Set(hits.map(h => h.id));
  wrap.innerHTML = list.map((fb, idx) => `<div class="he-todo-row ${fb.enabled === false ? 'is-done' : ''}"><input type="checkbox" data-act="toggle-fb" data-idx="${idx}" ${fb.enabled !== false ? 'checked' : ''} /><div class="he-todo-txt" data-act="toggle-fb" data-idx="${idx}">${fb.auto && !fb.pinned ? `<span class="he-badge">AI捕捉</span> ` : ''}<b style="color:var(--he-accent);">[${escapeHtml(fb.keywords)}]</b> ${escapeHtml(fb.content)} ${hitIds.has(fb.id) ? `<span class="he-badge" style="color:var(--he-accent) !important;">已唤醒</span>` : ''}</div><div class="he-row" style="flex-wrap:nowrap !important;"><button type="button" class="he-btn ${fb.pinned ? 'he-btn-primary' : ''}" data-act="pin-fb" data-idx="${idx}" style="padding:2px 7px !important; min-height:24px !important;">${ICONS.pin} <span>${fb.pinned ? '已钉' : '钉住'}</span></button><button type="button" class="he-btn he-btn-danger" data-act="del-fb" data-idx="${idx}" style="padding:2px 6px !important; min-height:24px !important;">${ICONS.trash}</button></div></div>`).join('');
}

function renderTodoLists(d) {
  const activeWrap = document.getElementById('he-todo-active-list'), activeSum = document.getElementById('he-todo-active-summary');
  const doneWrap = document.getElementById('he-todo-done-list'), doneSum = document.getElementById('he-todo-done-summary');
  const activeItems = [], doneItems = [];
  (Array.isArray(d.todoList) ? d.todoList : []).forEach((item, idx) => { if (item && item.done) doneItems.push({ item, idx }); else if (item) activeItems.push({ item, idx }); });
  if (activeSum) activeSum.textContent = `待兑现约定 / 活跃 Flag (${activeItems.length})`;
  if (doneSum) doneSum.textContent = `已兑现 / 已归档约定夹 (${doneItems.length})`;
  if (activeWrap) activeWrap.innerHTML = !activeItems.length ? `<div class="he-hint">暂无未兑现的长线约定。</div>` : activeItems.map(({ item, idx }) => `<div class="he-todo-row"><input type="checkbox" data-act="toggle-todo" data-idx="${idx}" /><div class="he-todo-txt" data-act="toggle-todo" data-idx="${idx}">${escapeHtml(item.text)}</div><button type="button" class="he-btn he-btn-danger" data-act="del-todo" data-idx="${idx}" style="padding:2px 6px !important; min-height:24px !important;">${ICONS.trash}</button></div>`).join('');
  if (doneWrap) doneWrap.innerHTML = !doneItems.length ? `<div class="he-hint">尚无已归档约定。</div>` : doneItems.map(({ item, idx }) => `<div class="he-todo-row is-done"><input type="checkbox" data-act="toggle-todo" data-idx="${idx}" checked /><div class="he-todo-txt" data-act="toggle-todo" data-idx="${idx}">${escapeHtml(item.text)}</div><button type="button" class="he-btn he-btn-danger" data-act="del-todo" data-idx="${idx}" style="padding:2px 6px !important; min-height:24px !important;">${ICONS.trash}</button></div>`).join('');
}

function renderActsList(d) {
  const wrap = document.getElementById('he-acts-list'); if (!wrap) return;
  if (!d.acts.length) { wrap.innerHTML = `<div class="he-hint">暂无分幕故事卷宗。点击底栏「提炼总结」将自动生成本阶段故事脉络、高光原话与专属唤醒词！</div>`; return; }
  const wokeSet = new Set(HE.getEffectiveActsForPrompt(d, true).filter(x => x.woke).map(x => x.idx));
  wrap.innerHTML = d.acts.map((act, idx) => {
    const mode = act.sendMode || (act.includeInSend === false ? 'off' : 'always');
    const fallbackKws = !act.keywords ? HE.deriveFallbackActKeywords(act) : [];
    const modeLabel = mode === 'always' ? '常驻投喂' : (mode === 'keyword' ? '休眠词唤醒' : '仅封存不发');
    const modeIcon = mode === 'always' ? ICONS.eye : (mode === 'keyword' ? ICONS.zap : ICONS.eyeOff);
    const kwPlaceholder = fallbackKws.length ? `唤醒词（自动兜底：${fallbackKws.join(', ')}）` : '休眠唤醒触发词（逗号分隔）';
    return `<div class="he-card ${mode === 'off' ? 'he-act-muted' : ''}" data-act-index="${idx}"><div class="he-row" style="justify-content:space-between; width:100%;"><label class="he-row" style="cursor:pointer; font-size:13px; font-weight:600; color:var(--he-accent);"><input type="checkbox" class="he-act-check" data-idx="${idx}" ${act.checked ? 'checked' : ''} /><span>第 ${idx + 1} 幕 ${act.isPreview ? '[待确认]' : ''}</span>${mode === 'keyword' ? `<span class="he-badge">${wokeSet.has(idx) ? '★当轮已唤醒' : '休眠0消耗'}</span>` : ''}</label><div class="he-row"><button type="button" class="he-btn ${mode === 'always' ? 'he-btn-primary' : ''}" data-act="cycle-act-mode" data-idx="${idx}">${modeIcon} <span>${modeLabel}</span></button><button type="button" class="he-zoom-icon-btn" data-act="zoom-act" data-idx="${idx}">${ICONS.max}</button><button type="button" class="he-btn he-btn-danger" data-act="delete-act" data-idx="${idx}">${ICONS.trash}</button></div></div><input class="he-input he-act-title" data-idx="${idx}" value="${escapeHtml(act.title || '')}" placeholder="本幕章节标题 / 时间地点" /><input class="he-input he-act-keywords" data-idx="${idx}" value="${escapeHtml(act.keywords || '')}" placeholder="${escapeHtml(kwPlaceholder)}" style="font-size:12px !important;" /><textarea class="he-textarea he-act-summary" id="he-act-ta-${idx}" data-idx="${idx}" style="min-height:95px;">${escapeHtml(act.summary || '')}</textarea></div>`;
  }).join('');
}

function renderShelfView() {
  const wrap = document.getElementById('he-shelf-list'), crumb = document.getElementById('he-shelf-breadcrumb'), backBtn = document.getElementById('he-shelf-back-btn');
  if (!wrap) return;
  const query = (document.getElementById('he-shelf-search')?.value || '').trim().toLowerCase(), shelf = HE.loadShelf();
  if (S.shelfNav.level === 1) {
    if (crumb) crumb.textContent = '角色记忆书架 · 最新修改置顶';
    if (backBtn) backBtn.style.display = 'none';
    const charEntries = Object.keys(shelf).map(cName => {
      const branchList = Object.values(shelf[cName] || {}).sort((a, b) => (b.updatedTs || 0) - (a.updatedTs || 0));
      return { cName, branchList, latest: branchList[0] || {}, maxTs: branchList[0]?.updatedTs || 0 };
    }).filter(e => !query || e.cName.toLowerCase().includes(query) || e.branchList.some(c => `${c.chatId} ${c.innerVoice} ${c.sceneBridge}`.toLowerCase().includes(query))).sort((a, b) => b.maxTs - a.maxTs);
    wrap.innerHTML = !charEntries.length ? `<div class="he-hint">暂无角色存档。在聊天窗保存一次即自动收录。</div>` : charEntries.map(e => `<div class="he-card he-shelf-card-click" data-act="shelf-open-char" data-char="${escapeHtml(e.cName)}"><div class="he-card-head"><span>${escapeHtml(e.cName)}</span><span class="he-badge">共 ${e.branchList.length} 个分支 →</span></div><div class="he-hint">最新保存：${escapeHtml(e.latest.updatedAt || '刚刚')} | 共 ${e.latest.actsCount || 0} 幕</div></div>`).join('');
  } else {
    const cName = S.shelfNav.charName;
    if (crumb) crumb.textContent = `角色书架 · ${cName}`;
    if (backBtn) backBtn.style.display = 'inline-flex';
    const branches = Object.values(shelf[cName] || {}).filter(b => !query || `${b.chatId} ${b.innerVoice} ${b.sceneBridge}`.toLowerCase().includes(query)).sort((a, b) => (b.updatedTs || 0) - (a.updatedTs || 0));
    wrap.innerHTML = !branches.length ? `<div class="he-hint">暂无匹配分支。</div>` : branches.map(item => `<div class="he-card"><div class="he-card-head"><span>分支：${escapeHtml(item.chatId)}</span><span class="he-badge">共 ${item.actsCount || 0} 幕</span></div><div class="he-hint">${escapeHtml((item.sceneBridge || item.innerVoice || '暂无').slice(0, 68))}</div><div class="he-row" style="justify-content:space-between; margin-top:4px;"><div class="he-row"><button type="button" class="he-btn he-btn-primary" data-act="shelf-edit-branch" data-char="${escapeHtml(cName)}" data-chat="${escapeHtml(item.chatId)}">${ICONS.edit} <span>跨窗编辑</span></button><button type="button" class="he-btn" data-act="shelf-to-wb" data-char="${escapeHtml(cName)}" data-chat="${escapeHtml(item.chatId)}">${ICONS.book} <span>世界书</span></button></div><button type="button" class="he-btn he-btn-danger" data-act="shelf-del-branch" data-char="${escapeHtml(cName)}" data-chat="${escapeHtml(item.chatId)}">${ICONS.trash}</button></div></div>`).join('');
  }
}

function collectFormToData() {
  if (!document.getElementById('he-root')) return;
  const d = HE.getWorkingData(), prof = HE.getCurrentProfile(d), gs = S.globalSettings;
  const val = id => document.getElementById(id)?.value ?? '';
  const chk = id => !!document.getElementById(id)?.checked;

  const injEl = document.getElementById('he-f-injectMode'); if (injEl) d.injectMode = injEl.value || 'silent';
  if (S.renderedTabsSet.has('mind') && prof) {
    prof.name = val('he-f-profName').trim() || '主控角色'; prof.present = chk('he-f-profPresent');
    prof.affectionNote = val('he-f-affectionNote').trim(); d.affectionBoost = chk('he-f-affectionBoost');
    prof.careerLine = val('he-f-careerLine'); prof.innerVoice = val('he-f-innerVoice');
    prof.selfBase = val('he-f-selfBase'); prof.surfaceView = val('he-f-surfaceView');
    prof.subconscious = val('he-f-subconscious'); prof.anchors = val('he-f-anchors');
    d.userNote.attitude = val('he-f-userAttitude'); d.userNote.bottomLine = val('he-f-userBottomLine');
  }
  if (S.renderedTabsSet.has('secret')) {
    d.secretLedger.truthAndMask = val('he-f-truthAndMask'); d.secretLedger.charClues = val('he-f-charClues'); d.secretLedger.hardFacts = val('he-f-hardFacts');
  }
  if (S.renderedTabsSet.has('acts')) {
    document.querySelectorAll('#he-acts-list [data-act-index]').forEach(card => {
      const idx = parseInt(card.getAttribute('data-act-index'), 10); if (!d.acts[idx]) return;
      const tEl = card.querySelector('.he-act-title'), kEl = card.querySelector('.he-act-keywords'), sEl = card.querySelector('.he-act-summary'), cEl = card.querySelector('.he-act-check');
      if (tEl) d.acts[idx].title = tEl.value; if (kEl) d.acts[idx].keywords = kEl.value; if (sEl) d.acts[idx].summary = sEl.value; if (cEl) d.acts[idx].checked = cEl.checked;
    });
  }
  if (S.renderedTabsSet.has('snapshot')) {
    d.snapshot.sceneBridge = val('he-f-sceneBridge'); d.snapshot.attireAndBody = val('he-f-attireAndBody'); d.snapshot.itemsAndTodos = val('he-f-itemsAndTodos');
  }
  if (S.renderedTabsSet.has('npcs')) {
    d.npcs = val('he-f-npcs'); d.sumAttachPersonaBio = chk('he-sum-persona-bio'); d.sumIncludeOldActs = chk('he-sum-inc-old-acts');
    d.sumMutePrevActs = chk('he-sum-mute-prev-acts'); d.autoCreateCharCards = chk('he-auto-create-char');
    gs.enableCleanTags = chk('he-set-enableCleanTags'); gs.cleanTags = val('he-set-cleanTags') || DEFAULT_CLEAN_TAGS;
    d.sendModules = { acts: chk('he-mod-acts'), mind: chk('he-mod-mind'), userNote: chk('he-mod-userNote'), secret: chk('he-mod-secret'), snapshot: chk('he-mod-snapshot') };
  }
  if (S.renderedTabsSet.has('opening')) {
    d.openingDraft = Object.assign(d.openingDraft || {}, { guidance: val('he-op-guidance'), wordTarget: val('he-op-words'), polishNote: val('he-op-polishNote'), keepStatusTheater: chk('he-op-keepStatus') });
  }
  if (S.renderedTabsSet.has('settings')) {
    gs.baseUrl = val('he-set-baseUrl'); gs.apiKey = val('he-set-apiKey'); gs.model = val('he-set-model');
    gs.streamMode = chk('he-set-stream'); gs.reasoningEffort = val('he-set-effort');
    gs.timeoutSec = Math.max(30, parseInt(val('he-set-timeout'), 10) || 600);
    const mt = parseInt(val('he-set-maxTokens'), 10); gs.maxTokens = (isNaN(mt) || mt < 0) ? 0 : mt;
    gs.enableJailbreak = chk('he-set-enableJb'); gs.jailbreakPrompt = val('he-set-jbPrompt') || DEFAULT_JAILBREAK_SYSTEM;
    gs.enablePostJailbreak = chk('he-set-enablePostJb'); gs.postJailbreakPrompt = val('he-set-postJbPrompt');
    gs.enablePrefill = chk('he-set-enablePrefill'); gs.prefillText = val('he-set-prefillText') || DEFAULT_ASSISTANT_PREFILL;
    gs.enableExtraRef = chk('he-set-enableExtraRef'); gs.extraRefPrompt = val('he-set-extraRefPrompt');
    gs.autoMode = val('he-set-autoMode') || 'off'; gs.autoInterval = Math.max(5, parseInt(val('he-set-autoInterval'), 10) || 50);
    if (!HE.getBuiltinById(gs.activePromptId)) gs.customPrompt = val('he-set-prompt') || BUILTIN_PROMPTS[0].content;
  }
}

async function handleBatchGenerateActKeywords(d) {
  if (S.isSummarizing) return;
  const missing = [];
  (d.acts || []).forEach((a, idx) => { if (a && a.summary && !String(a.keywords || '').trim()) missing.push({ idx, title: a.title || `第${idx + 1}幕`, summary: a.summary }); });
  if (!missing.length) { HE.showToast('所有分幕均已配有唤醒词！', 'ok'); return; }
  S.isSummarizing = true; HE.updateFabBusyBadge(true, '补唤醒词');
  const res = await HE.callCleanLLM(`请读取分幕摘要，为每一幕提取 3~5 个具体回忆唤醒词（2~4字名词，逗号分隔），只输出 JSON 对象如：{"0": "旧书店, 暴雨"}`, missing.map(m => `【序号 "${m.idx}" · ${m.title}】\n${m.summary.slice(0, 600)}`).join('\n\n'), len => HE.updateFabBusyBadge(true, `${len}字`), true, '批量补齐唤醒词');
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!res?.text) return;
  const parsed = HE.parseAiJson(res.text, res.logRef);
  if (!parsed || typeof parsed !== 'object') return;
  let cnt = 0;
  missing.forEach(m => { const val = parsed[String(m.idx)] ?? parsed[m.idx]; const str = Array.isArray(val) ? val.join(', ') : String(val || '').trim(); if (str && d.acts[m.idx]) { d.acts[m.idx].keywords = str; cnt++; } });
  await HE.saveWorkingData(); renderActsList(d); refreshHeaderBadgesOnly(); HE.flashFabDoneCheckmark(); HE.showToast(`已补齐 ${cnt} 个唤醒词！`, 'ok');
}

async function pushSwipeToTargetFloor(floorIdx, newText) {
  const ctx = getCtx(); if (!isValidActiveChat() || !newText) return false;
  HE.saveEmergencyFloorBackup(`写入第${floorIdx}楼新分支`);
  if (floorIdx === 0 && !ctx.chat.length) {
    const msg0 = { name: ctx.name2 || 'Char', is_user: false, is_system: false, send_date: new Date().toISOString(), mes: newText, swipes: [newText], swipe_id: 0, extra: {} };
    ctx.chat.push(msg0); try { ctx.addOneMessage?.(msg0); } catch (_) {}
  } else {
    const targetMsg = ctx.chat[floorIdx]; if (!targetMsg) return false;
    if (!Array.isArray(targetMsg.swipes) || !targetMsg.swipes.length) targetMsg.swipes = [targetMsg.mes || ''];
    targetMsg.swipes.push(newText); targetMsg.swipe_id = targetMsg.swipes.length - 1; targetMsg.mes = newText;
    HE.syncSingleFloorDomText(floorIdx, newText);
  }
  await HE.safeSaveChatAsync(true); return true;
}

async function handleGenerateOpeningToZero(d) {
  if (!isValidActiveChat()) return;
  const ctx = getCtx(), op = d.openingDraft || {};
  const scaleRule = OPENING_USER_MODES[op.userScale || 2] || OPENING_USER_MODES[2];
  const statusLine = op.keepStatusTheater ? '- 组件规范：正常保留思维链、状态栏或尾声小剧场。' : '- 纯净画面：仅呈现开篇正文，省略底部状态面板。';
  const metaPrompt = `【心语回响 · 新局序幕场记单】\n请撰写全新的开篇第 0 楼正文。\n▶ 构想要求：\n${op.guidance || '依据角色卡与世界书构思富有呼吸感的开场画面。'}\n▶ 细则：准确还原 ${ctx.name2 || 'Char'} 与 ${ctx.name1 || 'User'} 性格；${scaleRule}；篇幅 ${op.wordTarget || '800-1500字'} 左右。\n${statusLine}`;
  S.userAbortedCurrentTask = false; S.isSummarizing = true; HE.updateFabBusyBadge(true, '写开场白'); closePanel();
  let resultText = await HE.runViaRealTavernPipeline(metaPrompt);
  if (!resultText && !S.userAbortedCurrentTask) {
    const llmRes = await HE.callCleanLLM('你是细腻克制的互动叙事主笔，直接输出开篇正文。', metaPrompt, len => HE.updateFabBusyBadge(true, `${len}字`), true, '生成开场白');
    if (llmRes?.text) resultText = HE.stripModelReasoningBlocks(llmRes.text); else { S.isSummarizing = false; HE.updateFabBusyBadge(false); return; }
  }
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!resultText) return;
  await pushSwipeToTargetFloor(0, resultText); HE.flashFabDoneCheckmark();
  const totalSwipes = ctx.chat?.[0]?.swipes?.length || 1;
  showFinishAlertModal(`开场白已存入第 0 楼（分支 ${totalSwipes}/${totalSwipes}）！`, resultText.replace(/<[^>]+>/g, '').trim().slice(0, 160) + '...', null, null, null);
}

async function handlePolishFloorZero(d) {
  if (!isValidActiveChat()) return;
  const ctx = getCtx(), curZeroText = String(ctx.chat?.[0]?.mes || '').trim(), note = String(d.openingDraft?.polishNote || '').trim();
  if (!curZeroText || !note) { HE.showToast('请确认第0楼非空且已填写修改要求', 'err'); return; }
  const polishPrompt = `【第 0 楼开场白精修单】\n请依据修改要求润色原稿，保留原有标签格式，直接输出成品正文：\n▶ 修改要求：\n${note}\n▶ 原稿：\n${curZeroText}`;
  S.userAbortedCurrentTask = false; S.isSummarizing = true; HE.updateFabBusyBadge(true, '润色中'); closePanel();
  let polished = await HE.runViaRealTavernPipeline(polishPrompt);
  if (!polished && !S.userAbortedCurrentTask) {
    const llmRes = await HE.callCleanLLM('你是精准的小说编辑，只输出润色后的完整成品。', polishPrompt, len => HE.updateFabBusyBadge(true, `${len}字`), true, '润色第 0 楼');
    if (llmRes?.text) polished = HE.stripModelReasoningBlocks(llmRes.text); else { S.isSummarizing = false; HE.updateFabBusyBadge(false); return; }
  }
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!polished) return;
  await pushSwipeToTargetFloor(0, polished); HE.flashFabDoneCheckmark();
  const totalSwipes = ctx.chat?.[0]?.swipes?.length || 1;
  showFinishAlertModal(`第 0 楼润色完成（分支 ${totalSwipes}/${totalSwipes}）！`, polished.replace(/<[^>]+>/g, '').trim().slice(0, 160) + '...', null, null, null);
}

async function handleLastFloorScalpel(d) {
  if (S.remoteEditTarget || !isValidActiveChat()) return;
  const ctx = getCtx(), chat = ctx.chat || [];
  let targetIdx = -1;
  for (let i = chat.length - 1; i >= 0; i--) { const m = chat[i]; if (!m || m.is_user || m.is_system || HE.isSummaryFloorMessage(m)) continue; targetIdx = i; break; }
  const note = (document.getElementById('he-scalpel-note')?.value || '').trim();
  if (targetIdx < 1 || !note) { HE.showToast('请确认存在AI回复楼层且已填写纠偏指令', 'err'); return; }
  const curAiDraft = String(chat[targetIdx].mes || chat[targetIdx].content || '').trim();
  const prevContext = HE.extractChatSliceText(Math.max(0, targetIdx - 3), targetIdx - 1, '').text;
  const dynRules = HE.buildDynamicControlBlock(d, true, true);
  S.isSummarizing = true; HE.updateFabBusyBadge(true, '手术中'); closePanel();
  const llmRes = await HE.callCleanLLM('你是精准的叙事纠偏主刀编辑，严格按指令与角色心智重写该楼回复，保留原排版/状态栏格式，直接输出正文。', `${dynRules ? dynRules + '\n\n' : ''}【前文】\n${prevContext}\n\n【第 ${targetIdx} 楼原稿】\n${curAiDraft}\n\n【纠偏指令】\n${note}`, len => HE.updateFabBusyBadge(true, `${len}字`), true, `第 ${targetIdx} 楼纠偏重写`);
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!llmRes?.text) return;
  const rewritten = HE.stripModelReasoningBlocks(llmRes.text);
  await pushSwipeToTargetFloor(targetIdx, rewritten); HE.flashFabDoneCheckmark();
  const totalSwipes = ctx.chat?.[targetIdx]?.swipes?.length || 1;
  showFinishAlertModal(`第 ${targetIdx} 楼纠偏完成（分支 ${totalSwipes}/${totalSwipes}）！`, rewritten.replace(/<[^>]+>/g, '').trim().slice(0, 160) + '...', null, null, null);
}

async function handleAbsorbOldSummaryFloor(d) {
  if (S.remoteEditTarget || !isValidActiveChat()) return;
  const ctx = getCtx(), chat = ctx.chat || [], fIdx = parseInt(document.getElementById('he-absorb-floor-idx')?.value, 10);
  if (isNaN(fIdx) || fIdx < 0 || fIdx >= chat.length) { HE.showToast('请输入有效楼层号', 'err'); return; }
  const rawFloorText = String(chat[fIdx]?.mes || chat[fIdx]?.content || '').trim();
  if (rawFloorText.length < 20) return;
  const presentNames = (d.profiles || []).filter(p => p.present !== false).map(p => p.name || ctx.name2 || '主控角色');
  S.isSummarizing = true; HE.updateFabBusyBadge(true, '导入旧档');
  const llmRes = await HE.callCleanLLM(`你是旧档迁移归档师，请将历史总结转化为标准 JSON 结构！\n【当前主要角色】：${presentNames.join('、')}\n` + BASE_JSON_SCHEMA, `【既有档案】\n${HE.buildSummaryReferenceBlock(d, true)}\n\n【第 ${fIdx} 楼原文】\n${rawFloorText}`, len => HE.updateFabBusyBadge(true, `${len}字`), false, `解析第 ${fIdx} 楼总结`);
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!llmRes?.text) return;
  const parsed = HE.parseAiJson(llmRes.text, llmRes.logRef);
  if (!parsed) { showErrorAlertModal(`导入第 ${fIdx} 楼总结`, '无法解析为合法 JSON', llmRes.logRef?.errorDetail || ''); return; }
  const backupSnap = HE.makeDataSnapshotObject(d, `导入第${fIdx}楼前备份`);
  const actTitle = parsed.newAct?.title || `第 0~${fIdx} 楼历史总卷`, actBody = parsed.newAct?.summary || parsed.summary || '';
  if (actBody) d.acts.unshift({ id: 'act_abs_' + Date.now(), title: actTitle, keywords: parsed.newAct?.keywords || '', summary: actBody, checked: false, sendMode: 'always', includeInSend: true, isPreview: true });
  (Array.isArray(parsed.characterMinds) ? parsed.characterMinds : []).forEach(item => {
    if (!item) return;
    let target = d.profiles.find(p => p.name && item.name && (p.name.includes(item.name) || item.name.includes(p.name))) || (d.profiles.length === 1 ? d.profiles[0] : null);
    if (!target && item.name && d.autoCreateCharCards) { target = HE.createSingleProfile(item.name); d.profiles.push(target); }
    if (target && !target.locked) {
      if (item.affectionNote && String(item.affectionNote).trim()) target.affectionNote = String(item.affectionNote).trim();
      target.careerLine = item.careerLine || target.careerLine; target.selfBase = item.selfBase || target.selfBase;
      target.surfaceView = item.surfaceView || target.surfaceView; target.subconscious = item.subconscious || target.subconscious;
      target.innerVoice = item.innerVoice || target.innerVoice; target.anchors = item.anchors || target.anchors;
    }
  });
  if (!d.locks.userNote && parsed.userNoteUpdate?.attitude) d.userNote.attitude = parsed.userNoteUpdate.attitude;
  if (parsed.secretLedger) { d.secretLedger.truthAndMask = parsed.secretLedger.truthAndMask || d.secretLedger.truthAndMask; d.secretLedger.charClues = parsed.secretLedger.charClues || d.secretLedger.charClues; if (!d.locks.hardFacts) d.secretLedger.hardFacts = parsed.secretLedger.hardFacts || d.secretLedger.hardFacts; }
  if (parsed.snapshot) { d.snapshot.sceneBridge = d.snapshot.sceneBridge || parsed.snapshot.sceneBridge || ''; d.snapshot.attireAndBody = d.snapshot.attireAndBody || parsed.snapshot.attireAndBody || ''; d.snapshot.itemsAndTodos = d.snapshot.itemsAndTodos || parsed.snapshot.itemsAndTodos || ''; }
  HE.applyAiTodosUpdate(d, parsed.todosUpdate); HE.applyAiFlashbacksUpdate(d, parsed.flashbacksUpdate);
  if (parsed.npcs) d.npcs = parsed.npcs;
  d.lastSummarizedFloor = Math.max(d.lastSummarizedFloor, fIdx);
  S.prePreviewBackup = backupSnap; S.isInPreviewState = true; S.renderedTabsSet.clear();
  fastSwitchTab('mind'); renderSingleTabLazy('mind', true); HE.flashFabDoneCheckmark();
  showFinishAlertModal(`第 ${fIdx} 楼历史总结已入库！`, `已补齐心智与分幕《${actTitle}》，请检查后确认存盘！`, () => finalizeConfirmPreview(d), () => { fastSwitchTab('mind'); openPanel(); }, () => discardCurrentPreview(d));
}

async function finalizeConfirmPreview(d) {
  collectFormToData(); S.isInPreviewState = false;
  const latestActTitle = d.acts.length ? d.acts[d.acts.length - 1].title : '新阶段总结';
  d.acts.forEach(a => { delete a.isPreview; });
  HE.recordMindTimelineNodes(d, latestActTitle);
  if (S.prePreviewBackup) {
    d.history = Array.isArray(d.history) ? d.history : [];
    d.history.unshift(S.prePreviewBackup); if (d.history.length > 8) d.history.length = 8;
    S.prePreviewBackup = null;
  }
  await HE.saveWorkingData(); renderPanelFromData(); HE.showToast('新总结已正式存盘', 'ok');
  if ((d.injectMode === 'floor' || d.injectMode === 'hybrid') && !S.remoteEditTarget) openFloorManageModal(d);
}

function discardCurrentPreview(d) {
  const b = S.prePreviewBackup;
  if (b) {
    d.profiles = JSON.parse(JSON.stringify(b.profiles)); d.userNote = JSON.parse(JSON.stringify(b.userNote));
    d.secretLedger = JSON.parse(JSON.stringify(b.secretLedger)); d.acts = JSON.parse(JSON.stringify(b.acts));
    d.snapshot = JSON.parse(JSON.stringify(b.snapshot));
    if (Array.isArray(b.todoList)) d.todoList = JSON.parse(JSON.stringify(b.todoList));
    if (Array.isArray(b.flashbacks)) d.flashbacks = JSON.parse(JSON.stringify(b.flashbacks));
    d.npcs = b.npcs || ''; d.lastSummarizedFloor = b.lastSummarizedFloor;
    S.prePreviewBackup = null;
  }
  S.isInPreviewState = false; renderPanelFromData(); HE.showToast('已放弃预览并还原旧档', 'ok');
}

function bindFabEvents() {
  if (fabBound) return;
  const fab = document.getElementById('he-fab'); if (!fab) return;
  fabBound = true;
  let startX = 0, startY = 0, baseLeft = 0, baseTop = 0, curLeft = 0, curTop = 0, winW = 380, winH = 760, rafId = 0, lastDragTs = 0, dragged = false, isDown = false;

  fab.addEventListener('pointerdown', e => {
    e.stopPropagation(); if (e.button !== undefined && e.button !== 0) return;
    isDown = true; dragged = false; startX = e.clientX; startY = e.clientY;
    const rect = fab.getBoundingClientRect();
    baseLeft = rect.left; baseTop = rect.top; curLeft = baseLeft; curTop = baseTop;
    winW = window.innerWidth || 380; winH = window.innerHeight || 760;
    fab.style.setProperty('transition', 'none', 'important');
    try { fab.setPointerCapture(e.pointerId); } catch (_) {}
  });
  fab.addEventListener('pointermove', e => {
    if (!isDown) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    if (!dragged && Math.abs(dx) <= 6 && Math.abs(dy) <= 6) return;
    if (!dragged) {
      dragged = true; fab.classList.remove('he-dock-left', 'he-dock-right');
      fab.style.setProperty('animation', 'none', 'important'); fab.style.setProperty('opacity', '1', 'important');
      fab.style.setProperty('border-radius', '50%', 'important'); fab.style.setProperty('left', Math.round(baseLeft) + 'px', 'important');
      fab.style.setProperty('top', Math.round(baseTop) + 'px', 'important'); fab.style.setProperty('right', 'auto', 'important'); fab.style.setProperty('bottom', 'auto', 'important');
    }
    curLeft = Math.max(0, Math.min(winW - 44, baseLeft + dx)); curTop = Math.max(8, Math.min(winH - 52, baseTop + dy));
    if (!rafId) rafId = requestAnimationFrame(() => { rafId = 0; if (isDown) fab.style.setProperty('transform', `translate3d(${Math.round(curLeft - baseLeft)}px, ${Math.round(curTop - baseTop)}px, 0)`, 'important'); });
  });
  const finishFabDrag = e => {
    if (!isDown) return;
    isDown = false; if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    try { fab.releasePointerCapture(e.pointerId); } catch (_) {}
    fab.style.removeProperty('animation'); fab.style.removeProperty('transform');
    if (dragged) {
      lastDragTs = Date.now(); const finalTop = Math.round(curTop), finalBottom = Math.max(8, Math.round(winH - finalTop - 44));
      if (curLeft <= 8) S.globalSettings.fabPos = { side: 'left', left: 0, top: finalTop, bottom: finalBottom, docked: true };
      else if (curLeft >= winW - 52) S.globalSettings.fabPos = { side: 'right', right: 0, top: finalTop, bottom: finalBottom, docked: true };
      else if (curLeft + 22 < winW / 2) S.globalSettings.fabPos = { side: 'left', left: Math.round(curLeft), top: finalTop, bottom: finalBottom, docked: false };
      else S.globalSettings.fabPos = { side: 'right', right: Math.max(0, Math.round(winW - curLeft - 44)), top: finalTop, bottom: finalBottom, docked: false };
      lastFabHiddenState = null; HE.saveGlobalSettings(); applyFabPosition(true);
    }
  };
  fab.addEventListener('pointerup', finishFabDrag);
  fab.addEventListener('pointercancel', finishFabDrag);
  fab.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation();
    if (dragged || Date.now() - lastDragTs < 250) return;
    if (S.globalSettings.fabPos?.docked) {
      S.globalSettings.fabPos.docked = false;
      if (S.globalSettings.fabPos.side === 'left') S.globalSettings.fabPos.left = 14; else S.globalSettings.fabPos.right = 14;
      lastFabHiddenState = null; HE.saveGlobalSettings(); applyFabPosition(true);
    }
    openPanel();
  });
  window.addEventListener('resize', () => { if (!isDown) { lastFabHiddenState = null; applyFabPosition(true); } });
}

function bindPanelEvents() {
  const root = document.getElementById('he-root'); if (!root) return;
  root.addEventListener('pointerdown', e => e.stopPropagation());
  const fabObs = new MutationObserver(() => {
    if (S.fabObsDebounceTimer) clearTimeout(S.fabObsDebounceTimer);
    S.fabObsDebounceTimer = setTimeout(() => { S.fabObsDebounceTimer = null; applyFabPosition(false); }, 80);
  });
  ['he-backdrop', 'he-submodal', 'he-theater-viewer', 'he-finish-alert'].forEach(id => { const el = document.getElementById(id); if (el) fabObs.observe(el, { attributes: true, attributeFilter: ['class'] }); });

  const bodyEl = document.getElementById('he-body');
  root.addEventListener('focusin', e => {
    const t = e.target; if (!t || (t.tagName !== 'INPUT' && t.tagName !== 'TEXTAREA') || t.id === 'he-zoom-textarea') return;
    const rect = t.getBoundingClientRect(), mid = window.innerHeight / 2;
    if (rect.bottom > mid && bodyEl) bodyEl.style.paddingBottom = Math.round(rect.bottom - mid + 40) + 'px';
  });
  root.addEventListener('focusout', () => { if (bodyEl) bodyEl.style.paddingBottom = ''; });

  document.getElementById('he-f-injectMode')?.addEventListener('change', async () => { collectFormToData(); await HE.saveWorkingData(); refreshHeaderBadgesOnly(); });
  ['he-mod-acts', 'he-mod-mind', 'he-mod-userNote', 'he-mod-secret', 'he-mod-snapshot', 'he-sum-persona-bio', 'he-sum-inc-old-acts', 'he-sum-mute-prev-acts', 'he-auto-create-char', 'he-f-affectionBoost'].forEach(chkId => {
    document.getElementById(chkId)?.addEventListener('change', async () => { collectFormToData(); await HE.saveWorkingData(); refreshHeaderBadgesOnly(); });
  });
  document.getElementById('he-set-enableCleanTags')?.addEventListener('change', e => { S.globalSettings.enableCleanTags = !!e.target.checked; HE.saveGlobalSettings(); });
  document.getElementById('he-set-cleanTags')?.addEventListener('change', e => { S.globalSettings.cleanTags = e.target.value || DEFAULT_CLEAN_TAGS; HE.saveGlobalSettings(); });
  document.getElementById('he-todo-inp')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); root.querySelector('[data-act="add-todo"]')?.click(); } });
  document.getElementById('he-set-enableExtraRef')?.addEventListener('change', e => {
    S.globalSettings.enableExtraRef = !!e.target.checked;
    const wrap = document.getElementById('he-extra-ref-wrap'); if (wrap) wrap.style.display = S.globalSettings.enableExtraRef ? 'block' : 'none';
    HE.saveGlobalSettings();
  });
  document.getElementById('he-set-effort')?.addEventListener('change', e => { S.globalSettings.reasoningEffort = e.target.value; HE.saveGlobalSettings(); });
  document.getElementById('he-shelf-search')?.addEventListener('input', () => renderShelfView());
  document.getElementById('he-model-select')?.addEventListener('change', e => {
    const val = e.target.value, inp = document.getElementById('he-set-model');
    if (inp && val) { inp.value = val; S.globalSettings.model = val; HE.saveGlobalSettings(); HE.showToast(`已选用模型：${val}`, 'ok'); }
  });
  document.getElementById('he-api-preset-select')?.addEventListener('change', e => {
    const gs = S.globalSettings, id = e.target.value; gs.activeApiPresetId = id;
    const found = gs.apiPresets.find(p => p.id === id);
    if (found) { gs.baseUrl = found.baseUrl; gs.apiKey = found.apiKey; gs.model = found.model; if (found.reasoningEffort !== undefined) gs.reasoningEffort = found.reasoningEffort; HE.saveGlobalSettings(); renderSingleTabLazy('settings', true); }
  });
  document.getElementById('he-prompt-preset-select')?.addEventListener('change', e => {
    const id = e.target.value, found = HE.getAllPromptPresets().find(p => p.id === id);
    if (found) { S.globalSettings.activePromptId = id; S.globalSettings.customPrompt = found.content; HE.saveGlobalSettings(); renderSingleTabLazy('settings', true); }
  });

  document.getElementById('he-tv-close')?.addEventListener('click', closeTheaterViewerModal);
  document.getElementById('he-theater-viewer')?.addEventListener('click', e => { if (e.target.id === 'he-theater-viewer') closeTheaterViewerModal(); });
  document.getElementById('he-submodal-close')?.addEventListener('click', closeSubModal);
  document.getElementById('he-submodal')?.addEventListener('click', e => { if (e.target.id === 'he-submodal') closeSubModal(); });
  document.getElementById('he-backdrop')?.addEventListener('click', e => { if (e.target.id === 'he-backdrop') closePanel(); });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    try { document.activeElement?.blur?.(); } catch (_) {}
    const fa = document.getElementById('he-finish-alert'), tv = document.getElementById('he-theater-viewer'), sm = document.getElementById('he-submodal'), bd = document.getElementById('he-backdrop');
    if (fa?.classList.contains('he-open')) { e.preventDefault(); e.stopPropagation(); fa.classList.remove('he-open'); }
    else if (tv?.classList.contains('he-open')) { e.preventDefault(); e.stopPropagation(); closeTheaterViewerModal(); }
    else if (sm?.classList.contains('he-open')) { e.preventDefault(); e.stopPropagation(); closeSubModal(); }
    else if (bd?.classList.contains('he-open')) { e.preventDefault(); e.stopPropagation(); closePanel(); }
  }, true);

  root.addEventListener('click', async e => {
    e.stopPropagation();
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const act = btn.getAttribute('data-act'), d = HE.getWorkingData(), gs = S.globalSettings;

    if (act === 'close-panel') closePanel();
    else if (act === 'abort-task') HE.abortCurrentLLMTask();
    else if (act === 'toggle-fullscreen') toggleFullscreen();
    else if (act === 'open-theme-picker') openThemePickerModal();
    else if (act === 'open-diag') openDiagnosticModal();
    else if (act === 'open-payload-preview') { collectFormToData(); openPayloadPreviewModal(d); }
    else if (act === 'open-mind-timeline') { collectFormToData(); openMindTimelineModal(d); }
    else if (act === 'open-side-story') { collectFormToData(); openSideStoryModal(d); }
    else if (act === 'pick-chat-wb-bio') { collectFormToData(); openSideStoryWbPickerModal(d, true); }
    else if (act === 'gen-missing-act-kws') { collectFormToData(); await handleBatchGenerateActKeywords(d); }
    else if (act === 'grab-latest-affection') {
      const hit = HE.scanLatestAffectionInActiveChat(), inp = document.getElementById('he-f-affectionNote');
      if (hit && inp) { inp.value = hit; collectFormToData(); await HE.saveWorkingData(); refreshHeaderBadgesOnly(); HE.showToast(`已抓到：${hit}`, 'ok'); }
      else HE.showToast('近15楼未扫到标准好感词，可直接手填锁死！', 'err');
    }
    else if (act === 'import-st-jb') openImportStPresetModal('jailbreak');
    else if (act === 'import-st-postjb') openImportStPresetModal('postjb');
    else if (act === 'reset-default-jb') {
      openConfirmDialog('恢复默认破限词', '确定恢复出厂默认破限词吗？', '确认恢复', () => {
        gs.enableJailbreak = true; gs.jailbreakPrompt = DEFAULT_JAILBREAK_SYSTEM; gs.enablePostJailbreak = false; gs.postJailbreakPrompt = ''; gs.prefillText = DEFAULT_ASSISTANT_PREFILL;
        HE.saveGlobalSettings(); S.renderedTabsSet.delete('settings'); renderPanelFromData();
      });
    }
    else if (act === 'import-st-ref') openImportStPresetModal('extraref');
    else if (act === 'import-wb-ref') { collectFormToData(); openImportWorldBookEntriesModal(); }
    else if (act === 'open-backup-mgr') { collectFormToData(); openBackupModal(d); }
    else if (act === 'zoom-field') {
      const targetId = btn.getAttribute('data-target');
      if (targetId === 'he-set-prompt' && HE.getBuiltinById(gs.activePromptId)) { HE.showToast('默认提示词只读，请先点「新建副本」', 'err'); return; }
      openFieldZoomEditor(document.getElementById(targetId), btn.getAttribute('data-title'));
    } else if (act === 'zoom-act') {
      const idx = parseInt(btn.getAttribute('data-idx'), 10);
      openFieldZoomEditor(document.getElementById('he-act-ta-' + idx), `第 ${idx + 1} 幕剧情卷宗`);
    } else if (act === 'switch-tab') { collectFormToData(); fastSwitchTab(btn.getAttribute('data-tab') || 'acts'); }
    else if (act === 'cycle-act-mode') {
      collectFormToData(); const idx = parseInt(btn.getAttribute('data-idx'), 10);
      if (d.acts[idx]) {
        const cur = d.acts[idx].sendMode || 'always', next = cur === 'always' ? 'keyword' : (cur === 'keyword' ? 'off' : 'always');
        d.acts[idx].sendMode = next; d.acts[idx].includeInSend = next === 'always';
        await HE.saveWorkingData(); renderActsList(d); refreshHeaderBadgesOnly();
      }
    } else if (act === 'add-flashback') {
      collectFormToData(); const kwInp = document.getElementById('he-fb-kw-inp'), txtInp = document.getElementById('he-fb-txt-inp');
      const kw = (kwInp?.value || '').trim(), content = (txtInp?.value || '').trim(); if (!kw || !content) return;
      d.flashbacks.push({ id: 'fb_' + Date.now(), charName: HE.getCurrentProfile(d).name || '主控角色', keywords: kw, content, enabled: true, pinned: true, auto: false });
      if (kwInp) kwInp.value = ''; if (txtInp) txtInp.value = '';
      await HE.saveWorkingData(); renderFlashbacksList(d); refreshHeaderBadgesOnly();
    } else if (act === 'pin-fb') { const idx = parseInt(btn.getAttribute('data-idx'), 10); if (d.flashbacks[idx]) { d.flashbacks[idx].pinned = !d.flashbacks[idx].pinned; await HE.saveWorkingData(); renderFlashbacksList(d); } }
    else if (act === 'toggle-fb') { const idx = parseInt(btn.getAttribute('data-idx'), 10); if (d.flashbacks[idx]) { d.flashbacks[idx].enabled = d.flashbacks[idx].enabled === false; await HE.saveWorkingData(); renderFlashbacksList(d); refreshHeaderBadgesOnly(); } }
    else if (act === 'del-fb') { d.flashbacks.splice(parseInt(btn.getAttribute('data-idx'), 10), 1); await HE.saveWorkingData(); renderFlashbacksList(d); refreshHeaderBadgesOnly(); }
    else if (act === 'add-todo') {
      collectFormToData(); const inp = document.getElementById('he-todo-inp'), txt = (inp?.value || '').trim(); if (!txt) return;
      d.todoList.unshift({ id: 'td_' + Date.now(), text: txt, done: false }); if (inp) inp.value = '';
      await HE.saveWorkingData(); renderTodoLists(d); refreshHeaderBadgesOnly();
    } else if (act === 'toggle-todo') { const idx = parseInt(btn.getAttribute('data-idx'), 10); if (d.todoList[idx]) { d.todoList[idx].done = !d.todoList[idx].done; await HE.saveWorkingData(); renderTodoLists(d); refreshHeaderBadgesOnly(); } }
    else if (act === 'del-todo') { d.todoList.splice(parseInt(btn.getAttribute('data-idx'), 10), 1); await HE.saveWorkingData(); renderTodoLists(d); refreshHeaderBadgesOnly(); }
    else if (act === 'clear-done-todos') { d.todoList = (d.todoList || []).filter(t => t && !t.done); await HE.saveWorkingData(); renderTodoLists(d); }
    else if (act === 'run-last-floor-scalpel') { if (!S.isSummarizing) { collectFormToData(); HE.saveGlobalSettings(); await handleLastFloorScalpel(d); } }
    else if (act === 'run-absorb-floor') { if (!S.isSummarizing) { collectFormToData(); HE.saveGlobalSettings(); await handleAbsorbOldSummaryFloor(d); } }
    else if (act === 'set-op-scale') {
      collectFormToData(); d.openingDraft.userScale = parseInt(btn.getAttribute('data-scale'), 10) || 2;
      document.querySelectorAll('#he-op-scale-group .he-gear-btn').forEach(b => b.classList.toggle('he-active', parseInt(b.getAttribute('data-scale'), 10) === d.openingDraft.userScale));
      await HE.saveWorkingData();
    } else if (act === 'run-opening') {
      if (!S.isSummarizing) { collectFormToData(); HE.saveGlobalSettings(); openConfirmDialog('生成开场白至第 0 楼', '即将创作开场白并存入<b>第 0 楼新分支</b>。确定开始吗？', '开始创作', () => handleGenerateOpeningToZero(d)); }
    } else if (act === 'polish-floor-zero') { if (!S.isSummarizing) { collectFormToData(); HE.saveGlobalSettings(); await handlePolishFloorZero(d); } }
    else if (act === 'open-shelf') { collectFormToData(); S.shelfNav = { level: 1, charName: '' }; fastSwitchTab('shelf'); }
    else if (act === 'shelf-open-char') { S.shelfNav = { level: 2, charName: btn.getAttribute('data-char') || '' }; renderShelfView(); }
    else if (act === 'shelf-back') { S.shelfNav.level = 1; renderShelfView(); }
    else if (act === 'shelf-edit-branch') {
      const cName = btn.getAttribute('data-char') || '', cId = btn.getAttribute('data-chat') || '';
      const item = HE.loadShelf()?.[cName]?.[cId]; if (!item) return;
      S.remoteEditTarget = { charName: cName, chatId: cId, data: item.structured ? HE.normalizeDataShape(JSON.parse(JSON.stringify(item.structured)), cName, cId) : HE.createEmptyChatData(cName) };
      S.renderedTabsSet.clear(); fastSwitchTab('acts'); HE.showToast(`已进入【${cName}】跨窗编辑`, 'ok');
    } else if (act === 'exit-remote-edit') { collectFormToData(); await HE.saveWorkingData(); S.remoteEditTarget = null; S.renderedTabsSet.clear(); renderSingleTabLazy(S.currentTab, true); }
    else if (act === 'shelf-to-wb') { const item = HE.loadShelf()?.[btn.getAttribute('data-char')]?.[btn.getAttribute('data-chat')]; if (item) openWorldBookModal(item.fullText, item.charName); }
    else if (act === 'shelf-del-branch') {
      const cName = btn.getAttribute('data-char') || '', cId = btn.getAttribute('data-chat') || '';
      openConfirmDialog('删除书架存档', `确定移除【${escapeHtml(cName)} · ${escapeHtml(cId)}】吗？`, '确认移除', () => {
        const shelf = HE.loadShelf();
        if (shelf?.[cName]) { delete shelf[cName][cId]; if (!Object.keys(shelf[cName]).length) delete shelf[cName]; HE.saveShelfToStorage(shelf); }
        if (S.remoteEditTarget && S.remoteEditTarget.chatId === cId) S.remoteEditTarget = null;
        renderShelfView();
      });
    } else if (act === 'open-history') { collectFormToData(); openHistoryModal(d); }
    else if (act === 'open-floor-mgr') { collectFormToData(); openFloorManageModal(d); }
    else if (act === 'open-lore-sync' || act === 'open-wb-modal') { collectFormToData(); openWorldBookModal(HE.buildFormattedPromptBlock(d, false, false), S.remoteEditTarget ? S.remoteEditTarget.charName : (getCtx().name2 || '角色')); }
    else if (act === 'reset-last-floor') {
      const raw = await openCustomInputModal('修改截止楼层', '填 -1 清空游标，或填入截止楼号：', d.lastSummarizedFloor >= 0 ? String(d.lastSummarizedFloor) : '-1', false, '');
      if (raw !== null) { const n = parseInt(raw.trim(), 10); d.lastSummarizedFloor = isNaN(n) || n < 0 ? -1 : n; await HE.saveWorkingData(); renderSingleTabLazy('npcs', true); }
    } else if (act === 'fill-new-floors') {
      if (!isValidActiveChat()) return;
      const chat = getCtx().chat || []; if (!chat.length) return;
      let lastCleanEnd = chat.length - 1;
      while (lastCleanEnd >= 0 && (!chat[lastCleanEnd] || chat[lastCleanEnd].is_system || HE.isSummaryFloorMessage(chat[lastCleanEnd]))) lastCleanEnd--;
      let lastSumIdx = -1;
      for (let k = chat.length - 1; k >= 0; k--) { if (HE.isSummaryFloorMessage(chat[k])) { lastSumIdx = k; break; } }
      if (!(d.acts && d.acts.length) || d.lastSummarizedFloor >= chat.length) d.lastSummarizedFloor = lastSumIdx >= 0 ? lastSumIdx : -1;
      const nextStart = HE.computeCleanNextStartFloor(d);
      if ((nextStart >= chat.length || lastCleanEnd < nextStart) && lastSumIdx >= 0 && lastSumIdx < lastCleanEnd) {
        let afterSum = lastSumIdx + 1;
        while (afterSum <= lastCleanEnd && (!chat[afterSum] || chat[afterSum].is_system || HE.isSummaryFloorMessage(chat[afterSum]))) afterSum++;
        if (afterSum <= lastCleanEnd) { document.getElementById('he-sum-start').value = String(afterSum); document.getElementById('he-sum-end').value = String(lastCleanEnd); return; }
      }
      if (nextStart >= chat.length || lastCleanEnd < nextStart) { HE.showToast('尚无新对话', 'err'); return; }
      document.getElementById('he-sum-start').value = String(nextStart); document.getElementById('he-sum-end').value = String(lastCleanEnd);
    } else if (act === 'fill-visible-floors') {
      if (!isValidActiveChat()) return;
      const chat = getCtx().chat || [], visIndices = [];
      for (let i = 0; i < chat.length; i++) { if (chat[i] && !chat[i].is_system) visIndices.push(i); }
      if (visIndices.length > 1 && visIndices[0] === 0 && !HE.isSummaryFloorMessage(chat[0])) visIndices.shift();
      if (visIndices.length) { document.getElementById('he-sum-start').value = String(visIndices[0]); document.getElementById('he-sum-end').value = String(visIndices[visIndices.length - 1]); }
    } else if (act === 'select-prof') { collectFormToData(); d.activeCharIdx = parseInt(btn.getAttribute('data-idx'), 10) || 0; renderSingleTabLazy('mind', true); }
    else if (act === 'add-prof') {
      collectFormToData(); const newName = await openCustomInputModal('添加角色子卡', '请输入角色名字：', '', false, '');
      if (newName && newName.trim()) { d.profiles.push(HE.createSingleProfile(newName.trim())); d.activeCharIdx = d.profiles.length - 1; await HE.saveWorkingData(); renderSingleTabLazy('mind', true); }
    } else if (act === 'delete-prof') {
      if (d.profiles.length <= 1) return;
      collectFormToData(); openConfirmDialog('删除角色卡', '确定删除当前角色子卡吗？', '确认删除', async () => { HE.pushHistorySnapshot(d, '删除角色卡前备份'); d.profiles.splice(d.activeCharIdx, 1); d.activeCharIdx = 0; await HE.saveWorkingData(); renderSingleTabLazy('mind', true); });
    } else if (act === 'toggle-prof-lock') { collectFormToData(); const p = HE.getCurrentProfile(d); if (p) p.locked = !p.locked; await HE.saveWorkingData(); renderSingleTabLazy('mind', true); }
    else if (act === 'set-init-gear') {
      collectFormToData(); d.initiativeGear = parseInt(btn.getAttribute('data-gear'), 10) || 1;
      document.querySelectorAll('#he-init-gear-group .he-gear-btn').forEach(b => b.classList.toggle('he-active', parseInt(b.getAttribute('data-gear'), 10) === d.initiativeGear));
      await HE.saveWorkingData(); refreshHeaderBadgesOnly();
    } else if (act === 'set-gear') {
      collectFormToData(); d.secretGear = parseInt(btn.getAttribute('data-gear'), 10) || 2;
      document.querySelectorAll('#he-gear-group .he-gear-btn').forEach(b => b.classList.toggle('he-active', parseInt(b.getAttribute('data-gear'), 10) === d.secretGear));
      await HE.saveWorkingData(); refreshHeaderBadgesOnly();
    } else if (act === 'set-action-lock') {
      collectFormToData(); d.actionLock = btn.getAttribute('data-val') || 'normal';
      document.querySelectorAll('#he-action-lock-group .he-gear-btn').forEach(b => b.classList.toggle('he-active', b.getAttribute('data-val') === d.actionLock));
      await HE.saveWorkingData(); refreshHeaderBadgesOnly();
    } else if (act === 'toggle-lock') { collectFormToData(); const k = btn.getAttribute('data-lock'); if (k) { d.locks[k] = !d.locks[k]; renderSingleTabLazy(S.currentTab, true); } await HE.saveWorkingData(); }
    else if (act === 'add-act') { collectFormToData(); d.acts.push({ id: 'act_' + Date.now(), title: '手写分幕', keywords: '', summary: '', checked: false, sendMode: 'always', includeInSend: true }); await HE.saveWorkingData(); renderActsList(d); refreshHeaderBadgesOnly(); }
    else if (act === 'delete-act') {
      collectFormToData(); const idx = parseInt(btn.getAttribute('data-idx'), 10);
      openConfirmDialog('删除分幕', `确定删除第 ${idx + 1} 幕吗？`, '确认删除', async () => { HE.pushHistorySnapshot(d, '删除分幕前备份'); d.acts.splice(idx, 1); await HE.saveWorkingData(); renderActsList(d); refreshHeaderBadgesOnly(); });
    } else if (act === 'merge-selected-acts') {
      collectFormToData(); const selectedIndices = []; d.acts.forEach((a, idx) => { if (a.checked) selectedIndices.push(idx); });
      if (selectedIndices.length < 2) { HE.showToast('请至少勾选 2 个分幕', 'err'); return; }
      openMergeActsModal(d, selectedIndices, customNote => handleMergeSelectedActs(d, selectedIndices, customNote));
    } else if (act === 'hide-floors' || act === 'unhide-floors') {
      if (!isValidActiveChat()) return;
      const toHide = act === 'hide-floors';
      openConfirmDialog(toHide ? '隐藏指定楼层' : '恢复显示楼层', `确定<b>${toHide ? '隐藏' : '恢复显示'}</b>所选范围楼层吗？`, '确认执行', () => handleHideOrUnhideFloors(toHide));
    } else if (act === 'save-all') {
      collectFormToData(); HE.saveGlobalSettings();
      if (S.isInPreviewState) { S.isInPreviewState = false; S.prePreviewBackup = null; const latestTitle = d.acts.length ? d.acts[d.acts.length - 1].title : '手动存档'; d.acts.forEach(a => { delete a.isPreview; }); HE.recordMindTimelineNodes(d, latestTitle); }
      HE.pushHistorySnapshot(d, '手动保存备份');
      if (await HE.saveWorkingData()) { refreshHeaderBadgesOnly(); HE.flashButtonSaved(btn, '已保存'); HE.showToast('已保存落盘', 'ok'); }
    } else if (act === 'run-summary') {
      if (S.isSummarizing || S.remoteEditTarget || !isValidActiveChat()) return;
      collectFormToData(); HE.saveGlobalSettings();
      const slice = HE.extractChatSliceText(document.getElementById('he-sum-start')?.value, document.getElementById('he-sum-end')?.value, document.getElementById('he-sum-skip')?.value);
      if (!slice.count) { HE.showToast('所选范围内无有效楼层', 'err'); return; }
      const scoreTip = slice.latestScoreHint ? `<br/><span style="color:var(--he-accent);">★ 已打捞好感基准：${escapeHtml(slice.latestScoreHint)}</span>` : '';
      openConfirmDialog('提炼记忆总结', `即将读取第 <b>${slice.actualStart} ~ ${slice.actualEnd}</b> 楼（共 ${slice.count} 条）进行归档。${scoreTip}`, '开始提炼', () => executeSummaryRequest(d, slice, false));
    } else if (act === 'confirm-preview') await finalizeConfirmPreview(d);
    else if (act === 'cancel-preview') discardCurrentPreview(d);
    else if (act === 'update-api-preset') {
      collectFormToData(); const curId = document.getElementById('he-api-preset-select')?.value, found = gs.apiPresets.find(p => p.id === curId);
      if (found) { found.baseUrl = gs.baseUrl; found.apiKey = gs.apiKey; found.model = gs.model; found.reasoningEffort = gs.reasoningEffort; HE.saveGlobalSettings(); renderSingleTabLazy('settings', true); HE.flashButtonSaved(btn, '已保存'); }
      else {
        const pName = await openCustomInputModal('保存为新 API 预设', '', '主力接口', false, ''); if (!pName || !pName.trim()) return;
        const newId = 'api_' + Date.now(); gs.apiPresets.push({ id: newId, name: pName.trim(), baseUrl: gs.baseUrl, apiKey: gs.apiKey, model: gs.model, reasoningEffort: gs.reasoningEffort });
        gs.activeApiPresetId = newId; HE.saveGlobalSettings(); renderSingleTabLazy('settings', true);
      }
    } else if (act === 'new-api-preset') {
      collectFormToData(); const pName = await openCustomInputModal('新建 API 预设', '', '备用接口', false, ''); if (!pName || !pName.trim()) return;
      const newId = 'api_' + Date.now(); gs.apiPresets.push({ id: newId, name: pName.trim(), baseUrl: gs.baseUrl, apiKey: gs.apiKey, model: gs.model, reasoningEffort: gs.reasoningEffort });
      gs.activeApiPresetId = newId; HE.saveGlobalSettings(); renderSingleTabLazy('settings', true);
    } else if (act === 'del-api-preset') {
      const curId = document.getElementById('he-api-preset-select')?.value; if (!curId) return;
      gs.apiPresets = gs.apiPresets.filter(p => p.id !== curId); gs.activeApiPresetId = ''; HE.saveGlobalSettings(); renderSingleTabLazy('settings', true);
    } else if (act === 'update-prompt-preset') {
      const curId = gs.activePromptId, builtin = HE.getBuiltinById(curId);
      if (builtin) {
        const copyName = await openCustomInputModal('新建定制提示词副本', '', '定制提示词', false, ''); if (!copyName || !copyName.trim()) return;
        const newId = 'prm_' + Date.now(); gs.userPromptPresets.push({ id: newId, builtin: false, name: copyName.trim(), content: builtin.content });
        gs.activePromptId = newId; gs.customPrompt = builtin.content; HE.saveGlobalSettings(); renderSingleTabLazy('settings', true); return;
      }
      const userPrm = gs.userPromptPresets.find(p => p.id === curId), textVal = document.getElementById('he-set-prompt')?.value || '';
      if (userPrm) { userPrm.content = textVal; gs.customPrompt = textVal; HE.saveGlobalSettings(); renderSingleTabLazy('settings', true); HE.flashButtonSaved(btn, '已保存'); }
    } else if (act === 'copy-prompt-preset') {
      const baseText = document.getElementById('he-set-prompt')?.value || BUILTIN_PROMPTS[0].content;
      const pName = await openCustomInputModal('新建提示词副本', '', '自定义提示词', false, ''); if (!pName || !pName.trim()) return;
      const newId = 'prm_' + Date.now(); gs.userPromptPresets.push({ id: newId, builtin: false, name: pName.trim(), content: baseText });
      gs.activePromptId = newId; gs.customPrompt = baseText; HE.saveGlobalSettings(); renderSingleTabLazy('settings', true);
    } else if (act === 'del-prompt-preset') {
      if (HE.getBuiltinById(gs.activePromptId)) return;
      gs.userPromptPresets = gs.userPromptPresets.filter(p => p.id !== gs.activePromptId);
      gs.activePromptId = BUILTIN_PROMPTS[0].id; gs.customPrompt = BUILTIN_PROMPTS[0].content; HE.saveGlobalSettings(); renderSingleTabLazy('settings', true);
    } else if (act === 'fetch-models') { collectFormToData(); await handleFetchModels(); }
  });
}

async function handleHideOrUnhideFloors(toHide) {
  if (!isValidActiveChat()) return;
  const ctx = getCtx(), chat = ctx.chat || []; if (!chat.length) return;
  const s = Math.max(0, parseInt(document.getElementById('he-hide-start')?.value, 10) || 0);
  const eRaw = parseInt(document.getElementById('he-hide-end')?.value, 10), e = Math.min(chat.length - 1, isNaN(eRaw) ? chat.length - 1 : eRaw);
  if (s > e) return;
  HE.saveEmergencyFloorBackup((toHide ? '隐藏' : '恢复') + s + '-' + e + '楼');
  for (let i = s; i <= e; i++) { if (chat[i]) { chat[i].is_system = !!toHide; document.querySelector(`#chat .mes[mesid="${i}"]`)?.setAttribute('is_system', String(!!toHide)); } }
  HE.invalidateMountedCache(); await HE.safeSaveChatAsync(true); refreshHeaderBadgesOnly();
  HE.showToast(toHide ? `已隐藏第 ${s}~${e} 楼` : `已恢复显示第 ${s}~${e} 楼`, 'ok');
}

async function executeSummaryRequest(d, slice, isSilentAuto) {
  const gs = S.globalSettings;
  const noteVal = isSilentAuto ? '' : (document.getElementById('he-sum-note')?.value || '');
  const presentNames = (d.profiles || []).filter(p => p.present !== false).map(p => p.name || '主控角色');
  const includeOldActs = isSilentAuto ? true : (d.sumIncludeOldActs !== false);

  S.isSummarizing = true; HE.updateFabBusyBadge(true, '提炼中');
  const activePrm = HE.getAllPromptPresets().find(p => p.id === gs.activePromptId) || BUILTIN_PROMPTS[0];
  const promptBody = activePrm.builtin ? activePrm.content : (gs.customPrompt || activePrm.content);
  const sysPrompt = promptBody + '\n\n' + HE.getSpanRuleText(slice.count, noteVal, presentNames);
  const refBlock = HE.buildSummaryReferenceBlock(d, includeOldActs);

  let backstoryBlock = '';
  if (d.sumAttachPersonaBio !== false) {
    const bioParts = [], charBio = HE.getActiveCharacterBaseBio(), userBio = HE.getActiveUserPersonaBio();
    if (charBio) bioParts.push(`• 角色设定：\n${charBio}`);
    if (userBio) bioParts.push(`• 主控设定：\n${userBio}`);
    if (Array.isArray(d.ssPickedWbEntries) && d.ssPickedWbEntries.length) bioParts.push(`• 世界书补充：\n` + d.ssPickedWbEntries.map(e => `[${e.name}]：${e.content}`).join('\n'));
    if (bioParts.length) backstoryBlock = `【原始前史底色】\n${bioParts.join('\n\n')}\n\n`;
  }

  const taskLabel = isSilentAuto ? `自动提炼第 ${slice.actualStart}~${slice.actualEnd} 楼` : `提炼第 ${slice.actualStart}~${slice.actualEnd} 楼总结`;
  const llmRes = await HE.callCleanLLM(sysPrompt, `${backstoryBlock}【既有记忆参考（请完整继承个人主线、好感基准 affectionNote 与 ★ 免死锚点！）】\n${refBlock}\n\n【待总结内容（第${slice.actualStart}~${slice.actualEnd}楼）】\n${slice.text}`, recvLen => HE.updateFabBusyBadge(true, `${recvLen}字`), false, taskLabel);
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!llmRes?.text) return;

  const parsed = HE.parseAiJson(llmRes.text, llmRes.logRef);
  if (!parsed) { showErrorAlertModal(taskLabel, '输出未能解析为合法 JSON', llmRes.logRef?.errorDetail || ''); return; }

  const backupSnap = HE.makeDataSnapshotObject(d, isSilentAuto ? '定时自动总结前备份' : 'AI提炼前旧档备份');
  if (!isSilentAuto && d.sumMutePrevActs) d.acts.forEach(oldAct => { if (oldAct.sendMode === 'always') { oldAct.sendMode = 'keyword'; oldAct.includeInSend = false; } });

  const actTitle = parsed.newAct?.title || (`第 ${slice.actualStart}~${slice.actualEnd} 楼阶段记录`), actKws = parsed.newAct?.keywords || '', actBody = parsed.newAct?.summary || parsed.summary || '';
  if (actBody) d.acts.push({ id: 'act_' + Date.now(), title: actTitle, keywords: actKws, summary: actBody, checked: false, sendMode: 'always', includeInSend: true, isPreview: !isSilentAuto });

  const list = Array.isArray(parsed.characterMinds) ? parsed.characterMinds : (parsed.charMind ? [Object.assign({ name: HE.getCurrentProfile(d).name }, parsed.charMind)] : []);
  list.forEach((item, idx) => {
    if (!item) return;
    let target = d.profiles.find(p => p.name && item.name && (p.name.includes(item.name) || item.name.includes(p.name))) || (d.profiles.length === 1 ? d.profiles[0] : null);
    if (!target && item.name && d.autoCreateCharCards) { target = HE.createSingleProfile(item.name); d.profiles.push(target); }
    if (target && !target.locked) {
      if (item.affectionNote && String(item.affectionNote).trim()) target.affectionNote = String(item.affectionNote).trim();
      else if (idx === 0 && slice.latestScoreHint) target.affectionNote = slice.latestScoreHint;
      target.careerLine = item.careerLine || target.careerLine; target.selfBase = item.selfBase || target.selfBase;
      target.surfaceView = item.surfaceView || target.surfaceView; target.subconscious = item.subconscious || target.subconscious;
      target.innerVoice = item.innerVoice || target.innerVoice; target.anchors = item.anchors || target.anchors;
    }
  });

  if (!d.locks.userNote && parsed.userNoteUpdate?.attitude) d.userNote.attitude = parsed.userNoteUpdate.attitude;
  if (parsed.secretLedger) { d.secretLedger.truthAndMask = parsed.secretLedger.truthAndMask || d.secretLedger.truthAndMask; d.secretLedger.charClues = parsed.secretLedger.charClues || d.secretLedger.charClues; if (!d.locks.hardFacts) d.secretLedger.hardFacts = parsed.secretLedger.hardFacts || d.secretLedger.hardFacts; }
  if (parsed.snapshot) { if (parsed.snapshot.sceneBridge !== undefined) d.snapshot.sceneBridge = parsed.snapshot.sceneBridge; if (parsed.snapshot.attireAndBody !== undefined) d.snapshot.attireAndBody = parsed.snapshot.attireAndBody; if (parsed.snapshot.itemsAndTodos !== undefined) d.snapshot.itemsAndTodos = parsed.snapshot.itemsAndTodos; }
  HE.applyAiTodosUpdate(d, parsed.todosUpdate); HE.applyAiFlashbacksUpdate(d, parsed.flashbacksUpdate);
  if (parsed.npcs) d.npcs = parsed.npcs;
  d.lastSummarizedFloor = Math.max(d.lastSummarizedFloor, slice.actualEnd);

  S.renderedTabsSet.clear(); HE.flashFabDoneCheckmark();
  if (isSilentAuto) {
    HE.recordMindTimelineNodes(d, actTitle); d.history.unshift(backupSnap); if (d.history.length > 8) d.history.length = 8;
    await HE.saveWorkingData(); renderSingleTabLazy(S.currentTab, true);
    HE.showToast(`第 ${slice.actualStart}~${slice.actualEnd} 楼自动总结已存盘`, 'ok', () => { fastSwitchTab('acts'); openPanel(); }, 5000);
    return;
  }
  S.prePreviewBackup = backupSnap; S.isInPreviewState = true;
  fastSwitchTab('acts'); renderSingleTabLazy('acts', true);
  showFinishAlertModal(`第 ${slice.actualStart}~${slice.actualEnd} 楼记忆提炼完成！`, `新分幕《${actTitle}》：\n${(actBody || '（已更新心智与好感基准）').slice(0, 150)}...`, () => finalizeConfirmPreview(d), () => { fastSwitchTab('acts'); openPanel(); }, () => discardCurrentPreview(d));
}

async function handleMergeSelectedActs(d, selectedIndices, customNote) {
  S.isSummarizing = true; HE.updateFabBusyBadge(true, '合并中');
  const toMergeText = selectedIndices.map(i => `【第${i + 1}幕 · ${d.acts[i].title}】\n${d.acts[i].summary}`).join('\n\n');
  const llmRes = await HE.callCleanLLM('请将勾选分幕浓缩合并为脉络清晰、保留关键原话与转折的详实卷宗（500~1000字），直接输出正文。' + (customNote ? `\n\n【用户叮嘱】：\n${customNote}` : ''), toMergeText, len => HE.updateFabBusyBadge(true, `${len}字`), true, `合并分幕`);
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!llmRes?.text) return;
  HE.pushHistorySnapshot(d, '合并分幕前备份');
  const firstIdx = selectedIndices[0];
  const mergedTitle = selectedIndices.map(i => d.acts[i].title).filter(Boolean).join(' + ');
  const mergedKws = Array.from(new Set(selectedIndices.flatMap(i => String(d.acts[i]?.keywords || '').split(/[,，、\s]+/).map(s => s.trim()).filter(Boolean)))).slice(0, 6).join(', ');
  d.acts[firstIdx] = { id: 'act_' + Date.now(), title: mergedTitle || '合并卷宗', keywords: mergedKws, summary: HE.stripModelReasoningBlocks(llmRes.text), checked: false, sendMode: 'always', includeInSend: true };
  for (let k = selectedIndices.length - 1; k >= 1; k--) d.acts.splice(selectedIndices[k], 1);
  await HE.saveWorkingData(); renderActsList(d); refreshHeaderBadgesOnly(); HE.flashFabDoneCheckmark(); HE.showToast(`已成功合并 ${selectedIndices.length} 个分幕！`, 'ok');
}

async function handleFetchModels() {
  const base = String(S.globalSettings.baseUrl || '').trim().replace(/\/+$/, ''), key = String(S.globalSettings.apiKey || '').trim();
  if (!base || !key) { HE.showToast('请先填写 API 地址与密钥', 'err'); return; }
  for (const u of (/\/v\d+$/i.test(base) ? [base + '/models'] : [base + '/v1/models', base + '/models'])) {
    try {
      const res = await fetch(u, { headers: { 'Authorization': 'Bearer ' + key } });
      if (!res.ok || (res.headers?.get?.('content-type') || '').toLowerCase().includes('text/html')) continue;
      const data = await res.json(), list = Array.isArray(data?.data) ? data.data.map(m => m.id).filter(Boolean) : [];
      if (list.length) {
        const wrap = document.getElementById('he-model-select-wrap'), sel = document.getElementById('he-model-select');
        if (wrap && sel) { wrap.style.display = 'block'; sel.innerHTML = `<option value="">-- 已拉取 ${list.length} 个模型 --</option>` + list.map(id => `<option value="${escapeHtml(id)}">${escapeHtml(id)}</option>`).join(''); }
        HE.showToast(`已拉取 ${list.length} 个模型`, 'ok'); return;
      }
    } catch (_) {}
  }
  showErrorAlertModal('拉取模型列表', '无法获取模型列表', '可直接手动填写模型名称保存。');
}

function bindTavernEvents() {
  const ctx = getCtx(), eventSource = ctx.eventSource || window.eventSource, event_types = ctx.event_types || window.event_types;
  if (!eventSource || !event_types) return;

  if (event_types.CHAT_CHANGED) {
    eventSource.on(event_types.CHAT_CHANGED, () => {
      S.isInPreviewState = false; S.prePreviewBackup = null; S.pendingDeferredChatSave = false;
      S.renderedTabsSet.clear(); HE.invalidateMountedCache();
      if (S.chatChangeDebounceTimer) clearTimeout(S.chatChangeDebounceTimer);
      S.chatChangeDebounceTimer = setTimeout(() => {
        S.chatChangeDebounceTimer = null;
        if (isValidActiveChat()) HE.checkAndApplyPendingShelfSync();
        if (document.getElementById('he-root')) refreshHeaderBadgesOnly();
      }, 450);
    });
  }

  if (event_types.CHAT_COMPLETION_PROMPT_READY) {
    eventSource.on(event_types.CHAT_COMPLETION_PROMPT_READY, eventData => {
      try {
        if (!isValidActiveChat()) return;
        const d = HE.getActiveChatData();
        if (d.injectMode === 'none') return;
        const chatMsgs = eventData?.chat; if (!Array.isArray(chatMsgs) || !chatMsgs.length) return;
        const hasVisFloor = HE.hasVisibleFloorSummary(ctx.chat);
        if (d.injectMode === 'floor' && hasVisFloor) return;

        const needMacro = !(d.injectMode === 'hybrid' && hasVisFloor);
        const dynBlock = HE.buildDynamicControlBlock(d, true, false);
        let macroBlock = needMacro ? HE.buildMacroArchiveBlock(d, true) : '';
        if (!needMacro) {
          const wokeOnly = HE.getEffectiveActsForPrompt(d, true).filter(x => x.woke);
          if (wokeOnly.length) macroBlock = `<heart_echo_woke_archive>\n【当轮唤醒的旧日分幕卷宗】\n` + wokeOnly.map(w => `- [第${w.idx + 1}幕 · ${w.act.title}]：${w.act.summary}`).join('\n') + `\n</heart_echo_woke_archive>`;
        }
        if (dynBlock && dynBlock.length > 20) chatMsgs.splice(Math.max(1, chatMsgs.length - 1), 0, { role: 'system', content: dynBlock });
        if (macroBlock && macroBlock.length > 20) chatMsgs.splice(chatMsgs.length > 1 ? 1 : chatMsgs.length, 0, { role: 'system', content: macroBlock });
      } catch (err) { console.warn('[HeartEcho] prompt inject error:', err); }
    });
  }

  if (event_types.MESSAGE_RECEIVED) {
    eventSource.on(event_types.MESSAGE_RECEIVED, () => {
      try {
        if (S.pendingDeferredChatSave) HE.scheduleDeferredChatSaveFlush();
        if (!isValidActiveChat() || S.isSummarizing) return;
        if (document.getElementById('he-root')) refreshHeaderBadgesOnly();
        const d = HE.getActiveChatData(), chat = getCtx().chat || [], gs = S.globalSettings;
        if (!chat.length) return;

        const p0 = HE.getCurrentProfile(d);
        if (p0 && !p0.locked && p0.affectionNote) {
          const latestMsg = chat[chat.length - 1];
          if (latestMsg && !latestMsg.is_user && !HE.isSummaryFloorMessage(latestMsg)) {
            const freshScore = HE.salvageAffectionScoreFromRaw(latestMsg.mes || latestMsg.content || '');
            if (freshScore) p0.affectionNote = `${freshScore}（第${chat.length - 1}楼）`;
          }
        }

        let triggeredMainSummary = false;
        const mode = gs.autoMode || 'off';
        if (mode !== 'off') {
          const interval = Math.max(5, parseInt(gs.autoInterval, 10) || 50), cleanStart = HE.computeCleanNextStartFloor(d);
          let validNewCount = 0, lastValidEnd = chat.length - 1;
          for (let i = cleanStart; i < chat.length; i++) { const m = chat[i]; if (m && !m.is_system && !HE.isSummaryFloorMessage(m)) { validNewCount++; lastValidEnd = i; } }
          if (validNewCount >= interval) {
            if (mode === 'remind') {
              HE.showToast(`已新增 ${validNewCount} 楼对话 · 点此提炼记忆`, 'ok', () => {
                fastSwitchTab('npcs'); openPanel();
                const sEl = document.getElementById('he-sum-start'), eEl = document.getElementById('he-sum-end');
                if (sEl) sEl.value = String(cleanStart); if (eEl) eEl.value = String(lastValidEnd);
              }, 5000);
            } else if (mode === 'auto') {
              const slice = HE.extractChatSliceText(cleanStart, lastValidEnd, '');
              if (slice.count > 0) { triggeredMainSummary = true; executeSummaryRequest(d, slice, true); }
            }
          }
        }

        if (!triggeredMainSummary && gs.ssAutoMode === 'auto') {
          const ssInt = Math.max(5, parseInt(gs.ssAutoInterval, 10) || 30);
          const baseFloor = d.lastSideStoryFloor >= 0 ? d.lastSideStoryFloor : 0;
          const curFloorIdx = chat.length - 1;
          if (curFloorIdx - baseFloor >= ssInt) {
            d.lastSideStoryFloor = curFloorIdx;
            executeSideStoryGeneration(d, pickRandomBlindSideStoryPreset(), '', true, null, true);
          }
        }
      } catch (_) {}
    });
  }
}

let doneInit = false;

function fireInit() {
  if (doneInit || !document.body) return;
  doneInit = true;
  try {
    HE.injectFailsafeCoreStyles();
    HE.loadGlobalSettings();
    mountFabOnly();
    bindFabEvents();
    bindTavernEvents();
    const idleBoot = () => {
      try {
        if (!localStorage.getItem(HE.STORAGE_MIGRATED_KEY)) {
          HE.rescueStoriesFromShelfOnce();
          localStorage.setItem(HE.STORAGE_MIGRATED_KEY, '1');
        }
        mountExtensionMenuEntries();
      } catch (_) {}
    };
    setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(idleBoot, { timeout: 2500 });
      else idleBoot();
    }, 1500);
    console.log(`[${PLUGIN_NAME}] v${PLUGIN_VERSION} multi-file Zine edition booted safely.`);
  } catch (e) { console.warn('[HeartEcho] init error:', e); }
}

const initCtx = getCtx(), initEs = initCtx.eventSource || window.eventSource, initEt = initCtx.event_types || window.event_types;
if (initEs && initEt && initEt.APP_READY) initEs.on(initEt.APP_READY, fireInit);

if ((!!window.extension_settings || !!window.SillyTavern) && document.body) {
  fireInit();
} else {
  const t0 = Date.now();
  const iv = setInterval(() => {
    if ((!!window.extension_settings || !!window.SillyTavern || Date.now() - t0 > 3500) && document.body) {
      clearInterval(iv);
      fireInit();
    }
  }, 200);
}

} // end bootHeartEchoUI
})();
