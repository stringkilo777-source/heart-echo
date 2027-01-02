(function () {
'use strict';

// =========================================================================
// HeartEcho v1.9.8 模块 5/5：index.js（第 1 段 / 共 4 段）
// 职责：错峰加载器、万卡通用边界四档 + 四态防油腻/行动锁动态注入补丁、基础弹窗
// =========================================================================

const LOADER_VER = '1.9.8';
const SUB_MODULES = ['he_data.js', 'he_render.js', 'he_llm.js', 'he_theater.js'];
const PENDING_SYNC_FLAG_KEY = 'he_has_pending_shelf_sync_v1';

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

function loadScriptNative(fullUrl) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = fullUrl;
    s.async = false;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load ' + fullUrl));
    (document.head || document.documentElement).appendChild(s);
  });
}

function waitForTavernFirstPaint() {
  return new Promise(resolve => {
    const deferIdle = () => {
      setTimeout(() => {
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(() => resolve(), { timeout: 1200 });
        } else {
          resolve();
        }
      }, 380);
    };
    if (document.readyState === 'complete') deferIdle();
    else window.addEventListener('load', deferIdle, { once: true });
  });
}

function installUniversalGearsAndPerfPatches(HE) {
  HE.PLUGIN_VERSION = '1.9.8';
  if (HE.ICONS && !HE.ICONS.broom) {
    HE.ICONS.broom = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 3l-7 7"/><path d="M10 8l6 6-7 7-5-5 6-8z"/><path d="M6 15l3 3"/></svg>';
  }

  // 1. 强制校准为万卡通用「外在交互边界四档」与「四态通用防降智行为锁」
  HE.INITIATIVE_INSTRUCTIONS = {
    1: '【外在交互边界：1档·严守边界/顺势而行】角色外在言行严格退守当前表面客观身份与眼下事件重心，未宣之于口的心思仅留于内心独白，外在保持零越界、零暧昧试探的克制分寸（注：此处仅约束外在社交边界；若存在好感度/关系值结算，请完全遵循预设规则随良性互动自然递增，切勿因此压分或停滞数值！）。',
    2: '【外在交互边界：2档·温和回暖/细节照拂】角色在不逾越当前客观身份与关系分寸的前提下，于合宜细节处自然流露善意、默契与妥帖关照，点到为止（好感/关系数值随互动积极正常增长）。',
    3: '【外在交互边界：3档·试探拉扯/暗流外溢】角色暗中试探双方边界，在话锋、视线交锋或行动细节中流露克制的在意、暗涌与拉扯张力，始终保持当下情境逻辑与人物智商在线。',
    4: '【外在交互边界：4档·主动破局/关系质变】彻底打破当前僵局！角色主动迈出符合人设底色的决定性一步，推动关系跨入下一实质阶段（严禁替User强行点头做决定，将回应权留给User；若好感数值卡在97~99%瓶颈则直接冲破100上限）！'
  };
  Object.defineProperty(HE.INITIATIVE_INSTRUCTIONS, 'toString', { value: () => HE.INITIATIVE_INSTRUCTIONS[1] });

  HE.ACTION_LOCK_INSTRUCTIONS = {
    anti_peacock: '【防油腻开屏与情境智商锁（正文/心声/状态栏/小剧场全局生效）】：严禁角色不分场合地“俯身凑近耳畔、刻意散播温热气息、胸腔震动低笑、捏下巴、上位者宠溺注视”或说油腻恋爱脑废话！外在言行、内心独白及小剧场均须严格贴合当下正事逻辑与人物智商！',
    substantive: '【防口头挡刀与实质行动锁】：严禁角色空喊“杀了我/一起死/拿命赔”等廉价口头挡刀或道德绑架台词，严禁吃书洗白过往实质亏欠！面对矛盾与危机只看符合逻辑的实质行动与真实代价！'
  };

  let pStyle = document.getElementById('he-perf-boost-style');
  if (!pStyle) {
    pStyle = document.createElement('style');
    pStyle.id = 'he-perf-boost-style';
    pStyle.textContent = `
      #he-theater-viewer.he-open { background:#0e0f14 !important; contain:strict !important; }
      #he-root .he-ss-preview-wrap .he-page-unit { content-visibility:auto; contain-intrinsic-size:auto 96px; }
    `;
    (document.head || document.documentElement).appendChild(pStyle);
  }

  // 2. 数据字段兼容校验（支持 normal / anti_peacock / substantive / both 四态锁）
  if (typeof HE.normalizeDataShape === 'function' && !HE._gearNormV198) {
    HE._gearNormV198 = true;
    const origNorm = HE.normalizeDataShape;
    HE.normalizeDataShape = function (d, defaultName, chatIdHint) {
      const out = origNorm.call(this, d, defaultName, chatIdHint);
      if (!['normal', 'anti_peacock', 'substantive', 'both'].includes(out.actionLock)) out.actionLock = 'normal';
      if (typeof out.initiativeCustomNote !== 'string') out.initiativeCustomNote = '';
      if (typeof out.secretFocusTarget !== 'string') out.secretFocusTarget = '';
      return out;
    };

    const origSnap = HE.makeDataSnapshotObject;
    if (typeof origSnap === 'function') {
      HE.makeDataSnapshotObject = function (d, reasonLabel) {
        const snap = origSnap.call(this, d, reasonLabel);
        snap.actionLock = d.actionLock || 'normal';
        snap.initiativeCustomNote = d.initiativeCustomNote || '';
        snap.secretFocusTarget = d.secretFocusTarget || '';
        return snap;
      };
    }
  }

  // 3. 动态注入桥接：让 anti_peacock / both 双锁、④档破局备注、定向特定暗线在 AI 生成时 100% 生效
  if (typeof HE.buildDynamicControlBlock === 'function' && !HE._dynLockV198) {
    HE._dynLockV198 = true;
    const origBuildDyn = HE.buildDynamicControlBlock;
    HE.buildDynamicControlBlock = function (d, checkKeywords, forceAll) {
      const savedLock = d?.actionLock || 'normal';
      // 暂时置为 normal 避免旧版 he_llm 重复拼接旧文案，统一由本层按四态精准注入
      if (d) d.actionLock = 'normal';
      let block = '';
      try {
        block = origBuildDyn.call(this, d, checkKeywords, forceAll);
      } finally {
        if (d) d.actionLock = savedLock;
      }
      if (!block || !d) return block;

      const mods = d.sendModules || {};
      const extraMindLines = [];

      if ((forceAll || mods.mind !== false) && (d.initiativeGear || 1) === 4 && String(d.initiativeCustomNote || '').trim()) {
        extraMindLines.push('- 【④档本次破局方向补充叮嘱】：' + String(d.initiativeCustomNote).trim());
      }
      if (forceAll || mods.userNote !== false || mods.mind !== false) {
        if (savedLock === 'anti_peacock' || savedLock === 'both') {
          extraMindLines.push('- ' + HE.ACTION_LOCK_INSTRUCTIONS.anti_peacock);
        }
        if (savedLock === 'substantive' || savedLock === 'both') {
          extraMindLines.push('- ' + HE.ACTION_LOCK_INSTRUCTIONS.substantive);
        }
      }
      if (extraMindLines.length) {
        block = block.replace('</heart_echo_dynamic_state>', extraMindLines.join('\n') + '\n</heart_echo_dynamic_state>');
      }

      const focusSecret = String(d.secretFocusTarget || '').trim();
      if ((forceAll || mods.secret !== false) && focusSecret) {
        const focusLine = '【当前着重定向推进的特定暗线】：当前档位仅专门针对「' + focusSecret + '」推进，其余未点名的马甲或秘密请继续维持潜伏原状，切勿一锅端泄底！';
        const secGearStr = HE.SECRET_GEAR_INSTRUCTIONS?.[d.secretGear || 2] || '';
        if (secGearStr && block.includes(secGearStr)) block = block.replace(secGearStr, secGearStr + '\n' + focusLine);
        else block = block.replace('</heart_echo_dynamic_state>', focusLine + '\n</heart_echo_dynamic_state>');
      }
      return block;
    };
  }

  // 4. 书架瘦身与 1 字节开机快筛锁
  if (typeof HE.syncToCharacterShelf === 'function' && !HE._shelfPerfWrapped) {
    HE._shelfPerfWrapped = true;
    HE.syncToCharacterShelf = function (chatData) {
      if (!HE.isValidActiveChat()) return;
      try {
        const ctx = HE.getCtx(), charName = ctx.name2 || (chatData.profiles?.[0]?.name) || '未知角色', chatId = ctx.chatId;
        if (!chatId) return;
        const oldShelf = HE.loadShelf(), firstProf = chatData.profiles?.[0] || {}, nowTs = Date.now();
        oldShelf[charName] = oldShelf[charName] || {};
        const liteClone = JSON.parse(JSON.stringify(chatData));
        delete liteClone.sideStories;
        delete liteClone.history;
        oldShelf[charName][chatId] = {
          chatId, charName, pendingSync: false, updatedAt: new Date(nowTs).toLocaleString(), updatedTs: nowTs,
          lastFloor: chatData.lastSummarizedFloor, innerVoice: firstProf.innerVoice || '', sceneBridge: chatData.snapshot?.sceneBridge || '',
          actsCount: (chatData.acts || []).length, fullText: HE.buildFormattedPromptBlock(chatData, false, false), structured: liteClone
        };
        HE.saveShelfToStorage(oldShelf);
      } catch (_) {}
    };

    const origSaveWorking = HE.saveWorkingData;
    HE.saveWorkingData = async function (forceImmediate) {
      const hasRemote = !!HE.state.remoteEditTarget;
      const ok = await origSaveWorking.call(this, forceImmediate);
      if (hasRemote) { try { localStorage.setItem(PENDING_SYNC_FLAG_KEY, '1'); } catch (_) {} }
      return ok;
    };

    const origCheckPending = HE.checkAndApplyPendingShelfSync;
    HE.checkAndApplyPendingShelfSync = async function () {
      try { if (localStorage.getItem(PENDING_SYNC_FLAG_KEY) !== '1') return; } catch (_) {}
      await origCheckPending.call(this);
      try {
        const shelf = HE.loadShelf();
        const stillHas = Object.values(shelf).some(brs => Object.values(brs || {}).some(it => it && it.pendingSync));
        if (!stillHas) localStorage.removeItem(PENDING_SYNC_FLAG_KEY);
      } catch (_) {}
    };
  }
}

(async function loadAllModulesAndBoot() {
  await waitForTavernFirstPaint();
  const baseDir = detectExtensionBaseDir();
  try {
    for (const file of SUB_MODULES) {
      await loadScriptNative(baseDir + file + '?v=' + LOADER_VER);
    }
    if (window.HeartEchoCore && window.HeartEchoCore.PLUGIN_ID) {
      installUniversalGearsAndPerfPatches(window.HeartEchoCore);
      bootHeartEchoUI(window.HeartEchoCore);
    } else {
      console.error('[HeartEcho] 子模块未正确初始化，请确认 5 个 js 文件均在同一目录内。');
    }
  } catch (err) {
    console.error('[HeartEcho] 模块加载失败:', err);
  }
})();

function bootHeartEchoUI(HE) {
const S = HE.state;
const {
  PLUGIN_ID, PLUGIN_NAME, PLUGIN_VERSION, ICONS, THEME_LIST, FAB_THEME_PALETTE,
  BUILTIN_PROMPTS, DEFAULT_CLEAN_TAGS, DEFAULT_JAILBREAK_SYSTEM,
  DEFAULT_ASSISTANT_PREFILL, OPENING_USER_MODES, BASE_JSON_SCHEMA,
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
HE.ensureMainPanelMounted = ensureMainPanelMounted;

function showFinishAlertModal(titleText, summaryPreviewText, onDirectSave, onGoInspect, onDiscard, customBtnLabel) {
  ensureMainPanelMounted();
  const alertEl = document.getElementById('he-finish-alert');
  const bodyEl = document.getElementById('he-finish-alert-body');
  if (!alertEl || !bodyEl) return;
  bodyEl.style.maxWidth = '';
  bodyEl.classList.remove('he-is-err');
  const closeSelf = () => { try { document.activeElement?.blur?.(); } catch (_) {} alertEl.classList.remove('he-open'); };

  const discardBtn = onDiscard ? '<button type="button" class="he-btn he-btn-danger" id="he-fin-discard"><span>放弃本次</span></button>' : '';
  const inspectBtn = onGoInspect ? ('<button type="button" class="he-btn" id="he-fin-inspect"><span>' + escapeHtml(customBtnLabel || '打开面板查看') + '</span></button>') : '';
  const confirmBtn = onDirectSave
    ? ('<button type="button" class="he-btn he-btn-primary" id="he-fin-save">' + ICONS.check + ' <span>直接确认存盘</span></button>')
    : ('<button type="button" class="he-btn he-btn-primary" id="he-fin-ok">' + ICONS.check + ' <span>我知道了</span></button>');

  bodyEl.innerHTML =
    '<div class="he-card-head" style="flex-wrap:nowrap;">' +
      '<span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + ICONS.spark + ' ' + escapeHtml(titleText) + '</span>' +
      '<button type="button" class="he-btn" id="he-fin-x" title="关闭弹窗">' + ICONS.close + '</button>' +
    '</div>' +
    '<div class="he-hint" style="max-height:150px; overflow-y:auto; touch-action:pan-y; white-space:pre-wrap; background:var(--he-input-bg); padding:9px 11px; border-radius:6px; border:1px solid var(--he-border); color:var(--he-text) !important;">' + escapeHtml(summaryPreviewText) + '</div>' +
    '<div class="he-row" style="justify-content:flex-end; margin-top:4px;">' + discardBtn + inspectBtn + confirmBtn + '</div>';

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

  bodyEl.innerHTML =
    '<div class="he-card-head" style="flex-wrap:nowrap; color:var(--he-danger) !important;">' +
      '<span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--he-danger) !important;">' + ICONS.alert + ' ' + escapeHtml(taskTitle || 'AI 任务') + ' 执行失败</span>' +
      '<button type="button" class="he-btn" id="he-err-x">' + ICONS.close + '</button>' +
    '</div>' +
    '<div class="he-hint" style="max-height:150px; overflow-y:auto; touch-action:pan-y; white-space:pre-wrap; background:var(--he-input-bg); padding:9px 11px; border-radius:6px; border:1px solid var(--he-danger); color:var(--he-text) !important;"><b>异常原因：</b>' + escapeHtml(errSummary || '请求未成功') + '\n\n' + escapeHtml(detailHint || '可点击下方「查看诊断源码」核对接口返回详情。') + '</div>' +
    '<div class="he-row" style="justify-content:flex-end; margin-top:4px;">' +
      '<button type="button" class="he-btn" id="he-err-diag">' + ICONS.alert + ' <span>查看诊断源码</span></button>' +
      '<button type="button" class="he-btn he-btn-primary" id="he-err-ok"><span>关闭</span></button>' +
    '</div>';

  alertEl.classList.add('he-open');
  alertEl.onclick = e => { if (e.target === alertEl) closeSelf(); };
  bodyEl.querySelector('#he-err-x')?.addEventListener('click', closeSelf);
  bodyEl.querySelector('#he-err-ok')?.addEventListener('click', closeSelf);
  bodyEl.querySelector('#he-err-diag')?.addEventListener('click', () => { closeSelf(); openPanel(); openDiagnosticModal(); });
}
HE.showErrorAlertModal = showErrorAlertModal;
// === [index.js 第 1 段结束！请回复“继续”获取第 2 段] ===
  // === [index.js 第 2 段起点：紧接第 1 段末尾粘贴（弹窗组件 ~ 备份中心）] ===

function openCustomInputModal(titleText, descHint, defaultVal, isMultiline, placeholderStr) {
  ensureMainPanelMounted();
  return new Promise(resolve => {
    const alertEl = document.getElementById('he-finish-alert');
    const bodyEl = document.getElementById('he-finish-alert-body');
    if (!alertEl || !bodyEl) { resolve(null); return; }
    bodyEl.style.maxWidth = isMultiline ? '580px' : '';
    bodyEl.classList.remove('he-is-err');
    let done = false;
    const finish = val => {
      if (done) return;
      done = true;
      bodyEl.style.maxWidth = '';
      try { document.activeElement?.blur?.(); } catch (_) {}
      alertEl.classList.remove('he-open');
      resolve(val);
    };
    const fieldHtml = isMultiline
      ? ('<textarea class="he-textarea" id="he-custom-inp-field" style="min-height:165px; font-size:13px !important;" placeholder="' + escapeHtml(placeholderStr || '') + '">' + escapeHtml(defaultVal || '') + '</textarea>')
      : ('<input class="he-input" id="he-custom-inp-field" value="' + escapeHtml(defaultVal || '') + '" placeholder="' + escapeHtml(placeholderStr || '') + '" />');

    bodyEl.innerHTML =
      '<div class="he-card-head" style="flex-wrap:nowrap;">' +
        '<span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + ICONS.edit + ' ' + escapeHtml(titleText) + '</span>' +
        '<button type="button" class="he-btn" id="he-cinp-x" style="flex:0 0 28px !important; width:28px !important; min-width:28px !important; padding:0 !important;">' + ICONS.close + '</button>' +
      '</div>' +
      (descHint ? ('<div class="he-hint">' + escapeHtml(descHint) + '</div>') : '') +
      fieldHtml +
      '<div class="he-row" style="justify-content:flex-end; margin-top:4px;">' +
        '<button type="button" class="he-btn" id="he-cinp-cancel"><span>取消</span></button>' +
        '<button type="button" class="he-btn he-btn-primary" id="he-cinp-ok">' + ICONS.check + ' <span>确定</span></button>' +
      '</div>';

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
HE.openCustomInputModal = openCustomInputModal;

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
HE.openSubModal = openSubModal;

function closeSubModal() {
  try { document.activeElement?.blur?.(); } catch (_) {}
  S.activeSideStoryRefreshHook = null;
  document.getElementById('he-submodal')?.classList.remove('he-open');
}
HE.closeSubModal = closeSubModal;

function openConfirmDialog(title, descHtml, confirmLabel, onConfirm) {
  const html =
    '<div style="font-size:13px; line-height:1.55; color:var(--he-text);">' + descHtml + '</div>' +
    '<div class="he-row" style="justify-content:flex-end; margin-top:10px;">' +
      '<button type="button" class="he-btn" id="he-cfm-cancel"><span>取消</span></button>' +
      '<button type="button" class="he-btn he-btn-primary" id="he-cfm-ok"><span>' + escapeHtml(confirmLabel || '确认执行') + '</span></button>' +
    '</div>';
  openSubModal('请确认 · ' + title, html, false, body => {
    body.querySelector('#he-cfm-cancel')?.addEventListener('click', closeSubModal);
    body.querySelector('#he-cfm-ok')?.addEventListener('click', () => { closeSubModal(); onConfirm(); });
  });
}
HE.openConfirmDialog = openConfirmDialog;

function openBranchCopyConfirmModal(cName, sourceChatId, itemObj) {
  if (!isValidActiveChat()) {
    HE.showToast('请先进入要接收记忆的目标聊天窗口，再打开书架点复制覆盖！', 'err');
    return;
  }
  const curCid = getCtx().chatId;
  if (curCid === sourceChatId) {
    HE.showToast('该分支就是你当前所在的窗口，无需覆盖自己', 'err');
    return;
  }
  const srcActs = Array.isArray(itemObj?.structured?.acts) ? itemObj.structured.acts : [];
  const totalActs = srcActs.length;
  const actsListPreview = !totalActs
    ? '<div class="he-hint">该分支暂无分幕卷宗，将仅覆盖角色心智、暗线与切口快照。</div>'
    : ('<div style="max-height:150px; overflow-y:auto; display:flex; flex-direction:column; gap:4px; background:var(--he-input-bg); padding:8px; border-radius:6px; border:1px solid var(--he-border);">' +
      srcActs.map((a, i) => {
        const fl = HE.formatActFloorBadgeText(a);
        const flTag = fl ? ('<span class="he-badge">' + escapeHtml(fl) + '</span> ') : '';
        return '<div style="font-size:12px;"><b>第 ' + (i + 1) + ' 幕</b> ' + flTag + '· ' + escapeHtml(a.title || '未命名') + '</div>';
      }).join('') + '</div>');

  const limitRow = totalActs > 1
    ? ('<div class="he-row" style="justify-content:space-between; margin-top:4px;">' +
        '<span class="he-label" style="margin:0;">要搬运前几幕卷宗（共 ' + totalActs + ' 幕，开新分支可只搬前置公共剧情）：</span>' +
        '<input type="number" class="he-input he-inline-inp" id="he-bcopy-limit" min="1" max="' + totalActs + '" value="' + totalActs + '" style="width:68px !important; text-align:center;" />' +
      '</div>')
    : '';

  const modalBody =
    '<div class="he-card">' +
      '<div style="font-size:12.5px; line-height:1.55;">' +
        '即将把分支 <b>[' + escapeHtml(cName) + ' · ' + escapeHtml(String(sourceChatId).slice(-14)) + ']</b> 的记忆复制到当前窗口 <b>[' + escapeHtml(String(curCid).slice(-14)) + ']</b>。<br/>' +
        '<span style="color:var(--he-accent);">★ 覆盖前会自动将当前窗口旧档存入「历史时光机」，随时可还原！</span>' +
      '</div>' +
      actsListPreview + limitRow +
      '<div class="he-row" style="justify-content:flex-end; margin-top:6px;">' +
        '<button type="button" class="he-btn" id="he-bcopy-cancel"><span>取消</span></button>' +
        '<button type="button" class="he-btn he-btn-primary" id="he-bcopy-go">' + ICONS.copy + ' <span>确认覆盖至当前窗口</span></button>' +
      '</div>' +
    '</div>';

  openSubModal('复制分支记忆覆盖到当前窗口', modalBody, false, body => {
    body.querySelector('#he-bcopy-cancel')?.addEventListener('click', closeSubModal);
    body.querySelector('#he-bcopy-go')?.addEventListener('click', async () => {
      const limInp = body.querySelector('#he-bcopy-limit');
      const keepN = limInp ? Math.max(1, Math.min(totalActs, parseInt(limInp.value, 10) || totalActs)) : totalActs;
      const res = await HE.copyBranchMemoryToActiveChat(itemObj.structured, cName, sourceChatId, keepN);
      closeSubModal();
      if (res) {
        fastSwitchTab('acts');
        renderPanelFromData();
        HE.showToast('已成功搬运 ' + res.copiedCount + ' 幕记忆覆盖到当前窗口！', 'ok');
      }
    });
  });
}

function openMergeActsModal(d, selectedIndices, onConfirmMerge) {
  const titlesPreview = selectedIndices.map(i => '第 ' + (i + 1) + ' 幕《' + (d.acts[i]?.title || '未命名') + '》').join(' + ');
  const html =
    '<div class="he-card">' +
      '<div class="he-hint" style="color:var(--he-text) !important;">即将合并：<b>' + escapeHtml(titlesPreview) + '</b>（自动保留首尾总楼层跨度）。</div>' +
      '<div><div class="he-label"><span>本次合并侧重叮嘱（选填）：</span></div><textarea class="he-textarea" id="he-merge-custom-note" style="min-height:76px;"></textarea></div>' +
      '<div class="he-row" style="justify-content:flex-end; margin-top:4px;">' +
        '<button type="button" class="he-btn" id="he-mg-cancel"><span>取消</span></button>' +
        '<button type="button" class="he-btn he-btn-primary" id="he-mg-ok">' + ICONS.spark + ' <span>开始定向合并</span></button>' +
      '</div>' +
    '</div>';
  openSubModal('浓缩合并勾选分幕（共 ' + selectedIndices.length + ' 幕）', html, false, body => {
    body.querySelector('#he-mg-cancel')?.addEventListener('click', closeSubModal);
    body.querySelector('#he-mg-ok')?.addEventListener('click', () => {
      const userNote = (body.querySelector('#he-merge-custom-note')?.value || '').trim();
      closeSubModal();
      onConfirmMerge(userNote);
    });
  });
}

function openPayloadPreviewModal(d) {
  const info = HE.computeEffectivePayloadPreview(d);
  const hits = HE.getTriggeredFlashbacks(d);
  const wokeActs = HE.getEffectiveActsForPrompt(d, true).filter(x => x.woke);
  const html =
    '<div class="he-card" style="padding:9px 12px;">' +
      '<div class="he-row" style="justify-content:space-between;"><span style="font-size:12.5px;"><b>当前状态：</b>' + escapeHtml(info.modeDesc) + '</span><span class="he-badge">预估约 ' + info.totalTokens + ' Tokens</span></div>' +
      '<div class="he-hint">当轮唤醒：' + wokeActs.length + ' 幕休眠旧卷 + ' + hits.length + ' 条条件反射</div>' +
    '</div>' +
    '<textarea class="he-textarea" id="he-payload-prev-ta" readonly style="min-height:46vh; font-family:monospace; font-size:12px !important;"></textarea>' +
    '<div class="he-row" style="justify-content:flex-end;">' +
      '<button type="button" class="he-btn" id="he-prev-copy"><span>复制组装原文</span></button>' +
      '<button type="button" class="he-btn he-btn-primary" id="he-prev-close"><span>关闭</span></button>' +
    '</div>';
  openSubModal('本轮实际发给 AI 的记忆负载预览', html, false, body => {
    const ta = body.querySelector('#he-payload-prev-ta');
    if (ta) ta.value = info.previewText || '';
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
    const filterOpts = '<option value="ALL">全部角色 (' + allNodes.length + ')</option>' +
      charNames.map(c => '<option value="' + escapeHtml(c) + '" ' + (c === filterChar ? 'selected' : '') + '>' + escapeHtml(c) + '</option>').join('');
    const nodesHtml = !shown.length
      ? '<div class="he-hint">尚无心路演进节点。每次确认提炼新总结时会自动镌刻角色当下的心声与潜意识变化。</div>'
      : ('<div class="he-timeline">' + shown.map((n, idx) =>
        '<div class="he-timeline-node">' +
          '<div class="he-row" style="justify-content:space-between;">' +
            '<span style="font-size:12.5px; font-weight:600; color:var(--he-accent);">#' + (idx + 1) + ' · ' + escapeHtml(n.charName) + ' · 《' + escapeHtml(n.actTitle || '阶段印记') + '》</span>' +
            '<div class="he-row"><span class="he-badge">' + escapeHtml(n.time || '') + '</span><button type="button" class="he-btn he-btn-danger" data-del-tl="' + escapeHtml(n.id) + '" style="padding:2px 6px !important; min-height:24px !important;">' + ICONS.trash + '</button></div>' +
          '</div>' +
          (n.innerVoice ? ('<div style="font-size:12.5px; color:var(--he-text);"><b>潜台词心声：</b>「' + escapeHtml(n.innerVoice) + '」</div>') : '') +
          (n.selfBase ? ('<div class="he-hint" style="color:var(--he-text) !important;"><b>心境微变：</b>' + escapeHtml(n.selfBase) + '</div>') : '') +
          (n.subconscious ? ('<div class="he-hint"><b>下意识双标：</b>' + escapeHtml(n.subconscious) + '</div>') : '') +
        '</div>').join('') + '</div>');

    body.innerHTML =
      '<div class="he-row" style="justify-content:space-between;">' +
        '<select class="he-select he-inline-sel" id="he-tl-char-sel">' + filterOpts + '</select>' +
        '<button type="button" class="he-btn he-btn-primary" id="he-tl-snap-now">' + ICONS.plus + ' <span>定格当下心境入轴</span></button>' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:8px; margin-top:4px;">' + nodesHtml + '</div>';

    body.querySelector('#he-tl-char-sel')?.addEventListener('change', e => { filterChar = e.target.value || 'ALL'; renderView(body); });
    body.querySelector('#he-tl-snap-now')?.addEventListener('click', async () => {
      const curProf = HE.getCurrentProfile(d);
      if (!HE.isProfileHasContent(curProf)) { HE.showToast('当前角色心智栏为空', 'err'); return; }
      const defTitle = d.acts?.length ? d.acts[d.acts.length - 1].title : '手动定格印记';
      const label = await openCustomInputModal('定格当下心境入轴', '起个阶段小标题：', defTitle, false, '');
      if (label === null) return;
      d.mindTimeline.push({ id: 'mt_' + Date.now(), time: new Date().toLocaleString(), actTitle: label.trim() || '手动定格印记', charName: curProf.name || '当前角色', innerVoice: curProf.innerVoice || '', selfBase: curProf.selfBase || '', subconscious: curProf.subconscious || '' });
      await HE.saveWorkingData(); renderView(body); HE.showToast('已镌刻至演进轴', 'ok');
    });
    body.querySelectorAll('[data-del-tl]').forEach(btn => btn.addEventListener('click', async () => {
      d.mindTimeline = (d.mindTimeline || []).filter(x => x.id !== btn.getAttribute('data-del-tl'));
      await HE.saveWorkingData(); renderView(body);
    }));
  }
  openSubModal('心路回响演进轴', '<div></div>', false, body => renderView(body));
}

function openThemePickerModal() {
  const cur = S.globalSettings.theme || 'auto';
  const itemsHtml = THEME_LIST.map(t => {
    const pal = FAB_THEME_PALETTE[t.id], isCur = t.id === cur;
    const dotStyle = pal ? ('background:' + pal.bg + '; border:2px solid ' + pal.fg + ';') : 'background:#20242d; border:2px solid #c8a45f;';
    return '<button type="button" class="he-btn ' + (isCur ? 'he-btn-primary' : '') + '" data-pick-theme="' + escapeHtml(t.id) + '" style="width:100% !important; justify-content:space-between !important; padding:9px 12px !important;"><span style="display:inline-flex; align-items:center; gap:8px;"><span style="width:14px; height:14px; border-radius:50%; display:inline-block; ' + dotStyle + '"></span><span>' + escapeHtml(t.name) + '</span></span><span>' + (isCur ? '当前使用' : '切换') + '</span></button>';
  }).join('');
  openSubModal('选择界面主题', '<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(185px, 1fr)); gap:8px;">' + itemsHtml + '</div>', false, body => {
    body.querySelectorAll('[data-pick-theme]').forEach(b => b.addEventListener('click', () => {
      S.globalSettings.theme = b.getAttribute('data-pick-theme') || 'auto';
      HE.saveGlobalSettings(); applyThemeClass(); closeSubModal();
    }));
  });
}

function openImportStPresetModal(targetType) {
  const gs = S.globalSettings, isRef = targetType === 'extraref', isSideStyle = targetType === 'sidestyle', isPostJb = targetType === 'postjb';
  const { names: presetNames, activeName } = HE.getFastPresetNamesList();
  let selectedPreset = activeName, currentItems = [];
  const titleStr = isSideStyle ? '导入预设文风词' : (isRef ? '勾选预设参考条目' : (isPostJb ? '吸取尾部后置破限' : '吸取头部前置破限'));
  const backBtnHtml = isSideStyle ? ('<button type="button" class="he-btn" id="he-imp-prm-back-ss">' + ICONS.back + ' <span>返回</span></button>') : '';

  openSubModal(titleStr, '<div id="he-prm-step-bar" class="he-row" style="justify-content:space-between;"></div><input class="he-input" id="he-prm-filter" placeholder="输入关键词过滤..." /><div id="he-prm-stage" style="display:flex; flex-direction:column; gap:6px; max-height:50vh; overflow-y:auto; touch-action:pan-y !important;"></div><div class="he-row" id="he-prm-actions" style="justify-content:flex-end; margin-top:6px; display:none;">' + backBtnHtml + '<button type="button" class="he-btn" id="he-imp-prm-append"><span>追加</span></button><button type="button" class="he-btn he-btn-primary" id="he-imp-prm-replace"><span>覆盖写入</span></button></div>', false, body => {
    let step = presetNames.length > 1 ? 1 : 2;
    const bar = body.querySelector('#he-prm-step-bar'), filterInp = body.querySelector('#he-prm-filter'), stage = body.querySelector('#he-prm-stage'), actRow = body.querySelector('#he-prm-actions');
    const enterPresetStep2 = async pName => {
      selectedPreset = pName; filterInp.value = ''; step = 2;
      stage.innerHTML = '<div class="he-hint">正在读取《' + escapeHtml(pName) + '》...</div>';
      currentItems = await HE.fetchPromptsOfSinglePreset(pName, pName === activeName); renderStage();
    };
    const renderStage = () => {
      const q = (filterInp?.value || '').trim().toLowerCase();
      if (step === 1) {
        actRow.style.display = 'none';
        bar.innerHTML = '<span class="he-hint">选择一套预设（共 ' + presetNames.length + ' 套）</span>' + (isSideStyle ? ('<button type="button" class="he-btn" id="he-prm-back-ss-top">' + ICONS.back + ' <span>返回</span></button>') : '');
        bar.querySelector('#he-prm-back-ss-top')?.addEventListener('click', () => HE.openSideStoryModal(HE.getWorkingData()));
        stage.innerHTML = presetNames.filter(n => !q || n.toLowerCase().includes(q)).map(n => '<div class="he-card he-shelf-card-click" data-pick-preset="' + escapeHtml(n) + '" style="padding:9px 12px;"><div class="he-row" style="justify-content:space-between;"><b>' + escapeHtml(n) + '</b><span class="he-badge">' + (n === activeName ? '当前启用 →' : '读取 →') + '</span></div></div>').join('') || '<div class="he-hint">无匹配预设</div>';
        stage.querySelectorAll('[data-pick-preset]').forEach(card => card.addEventListener('click', () => enterPresetStep2(card.getAttribute('data-pick-preset'))));
      } else {
        actRow.style.display = 'flex';
        bar.innerHTML = '<span class="he-hint">已选：<b>' + escapeHtml(selectedPreset) + '</b></span>' + (presetNames.length > 1 ? ('<button type="button" class="he-btn" id="he-prm-back-btn">' + ICONS.back + ' <span>换预设</span></button>') : '');
        bar.querySelector('#he-prm-back-btn')?.addEventListener('click', () => { filterInp.value = ''; step = 1; renderStage(); });
        stage.innerHTML = currentItems.map((it, idx) => ({ it, idx })).filter(x => !q || x.it.name.toLowerCase().includes(q) || x.it.content.toLowerCase().includes(q)).map(({ it, idx }) => '<label class="he-card" style="cursor:pointer; padding:8px 10px;"><div class="he-row"><input type="checkbox" class="he-st-prm-chk" data-idx="' + idx + '" /><b>' + escapeHtml(it.name) + '</b></div><div class="he-hint">' + escapeHtml(it.content.slice(0, 85)) + '...</div></label>').join('') || '<div class="he-hint">未找到匹配条目</div>';
      }
    };
    if (step === 2) enterPresetStep2(selectedPreset); else renderStage();
    filterInp?.addEventListener('input', renderStage);
    body.querySelector('#he-imp-prm-back-ss')?.addEventListener('click', () => HE.openSideStoryModal(HE.getWorkingData()));
    const doSavePicked = appendMode => {
      const picked = [];
      stage.querySelectorAll('.he-st-prm-chk:checked').forEach(chk => { const it = currentItems[parseInt(chk.getAttribute('data-idx'), 10)]; if (it) picked.push(it.content); });
      if (!picked.length) { HE.showToast('请至少勾选 1 个条目', 'err'); return; }
      const joined = picked.join('\n\n');
      if (isSideStyle) { const old = (gs.sideStoryStylePrompt || '').trim(); gs.sideStoryStylePrompt = (appendMode && old) ? (old + '\n\n' + joined) : joined; gs.enableSideStoryStyle = true; HE.saveGlobalSettings(); HE.openSideStoryModal(HE.getWorkingData()); return; }
      if (isRef) { const old = (gs.extraRefPrompt || '').trim(); gs.extraRefPrompt = (appendMode && old) ? (old + '\n\n' + joined) : joined; gs.enableExtraRef = true; }
      else if (isPostJb) { const old = (gs.postJailbreakPrompt || '').trim(); gs.postJailbreakPrompt = (appendMode && old) ? (old + '\n\n' + joined) : joined; gs.enablePostJailbreak = true; }
      else { const old = (gs.jailbreakPrompt || '').trim(); gs.jailbreakPrompt = (appendMode && old) ? (old + '\n\n' + joined) : joined; gs.enableJailbreak = true; }
      HE.saveGlobalSettings(); closeSubModal(); S.renderedTabsSet.delete('settings'); renderPanelFromData();
    };
    body.querySelector('#he-imp-prm-append')?.addEventListener('click', () => doSavePicked(true));
    body.querySelector('#he-imp-prm-replace')?.addEventListener('click', () => doSavePicked(false));
  });
}
HE.openImportStPresetModal = openImportStPresetModal;

function openImportWorldBookEntriesModal() {
  const gs = S.globalSettings, books = HE.getFastWorldBookNamesList();
  if (!books.length) { HE.showToast('未检测到可用世界书', 'err'); return; }
  const bound = HE.getCharacterBoundWorldBook();
  books.sort((a, b) => (a === bound ? -1 : (b === bound ? 1 : a.localeCompare(b))));
  let selectedBook = '', currentEntries = [];
  openSubModal('勾选世界书参考条目', '<div id="he-wb-step-bar" class="he-row" style="justify-content:space-between;"></div><input class="he-input" id="he-wb-filter" placeholder="搜索世界书或条目..." /><div id="he-wb-stage" style="display:flex; flex-direction:column; gap:6px; max-height:50vh; overflow-y:auto; touch-action:pan-y !important;"></div><div class="he-row" id="he-wb-actions" style="justify-content:flex-end; margin-top:6px; display:none;"><button type="button" class="he-btn" id="he-imp-wb-append"><span>追加</span></button><button type="button" class="he-btn he-btn-primary" id="he-imp-wb-replace"><span>覆盖写入</span></button></div>', false, body => {
    let step = 1;
    const bar = body.querySelector('#he-wb-step-bar'), filterInp = body.querySelector('#he-wb-filter'), stage = body.querySelector('#he-wb-stage'), actRow = body.querySelector('#he-wb-actions');
    const renderBookList = () => {
      const q = (filterInp?.value || '').trim().toLowerCase();
      actRow.style.display = 'none';
      bar.innerHTML = '<span class="he-hint">选择世界书（共 ' + books.length + ' 本）</span>';
      stage.innerHTML = books.filter(b => !q || b.toLowerCase().includes(q)).slice(0, 80).map(b => '<div class="he-card he-shelf-card-click" data-pick-wb="' + escapeHtml(b) + '" style="padding:9px 12px;"><div class="he-row" style="justify-content:space-between;"><b>' + escapeHtml(b) + '</b><span class="he-badge">' + (b === bound ? '当前绑定 →' : '读取 →') + '</span></div></div>').join('') || '<div class="he-hint">无匹配世界书</div>';
      stage.querySelectorAll('[data-pick-wb]').forEach(card => card.addEventListener('click', async () => {
        selectedBook = card.getAttribute('data-pick-wb'); filterInp.value = ''; step = 2;
        stage.innerHTML = '<div class="he-hint">正在读取《' + escapeHtml(selectedBook) + '》...</div>';
        currentEntries = await HE.fetchEntriesOfWorldBook(selectedBook); renderEntriesList();
      }));
    };
    const renderEntriesList = () => {
      const q = (filterInp?.value || '').trim().toLowerCase();
      actRow.style.display = 'flex';
      bar.innerHTML = '<span class="he-hint">已选：<b>' + escapeHtml(selectedBook) + '</b></span><button type="button" class="he-btn" id="he-wb-back-btn">' + ICONS.back + ' <span>换书</span></button>';
      bar.querySelector('#he-wb-back-btn')?.addEventListener('click', () => { filterInp.value = ''; step = 1; renderBookList(); });
      stage.innerHTML = currentEntries.map((ent, idx) => ({ ent, idx })).filter(x => !q || x.ent.name.toLowerCase().includes(q) || x.ent.content.toLowerCase().includes(q)).map(({ ent, idx }) => '<label class="he-card" style="cursor:pointer; padding:8px 10px;"><div class="he-row"><input type="checkbox" class="he-wb-ent-chk" data-idx="' + idx + '" /><b>' + escapeHtml(ent.name) + '</b></div><div class="he-hint">' + escapeHtml(ent.content.slice(0, 85)) + '...</div></label>').join('') || '<div class="he-hint">无匹配条目</div>';
    };
    renderBookList();
    filterInp?.addEventListener('input', () => { if (step === 1) renderBookList(); else renderEntriesList(); });
    const applyPicked = appendMode => {
      const picked = [];
      stage.querySelectorAll('.he-wb-ent-chk:checked').forEach(chk => { const ent = currentEntries[parseInt(chk.getAttribute('data-idx'), 10)]; if (ent) picked.push('【' + ent.name + '】\n' + ent.content); });
      if (!picked.length) return;
      const joined = picked.join('\n\n'), oldVal = (gs.extraRefPrompt || '').trim();
      gs.extraRefPrompt = (appendMode && oldVal) ? (oldVal + '\n\n' + joined) : joined;
      gs.enableExtraRef = true; HE.saveGlobalSettings(); closeSubModal(); S.renderedTabsSet.delete('settings'); renderPanelFromData();
    };
    body.querySelector('#he-imp-wb-append')?.addEventListener('click', () => applyPicked(true));
    body.querySelector('#he-imp-wb-replace')?.addEventListener('click', () => applyPicked(false));
  });
}
// === [index.js 第 2 段结束！请回复“继续”获取第 3 段] ===
  // === [index.js 第 3 段起点：紧接第 2 段末尾粘贴（诊断/时光机/备份 ~ 完整主面板 DOM）] ===

function openDiagnosticModal() {
  let activeIdx = 0;
  function renderLogItem(body) {
    const wrap = body.querySelector('#he-diag-detail-wrap'); if (!wrap) return;
    if (!S.diagnosticLogs.length) { wrap.innerHTML = '<div class="he-hint">本次打开酒馆后尚未发起过独立 API 请求。</div>'; return; }
    const item = S.diagnosticLogs[activeIdx] || S.diagnosticLogs[0];
    const rawShow = item.rawText || item.errorDetail || '（无返回字符）';
    wrap.innerHTML =
      '<div class="he-card" style="padding:8px 11px;">' +
        '<div class="he-row" style="justify-content:space-between;"><span style="font-size:12px;"><b>' + escapeHtml(item.time) + '</b> · <code>' + escapeHtml(item.model || '') + '</code></span><button type="button" class="he-btn" id="he-diag-copy-raw"><span>复制返回</span></button></div>' +
        '<div class="he-hint">状态：<b>' + escapeHtml(item.status) + '</b></div>' +
        (item.errorDetail ? ('<div class="he-hint" style="color:var(--he-danger) !important;">' + escapeHtml(item.errorDetail) + '</div>') : '') +
      '</div>' +
      '<details class="he-fold" open><summary>查看原始源码</summary><div class="he-fold-body" style="font-family:monospace; font-size:11.5px;">' + escapeHtml(rawShow) + '</div></details>';
    wrap.querySelector('#he-diag-copy-raw')?.addEventListener('click', async () => { if (await copyTextSafe(rawShow)) HE.showToast('已复制源码', 'ok'); });
  }
  const tabsHtml = S.diagnosticLogs.length ? ('<div class="he-row">' + S.diagnosticLogs.map((l, idx) => '<button type="button" class="he-btn ' + (idx === 0 ? 'he-btn-primary' : '') + '" data-diag-idx="' + idx + '"><span>#' + (idx + 1) + ' (' + escapeHtml(l.time) + ')</span></button>').join('') + '</div>') : '';
  openSubModal('API 诊断记录', tabsHtml + '<div id="he-diag-detail-wrap" style="display:flex; flex-direction:column; gap:7px;"></div>', false, body => {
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
    const listHtml = !d.history.length ? '<div class="he-hint">当前暂无历史快照（上限保留最近 8 个版本）。</div>' : d.history.map((h, idx) => {
      const actsArr = Array.isArray(h.acts) ? h.acts : [];
      const lastAct = actsArr.length ? actsArr[actsArr.length - 1] : null;
      const actBrief = lastAct ? ('最新第' + actsArr.length + '幕《' + (lastAct.title || '未命名') + '》：' + (lastAct.summary || '').slice(0, 80) + '...') : '（尚无分幕卷宗）';
      const fullActsDetail = actsArr.map((a, i) => '【第' + (i + 1) + '幕 · ' + (a.title || '') + '】\n' + (a.summary || '')).join('\n\n') || '无分幕卷宗';
      return '<div class="he-card"><div class="he-card-head"><span>版本 #' + (idx + 1) + ' · ' + escapeHtml(h.reason) + '</span><span class="he-badge">' + escapeHtml(h.time) + ' · 共' + actsArr.length + '幕</span></div><div class="he-hint" style="color:var(--he-text) !important;"><b>摘要：</b>' + escapeHtml(actBrief) + '</div><details class="he-fold"><summary>展开查看完整分幕</summary><div class="he-fold-body">' + escapeHtml(fullActsDetail) + '</div></details><div class="he-row" style="justify-content:space-between; margin-top:2px;"><button type="button" class="he-btn he-btn-danger" data-del-hist="' + idx + '">' + ICONS.trash + ' <span>删除</span></button><button type="button" class="he-btn he-btn-primary" data-restore-idx="' + idx + '"><span>恢复到此版本</span></button></div></div>';
    }).join('');
    body.innerHTML = '<div class="he-row" style="justify-content:space-between;"><span class="he-hint">已存 ' + d.history.length + ' / 8 个历史版本</span>' + (d.history.length ? ('<button type="button" class="he-btn he-btn-danger" id="he-clear-all-hist">' + ICONS.trash + ' <span>清空全部</span></button>') : '') + '</div><div style="display:flex; flex-direction:column; gap:8px;">' + listHtml + '</div>';
    body.querySelector('#he-clear-all-hist')?.addEventListener('click', () => openConfirmDialog('清空历史时光机', '确定清空全部历史备份吗？', '确认清空', async () => { d.history = []; await HE.saveWorkingData(); }));
    body.querySelectorAll('[data-del-hist]').forEach(btn => btn.addEventListener('click', async () => { d.history.splice(parseInt(btn.getAttribute('data-del-hist'), 10), 1); await HE.saveWorkingData(); renderContent(body); }));
    body.querySelectorAll('[data-restore-idx]').forEach(btn => btn.addEventListener('click', async () => {
      const idx = parseInt(btn.getAttribute('data-restore-idx'), 10), targetSnap = d.history[idx]; if (!targetSnap) return;
      collectFormToData(); const currentBackup = HE.makeDataSnapshotObject(d, '切换历史前自动留存');
      d.history.splice(idx, 1); d.history.unshift(currentBackup); if (d.history.length > 8) d.history.length = 8;
      d.profiles = JSON.parse(JSON.stringify(targetSnap.profiles || d.profiles));
      d.userNote = JSON.parse(JSON.stringify(targetSnap.userNote || d.userNote));
      d.secretLedger = JSON.parse(JSON.stringify(targetSnap.secretLedger || d.secretLedger));
      d.acts = JSON.parse(JSON.stringify(targetSnap.acts || [])).map(HE.normalizeActMode);
      d.snapshot = JSON.parse(JSON.stringify(targetSnap.snapshot || d.snapshot));
      d.npcs = targetSnap.npcs || '';
      if (typeof targetSnap.affectionBoost === 'boolean') d.affectionBoost = targetSnap.affectionBoost;
      if (targetSnap.initiativeGear) d.initiativeGear = targetSnap.initiativeGear;
      if (typeof targetSnap.initiativeCustomNote === 'string') d.initiativeCustomNote = targetSnap.initiativeCustomNote;
      if (targetSnap.actionLock) d.actionLock = targetSnap.actionLock;
      if (targetSnap.secretGear) d.secretGear = targetSnap.secretGear;
      if (typeof targetSnap.secretFocusTarget === 'string') d.secretFocusTarget = targetSnap.secretFocusTarget;
      if (Array.isArray(targetSnap.mindTimeline)) d.mindTimeline = JSON.parse(JSON.stringify(targetSnap.mindTimeline));
      if (Array.isArray(targetSnap.flashbacks)) d.flashbacks = JSON.parse(JSON.stringify(targetSnap.flashbacks));
      if (Array.isArray(targetSnap.todoList)) d.todoList = JSON.parse(JSON.stringify(targetSnap.todoList));
      if (typeof targetSnap.lastSummarizedFloor === 'number') HE.setChatSummaryCursor(d, targetSnap.lastSummarizedFloor);
      await HE.saveWorkingData(); closeSubModal(); S.renderedTabsSet.clear(); renderPanelFromData(); HE.showToast('已恢复至所选历史版本', 'ok');
    }));
  }
  openSubModal('历史版本时光机', '<div></div>', false, body => renderContent(body));
}

function openFieldZoomEditor(targetEl, labelTitle) {
  if (!targetEl) return;
  openSubModal('单框精修 · ' + (labelTitle || '编辑内容'), '<textarea class="he-textarea" id="he-zoom-textarea" style="flex:1; height:100%; min-height:60vh; font-size:14px !important; line-height:1.6 !important;"></textarea><div class="he-row" style="justify-content:space-between;"><span class="he-hint" id="he-zoom-counter">0 字</span><div class="he-row"><button type="button" class="he-btn" id="he-zoom-cancel"><span>取消</span></button><button type="button" class="he-btn he-btn-primary" id="he-zoom-save"><span>写回并保存</span></button></div></div>', true, body => {
    const ta = body.querySelector('#he-zoom-textarea'), cnt = body.querySelector('#he-zoom-counter');
    ta.value = targetEl.value || ''; cnt.textContent = '当前共 ' + ta.value.length + ' 字';
    ta.addEventListener('input', () => { cnt.textContent = '当前共 ' + ta.value.length + ' 字'; });
    body.querySelector('#he-zoom-cancel')?.addEventListener('click', closeSubModal);
    body.querySelector('#he-zoom-save')?.addEventListener('click', async () => {
      targetEl.value = ta.value; closeSubModal(); collectFormToData(); HE.saveGlobalSettings(); await HE.saveWorkingData(); refreshHeaderBadgesOnly();
    });
    setTimeout(() => ta.focus(), 40);
  });
}

function openWorldBookModal(contentText, charName) {
  const books = HE.getFastWorldBookNamesList(), boundBook = HE.getCharacterBoundWorldBook();
  const optionsHtml = books.length ? books.map(b => '<option value="' + escapeHtml(b) + '" ' + (b === boundBook ? 'selected' : '') + '>' + escapeHtml(b) + (b === boundBook ? ' (当前绑定)' : '') + '</option>').join('') : '<option value="">未检测到已有世界书</option>';
  openSubModal('世界书同步 · ' + (charName || '记忆'), '<div class="he-card"><div class="he-card-head"><span>写入已有世界书</span></div><select class="he-select" id="he-wb-target">' + optionsHtml + '</select><div class="he-grid-2"><input class="he-input" id="he-wb-title" value="[心语回响] ' + escapeHtml(charName || '角色') + ' 动态记忆" /><select class="he-select" id="he-wb-constant"><option value="true">蓝灯常驻</option><option value="false">绿灯关键词触发</option></select></div><input class="he-input" id="he-wb-keys" value="' + escapeHtml(charName || '记忆') + ', 回忆, 过往" /><div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn" id="he-wb-append"><span>追加新条目</span></button><button type="button" class="he-btn he-btn-primary" id="he-wb-overwrite"><span>覆盖[心语回响]条目</span></button></div></div><div class="he-card"><div class="he-row"><button type="button" class="he-btn he-btn-primary" id="he-wb-dl-json"><span>下载世界书 (.json)</span></button><button type="button" class="he-btn" id="he-wb-copy-raw"><span>复制记忆全文</span></button></div></div>', false, body => {
    const runInject = async overwrite => {
      const target = body.querySelector('#he-wb-target')?.value; if (!target) return;
      if (await HE.injectIntoExistingWorldBook(target, contentText, body.querySelector('#he-wb-title')?.value || '[心语回响]', body.querySelector('#he-wb-constant')?.value === 'true', body.querySelector('#he-wb-keys')?.value || '', overwrite)) { closeSubModal(); HE.showToast('已写入世界书【' + target + '】', 'ok'); }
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
  const actsCheckHtml = !(d.acts && d.acts.length) ? '<div class="he-hint">当前尚无分幕卷宗。</div>' : ('<div class="he-mod-checks">' + d.acts.map((a, idx) => '<label class="he-mod-chk-label"><input type="checkbox" class="he-fl-act-sync-chk" data-idx="' + idx + '" ' + (a.sendMode === 'always' ? 'checked' : '') + ' /><span>第 ' + (idx + 1) + ' 幕《' + escapeHtml((a.title || '未命名').slice(0, 14)) + '》</span></label>').join('') + '</div>');
  const mountedRowsHtml = !mounted.length ? '<div class="he-hint">当前尚无已插入的总结楼层。</div>' : mounted.map(fIdx => '<div class="he-card" style="padding:8px 10px;"><div class="he-row" style="justify-content:space-between;"><span><b>第 ' + fIdx + ' 楼</b> ' + (ctx.chat[fIdx]?.is_system ? '(已隐藏)' : '(显示中)') + '</span><div class="he-row"><button type="button" class="he-btn he-btn-primary" data-floor-replace="' + fIdx + '"><span>更新</span></button><button type="button" class="he-btn he-btn-danger" data-floor-del="' + fIdx + '">' + ICONS.trash + ' <span>单删</span></button></div></div></div>').join('');

  openSubModal('楼层挂载管理（共 ' + total + ' 楼）', '<div class="he-card"><div class="he-card-head"><span>已挂载总结楼层</span></div><div style="display:flex; flex-direction:column; gap:6px;">' + mountedRowsHtml + '</div></div><div class="he-card"><div class="he-card-head"><span>常驻插楼的分幕开关</span></div>' + actsCheckHtml + '<label class="he-row" style="font-size:12px; cursor:pointer; margin-top:4px;"><input type="checkbox" id="he-fl-hybrid-only-acts" ' + (isHybridDefault ? 'checked' : '') + ' /><span>启用「故事插楼 + 状态后台喂」</span></label><div class="he-row" style="justify-content:space-between; margin-top:6px;"><button type="button" class="he-btn he-btn-primary" id="he-fl-insert-end">' + ICONS.send + ' <span>插在末尾（第 ' + total + ' 楼）</span></button><div class="he-row"><span class="he-label">或第</span><input class="he-input he-inline-inp" id="he-fl-custom-idx" type="number" min="0" max="' + total + '" placeholder="楼号" /><span class="he-label">楼：</span><button type="button" class="he-btn" id="he-fl-insert-custom">' + ICONS.layers + ' <span>插入</span></button></div></div></div>', false, body => {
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
      openConfirmDialog('单删第 ' + fIdx + ' 楼', '确定单独抽走第 <b>' + fIdx + '</b> 楼总结块吗？', '确认单删', async () => {
        if (!ctx.chat[fIdx]) return; HE.saveEmergencyFloorBackup('单删第' + fIdx + '楼'); ctx.chat.splice(fIdx, 1); HE.invalidateMountedCache(); HE.removeSingleFloorDom(fIdx);
        const curLast = HE.getEffectiveWindowLastFloor(d);
        if (curLast >= fIdx) HE.setChatSummaryCursor(d, Math.max(-1, curLast - 1));
        await HE.saveWorkingData(true); refreshHeaderBadgesOnly();
      });
    }));
    const doInsertAt = async targetPos => {
      const onlyActs = getOnlyActsFlag(), oldLen = ctx.chat.length; HE.saveEmergencyFloorBackup('插入总结楼于' + targetPos);
      const msgObj = { name: PLUGIN_NAME, is_user: false, is_system: false, send_date: new Date().toISOString(), mes: HE.buildFormattedPromptBlock(d, true, onlyActs), extra: { api: 'manual', model: PLUGIN_ID } };
      const safePos = Math.max(0, Math.min(oldLen, targetPos)); HE.insertMessageAtPositionSafe(safePos, msgObj);
      const curLast = HE.getEffectiveWindowLastFloor(d);
      if (safePos >= oldLen && curLast === oldLen - 1) HE.setChatSummaryCursor(d, safePos);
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
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = prefix + '_' + Date.now() + '.json';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 300);
  };
  const applyImportedJson = rawStr => {
    let parsed = null; try { parsed = JSON.parse(String(rawStr || '').trim()); } catch (_) { HE.showToast('非合法 JSON', 'err'); return; }
    if (!parsed || typeof parsed !== 'object') return;
    const isFull = parsed.backupType === 'heart_echo_full_v1', isSSOnly = parsed.backupType === 'heart_echo_sidestories_v1';
    if (isSSOnly && Array.isArray(parsed.stories)) {
      const vaultCur = HE.loadSideStoryVault().slice(), idSet = new Set(vaultCur.map(x => x.id)); let addCnt = 0;
      parsed.stories.forEach(it => { if (it && it.content && !idSet.has(it.id)) { idSet.add(it.id || ('imp_' + Date.now() + addCnt)); vaultCur.push(Object.assign({ id: 'imp_' + Date.now() + '_' + addCnt, ts: Date.now() }, it)); addCnt++; } });
      HE.saveSideStoryVault(vaultCur); HE.showToast('已导入合并 ' + addCnt + ' 篇特刊！', 'ok'); return;
    }
    openConfirmDialog('恢复备份数据', isFull ? '检测到<b>全量整机备份</b>，将合并恢复书架、番外特刊、文风预设、色卡、画库与设置。确定恢复吗？' : '确定导入单窗记忆到当前窗口吗？', '确认恢复', async () => {
      if (isFull) {
        if (Array.isArray(parsed.customFonts)) { const curF = HE.loadImportedCustomFonts().slice(), seen = new Set(curF.map(x => x.stack)); parsed.customFonts.forEach(f => { if (f?.stack && !seen.has(f.stack)) { seen.add(f.stack); curF.push(f); } }); HE.saveImportedCustomFonts(curF); }
        if (Array.isArray(parsed.customPalettes)) { const curP = HE.loadCustomPalettes().slice(), ids = new Set(curP.map(x => x.id)); parsed.customPalettes.forEach(p => { if (p?.id && p?.paper && !ids.has(p.id)) curP.push(p); }); HE.saveCustomPalettes(curP); }
        if (Array.isArray(parsed.heroAssets)) { const curH = HE.loadHeroAssets().slice(), ids = new Set(curH.map(x => x.id)); parsed.heroAssets.forEach(h => { if (h?.id && h?.dataUrl && !ids.has(h.id)) curH.push(h); }); HE.saveHeroAssets(curH); }
        if (Array.isArray(parsed.bgAssets)) { const curB = HE.loadBgAssets().slice(), ids = new Set(curB.map(x => x.id)); parsed.bgAssets.forEach(b => { if (b?.id && b?.dataUrl && !ids.has(b.id)) curB.push(b); }); HE.saveBgAssets(curB); }
        if (parsed.globalSettings) {
          const keepKey = S.globalSettings.apiKey, keepPre = S.globalSettings.apiPresets;
          S.globalSettings = Object.assign(HE.createDefaultSettings(), parsed.globalSettings);
          if (!S.globalSettings.apiKey && keepKey) S.globalSettings.apiKey = keepKey;
          if ((!Array.isArray(S.globalSettings.apiPresets) || !S.globalSettings.apiPresets.some(p => p.apiKey)) && Array.isArray(keepPre) && keepPre.length) S.globalSettings.apiPresets = keepPre;
          lastFabHiddenState = null; HE.saveGlobalSettings(); HE.loadGlobalSettings(); applyThemeClass(); applyFabPosition(true);
        }
        if (parsed.shelf && typeof parsed.shelf === 'object') HE.saveShelfToStorage(Object.assign(HE.loadShelf(), parsed.shelf));
        if (Array.isArray(parsed.sideStoryVault)) { const vc = HE.loadSideStoryVault().slice(), ids = new Set(vc.map(x => x.id)); parsed.sideStoryVault.forEach(it => { if (it?.content && !ids.has(it.id)) { ids.add(it.id); vc.push(it); } }); HE.saveSideStoryVault(vc); }
        if (parsed.currentChatData && isValidActiveChat()) { HE.pushHistorySnapshot(d, '导入前备份'); Object.assign(d, HE.normalizeDataShape(parsed.currentChatData, getCtx().name2 || '当前角色', getCtx().chatId)); await HE.saveWorkingData(); }
      } else {
        if (!isValidActiveChat() && !S.remoteEditTarget) return;
        HE.pushHistorySnapshot(d, '导入前备份'); Object.assign(d, HE.normalizeDataShape(parsed.currentChatData || parsed, parsed.charName || getCtx().name2 || '当前角色', getCtx().chatId)); await HE.saveWorkingData();
      }
      S.renderedTabsSet.clear(); renderPanelFromData(); HE.showToast('备份已成功恢复！', 'ok');
    });
  };
  openSubModal('数据备份与迁移中心', '<div class="he-card"><div class="he-card-head"><span>一、导出备份（含书架+特刊+文风+色卡+画库）</span></div><label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-bak-inc-key" /><span>包含 API 密钥（分享勿勾！）</span></label><div class="he-row"><button type="button" class="he-btn he-btn-primary" id="he-bak-dl-full">' + ICONS.shelf + ' <span>导出全量备份</span></button><button type="button" class="he-btn" id="he-bak-dl-chat">' + ICONS.book + ' <span>仅导出本窗记忆</span></button><button type="button" class="he-btn" id="he-bak-copy-full"><span>复制备份码</span></button></div></div><div class="he-card"><div class="he-card-head"><span>二、导入恢复</span></div><div class="he-row"><input type="file" id="he-bak-file" accept=".json,application/json" style="display:none !important;" /><button type="button" class="he-btn he-btn-primary" id="he-bak-pick-file">' + ICONS.plus + ' <span>选择 .json 文件导入</span></button></div><details class="he-fold" style="margin-top:4px;"><summary>点此粘贴备份码文本恢复</summary><div class="he-fold-form"><textarea class="he-textarea" id="he-bak-paste-ta" style="min-height:80px; font-family:monospace; font-size:11.5px !important;"></textarea><div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn he-btn-primary" id="he-bak-paste-go"><span>解析恢复</span></button></div></div></details></div>', false, body => {
    body.querySelector('#he-bak-dl-full')?.addEventListener('click', () => downloadJson(buildFullPayload(!!body.querySelector('#he-bak-inc-key')?.checked), '心语回响_全量备份'));
    body.querySelector('#he-bak-dl-chat')?.addEventListener('click', () => downloadJson(buildChatPayload(), '心语回响_单窗记忆'));
    body.querySelector('#he-bak-copy-full')?.addEventListener('click', async () => { if (await copyTextSafe(JSON.stringify(buildFullPayload(!!body.querySelector('#he-bak-inc-key')?.checked)))) HE.showToast('已复制备份码', 'ok'); });
    const fileInp = body.querySelector('#he-bak-file'); body.querySelector('#he-bak-pick-file')?.addEventListener('click', () => fileInp?.click());
    fileInp?.addEventListener('change', async e => { const f = Array.from(e.target.files || []).shift(); if (f) applyImportedJson(await f.text()); });
    body.querySelector('#he-bak-paste-go')?.addEventListener('click', () => { const txt = body.querySelector('#he-bak-paste-ta')?.value || ''; if (txt.trim()) applyImportedJson(txt); });
  });
}

function zoomBtnHtml(targetId, title) {
  return '<button type="button" class="he-zoom-icon-btn" data-act="zoom-field" data-target="' + targetId + '" data-title="' + escapeHtml(title) + '" title="放大编辑">' + ICONS.max + '</button>';
}

function footerDivBtnHtml(actName, iconSvg, labelStr, isPrimary) {
  const inlineLock = 'display:inline-flex !important; align-items:center !important; justify-content:center !important; gap:5px !important; flex:0 0 auto !important; flex-shrink:0 !important; width:auto !important; min-width:max-content !important; max-width:none !important; height:30px !important; padding:0 11px !important; margin:0 !important; border-radius:6px !important; font-size:12px !important; line-height:1 !important; white-space:nowrap !important; cursor:pointer !important; user-select:none !important; -webkit-user-select:none !important; box-sizing:border-box !important; overflow:visible !important;';
  return '<div role="button" tabindex="0" class="he-fbtn ' + (isPrimary ? 'he-fbtn-pri' : '') + '" data-act="' + actName + '" style="' + inlineLock + '">' + iconSvg + '<span style="white-space:nowrap !important; pointer-events:none !important;">' + escapeHtml(labelStr) + '</span></div>';
}

function mountFabOnly() {
  HE.injectFailsafeCoreStyles();
  document.getElementById('he-fab-stop')?.remove();
  HE.ensureToastWrap();
  if (!document.getElementById('he-fab') && document.body) {
    const fabEl = document.createElement('div');
    fabEl.id = 'he-fab';
    fabEl.title = '心语回响';
    fabEl.innerHTML = ICONS.echo + '<span id="he-fab-badge"></span>';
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
            <button type="button" class="he-btn" id="he-tv-page-btn" title="切换长卷滚动 / 杂志左右翻页">${ICONS.book} <span>翻页</span></button>
            <button type="button" class="he-btn" id="he-tv-brush-btn" title="涂选文字单独改字体字号">${ICONS.edit} <span>混排</span></button>
            <button type="button" class="he-btn" id="he-tv-toggle-skin" title="展开WPS极简装帧栏">${ICONS.palette} <span>装帧</span></button>
            <button type="button" class="he-btn he-btn-primary" id="he-tv-save-img" title="导出单张完整超清长图">${ICONS.image} <span>长图</span></button>
            <button type="button" class="he-btn" id="he-tv-save-html"><span>HTML</span></button>
            <button type="button" class="he-btn" id="he-tv-copy-txt"><span>复制</span></button>
            <button type="button" class="he-btn" id="he-tv-close">${ICONS.close}</button>
          </div>
        </div>
        <div id="he-tv-skin-drawer"></div>
        <canvas id="he-tv-fx-canvas"></canvas>
        <div class="he-theater-viewer-body" id="he-tv-body"></div>
        <div id="he-tv-page-bar"></div>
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
                <div class="he-row"><span>角色名(Char)：</span><input class="he-input he-inline-inp" id="he-f-profName" style="width:130px !important;" /><label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-f-profPresent" /><span>当前在场</span></label></div>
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
              <div class="he-card-head"><span>外在交互边界四档（心智管内心情感 · 此处管外在社交分寸 · 绝不压分）</span></div>
              <div class="he-gear-group" id="he-init-gear-group">
                <button type="button" class="he-gear-btn" data-act="set-init-gear" data-gear="1">① 严守边界 · 顺势而行<small>外在零越界/心思留内心</small></button>
                <button type="button" class="he-gear-btn" data-act="set-init-gear" data-gear="2">② 温和回暖 · 细节照拂<small>合宜默契关照/点到为止</small></button>
                <button type="button" class="he-gear-btn" data-act="set-init-gear" data-gear="3">③ 试探拉扯 · 暗流外溢<small>克制试探张力/智商在线</small></button>
                <button type="button" class="he-gear-btn" data-act="set-init-gear" data-gear="4">④ 主动破局 · 关系质变<small>迈出关键一步/破99%瓶颈</small></button>
              </div>
              <div id="he-init-custom-wrap" style="display:none; margin-top:4px;">
                <div class="he-label"><span>④档本次破局方向补充叮嘱（选填，留空则按人设自然破局）：</span></div>
                <input class="he-input" id="he-f-initCustomNote" placeholder="例：保持原有师徒/君臣身份张力立誓护短，或正面挑明心意（交由User决定回应）..." />
              </div>
            </div>
            <div class="he-card">
              <div class="he-card-head"><span>玩家(User)扮演立场备注 & 四态通用防降智行为锁</span><button type="button" class="he-btn" data-act="toggle-lock" data-lock="userNote" id="he-lock-userNote"></button></div>
              <div class="he-grid-2">
                <div><div class="he-label"><span>User 对角色真实情感分寸</span>${zoomBtnHtml('he-f-userAttitude', 'User真实情感分寸')}</div><textarea class="he-textarea" id="he-f-userAttitude"></textarea></div>
                <div><div class="he-label"><span>User 人设底线与伪装备注</span>${zoomBtnHtml('he-f-userBottomLine', 'User人设底线')}</div><textarea class="he-textarea" id="he-f-userBottomLine"></textarea></div>
              </div>
              <div class="he-label" style="margin-top:2px;"><span>四态通用防降智行为锁（正文 / 心声 / 状态栏 / 小剧场全局生效）：</span></div>
              <div class="he-gear-group" id="he-action-lock-group">
                <button type="button" class="he-gear-btn" data-act="set-action-lock" data-val="normal">① 常规自然演进<small>按剧情与人设自然反应</small></button>
                <button type="button" class="he-gear-btn" data-act="set-action-lock" data-val="anti_peacock">② 禁油腻开屏 · 情境智商锁<small>禁乱俯身低笑宠溺/贴合正事</small></button>
                <button type="button" class="he-gear-btn" data-act="set-action-lock" data-val="substantive">③ 禁口头挡刀 · 实质行动锁<small>禁空喊拿命赔/只看真实代价</small></button>
                <button type="button" class="he-gear-btn" data-act="set-action-lock" data-val="both">④ 双锁全开 · 高压正剧护航<small>禁油腻开屏+禁口头复读洗白</small></button>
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
              <div>
                <div class="he-label"><span>当前着重定向推进的特定暗线（选填，留空则统管下方全部暗线）：</span></div>
                <input class="he-input" id="he-f-secretFocusTarget" placeholder="例：只推进生辰惊喜暗中筹备，暂不触碰真实马甲身份..." />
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
              <div class="he-card-head"><span>AI 提炼总结范围（按各聊天窗口独立记录进度）</span><div class="he-row"><button type="button" class="he-btn he-btn-primary" data-act="fill-new-floors"><span>填入本窗新增</span></button><button type="button" class="he-btn" data-act="fill-visible-floors"><span>填入当前未隐藏</span></button></div></div>
              <div class="he-hint" id="he-last-sum-hint">本窗上次总结截止记录：暂无</div>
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
              <details class="he-fold">
                <summary><span>${ICONS.download} 旧档迁移：解析「聊天内历史总结楼」或「外部记忆文本」入库</span></summary>
                <div class="he-fold-form">
                  <div class="he-row" style="justify-content:space-between;">
                    <div class="he-row"><span class="he-label">楼层号：</span><input class="he-input he-inline-inp" type="number" id="he-absorb-floor-idx" placeholder="楼号" /><button type="button" class="he-btn" data-act="run-absorb-floor">${ICONS.spark} <span>解析该楼</span></button></div>
                    <button type="button" class="he-btn he-btn-primary" data-act="open-paste-ext-mem">${ICONS.copy} <span>粘贴外部记忆文本导入</span></button>
                  </div>
                </div>
              </details>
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
            <div class="he-card">
              <div class="he-card-head"><span>自由隐藏 / 恢复显示聊天楼层 & 滑动页瘦身</span></div>
              <div class="he-row"><span class="he-label">从第</span><input class="he-input he-inline-inp" id="he-hide-start" value="1" /><span class="he-label">楼 到 第</span><input class="he-input he-inline-inp" id="he-hide-end" /><span class="he-label">楼：</span><button type="button" class="he-btn he-btn-primary" data-act="hide-floors">${ICONS.eyeOff} <span>隐藏楼层</span></button><button type="button" class="he-btn" data-act="unhide-floors">${ICONS.eye} <span>恢复显示</span></button></div>
              <div class="he-hint" id="he-floor-count-hint"></div>
              <div class="he-row" style="justify-content:space-between; margin-top:6px; padding-top:8px; border-top:1px dashed var(--he-border);">
                <span class="he-hint" style="flex:1; min-width:160px;">高楼层防爆瘦身：仅清理每楼未选中的重Roll废稿页，100%保留当前正文与正常聊天分支</span>
                <button type="button" class="he-btn" data-act="clean-extra-swipes">${ICONS.broom} <span>一键清理多余滑动页</span></button>
              </div>
            </div>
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
            <div class="he-card"><div class="he-card-head"><span>数据备份与迁移（含特刊总馆、文风、色卡与字库）</span><button type="button" class="he-btn he-btn-primary" data-act="open-backup-mgr">${ICONS.shelf} <span>打开备份中心</span></button></div></div>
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
// === [index.js 第 3 段结束！请回复“继续”获取第 4 段] ===
  // === [index.js 第 4 段起点：紧接第 3 段末尾粘贴（菜单挂载 ~ 表单同步与滑动页无损瘦身器）] ===

function mountExtensionMenuEntries() {
  try {
    const extMenu = document.getElementById('extensionsMenu');
    if (extMenu && !document.getElementById('he-wand-item')) {
      const item = document.createElement('div');
      item.id = 'he-wand-item';
      item.className = 'list-group-item flex-container flexGap5 interactable';
      item.innerHTML = ICONS.echo + ' <span>心语回响</span>';
      item.addEventListener('click', () => openPanel());
      extMenu.appendChild(item);
    }
    const extSettings = document.getElementById('extensions_settings');
    if (extSettings && !document.getElementById('he-ext-settings-drawer')) {
      const box = document.createElement('div');
      box.id = 'he-ext-settings-drawer';
      box.className = 'inline-drawer';
      box.innerHTML = '<div class="inline-drawer-toggle inline-drawer-header"><b>' + PLUGIN_NAME + ' (HeartEcho v' + PLUGIN_VERSION + ')</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div><div class="inline-drawer-content" style="padding:8px 0;"><div style="display:flex; gap:8px; flex-wrap:wrap;"><button type="button" class="menu_button" id="he-ext-open-btn">打开心语回响主面板</button><button type="button" class="menu_button" id="he-ext-reset-fab">重置悬浮球位置</button><button type="button" class="menu_button" id="he-ext-toggle-fab">显示/隐藏悬浮球</button></div></div>';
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
      tokText.textContent = '约 ' + info.totalTokens + ' Tok · 预览';
      tokPill.classList.toggle('he-tok-warn', info.totalTokens > 1500);
    }
  }, 220);
}

function refreshHeaderBadgesOnly() {
  if (!document.getElementById('he-root')) return;
  const ctx = getCtx(), validChat = isValidActiveChat(), d = HE.getWorkingData();
  const totalFloors = validChat ? (ctx.chat || []).length : 0;
  const visibleFloors = HE.findMountedSummaryFloors().filter(idx => ctx.chat?.[idx] && !ctx.chat[idx].is_system);
  const flLabel = !visibleFloors.length ? '' : (visibleFloors.length <= 2 ? ('第' + visibleFloors.join(',') + '楼') : ('共' + visibleFloors.length + '处'));

  let mountStr = '未进入聊天';
  if (S.remoteEditTarget) mountStr = '书架跨窗编辑中';
  else if (validChat) {
    if (d.injectMode === 'none') mountStr = '只存仓库·未发给AI';
    else if (d.injectMode === 'hybrid') mountStr = visibleFloors.length ? (flLabel + '存幕+状态后台喂') : '状态与分幕后台喂AI';
    else if (d.injectMode === 'floor') mountStr = visibleFloors.length ? ('传统' + flLabel + '生效中') : '旧楼已藏·后台自动接管';
    else mountStr = '全后台隐形喂AI中';
  }

  const charBadge = document.getElementById('he-char-badge');
  if (charBadge) charBadge.textContent = S.remoteEditTarget ? ('跨窗: ' + S.remoteEditTarget.charName) : (validChat ? ((ctx.name2 || '当前角色') + ' (' + totalFloors + '楼)') : '欢迎页');
  const mountedBadge = document.getElementById('he-mounted-badge'); if (mountedBadge) mountedBadge.textContent = mountStr;
  const actsMountTip = document.getElementById('he-acts-mount-tip'); if (actsMountTip) actsMountTip.textContent = mountStr;

  const remoteBanner = document.getElementById('he-remote-banner'), remoteText = document.getElementById('he-remote-banner-text');
  if (remoteBanner && remoteText) {
    remoteBanner.style.display = S.remoteEditTarget ? 'flex' : 'none';
    if (S.remoteEditTarget) remoteText.textContent = '正在跨窗编辑书架存档：【' + S.remoteEditTarget.charName + ' · ' + S.remoteEditTarget.chatId + '】';
  }
  const footerPrevBtns = document.getElementById('he-footer-preview-btns');
  if (footerPrevBtns) footerPrevBtns.style.display = S.isInPreviewState ? 'inline-flex' : 'none';
  HE.syncAbortButtonsVisibility();
  scheduleTokenPillRefresh();
}

function countExtraSwipesInChat(chatArr) {
  let floors = 0, extra = 0;
  if (!Array.isArray(chatArr)) return { floors: 0, extra: 0 };
  for (let i = 0; i < chatArr.length; i++) {
    const sw = chatArr[i]?.swipes;
    if (Array.isArray(sw) && sw.length > 1) {
      floors++;
      extra += sw.length - 1;
    }
  }
  return { floors, extra };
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
    if (profLockBtn) { profLockBtn.innerHTML = prof.locked ? (ICONS.lock + ' <span>已锁死防改</span>') : (ICONS.unlock + ' <span>随总结更新</span>'); profLockBtn.classList.toggle('he-btn-primary', !!prof.locked); }
    setVal('he-f-careerLine', prof.careerLine || ''); setVal('he-f-innerVoice', prof.innerVoice);
    setVal('he-f-selfBase', prof.selfBase); setVal('he-f-surfaceView', prof.surfaceView);
    setVal('he-f-subconscious', prof.subconscious); setVal('he-f-anchors', prof.anchors);
    setVal('he-f-userAttitude', d.userNote.attitude); setVal('he-f-userBottomLine', d.userNote.bottomLine);
    setVal('he-f-initCustomNote', d.initiativeCustomNote || '');
    const initCustomWrap = document.getElementById('he-init-custom-wrap');
    if (initCustomWrap) initCustomWrap.style.display = (d.initiativeGear || 1) === 4 ? 'block' : 'none';
    renderFlashbacksList(d);
    const uBtn = document.getElementById('he-lock-userNote');
    if (uBtn) { uBtn.innerHTML = d.locks.userNote ? (ICONS.lock + ' <span>已锁定防改</span>') : (ICONS.unlock + ' <span>随总结微调</span>'); uBtn.classList.toggle('he-btn-primary', !!d.locks.userNote); }
    document.querySelectorAll('#he-init-gear-group .he-gear-btn').forEach(btn => btn.classList.toggle('he-active', parseInt(btn.getAttribute('data-gear'), 10) === (d.initiativeGear || 1)));
    document.querySelectorAll('#he-action-lock-group .he-gear-btn').forEach(btn => btn.classList.toggle('he-active', btn.getAttribute('data-val') === (d.actionLock || 'normal')));
  } else if (tabName === 'secret') {
    setVal('he-f-secretFocusTarget', d.secretFocusTarget || '');
    setVal('he-f-truthAndMask', d.secretLedger.truthAndMask); setVal('he-f-charClues', d.secretLedger.charClues); setVal('he-f-hardFacts', d.secretLedger.hardFacts);
    const hBtn = document.getElementById('he-lock-hardFacts');
    if (hBtn) { hBtn.innerHTML = d.locks.hardFacts ? (ICONS.lock + ' <span>已锁定防改</span>') : (ICONS.unlock + ' <span>随总结微调</span>'); hBtn.classList.toggle('he-btn-primary', !!d.locks.hardFacts); }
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
        const winLastF = HE.getEffectiveWindowLastFloor(d), cleanNext = HE.computeCleanNextStartFloor(d);
        const statusTxt = winLastF >= 0 ? ('本窗上次截止：第 ' + winLastF + ' 楼 · 新增建议从第 ' + Math.min(cleanNext, Math.max(0, totalFloors - 1)) + ' 楼起') : ('本窗尚未记录截止楼层（当前共 ' + totalFloors + ' 楼）');
        lastHint.innerHTML = '<span>' + escapeHtml(statusTxt) + '</span> <button type="button" class="he-btn" data-act="reset-last-floor" style="padding:1px 7px !important; min-height:22px !important; font-size:11px !important; margin-left:6px !important;"><span>改本窗截止楼</span></button>';
      }
    }
    setChk('he-sum-persona-bio', d.sumAttachPersonaBio !== false); setChk('he-sum-inc-old-acts', d.sumIncludeOldActs !== false);
    setChk('he-sum-mute-prev-acts', !!d.sumMutePrevActs); setChk('he-auto-create-char', !!d.autoCreateCharCards);
    setChk('he-set-enableCleanTags', gs.enableCleanTags !== false); setVal('he-set-cleanTags', gs.cleanTags ?? DEFAULT_CLEAN_TAGS);
    const wbBioBtn = document.getElementById('he-sum-wb-bio-btn');
    if (wbBioBtn) { const wbCnt = Array.isArray(d.ssPickedWbEntries) ? d.ssPickedWbEntries.length : 0; wbBioBtn.classList.toggle('he-btn-primary', wbCnt > 0); wbBioBtn.innerHTML = ICONS.book + ' <span>世界书补充 (' + wbCnt + ')</span>'; }
    const absorbInp = document.getElementById('he-absorb-floor-idx');
    if (validChat && absorbInp && !absorbInp.value) { const chatArr = ctx.chat || []; for (let k = chatArr.length - 1; k >= 0; k--) { if (HE.isSummaryFloorMessage(chatArr[k])) { absorbInp.value = String(k); break; } } }
    const floorHint = document.getElementById('he-floor-count-hint');
    if (floorHint) {
      const swStat = validChat ? countExtraSwipesInChat(ctx.chat) : { floors: 0, extra: 0 };
      const swTip = swStat.extra > 0 ? ('（当前检测到 ' + swStat.floors + ' 层共 ' + swStat.extra + ' 条多余废稿滑动页可清理）') : '（当前无多余废稿滑动页）';
      floorHint.textContent = validChat ? ('当前共 ' + totalFloors + ' 楼。建议保留最后 6~8 楼可见防状态栏断链。' + swTip) : '未进入聊天窗口。';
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
    if (apiSel) apiSel.innerHTML = '<option value="">-- 选择预设 --</option>' + gs.apiPresets.map(p => '<option value="' + escapeHtml(p.id) + '" ' + (p.id === gs.activeApiPresetId ? 'selected' : '') + '>' + escapeHtml(p.name) + '</option>').join('');
    const allPrompts = HE.getAllPromptPresets(), curPrm = allPrompts.find(p => p.id === gs.activePromptId) || BUILTIN_PROMPTS[0];
    const prmSel = document.getElementById('he-prompt-preset-select');
    if (prmSel) prmSel.innerHTML = allPrompts.map(p => '<option value="' + escapeHtml(p.id) + '" ' + (p.id === curPrm.id ? 'selected' : '') + '>' + escapeHtml(p.name) + '</option>').join('');
    const prmTextarea = document.getElementById('he-set-prompt'), prmTip = document.getElementById('he-prompt-readonly-tip');
    if (prmTextarea) { prmTextarea.value = curPrm.builtin ? curPrm.content : (gs.customPrompt || curPrm.content); prmTextarea.readOnly = !!curPrm.builtin; }
    if (prmTip) prmTip.textContent = curPrm.builtin ? '内置默认提示词（只读，点「新建副本」可自由修改）' : ('正在编辑：' + curPrm.name);
  } else if (tabName === 'shelf') {
    renderShelfView();
  }
  S.renderedTabsSet.add(tabName);
}
HE.renderSingleTabLazy = renderSingleTabLazy;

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
  const pills = d.profiles.map((p, idx) => '<button type="button" class="he-char-pill ' + (idx === d.activeCharIdx ? 'he-active' : '') + '" data-act="select-prof" data-idx="' + idx + '"><span class="he-dot ' + (p.present !== false ? 'on' : 'off') + '"></span><span>' + escapeHtml(p.name || ('角色' + (idx + 1))) + '</span></button>').join('');
  bar.innerHTML = '<div class="he-subtabs-left"><span class="he-label" style="margin:0;">角色卡：</span>' + pills + '<button type="button" class="he-btn" data-act="add-prof">' + ICONS.plus + ' <span>添加角色</span></button></div><button type="button" class="he-btn he-btn-primary" data-act="open-mind-timeline">' + ICONS.timeline + ' <span>演进轴 (' + (d.mindTimeline || []).length + ')</span></button>';
}

function renderFlashbacksList(d) {
  const wrap = document.getElementById('he-fb-list-wrap'), tip = document.getElementById('he-fb-count-tip');
  const list = Array.isArray(d.flashbacks) ? d.flashbacks : [], hits = HE.getTriggeredFlashbacks(d);
  if (tip) tip.textContent = list.length ? ('(已收 ' + list.length + ' 条 · 当轮唤醒 ' + hits.length + ' 条)') : '(总结自动捕捉)';
  if (!wrap) return;
  if (!list.length) { wrap.innerHTML = '<div class="he-hint">暂无条件反射闪回，提炼总结时会自动捕捉存入此处。</div>'; return; }
  const hitIds = new Set(hits.map(h => h.id));
  wrap.innerHTML = list.map((fb, idx) => '<div class="he-todo-row ' + (fb.enabled === false ? 'is-done' : '') + '"><input type="checkbox" data-act="toggle-fb" data-idx="' + idx + '" ' + (fb.enabled !== false ? 'checked' : '') + ' /><div class="he-todo-txt" data-act="toggle-fb" data-idx="' + idx + '">' + (fb.auto && !fb.pinned ? '<span class="he-badge">AI捕捉</span> ' : '') + '<b style="color:var(--he-accent);">[' + escapeHtml(fb.keywords) + ']</b> ' + escapeHtml(fb.content) + (hitIds.has(fb.id) ? ' <span class="he-badge" style="color:var(--he-accent) !important;">已唤醒</span>' : '') + '</div><div class="he-row" style="flex-wrap:nowrap !important;"><button type="button" class="he-btn ' + (fb.pinned ? 'he-btn-primary' : '') + '" data-act="pin-fb" data-idx="' + idx + '" style="padding:2px 7px !important; min-height:24px !important;">' + ICONS.pin + ' <span>' + (fb.pinned ? '已钉' : '钉住') + '</span></button><button type="button" class="he-btn he-btn-danger" data-act="del-fb" data-idx="' + idx + '" style="padding:2px 6px !important; min-height:24px !important;">' + ICONS.trash + '</button></div></div>').join('');
}

function renderTodoLists(d) {
  const activeWrap = document.getElementById('he-todo-active-list'), activeSum = document.getElementById('he-todo-active-summary');
  const doneWrap = document.getElementById('he-todo-done-list'), doneSum = document.getElementById('he-todo-done-summary');
  const activeItems = [], doneItems = [];
  (Array.isArray(d.todoList) ? d.todoList : []).forEach((item, idx) => { if (item && item.done) doneItems.push({ item, idx }); else if (item) activeItems.push({ item, idx }); });
  if (activeSum) activeSum.textContent = '待兑现约定 / 活跃 Flag (' + activeItems.length + ')';
  if (doneSum) doneSum.textContent = '已兑现 / 已归档约定夹 (' + doneItems.length + ')';
  if (activeWrap) activeWrap.innerHTML = !activeItems.length ? '<div class="he-hint">暂无未兑现的长线约定。</div>' : activeItems.map(({ item, idx }) => '<div class="he-todo-row"><input type="checkbox" data-act="toggle-todo" data-idx="' + idx + '" /><div class="he-todo-txt" data-act="toggle-todo" data-idx="' + idx + '">' + escapeHtml(item.text) + '</div><button type="button" class="he-btn he-btn-danger" data-act="del-todo" data-idx="' + idx + '" style="padding:2px 6px !important; min-height:24px !important;">' + ICONS.trash + '</button></div>').join('');
  if (doneWrap) doneWrap.innerHTML = !doneItems.length ? '<div class="he-hint">尚无已归档约定。</div>' : doneItems.map(({ item, idx }) => '<div class="he-todo-row is-done"><input type="checkbox" data-act="toggle-todo" data-idx="' + idx + '" checked /><div class="he-todo-txt" data-act="toggle-todo" data-idx="' + idx + '">' + escapeHtml(item.text) + '</div><button type="button" class="he-btn he-btn-danger" data-act="del-todo" data-idx="' + idx + '" style="padding:2px 6px !important; min-height:24px !important;">' + ICONS.trash + '</button></div>').join('');
}

function renderActsList(d) {
  const wrap = document.getElementById('he-acts-list'); if (!wrap) return;
  if (!d.acts.length) { wrap.innerHTML = '<div class="he-hint">暂无分幕故事卷宗。点击底栏「提炼总结」将自动生成本阶段故事脉络、楼层范围标签与专属唤醒词！</div>'; return; }
  const wokeSet = new Set(HE.getEffectiveActsForPrompt(d, true).filter(x => x.woke).map(x => x.idx));
  wrap.innerHTML = d.acts.map((act, idx) => {
    const mode = act.sendMode || (act.includeInSend === false ? 'off' : 'always');
    const fallbackKws = !act.keywords ? HE.deriveFallbackActKeywords(act) : [];
    const modeLabel = mode === 'always' ? '常驻投喂' : (mode === 'keyword' ? '休眠词唤醒' : '仅封存不发');
    const modeIcon = mode === 'always' ? ICONS.eye : (mode === 'keyword' ? ICONS.zap : ICONS.eyeOff);
    const kwPlaceholder = fallbackKws.length ? ('唤醒词（自动兜底：' + fallbackKws.join(', ') + '）') : '休眠唤醒触发词（逗号分隔）';
    const flBadge = HE.formatActFloorBadgeText(act);
    const flBtnHtml = flBadge
      ? ('<button type="button" class="he-pill-chip is-on" data-act="edit-act-floors" data-idx="' + idx + '" style="height:23px !important; padding:0 8px !important; font-size:11px !important;" title="点击修改楼层范围">' + escapeHtml(flBadge) + '</button>')
      : ('<button type="button" class="he-pill-chip" data-act="edit-act-floors" data-idx="' + idx + '" style="height:23px !important; padding:0 7px !important; font-size:10.5px !important; opacity:0.72;" title="点击补标楼层范围">+标楼层</button>');

    return '<div class="he-card ' + (mode === 'off' ? 'he-act-muted' : '') + '" data-act-index="' + idx + '">' +
      '<div class="he-row" style="justify-content:space-between; width:100%;">' +
        '<div class="he-row"><label class="he-row" style="cursor:pointer; font-size:13px; font-weight:600; color:var(--he-accent);"><input type="checkbox" class="he-act-check" data-idx="' + idx + '" ' + (act.checked ? 'checked' : '') + ' /><span>第 ' + (idx + 1) + ' 幕 ' + (act.isPreview ? '[待确认]' : '') + '</span></label>' + flBtnHtml + (mode === 'keyword' ? ('<span class="he-badge">' + (wokeSet.has(idx) ? '★当轮已唤醒' : '休眠0消耗') + '</span>') : '') + '</div>' +
        '<div class="he-row"><button type="button" class="he-btn ' + (mode === 'always' ? 'he-btn-primary' : '') + '" data-act="cycle-act-mode" data-idx="' + idx + '">' + modeIcon + ' <span>' + modeLabel + '</span></button><button type="button" class="he-zoom-icon-btn" data-act="zoom-act" data-idx="' + idx + '">' + ICONS.max + '</button><button type="button" class="he-btn he-btn-danger" data-act="delete-act" data-idx="' + idx + '">' + ICONS.trash + '</button></div>' +
      '</div>' +
      '<input class="he-input he-act-title" data-idx="' + idx + '" value="' + escapeHtml(act.title || '') + '" placeholder="本幕章节标题 / 时间地点" />' +
      '<input class="he-input he-act-keywords" data-idx="' + idx + '" value="' + escapeHtml(act.keywords || '') + '" placeholder="' + escapeHtml(kwPlaceholder) + '" style="font-size:12px !important;" />' +
      '<textarea class="he-textarea he-act-summary" id="he-act-ta-' + idx + '" data-idx="' + idx + '" style="min-height:95px;">' + escapeHtml(act.summary || '') + '</textarea>' +
    '</div>';
  }).join('');
}

function renderShelfView() {
  const wrap = document.getElementById('he-shelf-list'), crumb = document.getElementById('he-shelf-breadcrumb'), backBtn = document.getElementById('he-shelf-back-btn');
  if (!wrap) return;
  const query = (document.getElementById('he-shelf-search')?.value || '').trim().toLowerCase(), shelf = HE.loadShelf();
  const activeCid = isValidActiveChat() ? getCtx().chatId : '';
  if (S.shelfNav.level === 1) {
    if (crumb) crumb.textContent = '角色记忆书架 · 最新修改置顶';
    if (backBtn) backBtn.style.display = 'none';
    const charEntries = Object.keys(shelf).map(cName => {
      const branchList = Object.values(shelf[cName] || {}).sort((a, b) => (b.updatedTs || 0) - (a.updatedTs || 0));
      return { cName, branchList, latest: branchList[0] || {}, maxTs: branchList[0]?.updatedTs || 0 };
    }).filter(e => !query || e.cName.toLowerCase().includes(query) || e.branchList.some(c => (c.chatId + ' ' + c.innerVoice + ' ' + c.sceneBridge).toLowerCase().includes(query))).sort((a, b) => b.maxTs - a.maxTs);
    wrap.innerHTML = !charEntries.length ? '<div class="he-hint">暂无角色存档。在聊天窗保存一次即自动收录。</div>' : charEntries.map(e => '<div class="he-card he-shelf-card-click" data-act="shelf-open-char" data-char="' + escapeHtml(e.cName) + '"><div class="he-card-head"><span>' + escapeHtml(e.cName) + '</span><span class="he-badge">共 ' + e.branchList.length + ' 个分支 →</span></div><div class="he-hint">最新保存：' + escapeHtml(e.latest.updatedAt || '刚刚') + ' | 共 ' + (e.latest.actsCount || 0) + ' 幕</div></div>').join('');
  } else {
    const cName = S.shelfNav.charName;
    if (crumb) crumb.textContent = '角色书架 · ' + cName;
    if (backBtn) backBtn.style.display = 'inline-flex';
    const branches = Object.values(shelf[cName] || {}).filter(b => !query || (b.chatId + ' ' + b.innerVoice + ' ' + b.sceneBridge).toLowerCase().includes(query)).sort((a, b) => (b.updatedTs || 0) - (a.updatedTs || 0));
    wrap.innerHTML = !branches.length ? '<div class="he-hint">暂无匹配分支。</div>' : branches.map(item => {
      const isCurWin = activeCid && item.chatId === activeCid;
      const copyBtnHtml = !isCurWin ? ('<button type="button" class="he-btn he-btn-primary" data-act="shelf-copy-to-current" data-char="' + escapeHtml(cName) + '" data-chat="' + escapeHtml(item.chatId) + '">' + ICONS.copy + ' <span>覆盖到当前窗</span></button>') : '';
      return '<div class="he-card"><div class="he-card-head"><span>分支：' + escapeHtml(item.chatId) + (isCurWin ? ' <b style="color:var(--he-accent);">(当前窗口)</b>' : '') + '</span><span class="he-badge">共 ' + (item.actsCount || 0) + ' 幕</span></div><div class="he-hint">' + escapeHtml((item.sceneBridge || item.innerVoice || '暂无').slice(0, 68)) + '</div><div class="he-row" style="justify-content:space-between; margin-top:4px;"><div class="he-row">' + copyBtnHtml + '<button type="button" class="he-btn" data-act="shelf-edit-branch" data-char="' + escapeHtml(cName) + '" data-chat="' + escapeHtml(item.chatId) + '">' + ICONS.edit + ' <span>跨窗编辑</span></button><button type="button" class="he-btn" data-act="shelf-to-wb" data-char="' + escapeHtml(cName) + '" data-chat="' + escapeHtml(item.chatId) + '">' + ICONS.book + ' <span>世界书</span></button></div><button type="button" class="he-btn he-btn-danger" data-act="shelf-del-branch" data-char="' + escapeHtml(cName) + '" data-chat="' + escapeHtml(item.chatId) + '">' + ICONS.trash + '</button></div></div>';
    }).join('');
  }
}

function collectFormToData() {
  if (!document.getElementById('he-root')) return;
  const d = HE.getWorkingData(), prof = HE.getCurrentProfile(d), gs = S.globalSettings;
  const val = id => document.getElementById(id)?.value ?? '';
  const chk = id => !!document.getElementById(id)?.checked;

  const injEl = document.getElementById('he-f-injectMode'); if (injEl) d.injectMode = injEl.value || 'silent';
  if (S.renderedTabsSet.has('mind') && prof) {
    prof.name = val('he-f-profName').trim() || '当前角色'; prof.present = chk('he-f-profPresent');
    prof.affectionNote = val('he-f-affectionNote').trim(); d.affectionBoost = chk('he-f-affectionBoost');
    prof.careerLine = val('he-f-careerLine'); prof.innerVoice = val('he-f-innerVoice');
    prof.selfBase = val('he-f-selfBase'); prof.surfaceView = val('he-f-surfaceView');
    prof.subconscious = val('he-f-subconscious'); prof.anchors = val('he-f-anchors');
    d.initiativeCustomNote = val('he-f-initCustomNote');
    d.userNote.attitude = val('he-f-userAttitude'); d.userNote.bottomLine = val('he-f-userBottomLine');
  }
  if (S.renderedTabsSet.has('secret')) {
    d.secretFocusTarget = val('he-f-secretFocusTarget');
    d.secretLedger.truthAndMask = val('he-f-truthAndMask'); d.secretLedger.charClues = val('he-f-charClues'); d.secretLedger.hardFacts = val('he-f-hardFacts');
  }
  if (S.renderedTabsSet.has('acts')) {
    document.querySelectorAll('#he-acts-list [data-act-index]').forEach(card => {
      const idx = parseInt(card.getAttribute('data-act-index'), 10); if (!d.acts[idx]) return;
      const tEl = card.querySelector('.he-act-title'), kEl = card.querySelector('.he-act-keywords'), sEl = card.querySelector('.he-act-summary'), cEl = card.querySelector('.he-act-check');
      if (tEl) d.acts[idx].title = tEl.value;
      if (kEl) d.acts[idx].keywords = kEl.value;
      if (sEl) d.acts[idx].summary = sEl.value;
      if (cEl) d.acts[idx].checked = cEl.checked;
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

// ★ 一键无损清理多余滑动页（仅剔除每楼未选中的左右重Roll废稿，100%保留当前正在显示的正文与其他独立聊天分支）
function handleCleanExtraSwipes() {
  if (S.remoteEditTarget || !isValidActiveChat()) { HE.showToast('请先进入角色聊天窗口后再清理滑动页', 'err'); return; }
  const ctx = getCtx(), chat = ctx.chat || [];
  const stat = countExtraSwipesInChat(chat);
  if (stat.extra <= 0) { HE.showToast('当前聊天非常干净，没有多余的未选中滑动页！', 'ok'); return; }

  openConfirmDialog(
    '清理多余滑动页 (Swipes)',
    '检测到本窗口有 <b>' + stat.floors + '</b> 层楼残留了共 <b>' + stat.extra + '</b> 条未选中的历史重 Roll 滑动页废稿。<br/><br/>' +
    '<span style="color:var(--he-accent);">★ 安全承诺：仅清除每层楼里没被选中的左右备用滑动页，<b>100% 保留每层当前显示的正文</b>，且绝不影响酒馆其他独立聊天分支（Checkpoint / Branch）！</span>',
    '确认清理瘦身',
    async () => {
      HE.saveEmergencyFloorBackup('清理' + stat.extra + '条多余滑动页');
      let cleaned = 0;
      for (let i = 0; i < chat.length; i++) {
        const m = chat[i];
        if (!m || !Array.isArray(m.swipes) || m.swipes.length <= 1) continue;
        const curIdx = (typeof m.swipe_id === 'number' && m.swipes[m.swipe_id] !== undefined) ? m.swipe_id : 0;
        const keepMes = m.mes !== undefined ? m.mes : (m.swipes[curIdx] || '');
        cleaned += m.swipes.length - 1;
        m.swipes = [keepMes];
        m.swipe_id = 0;
        m.mes = keepMes;
        if (Array.isArray(m.swipe_info) && m.swipe_info.length > 1) {
          m.swipe_info = [m.swipe_info[curIdx] || m.swipe_info[0] || {}];
        }
        const domCounter = document.querySelector('#chat .mes[mesid="' + i + '"] .swipes-counter');
        if (domCounter) domCounter.textContent = '1/1';
      }
      await HE.safeSaveChatAsync(true);
      renderSingleTabLazy('npcs', true);
      HE.showToast('瘦身完成！已清理 ' + cleaned + ' 条多余废稿滑动页', 'ok');
    }
  );
}
// === [index.js 第 4 段结束！请回复“继续”获取最后第 5 段完结闭合] ===
  // === [index.js 第 5 段起点：紧接第 4 段末尾粘贴（直至文件底部 })(); 完整闭合）] ===

async function handleBatchGenerateActKeywords(d) {
  if (S.isSummarizing) return;
  const missing = [];
  (d.acts || []).forEach((a, idx) => { if (a && a.summary && !String(a.keywords || '').trim()) missing.push({ idx, title: a.title || ('第' + (idx + 1) + '幕'), summary: a.summary }); });
  if (!missing.length) { HE.showToast('所有分幕均已配有唤醒词！', 'ok'); return; }
  S.isSummarizing = true; HE.updateFabBusyBadge(true, '补唤醒词');
  const res = await HE.callCleanLLM('请读取分幕摘要，为每一幕提取 3~5 个具体回忆唤醒词（2~4字名词，逗号分隔），只输出 JSON 对象如：{"0": "旧书店, 暴雨"}', missing.map(m => '【序号 "' + m.idx + '" · ' + m.title + '】\n' + m.summary.slice(0, 600)).join('\n\n'), len => HE.updateFabBusyBadge(true, len + '字'), true, '批量补齐唤醒词');
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!res?.text) return;
  const parsed = HE.parseAiJson(res.text, res.logRef);
  if (!parsed || typeof parsed !== 'object') return;
  let cnt = 0;
  missing.forEach(m => { const val = parsed[String(m.idx)] ?? parsed[m.idx]; const str = Array.isArray(val) ? val.join(', ') : String(val || '').trim(); if (str && d.acts[m.idx]) { d.acts[m.idx].keywords = str; cnt++; } });
  await HE.saveWorkingData(); renderActsList(d); refreshHeaderBadgesOnly(); HE.flashFabDoneCheckmark(); HE.showToast('已补齐 ' + cnt + ' 个唤醒词！', 'ok');
}

async function pushSwipeToTargetFloor(floorIdx, newText) {
  const ctx = getCtx(); if (!isValidActiveChat() || !newText) return false;
  HE.saveEmergencyFloorBackup('写入第' + floorIdx + '楼新分支');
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
  const metaPrompt = '【心语回响 · 新局序幕场记单】\n请撰写全新的开篇第 0 楼正文。\n▶ 构想要求：\n' + (op.guidance || '依据角色卡与世界书构思富有呼吸感的开场画面。') + '\n▶ 细则：准确还原角色 ' + (ctx.name2 || 'Char') + ' 与玩家 ' + (ctx.name1 || 'User') + ' 性格；' + scaleRule + '；篇幅 ' + (op.wordTarget || '800-1500字') + ' 左右。\n' + statusLine;
  S.userAbortedCurrentTask = false; S.isSummarizing = true; HE.updateFabBusyBadge(true, '写开场白'); closePanel();
  let resultText = await HE.runViaRealTavernPipeline(metaPrompt);
  if (!resultText && !S.userAbortedCurrentTask) {
    const llmRes = await HE.callCleanLLM('你是细腻克制的互动叙事主笔，直接输出开篇正文。', metaPrompt, len => HE.updateFabBusyBadge(true, len + '字'), true, '生成开场白');
    if (llmRes?.text) resultText = HE.stripModelReasoningBlocks(llmRes.text); else { S.isSummarizing = false; HE.updateFabBusyBadge(false); return; }
  }
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!resultText) return;
  await pushSwipeToTargetFloor(0, resultText); HE.flashFabDoneCheckmark();
  const totalSwipes = ctx.chat?.[0]?.swipes?.length || 1;
  showFinishAlertModal('开场白已存入第 0 楼（分支 ' + totalSwipes + '/' + totalSwipes + '）！', resultText.replace(/<[^>]+>/g, '').trim().slice(0, 160) + '...', null, null, null);
}

async function handlePolishFloorZero(d) {
  if (!isValidActiveChat()) return;
  const ctx = getCtx(), curZeroText = String(ctx.chat?.[0]?.mes || '').trim(), note = String(d.openingDraft?.polishNote || '').trim();
  if (!curZeroText || !note) { HE.showToast('请确认第0楼非空且已填写修改要求', 'err'); return; }
  const polishPrompt = '【第 0 楼开场白精修单】\n请依据修改要求润色原稿，保留原有标签格式，直接输出成品正文：\n▶ 修改要求：\n' + note + '\n▶ 原稿：\n' + curZeroText;
  S.userAbortedCurrentTask = false; S.isSummarizing = true; HE.updateFabBusyBadge(true, '润色中'); closePanel();
  let polished = await HE.runViaRealTavernPipeline(polishPrompt);
  if (!polished && !S.userAbortedCurrentTask) {
    const llmRes = await HE.callCleanLLM('你是精准的小说编辑，只输出润色后的完整成品。', polishPrompt, len => HE.updateFabBusyBadge(true, len + '字'), true, '润色第 0 楼');
    if (llmRes?.text) polished = HE.stripModelReasoningBlocks(llmRes.text); else { S.isSummarizing = false; HE.updateFabBusyBadge(false); return; }
  }
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!polished) return;
  await pushSwipeToTargetFloor(0, polished); HE.flashFabDoneCheckmark();
  const totalSwipes = ctx.chat?.[0]?.swipes?.length || 1;
  showFinishAlertModal('第 0 楼润色完成（分支 ' + totalSwipes + '/' + totalSwipes + '）！', polished.replace(/<[^>]+>/g, '').trim().slice(0, 160) + '...', null, null, null);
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
  const llmRes = await HE.callCleanLLM('你是精准的叙事纠偏主刀编辑，严格按指令与角色心智重写该楼回复，保留原排版/状态栏格式，直接输出正文。', (dynRules ? (dynRules + '\n\n') : '') + '【前文】\n' + prevContext + '\n\n【第 ' + targetIdx + ' 楼原稿】\n' + curAiDraft + '\n\n【纠偏指令】\n' + note, len => HE.updateFabBusyBadge(true, len + '字'), true, '第 ' + targetIdx + ' 楼纠偏重写');
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!llmRes?.text) return;
  const rewritten = HE.stripModelReasoningBlocks(llmRes.text);
  await pushSwipeToTargetFloor(targetIdx, rewritten); HE.flashFabDoneCheckmark();
  const totalSwipes = ctx.chat?.[targetIdx]?.swipes?.length || 1;
  showFinishAlertModal('第 ' + targetIdx + ' 楼纠偏完成（分支 ' + totalSwipes + '/' + totalSwipes + '）！', rewritten.replace(/<[^>]+>/g, '').trim().slice(0, 160) + '...', null, null, null);
}

function applyParsedExternalMemoryToData(d, parsed, labelTag, endFloorOrNull, insertAtEnd) {
  const backupSnap = HE.makeDataSnapshotObject(d, labelTag + '前自动备份');
  const actTitle = parsed.newAct?.title || labelTag, actBody = parsed.newAct?.summary || parsed.summary || '';
  if (actBody) {
    const actObj = { id: 'act_abs_' + Date.now(), title: actTitle, keywords: parsed.newAct?.keywords || '', summary: actBody, startFloor: endFloorOrNull !== null ? 0 : null, endFloor: endFloorOrNull, checked: false, sendMode: 'always', includeInSend: true, isPreview: true };
    if (insertAtEnd) d.acts.push(actObj); else d.acts.unshift(actObj);
  }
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
  if (parsed.secretLedger) {
    d.secretLedger.truthAndMask = parsed.secretLedger.truthAndMask || d.secretLedger.truthAndMask;
    d.secretLedger.charClues = parsed.secretLedger.charClues || d.secretLedger.charClues;
    if (!d.locks.hardFacts) d.secretLedger.hardFacts = parsed.secretLedger.hardFacts || d.secretLedger.hardFacts;
  }
  if (parsed.snapshot) {
    d.snapshot.sceneBridge = parsed.snapshot.sceneBridge || d.snapshot.sceneBridge || '';
    d.snapshot.attireAndBody = parsed.snapshot.attireAndBody || d.snapshot.attireAndBody || '';
    d.snapshot.itemsAndTodos = parsed.snapshot.itemsAndTodos || d.snapshot.itemsAndTodos || '';
  }
  HE.applyAiTodosUpdate(d, parsed.todosUpdate); HE.applyAiFlashbacksUpdate(d, parsed.flashbacksUpdate);
  if (parsed.npcs) d.npcs = parsed.npcs;
  if (endFloorOrNull !== null) HE.setChatSummaryCursor(d, Math.max(HE.getEffectiveWindowLastFloor(d), endFloorOrNull));

  S.prePreviewBackup = backupSnap; S.isInPreviewState = true; S.renderedTabsSet.clear();
  fastSwitchTab('acts'); renderSingleTabLazy('acts', true); HE.flashFabDoneCheckmark();
  showFinishAlertModal(labelTag + '已转化入库！', '已自动拆解为分幕《' + actTitle + '》及角色心智状态，请核对后点确认存盘！', () => finalizeConfirmPreview(d), () => { fastSwitchTab('acts'); openPanel(); }, () => discardCurrentPreview(d));
}

async function handleAbsorbOldSummaryFloor(d) {
  if (S.remoteEditTarget || !isValidActiveChat()) return;
  const ctx = getCtx(), chat = ctx.chat || [], fIdx = parseInt(document.getElementById('he-absorb-floor-idx')?.value, 10);
  if (isNaN(fIdx) || fIdx < 0 || fIdx >= chat.length) { HE.showToast('请输入有效楼层号', 'err'); return; }
  const rawFloorText = String(chat[fIdx]?.mes || chat[fIdx]?.content || '').trim();
  if (rawFloorText.length < 20) { HE.showToast('该楼内容过短或为空', 'err'); return; }
  const presentNames = (d.profiles || []).filter(p => p.present !== false).map(p => p.name || ctx.name2 || '当前角色');
  S.isSummarizing = true; HE.updateFabBusyBadge(true, '导入旧档');
  const llmRes = await HE.callCleanLLM('你是旧档迁移归档师，请将历史总结转化为标准 JSON 结构！\n【当前主要角色】：' + presentNames.join('、') + '\n' + BASE_JSON_SCHEMA, '【既有档案】\n' + HE.buildSummaryReferenceBlock(d, true) + '\n\n【第 ' + fIdx + ' 楼原文】\n' + rawFloorText, len => HE.updateFabBusyBadge(true, len + '字'), false, '解析第 ' + fIdx + ' 楼总结');
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!llmRes?.text) return;
  const parsed = HE.parseAiJson(llmRes.text, llmRes.logRef);
  if (!parsed) { showErrorAlertModal('导入第 ' + fIdx + ' 楼总结', '无法解析为合法 JSON', llmRes.logRef?.errorDetail || ''); return; }
  applyParsedExternalMemoryToData(d, parsed, '第 ' + fIdx + ' 楼历史总结', fIdx, false);
}

async function handlePasteExternalMemoryImport(d) {
  if (!isValidActiveChat() && !S.remoteEditTarget) { HE.showToast('请先进入角色聊天窗口后再导入外部记忆', 'err'); return; }
  const extRaw = await openCustomInputModal('粘贴外部记忆文本一键归档', '支持粘贴其他总结插件文本、记事本手写前情、世界书旧剧情摘要等任意格式，AI 将自动拆解转化为分幕卷宗与角色心智档案：', '', true, '在此粘贴您的外部旧记忆全文...');
  if (!extRaw || extRaw.trim().length < 15) return;
  const ctx = getCtx(), presentNames = (d.profiles || []).filter(p => p.present !== false).map(p => p.name || ctx.name2 || '当前角色');
  S.isSummarizing = true; HE.updateFabBusyBadge(true, '转化记忆');
  const llmRes = await HE.callCleanLLM('你是首席外部记忆迁移归档师。请仔细阅读用户粘贴的【外部历史记忆文本】，不遗漏任何关键事件、原话誓言、人物关系、暗线设定与好感进度，将其完整转化为以下标准 JSON 结构！\n【当前主要角色】：' + presentNames.join('、') + '\n' + BASE_JSON_SCHEMA, '【当前既有档案参考（请在此基础上增量融合）】\n' + HE.buildSummaryReferenceBlock(d, true) + '\n\n【用户粘贴的外部记忆原文】\n' + extRaw.trim(), len => HE.updateFabBusyBadge(true, len + '字'), false, '转化外部记忆文本');
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!llmRes?.text) return;
  const parsed = HE.parseAiJson(llmRes.text, llmRes.logRef);
  if (!parsed) { showErrorAlertModal('转化外部记忆', '无法解析为合法 JSON', llmRes.logRef?.errorDetail || ''); return; }
  applyParsedExternalMemoryToData(d, parsed, '外部导入记忆卷宗', null, true);
}

async function finalizeConfirmPreview(d) {
  collectFormToData(); S.isInPreviewState = false;
  const latestActTitle = d.acts.length ? d.acts[d.acts.length - 1].title : '新阶段总结';
  d.acts.forEach(a => { delete a.isPreview; });
  HE.recordMindTimelineNodes(d, latestActTitle);
  if (S.prePreviewBackup) { d.history = Array.isArray(d.history) ? d.history : []; d.history.unshift(S.prePreviewBackup); if (d.history.length > 8) d.history.length = 8; S.prePreviewBackup = null; }
  await HE.saveWorkingData(); renderPanelFromData(); HE.showToast('新记忆已正式存盘', 'ok');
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
    d.npcs = b.npcs || ''; HE.setChatSummaryCursor(d, b.lastSummarizedFloor); S.prePreviewBackup = null;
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
    if (!rafId) rafId = requestAnimationFrame(() => { rafId = 0; if (isDown) fab.style.setProperty('transform', 'translate3d(' + Math.round(curLeft - baseLeft) + 'px, ' + Math.round(curTop - baseTop) + 'px, 0)', 'important'); });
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
  ['he-mod-acts', 'he-mod-mind', 'he-mod-userNote', 'he-mod-secret', 'he-mod-snapshot', 'he-sum-persona-bio', 'he-sum-inc-old-acts', 'he-sum-mute-prev-acts', 'he-auto-create-char', 'he-f-affectionBoost', 'he-f-initCustomNote', 'he-f-secretFocusTarget'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', async () => { collectFormToData(); await HE.saveWorkingData(); refreshHeaderBadgesOnly(); });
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
    if (inp && val) { inp.value = val; S.globalSettings.model = val; HE.saveGlobalSettings(); HE.showToast('已选用模型：' + val, 'ok'); }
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

  document.getElementById('he-tv-close')?.addEventListener('click', () => HE.closeTheaterViewerModal());
  document.getElementById('he-theater-viewer')?.addEventListener('click', e => { if (e.target.id === 'he-theater-viewer') HE.closeTheaterViewerModal(); });
  document.getElementById('he-submodal-close')?.addEventListener('click', closeSubModal);
  document.getElementById('he-submodal')?.addEventListener('click', e => { if (e.target.id === 'he-submodal') closeSubModal(); });
  document.getElementById('he-backdrop')?.addEventListener('click', e => { if (e.target.id === 'he-backdrop') closePanel(); });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    try { document.activeElement?.blur?.(); } catch (_) {}
    const fa = document.getElementById('he-finish-alert'), tv = document.getElementById('he-theater-viewer'), sm = document.getElementById('he-submodal'), bd = document.getElementById('he-backdrop');
    if (fa?.classList.contains('he-open')) { e.preventDefault(); e.stopPropagation(); fa.classList.remove('he-open'); }
    else if (tv?.classList.contains('he-open')) { e.preventDefault(); e.stopPropagation(); HE.closeTheaterViewerModal(); }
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
    else if (act === 'open-side-story') { collectFormToData(); HE.openSideStoryModal(d); }
    else if (act === 'pick-chat-wb-bio') { collectFormToData(); HE.openSideStoryWbPickerModal(d, true); }
    else if (act === 'gen-missing-act-kws') { collectFormToData(); await handleBatchGenerateActKeywords(d); }
    else if (act === 'clean-extra-swipes') handleCleanExtraSwipes();
    else if (act === 'edit-act-floors') {
      collectFormToData();
      const idx = parseInt(btn.getAttribute('data-idx'), 10), targetAct = d.acts[idx]; if (!targetAct) return;
      const curStr = (typeof targetAct.startFloor === 'number' && typeof targetAct.endFloor === 'number') ? (targetAct.startFloor + '-' + targetAct.endFloor) : (typeof targetAct.endFloor === 'number' ? ('0-' + targetAct.endFloor) : '');
      const raw = await openCustomInputModal('标注第 ' + (idx + 1) + ' 幕楼层范围', '格式示例：0-35（留空确定可清除标签；新总结会自动填写无需手填）：', curStr, false, '例: 0-35');
      if (raw === null) return;
      const trimmed = raw.trim();
      if (!trimmed) { targetAct.startFloor = null; targetAct.endFloor = null; }
      else {
        const m = trimmed.match(/(\d+)\s*[~～\-至到,，\s]\s*(\d+)/);
        if (m) { targetAct.startFloor = parseInt(m[1], 10); targetAct.endFloor = parseInt(m[2], 10); }
        else { const single = parseInt(trimmed, 10); if (!isNaN(single)) { targetAct.startFloor = 0; targetAct.endFloor = single; } }
      }
      await HE.saveWorkingData(); renderActsList(d); refreshHeaderBadgesOnly();
    } else if (act === 'grab-latest-affection') {
      const hit = HE.scanLatestAffectionInActiveChat(), inp = document.getElementById('he-f-affectionNote');
      if (hit && inp) { inp.value = hit; collectFormToData(); await HE.saveWorkingData(); refreshHeaderBadgesOnly(); HE.showToast('已抓到：' + hit, 'ok'); }
      else HE.showToast('近15楼未扫到标准好感词，可直接手填锁死！', 'err');
    } else if (act === 'import-st-jb') openImportStPresetModal('jailbreak');
    else if (act === 'import-st-postjb') openImportStPresetModal('postjb');
    else if (act === 'reset-default-jb') {
      openConfirmDialog('恢复默认破限词', '确定恢复出厂默认破限词吗？', '确认恢复', () => {
        gs.enableJailbreak = true; gs.jailbreakPrompt = DEFAULT_JAILBREAK_SYSTEM; gs.enablePostJailbreak = false; gs.postJailbreakPrompt = ''; gs.prefillText = DEFAULT_ASSISTANT_PREFILL;
        HE.saveGlobalSettings(); S.renderedTabsSet.delete('settings'); renderPanelFromData();
      });
    } else if (act === 'import-st-ref') openImportStPresetModal('extraref');
    else if (act === 'import-wb-ref') { collectFormToData(); openImportWorldBookEntriesModal(); }
    else if (act === 'open-backup-mgr') { collectFormToData(); openBackupModal(d); }
    else if (act === 'zoom-field') {
      const targetId = btn.getAttribute('data-target');
      if (targetId === 'he-set-prompt' && HE.getBuiltinById(gs.activePromptId)) { HE.showToast('默认提示词只读，请先点「新建副本」', 'err'); return; }
      openFieldZoomEditor(document.getElementById(targetId), btn.getAttribute('data-title'));
    } else if (act === 'zoom-act') {
      const idx = parseInt(btn.getAttribute('data-idx'), 10);
      openFieldZoomEditor(document.getElementById('he-act-ta-' + idx), '第 ' + (idx + 1) + ' 幕剧情卷宗');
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
      d.flashbacks.push({ id: 'fb_' + Date.now(), charName: HE.getCurrentProfile(d).name || '当前角色', keywords: kw, content, enabled: true, pinned: true, auto: false });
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
    else if (act === 'open-paste-ext-mem') { if (!S.isSummarizing) { collectFormToData(); HE.saveGlobalSettings(); await handlePasteExternalMemoryImport(d); } }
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
    else if (act === 'shelf-copy-to-current') { const cName = btn.getAttribute('data-char') || '', cId = btn.getAttribute('data-chat') || '', item = HE.loadShelf()?.[cName]?.[cId]; if (item) openBranchCopyConfirmModal(cName, cId, item); }
    else if (act === 'shelf-edit-branch') {
      const cName = btn.getAttribute('data-char') || '', cId = btn.getAttribute('data-chat') || '', item = HE.loadShelf()?.[cName]?.[cId]; if (!item) return;
      S.remoteEditTarget = { charName: cName, chatId: cId, data: item.structured ? HE.normalizeDataShape(JSON.parse(JSON.stringify(item.structured)), cName, cId) : HE.createEmptyChatData(cName, cId) };
      S.renderedTabsSet.clear(); fastSwitchTab('acts'); HE.showToast('已进入【' + cName + '】跨窗编辑', 'ok');
    } else if (act === 'exit-remote-edit') { collectFormToData(); await HE.saveWorkingData(); S.remoteEditTarget = null; S.renderedTabsSet.clear(); renderSingleTabLazy(S.currentTab, true); }
    else if (act === 'shelf-to-wb') { const item = HE.loadShelf()?.[btn.getAttribute('data-char')]?.[btn.getAttribute('data-chat')]; if (item) openWorldBookModal(item.fullText, item.charName); }
    else if (act === 'shelf-del-branch') {
      const cName = btn.getAttribute('data-char') || '', cId = btn.getAttribute('data-chat') || '';
      openConfirmDialog('删除书架存档', '确定移除【' + escapeHtml(cName) + ' · ' + escapeHtml(cId) + '】吗？', '确认移除', () => {
        const shelf = HE.loadShelf();
        if (shelf?.[cName]) { delete shelf[cName][cId]; if (!Object.keys(shelf[cName]).length) delete shelf[cName]; HE.saveShelfToStorage(shelf); }
        if (S.remoteEditTarget && S.remoteEditTarget.chatId === cId) S.remoteEditTarget = null;
        renderShelfView();
      });
    } else if (act === 'open-history') { collectFormToData(); openHistoryModal(d); }
    else if (act === 'open-floor-mgr') { collectFormToData(); openFloorManageModal(d); }
    else if (act === 'open-lore-sync' || act === 'open-wb-modal') { collectFormToData(); openWorldBookModal(HE.buildFormattedPromptBlock(d, false, false), S.remoteEditTarget ? S.remoteEditTarget.charName : (getCtx().name2 || '角色')); }
    else if (act === 'reset-last-floor') {
      const curWinF = HE.getEffectiveWindowLastFloor(d);
      const raw = await openCustomInputModal('修改本窗截止楼层', '填 -1 清空本窗游标，或填入本窗上次总结截止的楼号：', curWinF >= 0 ? String(curWinF) : '-1', false, '');
      if (raw !== null) { const n = parseInt(raw.trim(), 10); HE.setChatSummaryCursor(d, isNaN(n) || n < 0 ? -1 : n); await HE.saveWorkingData(); renderSingleTabLazy('npcs', true); }
    } else if (act === 'fill-new-floors') {
      if (!isValidActiveChat()) return;
      const chat = getCtx().chat || []; if (!chat.length) return;
      let lastCleanEnd = chat.length - 1;
      while (lastCleanEnd >= 0 && (!chat[lastCleanEnd] || chat[lastCleanEnd].is_system || HE.isSummaryFloorMessage(chat[lastCleanEnd]))) lastCleanEnd--;
      let lastSumIdx = -1;
      for (let k = chat.length - 1; k >= 0; k--) { if (HE.isSummaryFloorMessage(chat[k])) { lastSumIdx = k; break; } }
      const curWinF = HE.getEffectiveWindowLastFloor(d);
      if (!(d.acts && d.acts.length) && curWinF < 0 && lastSumIdx >= 0) HE.setChatSummaryCursor(d, lastSumIdx);
      const nextStart = HE.computeCleanNextStartFloor(d);
      if ((nextStart >= chat.length || lastCleanEnd < nextStart) && lastSumIdx >= 0 && lastSumIdx < lastCleanEnd) {
        let afterSum = lastSumIdx + 1;
        while (afterSum <= lastCleanEnd && (!chat[afterSum] || chat[afterSum].is_system || HE.isSummaryFloorMessage(chat[afterSum]))) afterSum++;
        if (afterSum <= lastCleanEnd) { document.getElementById('he-sum-start').value = String(afterSum); document.getElementById('he-sum-end').value = String(lastCleanEnd); return; }
      }
      if (nextStart >= chat.length || lastCleanEnd < nextStart) { HE.showToast('本窗口尚无未总结的新对话', 'err'); return; }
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
      const cWrap = document.getElementById('he-init-custom-wrap');
      if (cWrap) cWrap.style.display = d.initiativeGear === 4 ? 'block' : 'none';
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
    else if (act === 'add-act') { collectFormToData(); d.acts.push({ id: 'act_' + Date.now(), title: '手写分幕', keywords: '', summary: '', startFloor: null, endFloor: null, checked: false, sendMode: 'always', includeInSend: true }); await HE.saveWorkingData(); renderActsList(d); refreshHeaderBadgesOnly(); }
    else if (act === 'delete-act') {
      collectFormToData(); const idx = parseInt(btn.getAttribute('data-idx'), 10);
      openConfirmDialog('删除分幕', '确定删除第 ' + (idx + 1) + ' 幕吗？', '确认删除', async () => { HE.pushHistorySnapshot(d, '删除分幕前备份'); d.acts.splice(idx, 1); await HE.saveWorkingData(); renderActsList(d); refreshHeaderBadgesOnly(); });
    } else if (act === 'merge-selected-acts') {
      collectFormToData(); const selectedIndices = []; d.acts.forEach((a, idx) => { if (a.checked) selectedIndices.push(idx); });
      if (selectedIndices.length < 2) { HE.showToast('请至少勾选 2 个分幕', 'err'); return; }
      openMergeActsModal(d, selectedIndices, customNote => handleMergeSelectedActs(d, selectedIndices, customNote));
    } else if (act === 'hide-floors' || act === 'unhide-floors') {
      if (!isValidActiveChat()) return;
      const toHide = act === 'hide-floors';
      openConfirmDialog(toHide ? '隐藏指定楼层' : '恢复显示楼层', '确定<b>' + (toHide ? '隐藏' : '恢复显示') + '</b>所选范围楼层吗？', '确认执行', () => handleHideOrUnhideFloors(toHide));
    } else if (act === 'save-all') {
      collectFormToData(); HE.saveGlobalSettings();
      if (S.isInPreviewState) { S.isInPreviewState = false; S.prePreviewBackup = null; const latestTitle = d.acts.length ? d.acts[d.acts.length - 1].title : '手动存档'; d.acts.forEach(a => { delete a.isPreview; }); HE.recordMindTimelineNodes(d, latestTitle); }
      HE.pushHistorySnapshot(d, '手动保存备份');
      if (await HE.saveWorkingData()) { renderActsList(d); refreshHeaderBadgesOnly(); HE.flashButtonSaved(btn, '已保存'); HE.showToast('已保存落盘', 'ok'); }
    } else if (act === 'run-summary') {
      if (S.isSummarizing || S.remoteEditTarget || !isValidActiveChat()) return;
      collectFormToData(); HE.saveGlobalSettings();
      const slice = HE.extractChatSliceText(document.getElementById('he-sum-start')?.value, document.getElementById('he-sum-end')?.value, document.getElementById('he-sum-skip')?.value);
      if (!slice.count) { HE.showToast('所选范围内无有效楼层', 'err'); return; }
      const scoreTip = slice.latestScoreHint ? ('<br/><span style="color:var(--he-accent);">★ 已打捞好感基准：' + escapeHtml(slice.latestScoreHint) + '</span>') : '';
      openConfirmDialog('提炼记忆总结', '即将读取第 <b>' + slice.actualStart + ' ~ ' + slice.actualEnd + '</b> 楼（共 ' + slice.count + ' 条）进行归档（自动生成楼层标签）。' + scoreTip, '开始提炼', () => executeSummaryRequest(d, slice, false));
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
  for (let i = s; i <= e; i++) { if (chat[i]) { chat[i].is_system = !!toHide; document.querySelector('#chat .mes[mesid="' + i + '"]')?.setAttribute('is_system', String(!!toHide)); } }
  HE.invalidateMountedCache(); await HE.safeSaveChatAsync(true); refreshHeaderBadgesOnly();
  HE.showToast(toHide ? ('已隐藏第 ' + s + '~' + e + ' 楼') : ('已恢复显示第 ' + s + '~' + e + ' 楼'), 'ok');
}

async function executeSummaryRequest(d, slice, isSilentAuto) {
  const gs = S.globalSettings, noteVal = isSilentAuto ? '' : (document.getElementById('he-sum-note')?.value || '');
  const presentNames = (d.profiles || []).filter(p => p.present !== false).map(p => p.name || '当前角色');
  const includeOldActs = isSilentAuto ? true : (d.sumIncludeOldActs !== false);

  S.isSummarizing = true; HE.updateFabBusyBadge(true, '提炼中');
  const activePrm = HE.getAllPromptPresets().find(p => p.id === gs.activePromptId) || BUILTIN_PROMPTS[0];
  const promptBody = activePrm.builtin ? activePrm.content : (gs.customPrompt || activePrm.content);
  const sysPrompt = promptBody + '\n\n' + HE.getSpanRuleText(slice.count, noteVal, presentNames);
  const refBlock = HE.buildSummaryReferenceBlock(d, includeOldActs);

  let backstoryBlock = '';
  if (d.sumAttachPersonaBio !== false) {
    const bioParts = [], charBio = HE.getActiveCharacterBaseBio(), userBio = HE.getActiveUserPersonaBio();
    if (charBio) bioParts.push('• 角色设定：\n' + charBio);
    if (userBio) bioParts.push('• ' + userBio);
    if (Array.isArray(d.ssPickedWbEntries) && d.ssPickedWbEntries.length) bioParts.push('• 世界书补充：\n' + d.ssPickedWbEntries.map(e => '[' + e.name + ']：' + e.content).join('\n'));
    if (bioParts.length) backstoryBlock = '【原始前史底色】\n' + bioParts.join('\n\n') + '\n\n';
  }

  const taskLabel = (isSilentAuto ? '自动提炼第 ' : '提炼第 ') + slice.actualStart + '~' + slice.actualEnd + ' 楼总结';
  const llmRes = await HE.callCleanLLM(sysPrompt, backstoryBlock + '【既有记忆参考（请完整继承个人主线、好感基准 affectionNote 与 ★ 免死锚点！）】\n' + refBlock + '\n\n【待总结内容（第' + slice.actualStart + '~' + slice.actualEnd + '楼）】\n' + slice.text, recvLen => HE.updateFabBusyBadge(true, recvLen + '字'), false, taskLabel);
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!llmRes?.text) return;

  const parsed = HE.parseAiJson(llmRes.text, llmRes.logRef);
  if (!parsed) { showErrorAlertModal(taskLabel, '输出未能解析为合法 JSON', llmRes.logRef?.errorDetail || ''); return; }

  const backupSnap = HE.makeDataSnapshotObject(d, isSilentAuto ? '定时自动总结前备份' : 'AI提炼前旧档备份');
  if (!isSilentAuto && d.sumMutePrevActs) d.acts.forEach(oldAct => { if (oldAct.sendMode === 'always') { oldAct.sendMode = 'keyword'; oldAct.includeInSend = false; } });

  const actTitle = parsed.newAct?.title || ('第 ' + slice.actualStart + '~' + slice.actualEnd + ' 楼阶段记录'), actKws = parsed.newAct?.keywords || '', actBody = parsed.newAct?.summary || parsed.summary || '';
  if (actBody) {
    d.acts.push({ id: 'act_' + Date.now(), title: actTitle, keywords: actKws, summary: actBody, startFloor: slice.actualStart, endFloor: slice.actualEnd, checked: false, sendMode: 'always', includeInSend: true, isPreview: !isSilentAuto });
  }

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
  HE.setChatSummaryCursor(d, Math.max(HE.getEffectiveWindowLastFloor(d), slice.actualEnd));

  S.renderedTabsSet.clear(); HE.flashFabDoneCheckmark();
  if (isSilentAuto) {
    HE.recordMindTimelineNodes(d, actTitle); d.history.unshift(backupSnap); if (d.history.length > 8) d.history.length = 8;
    await HE.saveWorkingData(); renderSingleTabLazy(S.currentTab, true);
    HE.showToast('第 ' + slice.actualStart + '~' + slice.actualEnd + ' 楼自动总结已存盘', 'ok', () => { fastSwitchTab('acts'); openPanel(); }, 5000);
    return;
  }
  S.prePreviewBackup = backupSnap; S.isInPreviewState = true;
  fastSwitchTab('acts'); renderSingleTabLazy('acts', true);
  showFinishAlertModal('第 ' + slice.actualStart + '~' + slice.actualEnd + ' 楼记忆提炼完成！', '新分幕《' + actTitle + '》(#' + slice.actualStart + '~#' + slice.actualEnd + '楼)：\n' + (actBody || '（已更新心智与好感基准）').slice(0, 150) + '...', () => finalizeConfirmPreview(d), () => { fastSwitchTab('acts'); openPanel(); }, () => discardCurrentPreview(d));
}

async function handleMergeSelectedActs(d, selectedIndices, customNote) {
  S.isSummarizing = true; HE.updateFabBusyBadge(true, '合并中');
  const toMergeText = selectedIndices.map(i => '【第' + (i + 1) + '幕 · ' + d.acts[i].title + '】\n' + d.acts[i].summary).join('\n\n');
  const llmRes = await HE.callCleanLLM('请将勾选分幕浓缩合并为脉络清晰、保留关键原话与转折的详实卷宗（500~1000字），直接输出正文。' + (customNote ? ('\n\n【用户叮嘱】：\n' + customNote) : ''), toMergeText, len => HE.updateFabBusyBadge(true, len + '字'), true, '合并分幕');
  S.isSummarizing = false; HE.updateFabBusyBadge(false);
  if (!llmRes?.text) return;
  HE.pushHistorySnapshot(d, '合并分幕前备份');
  const firstIdx = selectedIndices[0];
  const mergedTitle = selectedIndices.map(i => d.acts[i].title).filter(Boolean).join(' + ');
  const mergedKws = Array.from(new Set(selectedIndices.flatMap(i => String(d.acts[i]?.keywords || '').split(/[,，、\s]+/).map(s => s.trim()).filter(Boolean)))).slice(0, 6).join(', ');
  const starts = selectedIndices.map(i => d.acts[i]?.startFloor).filter(v => typeof v === 'number' && !isNaN(v));
  const ends = selectedIndices.map(i => d.acts[i]?.endFloor).filter(v => typeof v === 'number' && !isNaN(v));
  d.acts[firstIdx] = { id: 'act_' + Date.now(), title: mergedTitle || '合并卷宗', keywords: mergedKws, summary: HE.stripModelReasoningBlocks(llmRes.text), startFloor: starts.length ? Math.min(...starts) : null, endFloor: ends.length ? Math.max(...ends) : null, checked: false, sendMode: 'always', includeInSend: true };
  for (let k = selectedIndices.length - 1; k >= 1; k--) d.acts.splice(selectedIndices[k], 1);
  await HE.saveWorkingData(); renderActsList(d); refreshHeaderBadgesOnly(); HE.flashFabDoneCheckmark(); HE.showToast('已成功合并 ' + selectedIndices.length + ' 个分幕！', 'ok');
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
        if (wrap && sel) { wrap.style.display = 'block'; sel.innerHTML = '<option value="">-- 已拉取 ' + list.length + ' 个模型 --</option>' + list.map(id => '<option value="' + escapeHtml(id) + '">' + escapeHtml(id) + '</option>').join(''); }
        HE.showToast('已拉取 ' + list.length + ' 个模型', 'ok'); return;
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
        if (document.getElementById('he-root')) {
          if (document.getElementById('he-backdrop')?.classList.contains('he-open')) renderSingleTabLazy(S.currentTab, true);
          else refreshHeaderBadgesOnly();
        }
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
          if (wokeOnly.length) macroBlock = '<heart_echo_woke_archive>\n【当轮唤醒的旧日分幕卷宗】\n' + wokeOnly.map(w => '- [第' + (w.idx + 1) + '幕 · ' + w.act.title + ']：' + w.act.summary).join('\n') + '\n</heart_echo_woke_archive>';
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
            if (freshScore) p0.affectionNote = freshScore + '（第' + (chat.length - 1) + '楼）';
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
              HE.showToast('已新增 ' + validNewCount + ' 楼对话 · 点此提炼记忆', 'ok', () => {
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
            HE.executeSideStoryGeneration(d, HE.pickRandomBlindSideStoryPreset(), '', true, null, true);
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
    console.log('[' + PLUGIN_NAME + '] v' + PLUGIN_VERSION + ' 5-module edition booted safely.');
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
