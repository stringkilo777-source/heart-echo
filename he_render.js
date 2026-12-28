(function () {
'use strict';

// =========================================================================
// HeartEcho v1.8.8 模块 2/4：he_render.js
// 职责：状态与存档持久化、Zine画报/Zine问答/古风岁时雕版渲染引擎、Canvas 2D 超清导图
// =========================================================================

const HE = window.HeartEchoCore = window.HeartEchoCore || {};

HE.state = {
  globalSettings: HE.createDefaultSettings(),
  shelfMemCache: null,
  vaultMemCache: null,
  currentTab: 'acts',
  isFullscreen: false,
  shelfNav: { level: 1, charName: '' },
  remoteEditTarget: null,
  isSummarizing: false,
  activeAbortController: null,
  userAbortedCurrentTask: false,
  fabCheckmarkTimer: null,
  tokenDebounceTimer: null,
  chatChangeDebounceTimer: null,
  fabObsDebounceTimer: null,
  deferredSaveTimer: null,
  pendingDeferredChatSave: false,
  ssDraftExtraNote: '',
  activeSideStoryRefreshHook: null,
  isInPreviewState: false,
  prePreviewBackup: null,
  diagnosticLogs: [],
  mountedCache: { chatId: '', len: -1, lastMesRef: null, indices: [] },
  renderedTabsSet: new Set()
};

HE.getAllPromptPresets = function () { return [...HE.BUILTIN_PROMPTS, ...(HE.state.globalSettings.userPromptPresets || [])]; };
HE.getAllSideStoryPresets = function () { return [...HE.BUILTIN_SIDE_STORIES, ...(HE.state.globalSettings.sideStoryPresets || [])]; };

HE.normalizeSkinOptionId = function (rawId, legacyMap, validList, fallbackId) {
  const mapped = (legacyMap && legacyMap[rawId]) ? legacyMap[rawId] : rawId;
  return validList.some(x => x.id === mapped) ? mapped : fallbackId;
};

HE.storyContainsRawHtml = function (storyObj) {
  const c = String(storyObj?.content || '').trim();
  return /<(?:div|style|table|section|article)\b[\s\S]*>/i.test(c);
};

HE.loadSideStoryVault = function () {
  if (Array.isArray(HE.state.vaultMemCache)) return HE.state.vaultMemCache;
  try {
    const raw = localStorage.getItem(HE.STORAGE_VAULT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    HE.state.vaultMemCache = Array.isArray(parsed) ? parsed : [];
  } catch (_) { HE.state.vaultMemCache = []; }
  return HE.state.vaultMemCache;
};

HE.saveSideStoryVault = function (newList) {
  try {
    const prevLen = Array.isArray(HE.state.vaultMemCache) ? HE.state.vaultMemCache.length : 0;
    const clean = (Array.isArray(newList) ? newList : []).filter(it => it && it.content);
    clean.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const result = [];
    let unstarredCount = 0;
    for (const item of clean) {
      if (item.starred) result.push(item);
      else if (unstarredCount < 100) { unstarredCount++; result.push(item); }
    }
    if (prevLen >= 6 && result.length < prevLen * 0.4) {
      const oldRaw = localStorage.getItem(HE.STORAGE_VAULT_KEY);
      if (oldRaw) localStorage.setItem(HE.STORAGE_VAULT_KEY + '_bak', oldRaw);
    }
    HE.state.vaultMemCache = result;
    localStorage.setItem(HE.STORAGE_VAULT_KEY, JSON.stringify(result));
    return true;
  } catch (e) {
    console.warn('[HeartEcho] Vault save warning:', e);
    return false;
  }
};

HE.addStoryToGlobalVault = function (storyObj) {
  const vault = HE.loadSideStoryVault().slice();
  vault.unshift(Object.assign({
    id: 'st_' + Date.now() + '_' + Math.floor(Math.random() * 999),
    ts: Date.now(),
    starred: false
  }, storyObj));
  HE.saveSideStoryVault(vault);
  return vault[0];
};

HE.migrateLegacyChatStoriesToVault = function (chatData, fallbackCharName, fallbackChatId) {
  if (!chatData || !Array.isArray(chatData.sideStories) || !chatData.sideStories.length) return;
  const vault = HE.loadSideStoryVault().slice();
  const existingIds = new Set(vault.map(v => v.id));
  let added = false;
  chatData.sideStories.forEach((oldSt, idx) => {
    if (!oldSt || !oldSt.content) return;
    const stId = oldSt.id || ('legacy_' + (oldSt.time || idx) + '_' + (oldSt.title || ''));
    if (existingIds.has(stId)) return;
    existingIds.add(stId);
    const hasRaw = /<(?:div|style|table)\b/i.test(String(oldSt.content || ''));
    vault.push({
      id: stId, charName: oldSt.charName || fallbackCharName || '未知角色', chatId: oldSt.chatId || fallbackChatId || '',
      templateName: oldSt.templateName || '', title: oldSt.title || '历史收藏番外', time: oldSt.time || '',
      ts: Date.now() - idx * 1000, starred: !!oldSt.starred, renderMode: hasRaw ? 'html' : 'skin',
      skinCfg: oldSt.skinCfg || null, meta: oldSt.meta || null, content: oldSt.content
    });
    added = true;
  });
  if (added) HE.saveSideStoryVault(vault);
};

HE.extractAiCustomTitle = function (rawText, fallbackTitle) {
  const str = String(rawText || '');
  const grabComment = key => {
    const reg = new RegExp(`<!--\\s*${key}\\s*[:：]\\s*([\\s\\S]*?)-->`, 'i');
    const m = str.match(reg);
    const val = m ? m.at(1) : '';
    return val ? String(val).replace(/[\r\n<>]/g, '').trim() : '';
  };
  const meta = {
    coords: grabComment('COORDS').slice(0, 64),
    tags: grabComment('TAGS').slice(0, 72),
    epigraph: grabComment('EPIGRAPH').slice(0, 120)
  };
  const mTitle = str.match(/<!--\s*TITLE\s*[:：]\s*([\s\S]*?)-->/i);
  const rawT = mTitle ? mTitle.at(1) : '';
  if (rawT) {
    const t = String(rawT).replace(/[\r\n<>]/g, '').trim().slice(0, 32);
    const cleanedBody = str.replace(mTitle[0], '').trim();
    if (t) return { title: t, body: cleanedBody, meta };
  }
  return { title: fallbackTitle || '番外手札', body: str.trim(), meta };
};

HE.pushDiagnosticLog = function (entry) {
  if (HE.state.diagnosticLogs[0] === entry) return;
  HE.state.diagnosticLogs.unshift(entry);
  if (HE.state.diagnosticLogs.length > 5) HE.state.diagnosticLogs.length = 5;
};

HE.ensureToastWrap = function () {
  let wrap = document.getElementById('he-toast-wrap');
  if (!wrap && document.body) {
    wrap = document.createElement('div');
    wrap.id = 'he-toast-wrap';
    const cur = HE.state.globalSettings.theme || 'auto';
    if (cur !== 'auto') wrap.classList.add('he-theme-' + cur);
    wrap.addEventListener('click', e => e.stopPropagation());
    wrap.addEventListener('pointerdown', e => e.stopPropagation());
    document.body.appendChild(wrap);
  }
  return wrap;
};

HE.showToast = function (message, type, clickAction, customMs) {
  const wrap = HE.ensureToastWrap();
  if (!wrap) return;
  const shortMsg = String(message || '').length > 50 ? (String(message).slice(0, 48) + '…') : String(message || '');
  const item = document.createElement('div');
  const isErr = type === 'err';
  item.className = `he-toast ${isErr ? 'he-toast-err' : ''}`;
  item.innerHTML = `<span class="he-toast-icon">${isErr ? HE.ICONS.alert : HE.ICONS.check}</span><span>${HE.escapeHtml(shortMsg)}</span>`;
  item.addEventListener('pointerdown', e => e.stopPropagation());
  item.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation(); item.remove();
    if (typeof clickAction === 'function') clickAction();
    else if (clickAction === true && typeof HE.openPanel === 'function') HE.openPanel();
  });
  wrap.appendChild(item);
  setTimeout(() => { if (item.parentNode) item.remove(); }, customMs || (isErr ? 4500 : 3400));
};

HE.setStatus = function (msg) { const el = document.getElementById('he-status-text'); if (el) el.textContent = msg || '就绪'; };

HE.syncAbortButtonsVisibility = function () {
  const footerAbort = document.getElementById('he-footer-abort-btn');
  if (footerAbort) footerAbort.style.display = HE.state.isSummarizing ? 'inline-flex' : 'none';
  const ssAbort = document.getElementById('he-ss-abort-btn');
  if (ssAbort) ssAbort.style.display = HE.state.isSummarizing ? 'inline-flex' : 'none';
};

HE.updateFabBusyBadge = function (isBusy, badgeText) {
  const fab = document.getElementById('he-fab');
  if (HE.state.fabCheckmarkTimer) { clearTimeout(HE.state.fabCheckmarkTimer); HE.state.fabCheckmarkTimer = null; }
  if (fab) {
    fab.classList.remove('he-done');
    fab.style.setProperty('overflow', 'visible', 'important');
    if (fab.dataset.showingCheck === '1' || !fab.querySelector('#he-fab-badge')) {
      fab.dataset.showingCheck = '0';
      fab.innerHTML = `${HE.ICONS.echo}<span id="he-fab-badge"></span>`;
    }
  }
  const badge = document.getElementById('he-fab-badge');
  if (isBusy) {
    if (fab) { fab.style.removeProperty('transform'); fab.classList.add('he-busy'); }
    if (badge) badge.innerHTML = HE.escapeHtml(badgeText || '生成中');
    HE.setStatus(badgeText ? `运行中 (${badgeText})` : '生成中...');
  } else {
    if (fab) fab.classList.remove('he-busy');
    if (badge) badge.innerHTML = '';
    if (!HE.state.userAbortedCurrentTask) HE.setStatus('就绪');
  }
  HE.syncAbortButtonsVisibility();
};

HE.flashFabDoneCheckmark = function () {
  const fab = document.getElementById('he-fab');
  if (!fab) return;
  fab.classList.remove('he-busy');
  fab.classList.add('he-done');
  fab.dataset.showingCheck = '1';
  fab.style.setProperty('overflow', 'visible', 'important');
  fab.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg><span id="he-fab-badge">完成</span>`;
  fab.addEventListener('pointerdown', () => {
    if (fab.dataset.showingCheck === '1') {
      fab.dataset.showingCheck = '0';
      fab.classList.remove('he-done');
      fab.innerHTML = `${HE.ICONS.echo}<span id="he-fab-badge"></span>`;
    }
  }, { once: true });
};

HE.abortCurrentLLMTask = function () {
  HE.state.userAbortedCurrentTask = true;
  try { HE.state.activeAbortController?.abort(); } catch (_) {}
  HE.state.isSummarizing = false; HE.updateFabBusyBadge(false); HE.setStatus('已手动停止'); HE.showToast('已停止当前生成任务', 'err');
};

HE.flashButtonSaved = function (btnEl, tempText) {
  if (!btnEl) return;
  const origHtml = btnEl.innerHTML;
  btnEl.classList.add('he-btn-saved');
  btnEl.innerHTML = `${HE.ICONS.check}<span style="white-space:nowrap !important; pointer-events:none !important;">${HE.escapeHtml(tempText || '已保存')}</span>`;
  setTimeout(() => { btnEl.classList.remove('he-btn-saved'); btnEl.innerHTML = origHtml; }, 1400);
};

HE.loadGlobalSettings = function () {
  try {
    const ctx = HE.getCtx();
    const extStore = (ctx.extensionSettings || window.extension_settings || {})[HE.PLUGIN_ID];
    const rawLocal = localStorage.getItem(HE.STORAGE_GLOBAL_KEY);
    const parsedLocal = rawLocal ? JSON.parse(rawLocal) : null;
    const gs = Object.assign(HE.createDefaultSettings(), extStore || {}, parsedLocal || {});
    if (!Array.isArray(gs.apiPresets)) gs.apiPresets = [];
    if (!Array.isArray(gs.userPromptPresets)) gs.userPromptPresets = [];
    if (!Array.isArray(gs.sideStoryPresets)) gs.sideStoryPresets = [];
    gs.sideStoryPresets.forEach(p => { if (p && !p.renderMode) p.renderMode = p.htmlMode === false ? 'skin' : 'html'; });
    if (!Array.isArray(gs.ssBlindPool)) gs.ssBlindPool = [];
    if (typeof gs.ssAutoInterval !== 'number' || gs.ssAutoInterval < 5) gs.ssAutoInterval = 30;
    if (!['off', 'auto'].includes(gs.ssAutoMode)) gs.ssAutoMode = 'off';
    if (typeof gs.ssContextFloors !== 'number' || isNaN(gs.ssContextFloors) || gs.ssContextFloors < 0) gs.ssContextFloors = 15;

    const allFonts = HE.getAllAvailableSkinFonts();
    const allPals = HE.getAllAvailablePalettes();
    gs.ssSkinLayout = HE.normalizeSkinOptionId(gs.ssSkinLayout, HE.LEGACY_LAYOUT_MAP, HE.SS_LAYOUTS, 'zine_poster');
    if (gs.ssSkinPalette !== 'custom_live') {
      gs.ssSkinPalette = HE.normalizeSkinOptionId(gs.ssSkinPalette, HE.LEGACY_PALETTE_MAP, allPals, 'warm_book');
    }
    gs.ssSkinFont = HE.normalizeSkinOptionId(gs.ssSkinFont, HE.LEGACY_FONT_MAP, allFonts, 'chuxia');
    if (gs.ssTitleFont !== 'same' && !allFonts.some(x => x.id === gs.ssTitleFont)) gs.ssTitleFont = 'same';
    if (!HE.SS_SIZES.some(x => x.id === gs.ssSkinSize)) gs.ssSkinSize = 'md';
    if (typeof gs.ssShowCharAttr !== 'boolean') gs.ssShowCharAttr = false;

    if (!['off', 'avatar', 'custom'].includes(gs.ssHeroMode)) gs.ssHeroMode = gs.ssShowHeroAvatar ? 'avatar' : 'off';
    const clampInt = (v, minV, maxV, defV) => { const n = parseInt(String(v ?? '').replace('%', ''), 10); return isNaN(n) ? defV : Math.max(minV, Math.min(maxV, n)); };
    gs.ssHeroHeight = clampInt(gs.ssHeroHeight, 60, 600, 250);
    gs.ssHeroScale = clampInt(gs.ssHeroScale, 50, 300, 100);
    gs.ssHeroPosX = clampInt(gs.ssHeroPosX, 0, 100, 50);
    gs.ssHeroPos = clampInt(gs.ssHeroPos, 0, 100, 18);
    gs.ssHeroFeather = clampInt(gs.ssHeroFeather, 0, 95, 55);
    const hb = parseFloat(gs.ssHeroBlur);
    gs.ssHeroBlur = isNaN(hb) ? 0 : Math.max(0, Math.min(15, hb));
    if (typeof gs.ssHeroAssetId !== 'string') gs.ssHeroAssetId = '';

    if (!['off', 'tavern', 'custom'].includes(gs.ssBgMode)) gs.ssBgMode = 'off';
    let bgOp = Number(gs.ssBgOpacity);
    if (isNaN(bgOp)) bgOp = 85; else if (bgOp > 0 && bgOp <= 1) bgOp = Math.round(bgOp * 100);
    gs.ssBgOpacity = Math.max(0, Math.min(100, Math.round(bgOp)));
    gs.ssBgScale = clampInt(gs.ssBgScale, 20, 250, 100);
    if (!['repeat', 'cover', 'top'].includes(gs.ssBgRepeat)) gs.ssBgRepeat = 'repeat';
    if (typeof gs.ssBgAssetId !== 'string') gs.ssBgAssetId = '';

    if (typeof gs.ssUseTavernRegex !== 'boolean') gs.ssUseTavernRegex = false;
    if (!gs.ssRegexWrapTag || typeof gs.ssRegexWrapTag !== 'string') gs.ssRegexWrapTag = 'theater';
    if (!gs.ssCustomHtmlTpl || typeof gs.ssCustomHtmlTpl !== 'string') gs.ssCustomHtmlTpl = HE.DEFAULT_CUSTOM_SKIN_TPL;

    if (typeof gs.timeoutSec !== 'number' || gs.timeoutSec < 30) gs.timeoutSec = 600;
    if (typeof gs.maxTokens !== 'number' || gs.maxTokens < 0) gs.maxTokens = 0;
    if (!['', 'auto', 'low', 'medium', 'high'].includes(gs.reasoningEffort)) gs.reasoningEffort = 'auto';
    if (typeof gs.enableCleanTags !== 'boolean') gs.enableCleanTags = true;
    if (typeof gs.cleanTags !== 'string') gs.cleanTags = HE.DEFAULT_CLEAN_TAGS;
    if (!gs.jailbreakPrompt) gs.jailbreakPrompt = HE.DEFAULT_JAILBREAK_SYSTEM;
    if (typeof gs.postJailbreakPrompt !== 'string') gs.postJailbreakPrompt = '';
    if (!gs.prefillText || gs.prefillText === '{"characterMinds":') gs.prefillText = HE.DEFAULT_ASSISTANT_PREFILL;
    if (!HE.THEME_LIST.some(t => t.id === gs.theme)) gs.theme = 'auto';

    HE.state.globalSettings = gs;
    const activeBuiltin = HE.getBuiltinById(gs.activePromptId);
    if (activeBuiltin) gs.customPrompt = activeBuiltin.content;
    else if (!gs.customPrompt) { gs.activePromptId = 'builtin_echo'; gs.customPrompt = HE.BUILTIN_PROMPTS[0].content; }
    const allSS = HE.getAllSideStoryPresets();
    const curSS = allSS.find(s => s.id === gs.activeSideStoryId) || HE.BUILTIN_SIDE_STORIES[0];
    gs.activeSideStoryId = curSS.id;
    if (curSS.builtin) gs.customSideStoryPrompt = curSS.content;
    gs.customSideStoryRenderMode = curSS.renderMode || 'skin';
  } catch (_) {}
};

HE.saveGlobalSettings = function () {
  try {
    const gs = HE.state.globalSettings;
    localStorage.setItem(HE.STORAGE_GLOBAL_KEY, JSON.stringify(gs));
    const ctx = HE.getCtx();
    const extRoot = ctx.extensionSettings || window.extension_settings;
    if (extRoot) extRoot[HE.PLUGIN_ID] = gs;
    ctx.saveSettingsDebounced?.();
    window.saveSettingsDebounced?.();
  } catch (_) {}
};

HE.normalizeActMode = function (act) {
  if (!act || typeof act !== 'object') return { id: 'act_' + Date.now(), title: '', keywords: '', summary: '', checked: false, sendMode: 'always', includeInSend: true };
  if (!['always', 'keyword', 'off'].includes(act.sendMode)) act.sendMode = act.includeInSend === false ? 'keyword' : 'always';
  act.includeInSend = act.sendMode === 'always';
  if (typeof act.keywords !== 'string') act.keywords = '';
  return act;
};

HE.normalizeDataShape = function (d, defaultName, chatIdHint) {
  const base = HE.createEmptyChatData(defaultName);
  if (!Array.isArray(d.profiles) || !d.profiles.length) {
    const migrated = HE.createSingleProfile(defaultName);
    if (d.charMind) Object.assign(migrated, d.charMind);
    d.profiles = [migrated];
  }
  d.profiles.forEach(p => {
    if (typeof p.careerLine !== 'string') p.careerLine = '';
    if (typeof p.affectionNote !== 'string') p.affectionNote = '';
  });
  if (typeof d.activeCharIdx !== 'number' || d.activeCharIdx < 0 || d.activeCharIdx >= d.profiles.length) d.activeCharIdx = 0;
  if (typeof d.lastSummarizedFloor !== 'number') d.lastSummarizedFloor = -1;
  if (typeof d.lastSideStoryFloor !== 'number') d.lastSideStoryFloor = -1;
  d.sendModules = Object.assign(base.sendModules, d.sendModules || {});
  if (typeof d.sumIncludeOldActs !== 'boolean') d.sumIncludeOldActs = true;
  if (typeof d.sumMutePrevActs !== 'boolean') d.sumMutePrevActs = false;
  if (typeof d.sumAttachPersonaBio !== 'boolean') d.sumAttachPersonaBio = true;
  if (typeof d.autoCreateCharCards !== 'boolean') d.autoCreateCharCards = false;
  if (typeof d.affectionBoost !== 'boolean') d.affectionBoost = true;
  if (typeof d.ssAttachCardDesc !== 'boolean') d.ssAttachCardDesc = true;
  if (typeof d.ssAttachUserPersona !== 'boolean') d.ssAttachUserPersona = true;
  if (!Array.isArray(d.ssPickedWbEntries)) d.ssPickedWbEntries = [];
  if (d.openingDraft && !d.openingDraft.guidance && (d.openingDraft.scene || d.openingDraft.cast || d.openingDraft.plotIdea)) {
    d.openingDraft.guidance = [d.openingDraft.scene, d.openingDraft.cast, d.openingDraft.plotIdea].filter(Boolean).join('\n');
  }
  d.openingDraft = Object.assign(base.openingDraft, d.openingDraft || {});
  d.initiativeGear = d.initiativeGear || 1;
  d.secretGear = d.secretGear || 2;
  d.actionLock = d.actionLock || 'normal';
  if (!['silent', 'hybrid', 'floor', 'none'].includes(d.injectMode)) d.injectMode = 'silent';
  d.locks = Object.assign(base.locks, d.locks || {});
  d.userNote = Object.assign(base.userNote, d.userNote || {});
  d.secretLedger = Object.assign(base.secretLedger, d.secretLedger || {});
  d.snapshot = Object.assign(base.snapshot, d.snapshot || {});
  d.acts = (Array.isArray(d.acts) ? d.acts : []).map(HE.normalizeActMode);
  d.mindTimeline = Array.isArray(d.mindTimeline) ? d.mindTimeline : [];
  d.flashbacks = (Array.isArray(d.flashbacks) ? d.flashbacks : []).map(f => Object.assign({ pinned: !f.auto }, f));
  d.todoList = Array.isArray(d.todoList) ? d.todoList : [];
  if (Array.isArray(d.sideStories) && d.sideStories.length) {
    HE.migrateLegacyChatStoriesToVault(d, defaultName, chatIdHint || HE.getCtx().chatId || '');
  }
  d.sideStories = Array.isArray(d.sideStories) ? d.sideStories : [];
  d.history = Array.isArray(d.history) ? d.history : [];
  if (d.history.length > 8) d.history.length = 8;
  return d;
};

HE.getActiveChatData = function () {
  const ctx = HE.getCtx();
  const defaultName = ctx.name2 || '主控角色';
  if (!HE.isValidActiveChat()) return HE.createEmptyChatData(defaultName);
  const meta = ctx.chatMetadata || window.chat_metadata;
  if (!meta) return HE.createEmptyChatData(defaultName);
  meta.extensions = meta.extensions || {};
  if (!meta.extensions[HE.PLUGIN_ID]) meta.extensions[HE.PLUGIN_ID] = HE.createEmptyChatData(defaultName);
  return HE.normalizeDataShape(meta.extensions[HE.PLUGIN_ID], defaultName, ctx.chatId);
};

HE.getWorkingData = function () {
  const rt = HE.state.remoteEditTarget;
  if (rt && rt.data) return HE.normalizeDataShape(rt.data, rt.charName, rt.chatId);
  return HE.getActiveChatData();
};

HE.getCurrentProfile = function (d) { return d.profiles[d.activeCharIdx] || d.profiles[0]; };
HE.isProfileHasContent = function (p) { return !!(p && (p.affectionNote || p.careerLine || p.selfBase || p.surfaceView || p.subconscious || p.innerVoice || p.anchors)); };

HE.recordMindTimelineNodes = function (d, actTitle) {
  d.mindTimeline = Array.isArray(d.mindTimeline) ? d.mindTimeline : [];
  const nowStr = new Date().toLocaleString();
  (d.profiles || []).filter(p => p.present !== false && HE.isProfileHasContent(p)).forEach(p => {
    const lastSame = d.mindTimeline.slice().reverse().find(n => n.charName === p.name);
    if (lastSame && lastSame.innerVoice === p.innerVoice && lastSame.subconscious === p.subconscious && lastSame.selfBase === p.selfBase) return;
    d.mindTimeline.push({
      id: 'mt_' + Date.now() + '_' + Math.floor(Math.random() * 999),
      time: nowStr, actTitle: actTitle || `第 ${(d.acts || []).length} 阶段`,
      charName: p.name || '主控角色', innerVoice: p.innerVoice || '', selfBase: p.selfBase || '', subconscious: p.subconscious || ''
    });
  });
  if (d.mindTimeline.length > 40) d.mindTimeline = d.mindTimeline.slice(-40);
};

HE.makeDataSnapshotObject = function (d, reasonLabel) {
  return JSON.parse(JSON.stringify({
    id: 'ver_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    time: new Date().toLocaleString(), reason: reasonLabel || '存档快照', actsCount: (d.acts || []).length,
    profiles: d.profiles, userNote: d.userNote, secretLedger: d.secretLedger, acts: d.acts,
    snapshot: d.snapshot, npcs: d.npcs, sendModules: d.sendModules, affectionBoost: d.affectionBoost,
    mindTimeline: d.mindTimeline, flashbacks: d.flashbacks, todoList: d.todoList,
    initiativeGear: d.initiativeGear, secretGear: d.secretGear, actionLock: d.actionLock, lastSummarizedFloor: d.lastSummarizedFloor
  }));
};

HE.pushHistorySnapshot = function (d, reasonLabel) {
  d.history = Array.isArray(d.history) ? d.history : [];
  d.history.unshift(HE.makeDataSnapshotObject(d, reasonLabel));
  if (d.history.length > 8) d.history.length = 8;
};

HE.scheduleDeferredChatSaveFlush = function () {
  if (HE.state.deferredSaveTimer) clearTimeout(HE.state.deferredSaveTimer);
  HE.state.deferredSaveTimer = setTimeout(async () => {
    HE.state.deferredSaveTimer = null;
    if (!HE.state.pendingDeferredChatSave) return;
    if (HE.isTavernGeneratingMainChat()) { HE.scheduleDeferredChatSaveFlush(); return; }
    HE.state.pendingDeferredChatSave = false;
    await HE.safeSaveChatAsync(true);
  }, 1200);
};

HE.safeSaveChatAsync = async function (forceImmediate) {
  if (!HE.isValidActiveChat()) return false;
  if (!forceImmediate && HE.isTavernGeneratingMainChat()) {
    HE.state.pendingDeferredChatSave = true; HE.scheduleDeferredChatSaveFlush(); return true;
  }
  HE.state.pendingDeferredChatSave = false;
  const ctx = HE.getCtx();
  try {
    if (typeof ctx.saveChat === 'function') await ctx.saveChat();
    else if (typeof window.saveChatConditional === 'function') await window.saveChatConditional();
    else if (typeof window.saveChat === 'function') await window.saveChat();
  } catch (_) {}
  try { await ctx.saveMetadata?.(); } catch (_) {}
  try { window.saveMetadataDebounced?.(); } catch (_) {}
  return true;
};

HE.loadShelf = function () {
  if (HE.state.shelfMemCache && typeof HE.state.shelfMemCache === 'object') return HE.state.shelfMemCache;
  try { const raw = localStorage.getItem(HE.STORAGE_SHELF_KEY); HE.state.shelfMemCache = raw ? JSON.parse(raw) : {}; } catch (_) { HE.state.shelfMemCache = {}; }
  return HE.state.shelfMemCache;
};

HE.saveShelfToStorage = function (shelfObj) {
  HE.state.shelfMemCache = shelfObj || {};
  try { localStorage.setItem(HE.STORAGE_SHELF_KEY, JSON.stringify(HE.state.shelfMemCache)); } catch (_) {}
};

HE.rescueStoriesFromShelfOnce = function () {
  try {
    const shelf = HE.loadShelf();
    Object.keys(shelf).forEach(cName => {
      const branches = shelf[cName] || {};
      Object.keys(branches).forEach(cId => {
        const stData = branches[cId]?.structured;
        if (stData && Array.isArray(stData.sideStories) && stData.sideStories.length) {
          HE.migrateLegacyChatStoriesToVault(stData, cName, cId);
        }
      });
    });
  } catch (_) {}
};

HE.saveWorkingData = async function (forceImmediate) {
  const d = HE.getWorkingData();
  d.updatedAt = Date.now();
  const rt = HE.state.remoteEditTarget;
  if (rt) {
    const shelf = HE.loadShelf();
    const { charName, chatId } = rt;
    shelf[charName] = shelf[charName] || {};
    const firstProf = d.profiles?.[0] || {};
    shelf[charName][chatId] = {
      chatId, charName, pendingSync: true, updatedAt: new Date().toLocaleString(), updatedTs: d.updatedAt,
      lastFloor: d.lastSummarizedFloor, innerVoice: firstProf.innerVoice || '', sceneBridge: d.snapshot?.sceneBridge || '',
      actsCount: (d.acts || []).length, fullText: HE.buildFormattedPromptBlock(d, false, false), structured: JSON.parse(JSON.stringify(d))
    };
    HE.saveShelfToStorage(shelf);
    const ctx = HE.getCtx();
    if (HE.isValidActiveChat() && ctx.chatId === chatId) {
      ctx.chatMetadata.extensions[HE.PLUGIN_ID] = JSON.parse(JSON.stringify(d));
      shelf[charName][chatId].pendingSync = false;
      HE.saveShelfToStorage(shelf);
      await HE.safeSaveChatAsync(forceImmediate);
    }
    return true;
  }
  if (!HE.isValidActiveChat()) { HE.showToast('请先进入角色聊天窗口后再保存', 'err'); return false; }
  HE.syncToCharacterShelf(d);
  if (!HE.isTavernGeneratingMainChat()) {
    try { window.insertOrAssignVariables?.({ [HE.PLUGIN_ID]: d }, { type: 'chat' }); } catch (_) {}
  }
  await HE.safeSaveChatAsync(forceImmediate);
  return true;
};

HE.syncToCharacterShelf = function (chatData) {
  if (!HE.isValidActiveChat()) return;
  try {
    const ctx = HE.getCtx();
    const charName = ctx.name2 || (chatData.profiles?.[0]?.name) || '未知角色';
    const chatId = ctx.chatId;
    if (!chatId) return;
    const oldShelf = HE.loadShelf();
    const oldCount = Object.keys(oldShelf).length;
    const firstProf = chatData.profiles?.[0] || {};
    const nowTs = Date.now();
    oldShelf[charName] = oldShelf[charName] || {};
    const liteClone = JSON.parse(JSON.stringify(chatData));
    delete liteClone.sideStories;
    oldShelf[charName][chatId] = {
      chatId, charName, pendingSync: false, updatedAt: new Date(nowTs).toLocaleString(), updatedTs: nowTs,
      lastFloor: chatData.lastSummarizedFloor, innerVoice: firstProf.innerVoice || '', sceneBridge: chatData.snapshot?.sceneBridge || '',
      actsCount: (chatData.acts || []).length, fullText: HE.buildFormattedPromptBlock(chatData, false, false), structured: liteClone
    };
    if (oldCount > 2 && Object.keys(oldShelf).length < oldCount * 0.5) {
      localStorage.setItem(HE.STORAGE_SHELF_KEY + '_backup', localStorage.getItem(HE.STORAGE_SHELF_KEY));
    }
    HE.saveShelfToStorage(oldShelf);
  } catch (_) {}
};

HE.checkAndApplyPendingShelfSync = async function () {
  if (!HE.isValidActiveChat()) return;
  try {
    const ctx = HE.getCtx();
    const shelf = HE.loadShelf();
    const item = shelf?.[ctx.name2]?.[ctx.chatId];
    if (item && item.pendingSync && item.structured) {
      ctx.chatMetadata = ctx.chatMetadata || {};
      ctx.chatMetadata.extensions = ctx.chatMetadata.extensions || {};
      ctx.chatMetadata.extensions[HE.PLUGIN_ID] = HE.normalizeDataShape(JSON.parse(JSON.stringify(item.structured)), ctx.name2, ctx.chatId);
      item.pendingSync = false; HE.saveShelfToStorage(shelf); await HE.safeSaveChatAsync();
      HE.showToast('已同步书架跨窗编辑存档', 'ok');
    }
  } catch (_) {}
};

HE.saveEmergencyFloorBackup = function (actionLabel) {
  try {
    const ctx = HE.getCtx();
    if (!HE.isValidActiveChat()) return;
    localStorage.setItem(HE.STORAGE_EMERGENCY_KEY, JSON.stringify({
      time: new Date().toLocaleString(), chatId: ctx.chatId, action: actionLabel,
      totalFloors: ctx.chat.length, tailSample: ctx.chat.slice(-10)
    }));
  } catch (_) {}
};

// =========================================================================
// 换肤书页与 Zine 杂志排版引擎（含 zine_poster / zine_qa / ancient_almanac）
// =========================================================================

HE.applyCustomSpanRulesToHtml = function (htmlStr, spanRules, pal) {
  if (!htmlStr || !Array.isArray(spanRules) || !spanRules.length) return htmlStr;
  const allFonts = HE.getAllAvailableSkinFonts();
  let out = htmlStr;
  spanRules.forEach(rule => {
    const targetTxt = HE.escapeHtml(String(rule?.text || '').trim());
    if (!targetTxt) return;
    const fObj = (rule.font && rule.font !== 'same') ? allFonts.find(x => x.id === rule.font) : null;
    const ffCss = fObj ? `font-family:${String(fObj.stack).replace(/"/g, "'")} !important;` : ''; const sc = parseFloat(rule.scale); const fsCss = (!isNaN(sc) && sc !== 1) ? `font-size:${sc.toFixed(2)}em !important; line-height:1.28 !important;` : '';
    let colVal = '';
    if (rule.color === 'accent') colVal = pal.accent;
    else if (rule.color === 'sub') colVal = pal.sub;
    else if (rule.color === 'ink') colVal = pal.text;
    else if (rule.color && rule.color.startsWith('#')) colVal = rule.color;
    const colCss = colVal ? `color:${colVal} !important; -webkit-text-fill-color:${colVal} !important;` : '';
    const openTag = `<span class="he-custom-span" style="${ffCss} ${fsCss}${colCss} display:inline; vertical-align:baseline;">`;

    const segments = out.split(/(<[^>]+>)/g);
    for (let i = 0; i < segments.length; i += 2) {
      if (segments[i] && segments[i].includes(targetTxt)) {
        segments[i] = segments[i].split(targetTxt).join(`${openTag}${targetTxt}</span>`);
      }
    }
    out = segments.join('');
  });
  return out;
};

HE.formatInlineLiteraryMarks = function (rawLine, pal, spanRules) {
  let s = HE.escapeHtml(rawLine);
  s = s.replace(/\[\[([^\[\]\n]+?)\]\]/g, `<span class="he-redact-bar" data-he-redact="1" title="点击刮开/还原">$1</span>`);
  s = s.replace(/~~([\s\S]+?)~~/g, `<span data-he-strike="${HE.escapeHtml(pal.accent)}" style="text-decoration:line-through !important; text-decoration-color:${pal.accent} !important; text-decoration-thickness:1.3px !important; color:${pal.sub} !important; -webkit-text-fill-color:${pal.sub} !important; opacity:0.88; padding:0 2px;">$1</span>`);
  s = s.replace(/==([\s\S]+?)==/g, `<span data-he-mark="${HE.escapeHtml(pal.mark)}" style="background:linear-gradient(180deg, transparent 56\%, ${pal.mark} 56%) !important; color:${pal.text} !important; -webkit-text-fill-color:${pal.text} !important; padding:0 2px; border-radius:2px;">$1</span>`);
  s = s.replace(/\*\*([\s\S]+?)\*\*/g, `<strong style="color:${pal.accent} !important; -webkit-text-fill-color:${pal.accent} !important; font-weight:500;">$1</strong>`);
  s = s.replace(/\[(?:批\vert{}侧批\vert{}批注\vert{}眉批)\s*[:：]\s*([\s\S]+?)\]/g, `<span class="he-side-note" style="display:inline-block; color:${pal.accent} !important; -webkit-text-fill-color:${pal.accent} !important; border:1px solid ${pal.border} !important; background:${pal.mark} !important; font-size:0.84em; line-height:1.4; padding:1px 7px; margin:0 4px; border-radius:3px;">✦ $1</span>`);
  s = s.replace(/\*([^*\n]+)\*/g, `<em style="color:${pal.sub} !important; -webkit-text-fill-color:${pal.sub} !important; font-style:italic;">$1</em>`);
  return HE.applyCustomSpanRulesToHtml(s, spanRules, pal);
};

HE.parseStoryMetaAndBody = function (storyObj) {
  let raw = String(storyObj?.content || '').trim();
  const meta = {
    coords: String(storyObj?.meta?.coords || '').trim(),
    tags: String(storyObj?.meta?.tags || '').trim(),
    epigraph: String(storyObj?.meta?.epigraph || '').trim()
  };
  const pullComment = (key, targetField) => {
    const reg = new RegExp(`<!--\\s*${key}\\s*[:：]\\s*([\\s\\S]*?)-->`, 'gi');
    raw = raw.replace(reg, (_, val) => {
      const clean = String(val || '').replace(/[\r\n<>]/g, '').trim();
      if (clean && !meta[targetField]) meta[targetField] = clean;
      return '';
    });
  };
  raw = raw.replace(/<!--\s*(?:TITLE|AMBIENT)\s*[:：][\s\S]*?-->/gi, '');
  pullComment('COORDS', 'coords');
  pullComment('TAGS', 'tags');
  pullComment('EPIGRAPH', 'epigraph');
  raw = raw.replace(/^```(?:html|xml|markdown|md)?\s*/i, '').replace(/```\s*$/i, '').trim();
  if (/<(?:div|p|span|table|section|article|style)\b/i.test(raw)) {
    raw = raw.replace(/<(?:del|s|strike)\b[^>]*>([\s\S]*?)<\/(?:del|s|strike)>/gi, '~~$1~~');
    raw = raw.replace(/<mark\b[^>]*>([\s\S]*?)<\/mark>/gi, '==$1==');
    raw = raw.replace(/<br\s*\/?>/gi, '\n');
    raw = raw.replace(/<\/(?:p|div|li|tr|h[1-6]|blockquote)>/gi, '\n\n');
    const tmp = document.createElement('div');
    tmp.innerHTML = raw;
    tmp.querySelectorAll('style, script').forEach(el => el.remove());
    raw = (tmp.innerText || tmp.textContent || '').trim();
  }
  const cleanText = raw.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  // 确保 ### 小标与 Q01. / A: 即使 AI 忘了空行也能被精准拆分为独立结构块
  const normalizedBlocks = cleanText
    .replace(/\n(?=#{2,3}\s+)/g, '\n\n')
    .replace(/\n(?=(?:Q\d{0,2}\s*[.、:：]|问\s*[0-9一二三四五六七八九十]*\s*[:：]))/gi, '\n\n')
    .replace(/\n(?=(?:A\d{0,2}\s*[.、:：]|答\s*[:：]))/gi, '\n\n');

  const blocks = normalizedBlocks.split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
  const quotes = [];
  const bodyParas = [];
  blocks.forEach((blk, i) => {
    if (/^>\s*/.test(blk)) {
      const qTxt = blk.replace(/^>\s*/gm, '').trim();
      if (i === 0 && !meta.epigraph) meta.epigraph = qTxt;
      else if (qTxt) quotes.push(qTxt);
    } else bodyParas.push(blk);
  });
  const tagList = meta.tags ? meta.tags.split(/[|｜/、，,]+/).map(t => t.trim()).filter(Boolean).slice(0, 4) : [];
  return { meta, tagList, quotes, bodyParas, plainText: cleanText };
};

HE.normalizeTextForSkinEngine = function (rawContent) {
  return HE.parseStoryMetaAndBody({ content: rawContent }).plainText.replace(/\[\[([^\[\]\n]+?)\]\]/g, '$1');
};

HE.getStoryEffectiveSkinCfg = function (storyObj, overrideCfg) {
  const gs = HE.state.globalSettings;
  const allFonts = HE.getAllAvailableSkinFonts();
  const allPals = HE.getAllAvailablePalettes();
  const defHeroMode = gs.ssHeroMode || (gs.ssShowHeroAvatar ? 'avatar' : 'off');
  const merged = Object.assign({
    layout: gs.ssSkinLayout || 'zine_poster',
    palette: gs.ssSkinPalette || 'warm_book',
    customPalObj: gs.ssCustomPalObj || null,
    font: gs.ssSkinFont || 'chuxia',
    titleFont: gs.ssTitleFont || 'same',
    size: gs.ssSkinSize || 'md',
    showCharAttr: !!gs.ssShowCharAttr,
    heroMode: defHeroMode,
    heroHeight: Number(gs.ssHeroHeight) || 250,
    heroScale: Number(gs.ssHeroScale) || 100,
    heroPosX: Number(gs.ssHeroPosX ?? 50),
    heroPos: Number(String(gs.ssHeroPos ?? 18).replace('%', '')) || 18,
    heroFeather: Number(gs.ssHeroFeather ?? 55),
    heroBlur: Number(gs.ssHeroBlur ?? 0),
    heroAssetId: gs.ssHeroAssetId || '',
    bgMode: gs.ssBgMode || 'off',
    bgOpacity: typeof gs.ssBgOpacity === 'number' ? gs.ssBgOpacity : 85,
    bgScale: Number(gs.ssBgScale) || 100,
    bgRepeat: gs.ssBgRepeat || 'repeat',
    bgAssetId: gs.ssBgAssetId || '',
    spanRules: []
  }, storyObj?.skinCfg || {}, overrideCfg || {});

  if (!storyObj?.skinCfg?.heroMode && storyObj?.skinCfg?.showAvatar === true && !overrideCfg?.heroMode) merged.heroMode = 'avatar';
  merged.layout = HE.normalizeSkinOptionId(merged.layout, HE.LEGACY_LAYOUT_MAP, HE.SS_LAYOUTS, 'zine_poster');
  if (merged.palette !== 'custom_live') {
    merged.palette = HE.normalizeSkinOptionId(merged.palette, HE.LEGACY_PALETTE_MAP, allPals, 'warm_book');
  }
  merged.font = HE.normalizeSkinOptionId(merged.font, HE.LEGACY_FONT_MAP, allFonts, 'chuxia');
  if (merged.titleFont !== 'same' && !allFonts.some(x => x.id === merged.titleFont)) merged.titleFont = 'same';
  if (!HE.SS_SIZES.some(x => x.id === merged.size)) merged.size = 'md';
  if (!['off', 'avatar', 'custom'].includes(merged.heroMode)) merged.heroMode = 'off';

  const clampInt = (v, minV, maxV, defV) => { const n = parseInt(String(v ?? '').replace('%', ''), 10); return isNaN(n) ? defV : Math.max(minV, Math.min(maxV, n)); };
  merged.heroHeight = clampInt(merged.heroHeight, 60, 600, 250);
  merged.heroScale = clampInt(merged.heroScale, 50, 300, 100);
  merged.heroPosX = clampInt(merged.heroPosX, 0, 100, 50);
  merged.heroPos = clampInt(merged.heroPos, 0, 100, 18);
  merged.heroFeather = clampInt(merged.heroFeather, 0, 95, 55);
  const hb = parseFloat(merged.heroBlur);
  merged.heroBlur = isNaN(hb) ? 0 : Math.max(0, Math.min(15, hb));

  if (!['off', 'tavern', 'custom'].includes(merged.bgMode)) merged.bgMode = 'off';
  let op = Number(merged.bgOpacity);
  if (isNaN(op)) op = 85; else if (op > 0 && op <= 1) op = Math.round(op * 100);
  merged.bgOpacity = Math.max(0, Math.min(100, Math.round(op)));
  merged.bgScale = clampInt(merged.bgScale, 20, 250, 100);
  if (!['repeat', 'cover', 'top'].includes(merged.bgRepeat)) merged.bgRepeat = 'repeat';
  merged.spanRules = Array.isArray(merged.spanRules) ? merged.spanRules : [];

  HE.ensureArtisticWebFontsLoaded(merged.font, merged.titleFont, merged.spanRules, merged.layout);

  const defaultWarmPal = HE.SS_PALETTES[1];
  const palObj = (merged.palette === 'custom_live' && merged.customPalObj?.paper)
    ? merged.customPalObj
    : (allPals.find(x => x.id === merged.palette) || defaultWarmPal);
  const layoutObj = HE.SS_LAYOUTS.find(x => x.id === merged.layout) || HE.SS_LAYOUTS[0];
  const fontObj = allFonts.find(x => x.id === merged.font) || HE.BUILTIN_SS_FONTS[0];
  const titleFontObj = (merged.titleFont && merged.titleFont !== 'same') ? (allFonts.find(x => x.id === merged.titleFont) || fontObj) : fontObj;
  const sizeObj = HE.SS_SIZES.find(x => x.id === merged.size) || HE.SS_SIZES[2];
  return { cfg: merged, layoutObj, palObj, fontObj, titleFontObj, sizeObj };
};

// ★ 智能段落渲染器：支持 ### 杂志分节条、Q01./A: 异构访谈框、首字下沉与书信落款对齐！
HE.renderSmartBodyParagraphs = function (bodyParas, pal, safeFontStack, safeTitleStack, sizeObj, useIndent, useDropCap, spanRules, layoutId) {
  const total = bodyParas.length;
  const basePx = sizeObj?.px || 15.5;
  const baseLh = sizeObj?.lh || 1.96;
  const basePStyle = `font-family:${safeFontStack}; font-size:${basePx}px; line-height:${baseLh}; color:${pal.text}; margin:0 0 1.05em 0; text-align:justify; letter-spacing:0.028em;`;
  let qAutoIdx = 0;
  let firstProseSeen = false;

  return bodyParas.map((p, idx) => {
    const trimmed = p.trim();
    const singleLine = !trimmed.includes('\n');
    const plainLen = trimmed.replace(/[~=*_\[\]#]/g, '').length;

    // 1. 识别 ### 分节小标题（Zine 反白/网格条 or 古风雕版框）
    const secMatch = trimmed.match(/^#{2,3}\s+([\s\S]+)$/);
    if (secMatch) {
      const secTitle = HE.formatInlineLiteraryMarks(secMatch[1].trim(), pal, spanRules);
      if (layoutId === 'ancient_almanac') {
        return `<div style="margin:1.35em 0 0.9em 0; padding:5px 12px; border-top:1px solid ${pal.border}; border-bottom:1px solid ${pal.border}; text-align:center; font-family:${safeTitleStack}; font-size:${(basePx * 1.04).toFixed(1)}px; color:${pal.accent}; letter-spacing:0.14em;">◇ ${secTitle} ◇</div>`;
      }
      if (layoutId === 'zine_poster' || layoutId === 'zine_qa') {
        return `<div style="margin:1.4em 0 0.95em 0; display:flex; align-items:center; gap:9px;"><span class="he-chrome-lock" style="background:${pal.text}; color:${pal.paper}; padding:2px 7px; border-radius:2px; font-size:10px; letter-spacing:1.2px;">SECTION</span><div style="flex:1; border-bottom:1px solid ${pal.border}; padding-bottom:3px; font-family:${safeTitleStack}; font-size:${(basePx * 1.05).toFixed(1)}px; font-weight:600; color:${pal.accent}; letter-spacing:0.05em;">${secTitle}</div></div>`;
      }
      return `<div style="margin:1.25em 0 0.8em 0; border-left:3px solid ${pal.accent}; padding-left:10px; font-family:${safeTitleStack}; font-size:${(basePx * 1.05).toFixed(1)}px; font-weight:600; color:${pal.accent};">${secTitle}</div>`;
    }

    // 2. 识别 Q01. / 问： 异构杂志提问框
    const qMatch = trimmed.match(/^(?:Q\s*(\d{0,2})\s*[.、:：]|问\s*([0-9一二三四五六七八九十]*)\s*[:：])\s*([\s\S]+)$/i);
    if (qMatch) {
      qAutoIdx++;
      const numStr = qMatch[1] ? String(qMatch[1]).padStart(2, '0') : (qMatch[2] || String(qAutoIdx).padStart(2, '0'));
      const qBody = HE.formatInlineLiteraryMarks(qMatch[3].trim(), pal, spanRules).replace(/\n/g, '<br/>');
      return `<div style="margin:1.15em 0 0.55em 0; padding:9px 12px; background:${pal.mark}; border:1px solid ${pal.border}; border-left:3px solid ${pal.accent}; border-radius:3px;"><div style="display:flex; align-items:baseline; gap:8px;"><span class="he-chrome-lock" style="background:${pal.accent}; color:${pal.paper}; padding:1px 6px; border-radius:2px; font-weight:700; letter-spacing:0.8px;">Q.${HE.escapeHtml(numStr)}</span><div style="flex:1; font-family:${safeTitleStack}; font-size:${(basePx * 0.98).toFixed(1)}px; line-height:1.65; font-weight:600; color:${pal.text};">${qBody}</div></div></div>`;
    }

    // 3. 识别 A: / 答： 角色访谈回答块
    const aMatch = trimmed.match(/^(?:A\s*\d{0,2}\s*[.、:：]|答\s*[:：])\s*([\s\S]+)$/i);
    if (aMatch) {
      const aBody = HE.formatInlineLiteraryMarks(aMatch[1].trim(), pal, spanRules).replace(/\n/g, '<br/>');
      return `<div style="margin:0 0 1.2em 4px; padding:2px 0 4px 12px; border-left:1px solid ${pal.border}; display:flex; align-items:baseline; gap:8px;"><span class="he-chrome-lock" style="color:${pal.accent}; font-weight:700;">A //</span><div style="flex:1; font-family:${safeFontStack}; font-size:${basePx}px; line-height:${baseLh}; color:${pal.text}; text-align:justify;">${aBody}</div></div>`;
    }

    // 4. 识别书信落款与卷首小字
    const isSignOff = singleLine && idx >= Math.max(1, total - 2) && plainLen <= 30 && (
      /^(?:——|--|—|\s)*(?:.*(?:亲笔|手书|谨书|留字|敬上|顿首|立据|立状|封存|守岁书)|.*(?:立约人|立书人|检讨人|署名|落款)[:：].*)$/.test(trimmed) ||
      /^(?:[零一二三四五六七八九十百千万0-9]{2,4}年|\d{4}[./-]\d{1,2}|(?:甲|乙|丙|丁|戊|己|庚|辛|壬|癸)(?:子|丑|寅|卯|辰|巳|午|未|申|酉|戌|亥)年|岁除|新元)/.test(trimmed)
    );
    if (isSignOff) return `<p class="he-prose-sign-p" style="font-family:${safeFontStack}; font-size:${(basePx * 0.94).toFixed(1)}px; line-height:1.7; color:${pal.text}; margin:0.8em 0 0.3em 0; text-align:right; letter-spacing:0.06em;">${HE.formatInlineLiteraryMarks(trimmed, pal, spanRules)}</p>`;

    const isMetaHeader = singleLine && idx <= 3 && plainLen <= 34 && /^(?:立书人|立约人|检讨人|呈报|事由|时辰|地点|天气|时间|归档|抵押信物|附注)[:：]/.test(trimmed);
    if (isMetaHeader) return `<p class="he-prose-meta-p" style="font-family:${safeFontStack}; font-size:${(basePx * 0.92).toFixed(1)}px; line-height:1.65; color:${pal.sub}; margin:0 0 0.45em 0;">${HE.formatInlineLiteraryMarks(trimmed, pal, spanRules)}</p>`;

    const isFirstProse = !firstProseSeen;
    firstProseSeen = true;

    if (useDropCap && isFirstProse && plainLen > 8 && !/^[~=*\[「『“"（(]/.test(trimmed)) {
      const fc = HE.escapeHtml(trimmed.charAt(0));
      const rest = HE.formatInlineLiteraryMarks(trimmed.slice(1), pal, spanRules).replace(/\n/g, '<br/>');
      return `<p class="he-prose-p" style="${basePStyle}"><span class="he-drop-cap" style="float:left; font-family:${safeTitleStack}; font-size:${(basePx * 2.25).toFixed(1)}px; line-height:0.95; padding:3px 9px 2px 0; color:${pal.accent};">${fc}</span>${rest}</p>`;
    }

    const indentCss = useIndent ? 'text-indent:2em;' : '';
    return `<p class="he-prose-p" style="${basePStyle} ${indentCss}">${HE.formatInlineLiteraryMarks(trimmed, pal, spanRules).replace(/\n/g, '<br/>')}</p>`;
  }).join('');
};

HE.tryRenderViaTavernRegex = function (storyObj, plainBody) {
  try {
    const tag = String(HE.state.globalSettings.ssRegexWrapTag || 'theater').replace(/[^a-zA-Z0-9_-]/g, '') || 'theater';
    const rawWrapped = `<${tag}>\n# ${storyObj?.title || ''}\n${plainBody}\n</${tag}>`;
    const regexFn = HE.getCtx().getRegexedString || window.getRegexedString;
    if (typeof regexFn === 'function') {
      const out = regexFn(rawWrapped, 2, { isMarkdown: true });
      if (out && out !== rawWrapped && /<[a-z][\s\S]*>/i.test(out)) return HE.sanitizeTheaterHtml(out);
    }
  } catch (_) {}
  return '';
};

HE.buildSmoothFeatherMaskCss = function (featherPct) {
  const f = Math.max(0, Math.min(95, Number(featherPct ?? 55)));
  if (f <= 1) return '';
  const s = Math.max(0, 100 - f);
  const span = 100 - s;
  const g = `linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) ${s.toFixed(1)}%, rgba(0,0,0,0.86) ${(s + span * 0.24).toFixed(1)}%, rgba(0,0,0,0.52) ${(s + span * 0.50).toFixed(1)}%, rgba(0,0,0,0.18) ${(s + span * 0.76).toFixed(1)}%, rgba(0,0,0,0.03) ${(s + span * 0.92).toFixed(1)}%, rgba(0,0,0,0) 100%)`;
  return `-webkit-mask-image:${g} !important; mask-image:${g} !important;`;
};

HE.renderLiterarySkinHtml = function (storyObj, overrideCfg) {
  const { cfg, palObj: pal, fontObj, titleFontObj, sizeObj } = HE.getStoryEffectiveSkinCfg(storyObj, overrideCfg);
  const { meta, tagList, quotes, bodyParas, plainText } = HE.parseStoryMetaAndBody(storyObj);
  const rawTitle = String(storyObj?.title || '私密手札').trim();
  const titleStyled = HE.applyCustomSpanRulesToHtml(HE.escapeHtml(rawTitle), cfg.spanRules, pal);
  const rawChar = String(storyObj?.charName || HE.getCtx().name2 || '').trim();
  const charName = HE.escapeHtml(rawChar);
  const showAttr = !!cfg.showCharAttr && !!rawChar;
  const timeStr = HE.escapeHtml((storyObj?.time || new Date().toLocaleDateString()).split(' ')[0]);
  const recNo = String(storyObj?.ts || 108).slice(-3);

  const curYear = new Date().getFullYear();
  const nextYearShort = String(curYear + 1).slice(-2);

  const safeStack = String(fontObj.stack || 'serif').replace(/"/g, "'");
  const safeTitleStack = String(titleFontObj.stack || safeStack).replace(/"/g, "'");
  const titleFw = titleFontObj.titleWeight || 500;
  const titleInlineBase = `font-family:${safeTitleStack}; font-size:${(sizeObj.px * 1.38).toFixed(1)}px; line-height:1.42; font-weight:${titleFw}; letter-spacing:0.055em; color:${pal.text}; margin:0 0 10px 0;`;

  let heroUrl = '';
  if (cfg.heroMode === 'avatar') heroUrl = HE.getActiveCharacterAvatarUrl(rawChar);
  else if (cfg.heroMode === 'custom') {
    const hList = HE.loadHeroAssets();
    const foundHero = hList.find(b => b.id === cfg.heroAssetId) || hList[0];
    if (foundHero?.dataUrl) heroUrl = foundHero.dataUrl;
  }

  let bgUrl = '';
  if (cfg.bgMode === 'tavern') bgUrl = HE.getActiveTavernBgUrl();
  else if (cfg.bgMode === 'custom') {
    const bList = HE.loadBgAssets();
    const foundBg = bList.find(b => b.id === cfg.bgAssetId) || bList[0];
    if (foundBg?.dataUrl) bgUrl = foundBg.dataUrl;
  }
  const hasBgImg = !!bgUrl;
  const alphaRatio = Math.max(0, Math.min(1, (cfg.bgOpacity ?? 85) / 100));
  const paperFill = hasBgImg ? HE.hexToRgbaStr(pal.paper, alphaRatio) : pal.paper;

  const safeHeroCssUrl = heroUrl ? heroUrl.replace(/'/g, '%27').replace(/\)/g, '%29') : '';
  const vMaskCss = HE.buildSmoothFeatherMaskCss(cfg.heroFeather);
  const hScale = Number(cfg.heroScale || 100);
  const posX = Number(cfg.heroPosX ?? 50);
  const posY = Number(cfg.heroPos ?? 18);
  const blurVal = Number(cfg.heroBlur || 0);
  const overlapBottom = cfg.heroFeather > 15 ? -Math.round(Math.min(36, cfg.heroHeight * (cfg.heroFeather / 100) * 0.28)) : 0;

  let innerBoxStyle = '';
  if (hScale < 100) {
    const leftPct = ((100 - hScale) * (posX / 100)).toFixed(2);
    const sideMask = `linear-gradient(to right, rgba(0,0,0,0) 0%, rgba(0,0,0,0.92) 13%, rgba(0,0,0,1) 22%, rgba(0,0,0,1) 78%, rgba(0,0,0,0.92) 87%, rgba(0,0,0,0) 100%)`;
    const bFilter = blurVal > 0 ? `filter:blur(${blurVal}px);` : '';
    innerBoxStyle = `width:${hScale}%; height:${cfg.heroHeight}px; margin-left:${leftPct}%; background-image:url('${safeHeroCssUrl}'); background-size:cover; background-position:50% ${posY}%; background-repeat:no-repeat; -webkit-mask-image:${sideMask} !important; mask-image:${sideMask} !important; ${bFilter}`;
  } else {
    const zoomFactor = (hScale / 100) + (blurVal > 0 ? blurVal * 0.008 : 0);
    const scaleCss = zoomFactor !== 1 ? `transform-origin:${posX}% ${posY}%; transform:scale(${zoomFactor.toFixed(3)});` : '';
    const bFilter = blurVal > 0 ? `filter:blur(${blurVal}px);` : '';
    innerBoxStyle = `width:100%; height:${cfg.heroHeight}px; background-image:url('${safeHeroCssUrl}'); background-size:cover; background-position:${posX}% ${posY}%; background-repeat:no-repeat; ${scaleCss} ${bFilter}`;
  }

  const heroHtml = safeHeroCssUrl
    ? `<div class="he-hero-clip" data-hero-url="${HE.escapeHtml(heroUrl)}" data-hero-scale="${hScale}" data-hero-posx="${posX}" data-hero-pos="${posY}" data-hero-feather="${cfg.heroFeather}" data-hero-blur="${blurVal}" style="width:100%; height:${cfg.heroHeight}px; overflow:hidden; position:relative; margin-bottom:${overlapBottom}px; ${vMaskCss}"><div class="he-hero-box" style="${innerBoxStyle}"></div></div>`
    : '';

  const stageVars = `--he-fs:${sizeObj.px}px; --he-lh:${sizeObj.lh}; --he-ff:${safeStack}; --he-title-ff:${safeTitleStack}; --he-title-fw:${titleFw}; --he-paper:${paperFill}; --he-ink:${pal.text}; --he-sub:${pal.sub}; --he-accent:${pal.accent}; --he-mark:${pal.mark}; --he-line:${pal.border};`;

  const coordsHtml = meta.coords ? `<div class="he-coords-line" style="font-size:${(sizeObj.px * 0.8).toFixed(1)}px; color:${pal.accent}; margin:0 0 14px 0;">『 ${HE.escapeHtml(meta.coords)} 』</div>` : '';
  const tagsRowHtml = tagList.length
    ? `<div style="display:flex; flex-wrap:wrap; gap:6px; margin:0 0 16px 0;">` + tagList.map(t => `<span style="font-size:${(sizeObj.px * 0.76).toFixed(1)}px; color:${pal.accent}; background:${pal.mark}; border:1px solid ${pal.border}; padding:2px 8px; border-radius:2px; letter-spacing:0.06em;">#${HE.escapeHtml(t)}</span>`).join('') + `</div>`
    : '';
  const epigraphStyle = `font-family:${safeStack}; font-size:${(sizeObj.px * 0.88).toFixed(1)}px; line-height:1.76; color:${pal.sub}; border-left:2px solid ${pal.accent}; padding:4px 0 4px 13px; margin:0 0 20px 0;`;
  const epigraphHtml = meta.epigraph ? `<blockquote class="he-prose-epigraph" style="${epigraphStyle}">${HE.formatInlineLiteraryMarks(meta.epigraph, pal, cfg.spanRules).replace(/\n/g, '<br/>')}</blockquote>` : '';
  const midQuotesHtml = quotes.map(q => `<blockquote class="he-prose-epigraph" style="${epigraphStyle}">${HE.formatInlineLiteraryMarks(q, pal, cfg.spanRules).replace(/\n/g, '<br/>')}</blockquote>`).join('');

  const wrapCardShell = (radiusPx, shadowStr, innerHtml) => {
    if (!hasBgImg) {
      return `<div style="position:relative; background-color:${pal.paper}; color:${pal.text}; border:1px solid ${pal.border}; border-radius:${radiusPx}px; overflow:hidden; box-shadow:${shadowStr};">${heroHtml}${innerHtml}</div>`;
    }
    const safeBgCssUrl = bgUrl.replace(/'/g, '%27').replace(/\)/g, '%29');
    let bgSizeVal = `${cfg.bgScale}% auto`;
    let bgRepVal = 'repeat';
    if (cfg.bgRepeat === 'cover') { bgSizeVal = 'cover'; bgRepVal = 'no-repeat'; }
    else if (cfg.bgRepeat === 'top') { bgSizeVal = `${cfg.bgScale}% auto`; bgRepVal = 'no-repeat'; }
    return `<div data-bg-url="${HE.escapeHtml(bgUrl)}" data-bg-op="${cfg.bgOpacity}" data-bg-scale="${cfg.bgScale}" data-bg-rep="${cfg.bgRepeat}" data-paper-hex="${pal.paper}" style="position:relative; background-color:${pal.paper}; background-image:linear-gradient(${paperFill}, ${paperFill}), url('${safeBgCssUrl}'); background-size:100% 100%, ${bgSizeVal}; background-repeat:no-repeat, ${bgRepVal}; background-position:center top, center top; color:${pal.text}; border:1px solid ${pal.border}; border-radius:${radiusPx}px; overflow:hidden; box-shadow:${shadowStr};">${heroHtml}${innerHtml}</div>`;
  };

  // ★ 新增版式 1：zine_poster（Zine 错位网格画报 · 巨型年份/刊号锚点 + 反白杂志条 + 1px 档案网格）
  if (cfg.layout === 'zine_poster') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, true, cfg.spanRules, 'zine_poster');
    const gridCellRight = showAttr ? `SUBJECT // ${charName}` : (meta.coords ? HE.escapeHtml(meta.coords.slice(0, 22)) : `ARCHIVE // ${timeStr}`);
    const threeCellsHtml = tagList.length
      ? `<div style="display:grid; grid-template-columns:repeat(${Math.min(3, tagList.length)}, 1fr); border-top:1px solid ${pal.border}; border-bottom:1px solid ${pal.border}; margin-bottom:20px;">` +
        tagList.slice(0, 3).map((t, idx) => `<div style="padding:7px 8px; ${idx > 0 ? `border-left:1px solid ${pal.border};` : ''}"><div class="he-chrome-lock" style="color:${pal.sub}; font-size:9.5px; margin-bottom:2px;">KEY.0${idx + 1}</div><div style="font-size:${(sizeObj.px * 0.84).toFixed(1)}px; color:${pal.accent}; font-weight:600;">${HE.escapeHtml(t)}</div></div>`).join('') +
        `</div>`
      : '';
    const inner = `
      <div style="position:relative; z-index:2; padding:26px 24px 26px;">
        <div class="he-chrome-lock" style="background:${pal.text}; color:${pal.paper}; padding:4px 10px; display:flex; justify-content:space-between; align-items:center; letter-spacing:1.4px; margin-bottom:14px;">
          <span>SPECIAL ZINE ISSUE // NO.${recNo}</span>
          <span>${curYear} → '${nextYearShort}</span>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:12px; border-top:1.5px solid ${pal.text}; border-bottom:1px solid ${pal.border}; padding:14px 2px 14px; margin-bottom:16px;">
          <div class="he-prose-zone" style="flex:1; min-width:0;">
            ${meta.coords ? `<div style="font-size:${(sizeObj.px * 0.76).toFixed(1)}px; color:${pal.accent}; letter-spacing:0.08em; margin-bottom:6px;">✦ ${HE.escapeHtml(meta.coords)}</div>` : ''}
            <h3 class="he-prose-title" style="${titleInlineBase} font-size:${(sizeObj.px * 1.52).toFixed(1)}px; margin-bottom:0;">${titleStyled}</h3>
          </div>
          <div class="he-zine-num" style="font-size:38px; font-weight:600; color:${pal.accent}; opacity:0.32; flex-shrink:0; padding-bottom:2px;">${curYear.toString().slice(-2)}/${nextYearShort}</div>
        </div>
        <div class="he-prose-zone">
          ${threeCellsHtml}
          ${epigraphHtml}${midQuotesHtml}
          <div>${paras}</div>
        </div>
        <div class="he-chrome-lock" style="clear:both; margin-top:24px; padding-top:10px; border-top:1.5px solid ${pal.text}; display:flex; justify-content:space-between; align-items:center; color:${pal.sub}; letter-spacing:1.2px;">
          <span>${gridCellRight}</span>
          <span style="color:${pal.accent};">PRINTED BY HEART·ECHO</span>
        </div>
      </div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} background:${pal.bg}; padding:10px; border-radius:6px;">${wrapCardShell(4, '0 8px 28px rgba(0,0,0,0.22)', inner)}</div></div>`;
  }

  // ★ 新增版式 2：zine_qa（Zine 私密访谈刊 · 异构双栏档案头 + Q&A 杂志对谈）
  if (cfg.layout === 'zine_qa') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, false, cfg.spanRules, 'zine_qa');
    const interviewee = showAttr ? charName : 'CONFIDENTIAL';
    const inner = `
      <div style="position:relative; z-index:2; padding:26px 24px 26px;">
        <div style="display:flex; justify-content:space-between; align-items:stretch; border:1px solid ${pal.text}; margin-bottom:18px;">
          <div class="he-zine-num" style="background:${pal.text}; color:${pal.paper}; padding:10px 14px; font-size:26px; font-weight:600; display:flex; align-items:center; justify-content:center;">Q&amp;A</div>
          <div style="flex:1; padding:7px 11px; display:flex; flex-direction:column; justify-content:center; gap:3px; min-width:0;">
            <div class="he-chrome-lock" style="color:${pal.accent}; letter-spacing:1.3px;">PRIVATE DIALOGUE // AFTER HOURS</div>
            <div class="he-chrome-lock" style="color:${pal.sub}; display:flex; justify-content:space-between;"><span>TARGET: ${interviewee}</span><span>#${recNo} · ${timeStr}</span></div>
          </div>
        </div>
        <div class="he-prose-zone">
          <h3 class="he-prose-title" style="${titleInlineBase} font-size:${(sizeObj.px * 1.44).toFixed(1)}px; margin-bottom:8px;">${titleStyled}</h3>
          ${coordsHtml}${tagsRowHtml}${epigraphHtml}${midQuotesHtml}
          <div>${paras}</div>
        </div>
        <div class="he-chrome-lock" style="margin-top:22px; padding:6px 10px; background:${pal.mark}; border-top:1px solid ${pal.border}; display:flex; justify-content:space-between; color:${pal.sub}; letter-spacing:1.2px;">
          <span>[ UNEDITED TRANSCRIPT ]</span>
          <span>END // ${recNo}</span>
        </div>
      </div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} background:${pal.bg}; padding:10px; border-radius:6px;">${wrapCardShell(4, '0 8px 26px rgba(0,0,0,0.22)', inner)}</div></div>`;
  }

  // ★ 新增版式 3：ancient_almanac（古风岁时雕版花笺 · 零英文纯古典版心双栏 + 朱砂闲章）
  if (cfg.layout === 'ancient_almanac') {
    const cleanPool = (showAttr ? rawChar : rawTitle).replace(/[^\u4e00-\u9fa5]/g, '');
    const sealTxt = HE.escapeHtml(cleanPool.length >= 2 ? cleanPool.slice(-2) : (cleanPool || '新元'));
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, true, false, cfg.spanRules, 'ancient_almanac');
    const topLeftNote = showAttr ? `${charName} · 手书` : '岁时私藏 · 谨封';
    const topRightNote = meta.coords ? HE.escapeHtml(meta.coords) : '岁除守岁 · 新元吉日';
    const tagPillsAncient = tagList.length
      ? `<div style="text-align:center; margin-bottom:16px; font-size:${(sizeObj.px * 0.8).toFixed(1)}px; color:${pal.sub}; letter-spacing:0.15em;">「 ${tagList.map(HE.escapeHtml).join(' · ')} 」</div>`
      : '';
    const inner = `
      <div style="position:relative; z-index:2; padding:10px;">
        <div style="border:2px solid ${pal.border}; padding:3px;">
          <div style="border:1px solid ${pal.border}; padding:26px 22px 24px;">
            <div class="he-prose-zone">
              <div style="display:flex; justify-content:space-between; align-items:center; padding-bottom:8px; margin-bottom:18px; border-bottom:1px solid ${pal.border}; font-size:${(sizeObj.px * 0.78).toFixed(1)}px; color:${pal.sub}; letter-spacing:0.1em;">
                <span>${topLeftNote}</span>
                <span style="color:${pal.accent};">❖</span>
                <span>${topRightNote}</span>
              </div>
              <div style="text-align:center; margin-bottom:16px;">
                <h3 class="he-prose-title" style="${titleInlineBase} text-align:center; font-size:${(sizeObj.px * 1.46).toFixed(1)}px; letter-spacing:0.12em; margin-bottom:8px;">${titleStyled}</h3>
                <span style="display:inline-block; padding:2px 9px; border:1px solid ${pal.accent}; color:${pal.accent}; font-size:11px; letter-spacing:3px; border-radius:2px;">${sealTxt}印</span>
              </div>
              ${tagPillsAncient}
              ${epigraphHtml}${midQuotesHtml}
              <div>${paras}</div>
              <div style="margin-top:24px; padding-top:10px; border-top:1px solid ${pal.border}; text-align:center; font-size:${(sizeObj.px * 0.76).toFixed(1)}px; color:${pal.sub}; letter-spacing:0.22em;">—— 岁华新元 · 卷终 ——</div>
            </div>
          </div>
        </div>
      </div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} background:${pal.bg}; padding:10px; border-radius:4px;">${wrapCardShell(3, '0 8px 26px rgba(0,0,0,0.2)', inner)}</div></div>`;
  }

  if (cfg.layout === 'custom_tpl') {
    if (HE.state.globalSettings.ssUseTavernRegex) {
      const regOut = HE.tryRenderViaTavernRegex(storyObj, plainText);
      if (regOut) return regOut;
    }
    let tpl = String(HE.state.globalSettings.ssCustomHtmlTpl || HE.DEFAULT_CUSTOM_SKIN_TPL);
    const bodyBuilt = tagsRowHtml + epigraphHtml + midQuotesHtml + HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, false, cfg.spanRules, 'custom_tpl');
    tpl = tpl.replace(/\{\{title\}\}/gi, titleStyled).replace(/\{\{(?:char|charName|assistant)\}\}/gi, showAttr ? charName : '')
      .replace(/\{\{avatar\}\}/gi, HE.escapeHtml(heroUrl || HE.getActiveCharacterAvatarUrl(rawChar) || '')).replace(/\{\{date\}\}/gi, timeStr)
      .replace(/\{\{coords\}\}/gi, HE.escapeHtml(meta.coords || '')).replace(/\{\{epigraph\}\}/gi, meta.epigraph ? HE.formatInlineLiteraryMarks(meta.epigraph, pal, cfg.spanRules) : '')
      .replace(/\{\{body\}\}/gi, bodyBuilt);
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars}">${HE.sanitizeTheaterHtml(tpl).replace(/^<div class="he-theater-sandbox">|<\/div>$/g, '')}</div></div>`;
  }

  if (cfg.layout === 'modern_note') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, false, cfg.spanRules, 'modern_note');
    const topTag = showAttr ? `NOTE.${recNo} · ${charName}` : (meta.coords ? HE.escapeHtml(meta.coords) : `FRAGMENT · ${recNo}`);
    const subTag = (showAttr && meta.coords) ? `<div style="font-size:${(sizeObj.px * 0.78).toFixed(1)}px; color:${pal.accent}; margin-top:4px;">${HE.escapeHtml(meta.coords)}</div>` : '';
    const inner = `<div style="position:relative; z-index:2; padding:32px 26px 28px;"><div style="border-left:2.5px solid ${pal.accent}; padding-left:14px; margin-bottom:20px;"><div class="he-chrome-lock" style="color:${pal.sub}; letter-spacing:1.4px; margin-bottom:7px; font-size:10.5px;">${topTag}</div><div class="he-prose-zone"><h3 class="he-prose-title" style="${titleInlineBase} margin-bottom:2px;">${titleStyled}</h3>${subTag}</div></div><div class="he-prose-zone">${tagsRowHtml}${epigraphHtml}${midQuotesHtml}<div>${paras}</div></div><div class="he-chrome-lock" style="margin-top:24px; padding-top:11px; border-top:1px solid ${pal.border}; display:flex; justify-content:space-between; color:${pal.sub}; letter-spacing:1.2px; font-size:10.5px;"><span>— ${recNo} —</span><span>${timeStr}</span></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} background:${pal.bg}; padding:10px; border-radius:8px;">${wrapCardShell(6, '0 6px 24px rgba(0,0,0,0.16)', inner)}</div></div>`;
  }

  if (cfg.layout === 'literary_page') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, true, false, cfg.spanRules, 'literary_page');
    const displayTitle = /^[《「]/.test(rawTitle) ? titleStyled : `《${titleStyled}》`;
    const leftMeta = showAttr ? `${charName} · 手札` : `卷 · ${recNo}`;
    const inner = `<div style="position:relative; z-index:2; padding:36px 28px 32px;"><div class="he-prose-zone"><h3 class="he-prose-title" style="${titleInlineBase} text-align:center; margin-bottom:12px;">${displayTitle}</h3><div style="border-top:1px solid ${pal.border}; border-bottom:1px solid ${pal.border}; padding:6px 4px; margin-bottom:20px; display:flex; justify-content:space-between; align-items:center; font-size:${(sizeObj.px * 0.78).toFixed(1)}px; color:${pal.sub}; letter-spacing:0.08em;"><span>${leftMeta}</span><span>${HE.escapeHtml(meta.coords || timeStr)}</span></div>${tagsRowHtml}${epigraphHtml}${midQuotesHtml}<div>${paras}</div></div><div class="he-chrome-lock" style="margin-top:26px; text-align:center; color:${pal.sub}; letter-spacing:3px; opacity:0.8; font-size:10.5px;">— ${recNo} —</div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} background:${pal.bg}; padding:10px; border-radius:6px;">${wrapCardShell(3, '0 6px 24px rgba(0,0,0,0.16)', inner)}</div></div>`;
  }

  if (cfg.layout === 'jiangnan') {
    const cleanPool = (showAttr ? rawChar : rawTitle).replace(/[^\u4e00-\u9fa5]/g, '');
    const sealChar = HE.escapeHtml(cleanPool ? cleanPool.slice(-1) : '笺');
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, true, false, cfg.spanRules, 'jiangnan');
    const inkHorizonSvg = `<svg width="110" height="18" viewBox="0 0 120 20" fill="none" stroke="${pal.accent}" stroke-width="1" stroke-linecap="round" style="opacity:0.65;"><path d="M8 15c14-5 24-5 38 0s26 4 42-2 18-4 26-1"/></svg>`;
    const charSuffix = showAttr ? ` <span style="font-weight:300; color:${pal.border}; margin:0 4px;">｜</span> <span style="font-size:0.76em; color:${pal.accent};">${charName}</span>` : '';
    const inner = `<div style="position:relative; z-index:2; padding:34px 26px 28px;"><div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; padding-bottom:16px; margin-bottom:20px; border-bottom:1px solid ${pal.border};"><div class="he-prose-zone" style="flex:1; min-width:0;"><h3 class="he-prose-title" style="${titleInlineBase} margin-bottom:6px;">${titleStyled}${charSuffix}</h3><div style="font-size:${(sizeObj.px * 0.78).toFixed(1)}px; color:${pal.sub}; letter-spacing:0.06em;">${HE.escapeHtml(meta.coords || timeStr)}</div></div><div class="he-chrome-lock" style="width:26px; height:26px; border:1px solid ${pal.accent}; border-radius:2px; display:flex; align-items:center; justify-content:center; color:${pal.accent}; font-size:12px; opacity:0.9; margin-top:2px;">${sealChar}</div></div><div class="he-prose-zone">${tagsRowHtml}${epigraphHtml}${midQuotesHtml}<div>${paras}</div></div><div style="margin-top:24px; padding-top:10px; border-top:1px dashed ${pal.border}; display:flex; justify-content:space-between; align-items:center;">${inkHorizonSvg}<span class="he-chrome-lock" style="color:${pal.sub}; font-size:10.5px;">${timeStr}</span></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} background:${pal.bg}; padding:10px; border-radius:6px;">${wrapCardShell(4, '0 6px 24px rgba(0,0,0,0.16)', inner)}</div></div>`;
  }

  if (cfg.layout === 'cyber_editorial') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, false, cfg.spanRules, 'cyber_editorial');
    const scaleTicks = Array.from({ length: 20 }, (_, i) => `<span style="display:inline-block; width:${i % 5 === 0 ? '9px' : '3px'}; height:1.5px; background:${pal.accent}; opacity:${i % 5 === 0 ? '0.85' : '0.32'};"></span>`).join('');
    const inner = `<div style="height:2px; width:100%; background:${pal.accent}; opacity:0.75;"></div><div style="position:relative; z-index:2; padding:30px 26px 26px;"><div class="he-chrome-lock" style="display:flex; justify-content:space-between; align-items:center; padding-bottom:10px; margin-bottom:20px; border-bottom:1px solid ${pal.border}; color:${pal.sub}; font-size:10.5px;"><span style="display:inline-flex; align-items:center; gap:7px;"><span style="background:${pal.text}; color:${pal.paper}; padding:2px 7px; border-radius:2px; font-weight:700; letter-spacing:1px;">SIGNAL // ${recNo}</span>${showAttr ? `<span>${charName}</span>` : ''}</span><span style="color:${pal.accent};">[ ${timeStr} ]</span></div><div class="he-prose-zone">${coordsHtml}<h3 class="he-prose-title" style="${titleInlineBase} margin-bottom:12px;">${titleStyled}</h3>${tagsRowHtml}</div><div class="he-prose-zone">${epigraphHtml}${midQuotesHtml}<div>${paras}</div></div><div class="he-chrome-lock" style="margin-top:24px; padding-top:11px; border-top:1px solid ${pal.border}; display:flex; justify-content:space-between; align-items:center; font-size:10.5px;"><div style="display:inline-flex; align-items:center; gap:3px;">${scaleTicks}</div><span style="color:${pal.sub}; letter-spacing:1.5px;">END OF LOG</span></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} background:${pal.bg}; padding:10px; border-radius:8px;">${wrapCardShell(5, '0 10px 28px rgba(0,0,0,0.28)', inner)}</div></div>`;
  }

  if (cfg.layout === 'vintage_arch') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, true, true, cfg.spanRules, 'vintage_arch');
    const archTop = showAttr ? `◇ ${charName} ◇` : `◇ CHAPTER · ${recNo} ◇`;
    const inner = `<div style="position:relative; z-index:2; padding:9px;"><div style="border:1px solid ${pal.border}; border-radius:22px 22px 4px 4px; padding:32px 24px 26px;"><div class="he-chrome-lock" style="text-align:center; color:${pal.accent}; letter-spacing:3px; margin-bottom:8px; font-size:10.5px;">${archTop}</div><div class="he-prose-zone"><h3 class="he-prose-title" style="${titleInlineBase} text-align:center; margin-bottom:10px;">${titleStyled}</h3><div style="width:48px; height:1px; background:${pal.accent}; opacity:0.55; margin:0 auto 18px;"></div>${coordsHtml ? `<div style="text-align:center;">${coordsHtml}</div>` : ''}${tagsRowHtml}${epigraphHtml}${midQuotesHtml}<div>${paras}</div></div><div class="he-chrome-lock" style="clear:both; margin-top:24px; padding-top:10px; border-top:1px solid ${pal.border}; display:flex; justify-content:space-between; color:${pal.sub}; letter-spacing:1.5px; font-size:10.5px;"><span>EX LIBRIS</span><span>${timeStr}</span></div></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} background:${pal.bg}; padding:10px; border-radius:8px;">${wrapCardShell(6, '0 10px 28px rgba(0,0,0,0.26)', inner)}</div></div>`;
  }

  if (cfg.layout === 'harbor') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, false, cfg.spanRules, 'harbor');
    const rightMeta = showAttr ? `${charName} · ${timeStr}` : timeStr;
    const inner = `<div style="position:relative; z-index:2; padding:32px 26px 28px;"><div class="he-chrome-lock" style="display:flex; align-items:center; gap:8px; color:${pal.sub}; margin-bottom:20px; font-size:10.5px;"><span style="color:${pal.accent}; letter-spacing:-1px;">////////</span><span style="flex:1; height:1px; background:${pal.border};"></span><span>${rightMeta}</span></div><div class="he-prose-zone"><div style="text-align:center; padding:12px 6px; margin-bottom:20px; border-top:1px solid ${pal.border}; border-bottom:1px solid ${pal.border};"><h3 class="he-prose-title" style="${titleInlineBase} text-align:center; margin-bottom:4px;">${titleStyled}</h3>${meta.coords ? `<div style="font-size:${(sizeObj.px * 0.78).toFixed(1)}px; color:${pal.sub};">${HE.escapeHtml(meta.coords)}</div>` : ''}</div>${tagsRowHtml}${epigraphHtml}${midQuotesHtml}<div>${paras}</div></div><div class="he-chrome-lock" style="margin-top:24px; display:flex; justify-content:space-between; color:${pal.sub}; letter-spacing:1.5px; font-size:10.5px;"><span>SCENE // ${recNo}</span><span>● ● ○</span></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} background:${pal.bg}; padding:10px; border-radius:8px;">${wrapCardShell(6, '0 10px 28px rgba(0,0,0,0.26)', inner)}</div></div>`;
  }

  if (cfg.layout === 'noir_gold') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, false, cfg.spanRules, 'noir_gold');
    const bars = Array.from({ length: 22 }, (_, i) => `<span style="display:inline-block; width:1.5px; height:${4 + ((i * 5) % 10)}px; background:${pal.accent}; opacity:${i % 3 === 0 ? '0.82' : '0.32'};"></span>`).join('');
    const inner = `<div style="position:relative; z-index:2; padding:32px 26px 26px;"><div style="position:absolute; top:9px; left:9px; width:9px; height:9px; border-top:1px solid ${pal.accent}; border-left:1px solid ${pal.accent}; opacity:0.75;"></div><div style="position:absolute; top:9px; right:9px; width:9px; height:9px; border-top:1px solid ${pal.accent}; border-right:1px solid ${pal.accent}; opacity:0.75;"></div><div style="position:absolute; bottom:9px; left:9px; width:9px; height:9px; border-bottom:1px solid ${pal.accent}; border-left:1px solid ${pal.accent}; opacity:0.75;"></div><div style="position:absolute; bottom:9px; right:9px; width:9px; height:9px; border-bottom:1px solid ${pal.accent}; border-right:1px solid ${pal.accent}; opacity:0.75;"></div><div class="he-chrome-lock" style="display:flex; justify-content:space-between; align-items:center; color:${pal.sub}; padding-bottom:9px; margin-bottom:20px; border-bottom:1px solid ${pal.border}; font-size:10.5px;"><span>ARCHIVE // ${recNo}</span><span style="color:${pal.accent};">${showAttr ? charName : timeStr}</span></div><div class="he-prose-zone">${coordsHtml}<h3 class="he-prose-title" style="${titleInlineBase}">${titleStyled}</h3>${tagsRowHtml}${epigraphHtml}${midQuotesHtml}<div>${paras}</div></div><div class="he-chrome-lock" style="margin-top:24px; padding-top:11px; border-top:1px solid ${pal.border}; display:flex; justify-content:space-between; align-items:center; font-size:10.5px;"><div style="display:inline-flex; align-items:center; gap:3px;">${bars}</div><span style="color:${pal.sub};">${showAttr ? timeStr : 'NOCTURNE'}</span></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} background:${pal.bg}; padding:10px; border-radius:8px;">${wrapCardShell(5, '0 10px 30px rgba(0,0,0,0.3)', inner)}</div></div>`;
  }

  const cornerSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${pal.accent}" stroke-width="1.1" style="opacity:0.85;"><path d="M2 2h11M2 2v11M2 7a5 5 0 0 0 5-5"/></svg>`;
  const starDiv = `<svg width="108" height="15" viewBox="0 0 120 18" fill="none" style="color:${pal.accent}; opacity:0.8;"><line x1="8" y1="9" x2="48" y2="9" stroke="${pal.accent}" stroke-opacity="0.45"/><path d="M60 3l1.8 4.2L66 9l-4.2 1.8L60 15l-1.8-4.2L54 9l4.2-1.8L60 3z" stroke="${pal.accent}" stroke-width="1.1"/><line x1="72" y1="9" x2="112" y2="9" stroke="${pal.accent}" stroke-opacity="0.45"/></svg>`;
  const dropParas = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, true, true, cfg.spanRules, 'grimoire');
  const grimoireTop = showAttr ? `Ⅰ · ${charName}` : `FOLIO · ${recNo}`;
  const inner = `<div style="position:relative; z-index:2; padding:8px;"><div style="position:relative; border:1px solid ${pal.border}; padding:28px 22px 24px;"><div style="position:absolute; top:4px; left:4px;">${cornerSvg}</div><div style="position:absolute; top:4px; right:4px; transform:scaleX(-1);">${cornerSvg}</div><div style="position:absolute; bottom:4px; left:4px; transform:scaleY(-1);">${cornerSvg}</div><div style="position:absolute; bottom:4px; right:4px; transform:scale(-1,-1);">${cornerSvg}</div><div class="he-chrome-lock" style="text-align:center; color:${pal.sub}; letter-spacing:2px; margin-bottom:6px; font-size:10.5px;">${grimoireTop}</div><div class="he-prose-zone"><h3 class="he-prose-title" style="${titleInlineBase} text-align:center; margin-bottom:8px;">${titleStyled}</h3><div style="display:flex; justify-content:center; margin-bottom:16px;">${starDiv}</div>${coordsHtml ? `<div style="text-align:center;">${coordsHtml}</div>` : ''}${tagsRowHtml}${epigraphHtml}${midQuotesHtml}<div>${dropParas}</div></div><div class="he-chrome-lock" style="clear:both; margin-top:22px; text-align:center; color:${pal.sub}; letter-spacing:2px; font-size:10.5px;">◇ ${timeStr} ◇</div></div></div>`;
  return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} background:${pal.bg}; padding:10px; border-radius:6px;">${wrapCardShell(4, '0 8px 26px rgba(0,0,0,0.22)', inner)}</div></div>`;
};

HE.renderStoryStageHtml = function (storyObj, forceSkinOverride, tempSkinCfg) {
  if (!storyObj) return '';
  const rawIsHtml = HE.storyContainsRawHtml(storyObj);
  const useSkin = forceSkinOverride === true || (forceSkinOverride !== false && !rawIsHtml);
  if (useSkin) return HE.renderLiterarySkinHtml(storyObj, tempSkinCfg);
  return HE.sanitizeTheaterHtml(storyObj.content || '');
};

HE.sanitizeTheaterHtml = function (rawContent) {
  let s = String(rawContent || '').trim();
  s = s.replace(/<!--\s*(?:TITLE|COORDS|TAGS|EPIGRAPH|AMBIENT)\s*[:：][\s\S]*?-->/gi, '');
  s = s.replace(/^```(?:html|xml)?\s*/i, '').replace(/```\s*$/i, '').trim();
  if (!/<[a-z][\s\S]*>/i.test(s)) return HE.renderLiterarySkinHtml({ title: '番外手札', content: s });
  s = s.replace(/<(script|iframe|object|embed|meta|link|base)[\s\S]*?>[\s\S]*?<\/\1>/gi, '');
  s = s.replace(/<(script|iframe|object|embed|meta|link|base)[^>]*\/?>/gi, '');
  s = s.replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, '');
  s = s.replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '');
  s = s.replace(/javascript\s*:/gi, '');
  s = s.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_, cssText) => {
    const safeCss = String(cssText || '').replace(/@import[^;]+;/gi, '').replace(/\b(html|body|:root)\b/gi, '.he-theater-sandbox');
    return `<style>${safeCss}</style>`;
  });
  return `<div class="he-theater-sandbox">${s}</div>`;
};

HE.extractPlainTextFromHtml = function (rawContent) {
  const tmp = document.createElement('div');
  tmp.innerHTML = HE.sanitizeTheaterHtml(rawContent);
  tmp.querySelectorAll('style').forEach(el => el.remove());
  return (tmp.innerText || tmp.textContent || '').trim();
};

// =========================================================================
// 原生 Canvas 2D 矢量直绘长图引擎（100% 还原 Zine 网格线、反白胶囊与缩放顶图）
// =========================================================================

function loadImageForCanvas(urlStr) {
  return new Promise(async (resolve, reject) => {
    if (!urlStr) { reject(new Error('empty url')); return; }
    let finalSrc = urlStr;
    if (!urlStr.startsWith('data:')) {
      try {
        const res = await fetch(urlStr);
        if (res.ok) {
          const blob = await res.blob();
          finalSrc = await new Promise((res2, rej2) => {
            const fr = new FileReader();
            fr.onload = () => res2(String(fr.result));
            fr.onerror = rej2;
            fr.readAsDataURL(blob);
          });
        }
      } catch (_) {}
    }
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = reject;
    im.src = finalSrc;
  });
}

function traceRoundedRect(ctx2d, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r || 0, w / 2, h / 2));
  ctx2d.beginPath();
  if (!rad) { ctx2d.rect(x, y, w, h); return; }
  ctx2d.moveTo(x + rad, y);
  ctx2d.arcTo(x + w, y, x + w, y + h, rad);
  ctx2d.arcTo(x + w, y + h, x, y + h, rad);
  ctx2d.arcTo(x, y + h, x, y, rad);
  ctx2d.arcTo(x, y, x + w, y, rad);
  ctx2d.closePath();
}

HE.exportElementAsPngImage = async function (sourceEl, titleName, outerBgColor, fontIdsToActivate) {
  if (!sourceEl) throw new Error('未找到剧场渲染节点');
  await HE.activateAllStageFontGlyphs(sourceEl, fontIdsToActivate);

  const rootRect = sourceEl.getBoundingClientRect();
  const pad = 12;
  const w = Math.max(320, Math.ceil(rootRect.width || 560));
  const h = Math.max(160, Math.ceil(rootRect.height || 600));
  const totalW = w + pad * 2;
  const totalH = h + pad * 2;
  const scale = Math.max(1.5, Math.min(2.5, Math.floor((14500 / Math.max(totalW, totalH)) * 10) / 10));
  const dashPattern = Array.of(3, 3);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(totalW * scale);
  canvas.height = Math.round(totalH * scale);
  const c2d = canvas.getContext('2d');
  c2d.scale(scale, scale);
  c2d.fillStyle = outerBgColor || '#141519';
  c2d.fillRect(0, 0, totalW, totalH);

  const allNodes = [sourceEl, ...Array.from(sourceEl.querySelectorAll('*'))];
  for (const el of allNodes) {
    if (el.classList?.contains('he-hero-box')) continue;
    if (el.closest && el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    const cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 0.5 || r.height < 0.5) continue;
    const bx = r.left - rootRect.left + pad;
    const by = r.top - rootRect.top + pad;
    const bw = r.width;
    const bh = r.height;
    const bRad = parseFloat(cs.borderTopLeftRadius) || 0;
    const tag = el.tagName.toLowerCase();

    if (el.hasAttribute('data-bg-url')) {
      c2d.save();
      traceRoundedRect(c2d, bx, by, bw, bh, bRad);
      c2d.clip();
      const paperHex = el.getAttribute('data-paper-hex') || '#f3efe6';
      c2d.fillStyle = paperHex;
      c2d.fillRect(bx, by, bw, bh);
      try {
        const bgIm = await loadImageForCanvas(el.getAttribute('data-bg-url'));
        const bgSc = (parseFloat(el.getAttribute('data-bg-scale')) || 100) / 100;
        const bgRep = el.getAttribute('data-bg-rep') || 'repeat';
        if (bgRep === 'cover') {
          const ir = bgIm.naturalWidth / (bgIm.naturalHeight || 1);
          const br = bw / bh;
          let dw = bw, dh = bh, dx = bx, dy = by;
          if (ir > br) { dw = bh * ir; dx = bx - (dw - bw) / 2; } else { dh = bw / ir; }
          c2d.drawImage(bgIm, dx, dy, dw, dh);
        } else {
          const tileW = Math.max(40, bw * bgSc);
          const tileH = tileW * ((bgIm.naturalHeight || 1) / (bgIm.naturalWidth || 1));
          const maxY = bgRep === 'top' ? by + tileH : by + bh;
          for (let yy = by; yy < maxY; yy += tileH) {
            for (let xx = bx; xx < bx + bw; xx += tileW) c2d.drawImage(bgIm, xx, yy, tileW, tileH);
          }
        }
      } catch (_) {}
      const opPct = parseFloat(el.getAttribute('data-bg-op') ?? 85) / 100;
      c2d.fillStyle = HE.hexToRgbaStr(paperHex, opPct);
      c2d.fillRect(bx, by, bw, bh);
      c2d.restore();
    } else if (el.classList?.contains('he-hero-clip') && el.hasAttribute('data-hero-url')) {
      try {
        const hIm = await loadImageForCanvas(el.getAttribute('data-hero-url'));
        const off = document.createElement('canvas');
        off.width = Math.max(2, Math.round(bw * scale));
        off.height = Math.max(2, Math.round(bh * scale));
        const octx = off.getContext('2d');
        octx.scale(scale, scale);

        const hScale = parseFloat(el.getAttribute('data-hero-scale')) || 100;
        const posX = (parseFloat(el.getAttribute('data-hero-posx') ?? 50)) / 100;
        const posY = (parseFloat(el.getAttribute('data-hero-pos') ?? 18)) / 100;
        const hBlur = parseFloat(el.getAttribute('data-hero-blur')) || 0;
        const ir = (hIm.naturalWidth || 1) / (hIm.naturalHeight || 1);
        const bleed = hBlur > 0 ? hBlur * 1.8 : 0;

        if (hScale < 100) {
          const subW = bw * (hScale / 100);
          const subX = (bw - subW) * posX;
          const subOff = document.createElement('canvas');
          subOff.width = Math.max(2, Math.round(subW * scale));
          subOff.height = Math.max(2, Math.round(bh * scale));
          const sctx = subOff.getContext('2d');
          sctx.scale(scale, scale);
          if (hBlur > 0) sctx.filter = `blur(${hBlur}px)`;
          const subBr = subW / bh;
          const dw = ir > subBr ? bh * ir : subW;
          const dh = ir > subBr ? bh : subW / ir;
          const dx = (subW - dw) * 0.5;
          const dy = (bh - dh) * posY;
          sctx.drawImage(hIm, dx - bleed, dy - bleed, dw + bleed * 2, dh + bleed * 2);
          sctx.filter = 'none';
          sctx.globalCompositeOperation = 'destination-in';
          const hGrad = sctx.createLinearGradient(0, 0, subW, 0);
          hGrad.addColorStop(0, 'rgba(0,0,0,0)');
          hGrad.addColorStop(0.13, 'rgba(0,0,0,0.92)');
          hGrad.addColorStop(0.22, 'rgba(0,0,0,1)');
          hGrad.addColorStop(0.78, 'rgba(0,0,0,1)');
          hGrad.addColorStop(0.87, 'rgba(0,0,0,0.92)');
          hGrad.addColorStop(1, 'rgba(0,0,0,0)');
          sctx.fillStyle = hGrad;
          sctx.fillRect(0, 0, subW, bh);
          octx.drawImage(subOff, 0, 0, subOff.width, subOff.height, subX, 0, subW, bh);
        } else {
          if (hBlur > 0) octx.filter = `blur(${hBlur}px)`;
          const br = bw / bh;
          const zoom = (hScale / 100) + (hBlur > 0 ? hBlur * 0.008 : 0);
          const baseW = ir > br ? bh * ir : bw;
          const baseH = ir > br ? bh : bw / ir;
          const dw = baseW * zoom;
          const dh = baseH * zoom;
          const dx = (bw - dw) * posX;
          const dy = (bh - dh) * posY;
          octx.drawImage(hIm, dx - bleed, dy - bleed, dw + bleed * 2, dh + bleed * 2);
          octx.filter = 'none';
        }

        const fPct = Math.max(0, Math.min(95, parseFloat(el.getAttribute('data-hero-feather') ?? 55)));
        if (fPct > 1) {
          octx.globalCompositeOperation = 'destination-in';
          const grad = octx.createLinearGradient(0, 0, 0, bh);
          const s = Math.max(0, 1 - fPct / 100);
          const sp = 1 - s;
          grad.addColorStop(0, 'rgba(0,0,0,1)');
          grad.addColorStop(s, 'rgba(0,0,0,1)');
          grad.addColorStop(s + sp * 0.24, 'rgba(0,0,0,0.86)');
          grad.addColorStop(s + sp * 0.50, 'rgba(0,0,0,0.52)');
          grad.addColorStop(s + sp * 0.76, 'rgba(0,0,0,0.18)');
          grad.addColorStop(s + sp * 0.92, 'rgba(0,0,0,0.03)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          octx.fillStyle = grad;
          octx.fillRect(0, 0, bw, bh);
        }
        c2d.drawImage(off, 0, 0, off.width, off.height, bx, by, bw, bh);
      } catch (_) {}
      continue;
    } else if (tag === 'svg') {
      try {
        const svgClone = el.cloneNode(true);
        svgClone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        const svgXml = new XMLSerializer().serializeToString(svgClone).replace(/currentColor/g, cs.color || '#888');
        const svgIm = await loadImageForCanvas('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgXml));
        c2d.save();
        c2d.globalAlpha = parseFloat(cs.opacity) || 1;
        c2d.drawImage(svgIm, bx, by, bw, bh);
        c2d.restore();
      } catch (_) {}
      continue;
    } else if (tag === 'img') {
      try {
        const im = await loadImageForCanvas(el.currentSrc || el.src);
        c2d.drawImage(im, bx, by, bw, bh);
      } catch (_) {}
      continue;
    } else if (el.hasAttribute('data-he-mark')) {
      c2d.fillStyle = el.getAttribute('data-he-mark') || 'rgba(180,90,60,0.18)';
      for (const cr of Array.from(el.getClientRects())) {
        c2d.fillRect(cr.left - rootRect.left + pad, cr.top - rootRect.top + pad + cr.height * 0.56, cr.width, cr.height * 0.44);
      }
    } else {
      const bgCol = cs.backgroundColor;
      if (bgCol && bgCol !== 'rgba(0, 0, 0, 0)' && bgCol !== 'transparent') {
        c2d.save();
        c2d.globalAlpha = parseFloat(cs.opacity) || 1;
        c2d.fillStyle = bgCol;
        if (cs.display === 'inline') {
          for (const cr of Array.from(el.getClientRects())) {
            traceRoundedRect(c2d, cr.left - rootRect.left + pad, cr.top - rootRect.top + pad, cr.width, cr.height, bRad);
            c2d.fill();
          }
        } else {
          traceRoundedRect(c2d, bx, by, bw, bh, bRad);
          c2d.fill();
        }
        c2d.restore();
      }
    }

    const bt = parseFloat(cs.borderTopWidth) || 0;
    const bb = parseFloat(cs.borderBottomWidth) || 0;
    const bl = parseFloat(cs.borderLeftWidth) || 0;
    const brw = parseFloat(cs.borderRightWidth) || 0;
    if (bt > 0 || bb > 0 || bl > 0 || brw > 0) {
      c2d.save();
      c2d.globalAlpha = parseFloat(cs.opacity) || 1;
      if (bt > 0 && bt === bb && bt === bl && bt === brw) {
        c2d.strokeStyle = cs.borderTopColor;
        c2d.lineWidth = bt;
        if (cs.borderTopStyle === 'dashed') c2d.setLineDash(dashPattern);
        traceRoundedRect(c2d, bx + bt / 2, by + bt / 2, bw - bt, bh - bt, bRad);
        c2d.stroke();
      } else {
        const strokeEdge = (x1, y1, x2, y2, wLine, col, sty) => {
          if (wLine <= 0) return;
          c2d.beginPath(); c2d.strokeStyle = col; c2d.lineWidth = wLine;
          c2d.setLineDash(sty === 'dashed' ? dashPattern : []);
          c2d.moveTo(x1, y1); c2d.lineTo(x2, y2); c2d.stroke();
        };
        strokeEdge(bx, by + bt / 2, bx + bw, by + bt / 2, bt, cs.borderTopColor, cs.borderTopStyle);
        strokeEdge(bx, by + bh - bb / 2, bx + bw, by + bh - bb / 2, bb, cs.borderBottomColor, cs.borderBottomStyle);
        strokeEdge(bx + bl / 2, by, bx + bl / 2, by + bh, bl, cs.borderLeftColor, cs.borderLeftStyle);
        strokeEdge(bx + bw - brw / 2, by, bx + bw - brw / 2, by + bh, brw, cs.borderRightColor, cs.borderRightStyle);
      }
      c2d.restore();
    }
  }

  const walker = document.createTreeWalker(sourceEl, NodeFilter.SHOW_TEXT, null);
  const rng = document.createRange();
  let tNode;
  while ((tNode = walker.nextNode())) {
    const rawStr = tNode.nodeValue || '';
    if (!rawStr.trim()) continue;
    const pEl = tNode.parentElement;
    if (!pEl || pEl.closest('svg, style, script')) continue;
    if (pEl.classList.contains('he-redact-bar') && !pEl.classList.contains('is-open')) continue;
    const cs = window.getComputedStyle(pEl);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.color === 'transparent' || cs.color === 'rgba(0, 0, 0, 0)') continue;

    c2d.save();
    c2d.font = `${cs.fontStyle || 'normal'} ${cs.fontWeight || '400'} ${cs.fontSize} ${cs.fontFamily}`;
    c2d.fillStyle = cs.color;
    c2d.textBaseline = 'alphabetic';
    c2d.globalAlpha = parseFloat(cs.opacity) || 1;

    const tokenReg = /[a-zA-Z0-9_.'\-:/&]+|\s+|[\uD800-\uDBFF][\uDC00-\uDFFF]|[^\s]/g;
    let tm;
    while ((tm = tokenReg.exec(rawStr)) !== null) {
      const tok = tm[0];
      if (!tok.trim()) continue;
      rng.setStart(tNode, tm.index);
      rng.setEnd(tNode, tm.index + tok.length);
      const rects = rng.getClientRects();
      if (!rects.length) continue;
      const tr = rects[0];
      if (tr.width < 0.2 || tr.height < 0.2) continue;
      c2d.fillText(tok, tr.left - rootRect.left + pad, tr.bottom - rootRect.top + pad - tr.height * 0.18);
    }
    c2d.restore();
  }

  for (const sEl of Array.from(sourceEl.querySelectorAll('[data-he-strike]'))) {
    c2d.save();
    c2d.strokeStyle = sEl.getAttribute('data-he-strike') || '#984b3e';
    c2d.lineWidth = 1.3;
    for (const cr of Array.from(sEl.getClientRects())) {
      const sy = cr.top - rootRect.top + pad + cr.height * 0.54;
      c2d.beginPath();
      c2d.moveTo(cr.left - rootRect.left + pad, sy);
      c2d.lineTo(cr.right - rootRect.left + pad, sy);
      c2d.stroke();
    }
    c2d.restore();
  }

  const dataUrl = canvas.toDataURL('image/png');
  try {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `心语特刊_${(titleName || '剧场卡片').replace(/[\\/:*?"<>|]/g, '_')}_${Date.now()}.png`;
    document.body.appendChild(a); a.click();
    setTimeout(() => a.remove(), 400);
  } catch (_) {}
  return dataUrl;
};

HE.downloadStandaloneHtmlCard = function (storyObj, forceSkinOverride, tempSkinCfg) {
  const eff = HE.getStoryEffectiveSkinCfg(storyObj, tempSkinCfg);
  const renderedHtml = HE.renderStoryStageHtml(storyObj, forceSkinOverride, tempSkinCfg);
  const outerBg = (forceSkinOverride === true || !HE.storyContainsRawHtml(storyObj)) ? eff.palObj.bg : '#141519';
  const allFonts = HE.getAllAvailableSkinFonts();
  const urlSet = new Set();
  if (eff.fontObj?.url) urlSet.add(eff.fontObj.url);
  if (eff.titleFontObj?.url) urlSet.add(eff.titleFontObj.url);
  if (eff.cfg.layout === 'zine_poster' || eff.cfg.layout === 'zine_qa') {
    const cin = allFonts.find(x => x.id === 'en_cinzel');
    if (cin?.url) urlSet.add(cin.url);
  }
  (eff.cfg.spanRules || []).forEach(r => {
    const fo = allFonts.find(x => x.id === r.font);
    if (fo?.url) urlSet.add(fo.url);
  });
  const links = Array.from(urlSet).map(u => `<link rel="stylesheet" href="${HE.escapeHtml(u)}"/>`).join('');
  const doc = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${HE.escapeHtml(storyObj?.title || '心语回响特刊')}</title>${links}<style>body{margin:0;padding:24px 10px;background:${outerBg};display:flex;justify-content:center;-webkit-font-smoothing:antialiased;font-synthesis:none;}.he-theater-sandbox{width:100%;max-width:650px;}.he-chrome-lock{font-family:ui-monospace,Consolas,sans-serif!important;font-size:10.5px!important;line-height:1.25!important;white-space:nowrap!important;}.he-zine-num{font-family:'Cinzel',Georgia,serif!important;line-height:0.9!important;}.he-redact-bar{background:#222;color:transparent;padding:0 5px;border-radius:2px;cursor:pointer;}.he-redact-bar.is-open{background:rgba(180,90,70,0.18);color:#984b3e;}</style></head><body style="background:${outerBg};margin:0;padding:20px 10px;" onclick="var r=event.target.closest('.he-redact-bar');if(r)r.classList.toggle('is-open');">${renderedHtml}</body></html>`;
  const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `心语特刊_${(storyObj?.title || '纪念卡').replace(/[\\/:*?"<>|]/g, '_')}_${Date.now()}.html`;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 350);
};

})();
