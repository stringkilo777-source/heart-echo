(function () {
'use strict';

// =========================================================================
// HeartEcho v1.9.0 模块 2/5：he_render.js（真纸浆厚度肌理 + 具象窗影竹影 + 中轴天顶徽章完整版）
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
    const parsed = JSON.parse(localStorage.getItem(HE.STORAGE_VAULT_KEY) || '[]');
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
  } catch (_) { return false; }
};

HE.addStoryToGlobalVault = function (storyObj) {
  const vault = HE.loadSideStoryVault().slice();
  const cloned = JSON.parse(JSON.stringify(storyObj));
  vault.unshift(Object.assign({ id: 'st_' + Date.now() + '_' + Math.floor(Math.random() * 999), ts: Date.now(), starred: false }, cloned));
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
      skinCfg: oldSt.skinCfg ? JSON.parse(JSON.stringify(oldSt.skinCfg)) : null, meta: oldSt.meta || null, content: oldSt.content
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
    return (m && m[1]) ? String(m[1]).replace(/[\r\n<>]/g, '').trim() : '';
  };
  const meta = { coords: grabComment('COORDS').slice(0, 64), tags: grabComment('TAGS').slice(0, 72), epigraph: grabComment('EPIGRAPH').slice(0, 140) };
  const mTitle = str.match(/<!--\s*TITLE\s*[:：]\s*([\s\S]*?)-->/i);
  if (mTitle && mTitle[1]) {
    const t = String(mTitle[1]).replace(/[\r\n<>]/g, '').trim().slice(0, 32);
    const cleanedBody = str.replace(mTitle[0], '').trim();
    if (t) return { title: t, body: cleanedBody, meta };
  }
  return { title: fallbackTitle || '番外特刊', body: str.trim(), meta };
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
  const wrap = HE.ensureToastWrap(); if (!wrap) return;
  const shortMsg = String(message || '').length > 52 ? (String(message).slice(0, 50) + '…') : String(message || '');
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
  const fab = document.getElementById('he-fab'); if (!fab) return;
  fab.classList.remove('he-busy'); fab.classList.add('he-done'); fab.dataset.showingCheck = '1';
  fab.style.setProperty('overflow', 'visible', 'important');
  fab.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg><span id="he-fab-badge">完成</span>`;
  fab.addEventListener('pointerdown', () => {
    if (fab.dataset.showingCheck === '1') {
      fab.dataset.showingCheck = '0'; fab.classList.remove('he-done');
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

const LEGACY_LIGHT_MAP = { sunbeam: 'blinds', moonlight: 'bamboo' };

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
    const clampInt = (v, minV, maxV, defV) => { const n = parseInt(String(v ?? '').replace('%', ''), 10); return isNaN(n) ? defV : Math.max(minV, Math.min(maxV, n)); };
    gs.ssContextFloors = clampInt(gs.ssContextFloors, 0, 200, 15);
    gs.ssTargetWords = clampInt(gs.ssTargetWords, 500, 20000, 8000);

    const allFonts = HE.getAllAvailableSkinFonts(), allPals = HE.getAllAvailablePalettes();
    gs.ssSkinLayout = HE.normalizeSkinOptionId(gs.ssSkinLayout, HE.LEGACY_LAYOUT_MAP, HE.SS_LAYOUTS, 'guofeng_poster');
    if (gs.ssSkinPalette !== 'custom_live') gs.ssSkinPalette = HE.normalizeSkinOptionId(gs.ssSkinPalette, HE.LEGACY_PALETTE_MAP, allPals, 'warm_book');
    gs.ssSkinFont = HE.normalizeSkinOptionId(gs.ssSkinFont, HE.LEGACY_FONT_MAP, allFonts, 'chuxia');
    if (gs.ssTitleFont !== 'same' && !allFonts.some(x => x.id === gs.ssTitleFont)) gs.ssTitleFont = 'same';
    if (!HE.SS_SIZES.some(x => x.id === gs.ssSkinSize)) gs.ssSkinSize = 'md';
    if (!HE.SS_PAPER_TEXTURES.some(x => x.id === gs.ssPaperTex)) gs.ssPaperTex = 'xuan';
    gs.ssLightFx = HE.normalizeSkinOptionId(gs.ssLightFx, LEGACY_LIGHT_MAP, HE.SS_LIGHT_FX, 'none');
    if (!HE.SS_HEADER_MOTIFS.some(x => x.id === gs.ssHeaderMotif)) gs.ssHeaderMotif = 'none';
    if (!HE.SS_ANIM_FX.some(x => x.id === gs.ssAnimFx)) gs.ssAnimFx = 'off';

    if (!localStorage.getItem('he_v189_clean_motif_once')) {
      gs.ssHeaderMotif = 'none'; gs.ssLightFx = 'none';
      localStorage.setItem('he_v189_clean_motif_once', '1');
    }

    if (typeof gs.ssShowCharAttr !== 'boolean') gs.ssShowCharAttr = false;
    if (!['off', 'avatar', 'custom'].includes(gs.ssHeroMode)) gs.ssHeroMode = gs.ssShowHeroAvatar ? 'avatar' : 'off';
    gs.ssHeroHeight = clampInt(gs.ssHeroHeight, 60, 600, 260);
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
  if (!act || typeof act !== 'object') return { id: 'act_' + Date.now(), title: '', keywords: '', summary: '', startFloor: null, endFloor: null, checked: false, sendMode: 'always', includeInSend: true };
  if (!['always', 'keyword', 'off'].includes(act.sendMode)) act.sendMode = act.includeInSend === false ? 'keyword' : 'always';
  act.includeInSend = act.sendMode === 'always';
  if (typeof act.keywords !== 'string') act.keywords = '';
  if (act.startFloor === undefined || act.startFloor === '') {
    const m = String(act.title || '').match(/第\s*(\d+)\s*[~～\-至到]\s*(\d+)\s*楼/);
    if (m) { act.startFloor = parseInt(m[1], 10); act.endFloor = parseInt(m[2], 10); }
    else { act.startFloor = null; act.endFloor = null; }
  }
  return act;
};

HE.normalizeDataShape = function (d, defaultName, chatIdHint) {
  const curCid = chatIdHint || HE.getCtx().chatId || '';
  const base = HE.createEmptyChatData(defaultName, curCid);
  if (!Array.isArray(d.profiles) || !d.profiles.length) {
    const migrated = HE.createSingleProfile(defaultName);
    if (d.charMind) Object.assign(migrated, d.charMind);
    d.profiles = [migrated];
  }
  d.profiles.forEach(p => {
    if (p.name === '主控角色' && defaultName && defaultName !== '主控角色') p.name = defaultName;
    if (typeof p.careerLine !== 'string') p.careerLine = '';
    if (typeof p.affectionNote !== 'string') p.affectionNote = '';
  });
  if (typeof d.activeCharIdx !== 'number' || d.activeCharIdx < 0 || d.activeCharIdx >= d.profiles.length) d.activeCharIdx = 0;
  if (typeof d.lastSummarizedFloor !== 'number') d.lastSummarizedFloor = -1;
  if (typeof d.lastSideStoryFloor !== 'number') d.lastSideStoryFloor = -1;
  d.cursorByChat = (d.cursorByChat && typeof d.cursorByChat === 'object') ? d.cursorByChat : {};
  d.acts = (Array.isArray(d.acts) ? d.acts : []).map(HE.normalizeActMode);

  if (curCid) {
    if (!d.ownerChatId) {
      d.ownerChatId = curCid;
      if (d.lastSummarizedFloor >= 0 && d.cursorByChat[curCid] === undefined) d.cursorByChat[curCid] = d.lastSummarizedFloor;
    } else if (d.ownerChatId !== curCid) {
      if (typeof d.cursorByChat[curCid] === 'number') {
        d.lastSummarizedFloor = d.cursorByChat[curCid];
      } else {
        const chatLen = HE.isValidActiveChat() ? (HE.getCtx().chat || []).length : 0;
        let maxValidActFloor = -1;
        d.acts.forEach(a => { if (typeof a.endFloor === 'number' && (!chatLen || a.endFloor < chatLen)) maxValidActFloor = Math.max(maxValidActFloor, a.endFloor); });
        if (maxValidActFloor >= 0) d.lastSummarizedFloor = maxValidActFloor;
        else if (chatLen > 0 && d.lastSummarizedFloor >= chatLen) d.lastSummarizedFloor = -1;
        d.cursorByChat[curCid] = d.lastSummarizedFloor;
      }
      d.ownerChatId = curCid;
    } else if (typeof d.cursorByChat[curCid] === 'number') {
      d.lastSummarizedFloor = d.cursorByChat[curCid];
    }
  }

  d.sendModules = Object.assign(base.sendModules, d.sendModules || {});
  if (typeof d.sumIncludeOldActs !== 'boolean') d.sumIncludeOldActs = true;
  if (typeof d.sumMutePrevActs !== 'boolean') d.sumMutePrevActs = false;
  if (typeof d.sumAttachPersonaBio !== 'boolean') d.sumAttachPersonaBio = true;
  if (typeof d.autoCreateCharCards !== 'boolean') d.autoCreateCharCards = false;
  if (typeof d.affectionBoost !== 'boolean') d.affectionBoost = true;
  if (typeof d.ssAttachCardDesc !== 'boolean') d.ssAttachCardDesc = true;
  if (typeof d.ssAttachUserPersona !== 'boolean') d.ssAttachUserPersona = true;
  if (!Array.isArray(d.ssPickedWbEntries)) d.ssPickedWbEntries = [];
  d.openingDraft = Object.assign(base.openingDraft, d.openingDraft || {});
  d.initiativeGear = d.initiativeGear || 1; d.secretGear = d.secretGear || 2; d.actionLock = d.actionLock || 'normal';
  if (!['silent', 'hybrid', 'floor', 'none'].includes(d.injectMode)) d.injectMode = 'silent';
  d.locks = Object.assign(base.locks, d.locks || {}); d.userNote = Object.assign(base.userNote, d.userNote || {});
  d.secretLedger = Object.assign(base.secretLedger, d.secretLedger || {}); d.snapshot = Object.assign(base.snapshot, d.snapshot || {});
  d.mindTimeline = Array.isArray(d.mindTimeline) ? d.mindTimeline : [];
  d.flashbacks = (Array.isArray(d.flashbacks) ? d.flashbacks : []).map(f => Object.assign({ pinned: !f.auto }, f));
  d.todoList = Array.isArray(d.todoList) ? d.todoList : [];
  if (Array.isArray(d.sideStories) && d.sideStories.length) HE.migrateLegacyChatStoriesToVault(d, defaultName, curCid);
  d.sideStories = Array.isArray(d.sideStories) ? d.sideStories : [];
  d.history = Array.isArray(d.history) ? d.history : [];
  if (d.history.length > 8) d.history.length = 8;
  return d;
};

HE.setChatSummaryCursor = function (d, floorIdx, chatIdOverride) {
  const cid = chatIdOverride || (HE.state.remoteEditTarget ? HE.state.remoteEditTarget.chatId : (HE.getCtx().chatId || ''));
  const cleanFloor = (typeof floorIdx === 'number' && !isNaN(floorIdx) && floorIdx >= 0) ? floorIdx : -1;
  d.lastSummarizedFloor = cleanFloor;
  d.cursorByChat = (d.cursorByChat && typeof d.cursorByChat === 'object') ? d.cursorByChat : {};
  if (cid) { d.cursorByChat[cid] = cleanFloor; d.ownerChatId = cid; }
};

HE.getActiveChatData = function () {
  const ctx = HE.getCtx(), defaultName = ctx.name2 || '当前角色';
  if (!HE.isValidActiveChat()) return HE.createEmptyChatData(defaultName, '');
  const meta = ctx.chatMetadata || window.chat_metadata;
  if (!meta) return HE.createEmptyChatData(defaultName, ctx.chatId);
  meta.extensions = meta.extensions || {};
  if (!meta.extensions[HE.PLUGIN_ID]) meta.extensions[HE.PLUGIN_ID] = HE.createEmptyChatData(defaultName, ctx.chatId);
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
    d.mindTimeline.push({ id: 'mt_' + Date.now() + '_' + Math.floor(Math.random() * 999), time: nowStr, actTitle: actTitle || `第 ${(d.acts || []).length} 阶段`, charName: p.name || '当前角色', innerVoice: p.innerVoice || '', selfBase: p.selfBase || '', subconscious: p.subconscious || '' });
  });
  if (d.mindTimeline.length > 40) d.mindTimeline = d.mindTimeline.slice(-40);
};

HE.makeDataSnapshotObject = function (d, reasonLabel) {
  return JSON.parse(JSON.stringify({
    id: 'ver_' + Date.now() + '_' + Math.floor(Math.random() * 1000), time: new Date().toLocaleString(), reason: reasonLabel || '存档快照', actsCount: (d.acts || []).length,
    profiles: d.profiles, userNote: d.userNote, secretLedger: d.secretLedger, acts: d.acts, snapshot: d.snapshot, npcs: d.npcs, sendModules: d.sendModules, affectionBoost: d.affectionBoost,
    mindTimeline: d.mindTimeline, flashbacks: d.flashbacks, todoList: d.todoList, initiativeGear: d.initiativeGear, secretGear: d.secretGear, actionLock: d.actionLock,
    lastSummarizedFloor: d.lastSummarizedFloor, cursorByChat: d.cursorByChat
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
  if (!forceImmediate && HE.isTavernGeneratingMainChat()) { HE.state.pendingDeferredChatSave = true; HE.scheduleDeferredChatSaveFlush(); return true; }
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
HE.saveShelfToStorage = function (shelfObj) { HE.state.shelfMemCache = shelfObj || {}; try { localStorage.setItem(HE.STORAGE_SHELF_KEY, JSON.stringify(HE.state.shelfMemCache)); } catch (_) {} };

HE.rescueStoriesFromShelfOnce = function () {
  try {
    const shelf = HE.loadShelf();
    Object.keys(shelf).forEach(cName => {
      const branches = shelf[cName] || {};
      Object.keys(branches).forEach(cId => {
        const stData = branches[cId]?.structured;
        if (stData && Array.isArray(stData.sideStories) && stData.sideStories.length) HE.migrateLegacyChatStoriesToVault(stData, cName, cId);
      });
    });
  } catch (_) {}
};

HE.saveWorkingData = async function (forceImmediate) {
  const d = HE.getWorkingData(); d.updatedAt = Date.now();
  const rt = HE.state.remoteEditTarget;
  if (rt) {
    const shelf = HE.loadShelf(), { charName, chatId } = rt;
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
      shelf[charName][chatId].pendingSync = false; HE.saveShelfToStorage(shelf); await HE.safeSaveChatAsync(forceImmediate);
    }
    return true;
  }
  if (!HE.isValidActiveChat()) { HE.showToast('请先进入角色聊天窗口后再保存', 'err'); return false; }
  HE.syncToCharacterShelf(d);
  if (!HE.isTavernGeneratingMainChat()) { try { window.insertOrAssignVariables?.({ [HE.PLUGIN_ID]: d }, { type: 'chat' }); } catch (_) {} }
  await HE.safeSaveChatAsync(forceImmediate);
  return true;
};

HE.syncToCharacterShelf = function (chatData) {
  if (!HE.isValidActiveChat()) return;
  try {
    const ctx = HE.getCtx(), charName = ctx.name2 || (chatData.profiles?.[0]?.name) || '未知角色', chatId = ctx.chatId;
    if (!chatId) return;
    const oldShelf = HE.loadShelf(), oldCount = Object.keys(oldShelf).length, firstProf = chatData.profiles?.[0] || {}, nowTs = Date.now();
    oldShelf[charName] = oldShelf[charName] || {};
    const liteClone = JSON.parse(JSON.stringify(chatData)); delete liteClone.sideStories;
    oldShelf[charName][chatId] = {
      chatId, charName, pendingSync: false, updatedAt: new Date(nowTs).toLocaleString(), updatedTs: nowTs,
      lastFloor: chatData.lastSummarizedFloor, innerVoice: firstProf.innerVoice || '', sceneBridge: chatData.snapshot?.sceneBridge || '',
      actsCount: (chatData.acts || []).length, fullText: HE.buildFormattedPromptBlock(chatData, false, false), structured: liteClone
    };
    if (oldCount > 2 && Object.keys(oldShelf).length < oldCount * 0.5) localStorage.setItem(HE.STORAGE_SHELF_KEY + '_backup', localStorage.getItem(HE.STORAGE_SHELF_KEY));
    HE.saveShelfToStorage(oldShelf);
  } catch (_) {}
};

HE.checkAndApplyPendingShelfSync = async function () {
  if (!HE.isValidActiveChat()) return;
  try {
    const ctx = HE.getCtx(), shelf = HE.loadShelf(), item = shelf?.[ctx.name2]?.[ctx.chatId];
    if (item && item.pendingSync && item.structured) {
      ctx.chatMetadata = ctx.chatMetadata || {}; ctx.chatMetadata.extensions = ctx.chatMetadata.extensions || {};
      ctx.chatMetadata.extensions[HE.PLUGIN_ID] = HE.normalizeDataShape(JSON.parse(JSON.stringify(item.structured)), ctx.name2, ctx.chatId);
      item.pendingSync = false; HE.saveShelfToStorage(shelf); await HE.safeSaveChatAsync();
      HE.showToast('已同步书架跨窗编辑存档', 'ok');
    }
  } catch (_) {}
};

HE.saveEmergencyFloorBackup = function (actionLabel) {
  try {
    const ctx = HE.getCtx(); if (!HE.isValidActiveChat()) return;
    localStorage.setItem(HE.STORAGE_EMERGENCY_KEY, JSON.stringify({ time: new Date().toLocaleString(), chatId: ctx.chatId, action: actionLabel, totalFloors: ctx.chat.length, tailSample: ctx.chat.slice(-10) }));
  } catch (_) {}
};

// =========================================================================
// ★ 一、真·实体纸浆肌理（纸浆云团+浮雕受光+自然草木丝） & 具象窗影剪影（百叶斜阳/疏影修竹）
// =========================================================================

const paperTexDataCache = {};
const goboLightDataCache = {};

HE.getProceduralPaperDataUrl = function (texId, isDark) {
  if (!texId || texId === 'flat') return '';
  const key = `v190_${texId}_${isDark ? 'd' : 'l'}`;
  if (paperTexDataCache[key]) return paperTexDataCache[key];
  try {
    const sz = 240;
    const cv = document.createElement('canvas'); cv.width = sz; cv.height = sz;
    const c = cv.getContext('2d');
    let seed = texId === 'xuan' ? 2027 : (texId === 'cotton' ? 5183 : 8641);
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    // 第 1 层：手工抄纸的「纸浆厚薄云团」（告别塑料纯色块！）
    for (let i = 0; i < 28; i++) {
      const cx = rnd() * sz, cy = rnd() * sz, rad = 28 + rnd() * 58;
      const isLightPatch = i % 2 === 0;
      // 跨边界无缝平铺绘制
      for (const ox of [-sz, 0, sz]) {
        for (const oy of [-sz, 0, sz]) {
          if (cx + ox + rad < 0 || cx + ox - rad > sz || cy + oy + rad < 0 || cy + oy - rad > sz) continue;
          const g = c.createRadialGradient(cx + ox, cy + oy, 1, cx + ox, cy + oy, rad);
          if (isLightPatch) {
            g.addColorStop(0, isDark ? 'rgba(255,250,242,0.032)' : 'rgba(255,255,255,0.28)');
          } else {
            g.addColorStop(0, isDark ? 'rgba(0,0,0,0.14)' : 'rgba(96,72,48,0.036)');
          }
          g.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = g;
          c.beginPath(); c.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2); c.fill();
        }
      }
    }

    if (texId === 'xuan') {
      // 云龙宣纸：两头尖中间柔的真草木长短纤维丝 + 微细檀皮斑
      for (let i = 0; i < 58; i++) {
        const sx = rnd() * sz, sy = rnd() * sz, ang = rnd() * Math.PI * 2, len = 14 + rnd() * 34;
        const bend = (rnd() - 0.5) * 14;
        const mx = sx + Math.cos(ang) * (len * 0.5) - Math.sin(ang) * bend;
        const my = sy + Math.sin(ang) * (len * 0.5) + Math.cos(ang) * bend;
        const ex = sx + Math.cos(ang) * len, ey = sy + Math.sin(ang) * len;
        const isWhiteSilk = rnd() > 0.42;
        c.strokeStyle = isWhiteSilk
          ? (isDark ? 'rgba(255,252,245,0.075)' : 'rgba(255,255,255,0.52)')
          : (isDark ? 'rgba(0,0,0,0.24)' : 'rgba(112,84,56,0.088)');
        c.lineWidth = isWhiteSilk ? (0.6 + rnd() * 0.7) : (0.45 + rnd() * 0.5);
        c.lineCap = 'round';
        for (const ox of [-sz, 0, sz]) {
          for (const oy of [-sz, 0, sz]) {
            c.beginPath(); c.moveTo(sx + ox, sy + oy); c.quadraticCurveTo(mx + ox, my + oy, ex + ox, ey + oy); c.stroke();
          }
        }
      }
    } else if (texId === 'cotton') {
      // 冷压水彩棉纸：一亮一暗成对的微浮雕凹凸孔隙（产生真实侧受光立体感，而非脏麻点！）
      for (let i = 0; i < 620; i++) {
        const x = rnd() * sz, y = rnd() * sz, r = 0.8 + rnd() * 1.3;
        c.fillStyle = isDark ? 'rgba(255,255,255,0.032)' : 'rgba(255,255,255,0.34)';
        c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
        c.fillStyle = isDark ? 'rgba(0,0,0,0.18)' : 'rgba(82,64,46,0.048)';
        c.beginPath(); c.arc(x + 0.85, y + 0.85, r, 0, Math.PI * 2); c.fill();
      }
    } else if (texId === 'laid') {
      // 手抄古籍竹帘宣：带自然纤维粗细起伏的竹帘横印 + 纵向缚丝链纹
      for (let y = 2; y < sz; y += 5) {
        const alpha = isDark ? (0.022 + rnd() * 0.018) : (0.038 + rnd() * 0.025);
        c.strokeStyle = isDark ? `rgba(255,250,240,${alpha})` : `rgba(88,64,42,${alpha})`;
        c.lineWidth = 0.8 + rnd() * 0.4;
        c.beginPath(); c.moveTo(0, y); c.lineTo(sz, y); c.stroke();
        c.strokeStyle = isDark ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.24)';
        c.lineWidth = 0.6;
        c.beginPath(); c.moveTo(0, y + 1.2); c.lineTo(sz, y + 1.2); c.stroke();
      }
      for (let x = 30; x < sz; x += 60) {
        c.strokeStyle = isDark ? 'rgba(255,250,240,0.035)' : 'rgba(88,64,42,0.055)';
        c.lineWidth = 1.1;
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, sz); c.stroke();
      }
    }
    paperTexDataCache[key] = cv.toDataURL('image/png');
    return paperTexDataCache[key];
  } catch (_) { return ''; }
};

// ★ 具象窗影剪影生成器（百叶窗斜阳 / 右上角柔焦竹叶疏影 / 孤灯聚光）
HE.getProceduralGoboLightDataUrl = function (lightId, isDark) {
  if (!lightId || lightId === 'none' || lightId === 'candle') return '';
  const key = `gobo_${lightId}_${isDark ? 'd' : 'l'}`;
  if (goboLightDataCache[key]) return goboLightDataCache[key];
  try {
    const w = 520, h = 680;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d');

    if (lightId === 'blinds') {
      // 午后百叶窗斜阳：柔和虚化的温暖斜向百叶光栅与窗框十字影
      c.save();
      c.filter = 'blur(11px)';
      c.translate(w * 0.5, h * 0.35);
      c.rotate(-24 * Math.PI / 180);
      for (let y = -420; y < 460; y += 54) {
        c.fillStyle = isDark ? 'rgba(255,222,168,0.072)' : 'rgba(255,252,238,0.52)';
        c.fillRect(-450, y, 900, 24);
        c.fillStyle = isDark ? 'rgba(0,0,0,0.22)' : 'rgba(78,56,36,0.078)';
        c.fillRect(-450, y + 24, 900, 30);
      }
      // 竖向窗棂阴影
      c.fillStyle = isDark ? 'rgba(0,0,0,0.28)' : 'rgba(78,56,36,0.10)';
      c.fillRect(-35, -500, 24, 1000);
      c.restore();
    } else if (lightId === 'bamboo') {
      // 疏影横斜：右上角斜探入画的柔焦虚化修竹枝叶投影
      c.save();
      c.filter = 'blur(7.5px)';
      const shadowCol = isDark ? 'rgba(0,0,0,0.34)' : 'rgba(64,52,40,0.115)';
      c.strokeStyle = shadowCol;
      c.fillStyle = shadowCol;
      c.lineCap = 'round';
      // 两枝斜竹竿
      c.lineWidth = 5;
      c.beginPath(); c.moveTo(w + 20, -10); c.quadraticCurveTo(w * 0.72, h * 0.16, w * 0.42, h * 0.28); c.stroke();
      c.lineWidth = 3.2;
      c.beginPath(); c.moveTo(w + 10, h * 0.14); c.quadraticCurveTo(w * 0.80, h * 0.28, w * 0.58, h * 0.44); c.stroke();

      const drawLeaf = (lx, ly, ang, len, wid) => {
        c.save(); c.translate(lx, ly); c.rotate(ang);
        c.beginPath(); c.moveTo(0, 0);
        c.quadraticCurveTo(len * 0.45, -wid, len, 0);
        c.quadraticCurveTo(len * 0.45, wid, 0, 0);
        c.fill(); c.restore();
      };
      const clusters = [
        [w * 0.84, h * 0.08, 2.3], [w * 0.70, h * 0.17, 2.5], [w * 0.54, h * 0.24, 2.6],
        [w * 0.86, h * 0.24, 2.2], [w * 0.72, h * 0.34, 2.45], [w * 0.62, h * 0.41, 2.7]
      ];
      clusters.forEach(([cx, cy, baseA]) => {
        drawLeaf(cx, cy, baseA - 0.32, 68, 10);
        drawLeaf(cx, cy, baseA + 0.05, 82, 11.5);
        drawLeaf(cx, cy, baseA + 0.42, 60, 9);
      });
      c.restore();
    }
    goboLightDataCache[key] = cv.toDataURL('image/png');
    return goboLightDataCache[key];
  } catch (_) { return ''; }
};

// =========================================================================
// ★ 二、中轴天顶穹顶徽章（星盘/怀表不再尴尬悬空！）& 极简盘长红线结（告别毛毛虫！）
// =========================================================================

HE.buildAnimatedHeaderMotifHtml = function (motifId, pal) {
  if (!motifId || motifId === 'none') return '';
  const c = pal.accent, sub = pal.border;

  // 1. 中轴半圆天顶塔罗星盘（紧贴卡片正顶端中轴切出下半圆穹顶，与标题完美对称！）
  if (motifId === 'astrolabe') {
    return `<div style="width:184px; height:84px; margin:-30px auto 14px; overflow:hidden; display:flex; justify-content:center; align-items:flex-end; pointer-events:none; opacity:0.86;"><svg width="172" height="172" viewBox="0 0 160 160" fill="none" style="margin-bottom:2px;"><circle cx="80" cy="80" r="74" stroke="${sub}" stroke-width="1"/><circle cx="80" cy="80" r="68" stroke="${c}" stroke-width="0.9" opacity="0.55"/><g class="he-anim-cw"><circle cx="80" cy="80" r="58" stroke="${c}" stroke-width="1.1" stroke-dasharray="3 6"/><rect x="39" y="39" width="82" height="82" stroke="${c}" stroke-width="0.75" opacity="0.55"/><rect x="39" y="39" width="82" height="82" stroke="${c}" stroke-width="0.75" opacity="0.55" transform="rotate(45 80 80)"/><circle cx="80" cy="22" r="2.6" fill="${c}"/><circle cx="80" cy="138" r="2.6" fill="${c}"/><circle cx="22" cy="80" r="2.6" fill="${c}"/><circle cx="138" cy="80" r="2.6" fill="${c}"/></g><g class="he-anim-ccw"><circle cx="80" cy="80" r="38" stroke="${c}" stroke-width="0.9" stroke-dasharray="8 4" opacity="0.75"/><ellipse cx="80" cy="80" rx="52" ry="22" stroke="${c}" stroke-width="0.75" opacity="0.48" transform="rotate(28 80 80)"/><ellipse cx="80" cy="80" rx="52" ry="22" stroke="${c}" stroke-width="0.75" opacity="0.48" transform="rotate(-28 80 80)"/></g><path class="he-anim-pulse" d="M80 64L83.5 76.5L96 80L83.5 83.5L80 96L76.5 83.5L64 80L76.5 76.5Z" fill="${c}"/></svg></div>`;
  }

  // 2. 中轴半圆天顶走针怀表（紧贴卡片正顶端中轴露出罗马刻度表盘下半弧）
  if (motifId === 'clock') {
    return `<div style="width:184px; height:82px; margin:-30px auto 14px; overflow:hidden; display:flex; justify-content:center; align-items:flex-end; pointer-events:none; opacity:0.88;"><svg width="168" height="168" viewBox="0 0 160 160" fill="none" style="margin-bottom:2px;"><circle cx="80" cy="80" r="73" stroke="${c}" stroke-width="1.1" opacity="0.75"/><circle cx="80" cy="80" r="66" stroke="${c}" stroke-width="0.8" stroke-dasharray="2 4" opacity="0.6"/><circle cx="80" cy="80" r="50" stroke="${sub}" stroke-width="0.8"/><text x="137" y="83" text-anchor="middle" fill="${c}" font-size="10" font-family="Georgia,serif">III</text><text x="128" y="112" text-anchor="middle" fill="${c}" font-size="9" font-family="Georgia,serif" opacity="0.8">IV</text><text x="108" y="132" text-anchor="middle" fill="${c}" font-size="9" font-family="Georgia,serif" opacity="0.8">V</text><text x="80" y="140" text-anchor="middle" fill="${c}" font-size="10.5" font-family="Georgia,serif">VI</text><text x="52" y="132" text-anchor="middle" fill="${c}" font-size="9" font-family="Georgia,serif" opacity="0.8">VII</text><text x="32" y="112" text-anchor="middle" fill="${c}" font-size="9" font-family="Georgia,serif" opacity="0.8">VIII</text><text x="23" y="83" text-anchor="middle" fill="${c}" font-size="10" font-family="Georgia,serif">IX</text><g class="he-anim-cw"><line x1="80" y1="80" x2="80" y2="120" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/></g><g class="he-anim-fast-cw"><line x1="80" y1="80" x2="126" y2="96" stroke="${c}" stroke-width="1.15" stroke-linecap="round" opacity="0.85"/></g><circle cx="80" cy="80" r="3.5" fill="${c}"/></svg></div>`;
  }

  // 3. 阴晴月相（你夸好看的款，微调细节更显清透）
  if (motifId === 'lunar') {
    return `<div style="display:flex; justify-content:center; align-items:center; margin:0 auto 16px; opacity:0.84;"><svg width="164" height="26" viewBox="0 0 168 28" fill="none"><line x1="10" y1="14" x2="158" y2="14" stroke="${sub}" stroke-width="0.85"/><circle cx="32" cy="14" r="4.5" stroke="${c}" stroke-width="0.95" opacity="0.52"/><path d="M58 8.2A5.8 5.8 0 1 0 58 19.8A4.2 5.8 0 1 1 58 8.2Z" fill="${c}" opacity="0.72"/><circle class="he-anim-pulse" cx="84" cy="14" r="7" fill="${c}"/><path d="M110 8.2A5.8 5.8 0 1 1 110 19.8A4.2 5.8 0 1 0 110 8.2Z" fill="${c}" opacity="0.72"/><circle cx="136" cy="14" r="4.5" stroke="${c}" stroke-width="0.95" opacity="0.52"/></svg></div>`;
  }

  // 4. 极简丝线盘长同心结（彻底砍掉毛毛虫扭曲线！绷直极细丝线 + 中央镂空几何盘长菱花）
  if (motifId === 'redthread') {
    const redCol = '#b93a32';
    return `<div style="display:flex; justify-content:center; align-items:center; margin:0 auto 16px; opacity:0.88;"><svg width="196" height="26" viewBox="0 0 196 26" fill="none"><line x1="6" y1="13" x2="75" y2="13" stroke="${redCol}" stroke-width="0.95" opacity="0.72"/><line x1="121" y1="13" x2="190" y2="13" stroke="${redCol}" stroke-width="0.95" opacity="0.72"/><circle cx="75" cy="13" r="1.6" fill="${redCol}"/><circle cx="121" cy="13" r="1.6" fill="${redCol}"/><g class="he-anim-pulse"><path d="M98 3L108 13L98 23L88 13Z" stroke="${redCol}" stroke-width="1.15"/><path d="M93 8L103 8L103 18L93 18Z" stroke="${redCol}" stroke-width="0.9" opacity="0.8"/><circle cx="98" cy="13" r="2.1" fill="${redCol}"/></g></svg></div>`;
  }
  return '';
};

// =========================================================================
// 三、排版引擎（自动避让不撞车 + 压边实体纸厚 + 具象窗影叠印）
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
      if (segments[i] && segments[i].includes(targetTxt)) segments[i] = segments[i].split(targetTxt).join(`${openTag}${targetTxt}</span>`);
    }
    out = segments.join('');
  });
  return out;
};

HE.formatInlineLiteraryMarks = function (rawLine, pal, spanRules) {
  let s = HE.escapeHtml(rawLine);
  s = s.replace(/\[\[([^\[\]\n]+?)\]\]/g, `<span class="he-redact-bar" data-he-redact="1" title="点击刮开/还原">$1</span>`);
  s = s.replace(/~~([\s\S]+?)~~/g, `<span data-he-strike="${HE.escapeHtml(pal.accent)}" style="text-decoration:line-through !important; text-decoration-color:${pal.accent} !important; text-decoration-thickness:1.3px !important; color:${pal.sub} !important; -webkit-text-fill-color:${pal.sub} !important; opacity:0.88; padding:0 2px;">$1</span>`);
  s = s.replace(/==([\s\S]+?)==/g, `<span data-he-mark="${HE.escapeHtml(pal.mark)}" style="background:linear-gradient(180deg, transparent 56%, ${pal.mark} 56%) !important; color:${pal.text} !important; -webkit-text-fill-color:${pal.text} !important; padding:0 2px; border-radius:2px;">$1</span>`);
  s = s.replace(/\*\*([\s\S]+?)\*\*/g, `<strong style="color:${pal.accent} !important; -webkit-text-fill-color:${pal.accent} !important; font-weight:600;">$1</strong>`);
  const sideReg = new RegExp('\\[(?:侧批|批注|眉批|批)\\s*[:：]\\s*([\\s\\S]+?)\\]', 'g');
  s = s.replace(sideReg, `<span class="he-side-note" style="display:inline-block; color:${pal.accent} !important; -webkit-text-fill-color:${pal.accent} !important; border:1px solid ${pal.border} !important; background:${pal.mark} !important; font-size:0.84em; line-height:1.4; padding:1px 7px; margin:0 4px; border-radius:3px;">✦ $1</span>`);
  s = s.replace(/\*([^*\n]+)\*/g, `<em style="color:${pal.sub} !important; -webkit-text-fill-color:${pal.sub} !important; font-style:italic;">$1</em>`);
  return HE.applyCustomSpanRulesToHtml(s, spanRules, pal);
};

HE.parseStoryMetaAndBody = function (storyObj) {
  let raw = String(storyObj?.content || '').trim();
  const meta = { coords: String(storyObj?.meta?.coords || '').trim(), tags: String(storyObj?.meta?.tags || '').trim(), epigraph: String(storyObj?.meta?.epigraph || '').trim() };
  const pullComment = (key, targetField) => {
    const reg = new RegExp(`<!--\\s*${key}\\s*[:：]\\s*([\\s\\S]*?)-->`, 'gi');
    raw = raw.replace(reg, (_, val) => {
      const clean = String(val || '').replace(/[\r\n<>]/g, '').trim();
      if (clean && !meta[targetField]) meta[targetField] = clean;
      return '';
    });
  };
  raw = raw.replace(/<!--\s*(?:TITLE|AMBIENT)\s*[:：][\s\S]*?-->/gi, '');
  pullComment('COORDS', 'coords'); pullComment('TAGS', 'tags'); pullComment('EPIGRAPH', 'epigraph');
  raw = raw.replace(/^```(?:html|xml|markdown|md)?\s*/i, '').replace(/```\s*$/i, '').trim();
  if (/<(?:div|p|span|table|section|article|style)\b/i.test(raw)) {
    raw = raw.replace(/<(?:del|s|strike)\b[^>]*>([\s\S]*?)<\/(?:del|s|strike)>/gi, '~~$1~~');
    raw = raw.replace(/<mark\b[^>]*>([\s\S]*?)<\/mark>/gi, '==$1==');
    raw = raw.replace(/<br\s*\/?>/gi, '\n');
    raw = raw.replace(/<\/(?:p|div|li|tr|h[1-6]|blockquote)>/gi, '\n\n');
    const tmp = document.createElement('div'); tmp.innerHTML = raw;
    tmp.querySelectorAll('style, script').forEach(el => el.remove());
    raw = (tmp.innerText || tmp.textContent || '').trim();
  }
  const cleanText = raw.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const normalizedBlocks = cleanText
    .replace(/\n(?=#{2,3}\s+)/g, '\n\n')
    .replace(/\n(?=>\s+)/g, '\n\n')
    .replace(/\n(?=(?:Q\d{0,2}\s*[.、:：]|问\s*[0-9一二三四五六七八九十]*\s*[:：]))/gi, '\n\n')
    .replace(/\n(?=(?:A\d{0,2}\s*[.、:：]|答\s*[:：]))/gi, '\n\n');

  const blocks = normalizedBlocks.split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
  const bodyParas = [];
  blocks.forEach((blk, i) => {
    if (/^>\s*/.test(blk)) {
      const qTxt = blk.replace(/^>\s*/gm, '').trim();
      if (i === 0 && !meta.epigraph) meta.epigraph = qTxt;
      else if (qTxt) bodyParas.push('>>WAISTBAND<<' + qTxt);
    } else bodyParas.push(blk);
  });
  const tagList = meta.tags ? meta.tags.split(/[|｜/、，,]+/).map(t => t.trim()).filter(Boolean).slice(0, 4) : [];
  return { meta, tagList, bodyParas, plainText: cleanText };
};

HE.normalizeTextForSkinEngine = function (rawContent) {
  return HE.parseStoryMetaAndBody({ content: rawContent }).plainText.replace(/\[\[([^\[\]\n]+?)\]\]/g, '$1');
};

HE.getStoryEffectiveSkinCfg = function (storyObj, overrideCfg) {
  const gs = HE.state.globalSettings;
  const allFonts = HE.getAllAvailableSkinFonts(), allPals = HE.getAllAvailablePalettes();
  const defHeroMode = gs.ssHeroMode || (gs.ssShowHeroAvatar ? 'avatar' : 'off');
  const baseDefaults = {
    layout: gs.ssSkinLayout || 'guofeng_poster',
    palette: gs.ssSkinPalette || 'warm_book',
    customPalObj: gs.ssCustomPalObj ? JSON.parse(JSON.stringify(gs.ssCustomPalObj)) : null,
    font: gs.ssSkinFont || 'chuxia', titleFont: gs.ssTitleFont || 'same', size: gs.ssSkinSize || 'md',
    paperTex: gs.ssPaperTex || 'xuan', lightFx: gs.ssLightFx || 'none',
    motif: gs.ssHeaderMotif || 'none', animFx: gs.ssAnimFx || 'off',
    showCharAttr: !!gs.ssShowCharAttr, heroMode: defHeroMode,
    heroHeight: Number(gs.ssHeroHeight) || 260, heroScale: Number(gs.ssHeroScale) || 100,
    heroPosX: Number(gs.ssHeroPosX ?? 50), heroPos: Number(String(gs.ssHeroPos ?? 18).replace('%', '')) || 18,
    heroFeather: Number(gs.ssHeroFeather ?? 55), heroBlur: Number(gs.ssHeroBlur ?? 0), heroAssetId: gs.ssHeroAssetId || '',
    bgMode: gs.ssBgMode || 'off', bgOpacity: typeof gs.ssBgOpacity === 'number' ? gs.ssBgOpacity : 85,
    bgScale: Number(gs.ssBgScale) || 100, bgRepeat: gs.ssBgRepeat || 'repeat', bgAssetId: gs.ssBgAssetId || '',
    spanRules: []
  };
  const stClone = storyObj?.skinCfg ? JSON.parse(JSON.stringify(storyObj.skinCfg)) : {};
  if (stClone.motif === 'astrolabe' && !stClone._userPickedMotif) stClone.motif = 'none';
  if ((stClone.lightFx === 'sunbeam' || stClone.lightFx === 'blinds') && !stClone._userPickedLight) stClone.lightFx = 'none';

  const ovClone = overrideCfg ? JSON.parse(JSON.stringify(overrideCfg)) : {};
  const merged = Object.assign(baseDefaults, stClone, ovClone);

  merged.layout = HE.normalizeSkinOptionId(merged.layout, HE.LEGACY_LAYOUT_MAP, HE.SS_LAYOUTS, 'guofeng_poster');
  if (merged.palette !== 'custom_live') merged.palette = HE.normalizeSkinOptionId(merged.palette, HE.LEGACY_PALETTE_MAP, allPals, 'warm_book');
  merged.font = HE.normalizeSkinOptionId(merged.font, HE.LEGACY_FONT_MAP, allFonts, 'chuxia');
  if (merged.titleFont !== 'same' && !allFonts.some(x => x.id === merged.titleFont)) merged.titleFont = 'same';
  if (!HE.SS_SIZES.some(x => x.id === merged.size)) merged.size = 'md';
  if (!HE.SS_PAPER_TEXTURES.some(x => x.id === merged.paperTex)) merged.paperTex = 'xuan';
  merged.lightFx = HE.normalizeSkinOptionId(merged.lightFx, LEGACY_LIGHT_MAP, HE.SS_LIGHT_FX, 'none');
  if (!HE.SS_HEADER_MOTIFS.some(x => x.id === merged.motif)) merged.motif = 'none';
  if (!HE.SS_ANIM_FX.some(x => x.id === merged.animFx)) merged.animFx = 'off';
  if (!['off', 'avatar', 'custom'].includes(merged.heroMode)) merged.heroMode = 'off';

  const clampInt = (v, minV, maxV, defV) => { const n = parseInt(String(v ?? '').replace('%', ''), 10); return isNaN(n) ? defV : Math.max(minV, Math.min(maxV, n)); };
  merged.heroHeight = clampInt(merged.heroHeight, 60, 600, 260);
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
  const palObj = (merged.palette === 'custom_live' && merged.customPalObj?.paper) ? merged.customPalObj : (allPals.find(x => x.id === merged.palette) || defaultWarmPal);
  const layoutObj = HE.SS_LAYOUTS.find(x => x.id === merged.layout) || HE.SS_LAYOUTS[0];
  const fontObj = allFonts.find(x => x.id === merged.font) || HE.BUILTIN_SS_FONTS[0];
  const titleFontObj = (merged.titleFont && merged.titleFont !== 'same') ? (allFonts.find(x => x.id === merged.titleFont) || fontObj) : fontObj;
  const sizeObj = HE.SS_SIZES.find(x => x.id === merged.size) || HE.SS_SIZES[2];
  return { cfg: merged, layoutObj, palObj, fontObj, titleFontObj, sizeObj };
};

HE.renderSmartBodyParagraphs = function (bodyParas, pal, safeFontStack, safeTitleStack, sizeObj, useIndent, useDropCap, spanRules, layoutId, sidePadPx) {
  const total = bodyParas.length;
  const basePx = sizeObj?.px || 15.5;
  const baseLh = Math.max(2.0, (sizeObj?.lh || 1.96) + 0.06);
  const negMargin = -(sidePadPx || 26);
  const basePStyle = `font-family:${safeFontStack}; font-size:${basePx}px; line-height:${baseLh}; color:${pal.text}; margin:0 0 1.22em 0; text-align:justify; letter-spacing:0.032em;`;
  let qAutoIdx = 0, secIdx = 0, firstProseSeen = false;
  const cnNums = ['壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];

  return bodyParas.map((p, idx) => {
    const trimmed = p.trim();
    if (trimmed.startsWith('>>WAISTBAND<<')) {
      const qRaw = trimmed.slice(13).trim();
      const qHtml = HE.formatInlineLiteraryMarks(qRaw, { text: pal.paper, sub: pal.paper, accent: pal.paper, border: pal.paper, mark: 'rgba(255,255,255,0.22)' }, spanRules).replace(/\n/g, '<br/>');
      if (layoutId === 'guofeng_poster' || layoutId === 'editorial_poster' || layoutId === 'cyber_editorial') {
        const bgGhost = HE.escapeHtml(qRaw.replace(/[~=*_\[\]]/g, '').slice(0, 20));
        return `<div class="he-page-unit he-waistband" style="position:relative; margin:1.8em ${negMargin}px; padding:20px ${Math.abs(negMargin) + 6}px; background-color:${pal.accent}; color:${pal.paper}; overflow:hidden;"><div style="font-size:10.5px; opacity:0.16; letter-spacing:0.4em; white-space:nowrap; overflow:hidden; margin-bottom:5px; color:${pal.paper};">${bgGhost} · ${bgGhost}</div><div style="font-family:${safeTitleStack}; font-size:${(basePx * 1.08).toFixed(1)}px; line-height:1.8; text-align:center; font-weight:500; letter-spacing:0.09em; color:${pal.paper};">“ ${qHtml} ”</div><div style="font-size:10.5px; opacity:0.16; letter-spacing:0.4em; white-space:nowrap; overflow:hidden; margin-top:5px; text-align:right; color:${pal.paper};">${bgGhost} · ${bgGhost}</div></div>`;
      }
      return `<blockquote class="he-page-unit he-prose-epigraph" style="font-family:${safeFontStack}; font-size:${(basePx * 0.93).toFixed(1)}px; line-height:1.82; color:${pal.sub}; border-left:2.5px solid ${pal.accent}; background:${pal.mark}; padding:9px 15px; margin:1.4em 0; border-radius:0 4px 4px 0;">${HE.formatInlineLiteraryMarks(qRaw, pal, spanRules).replace(/\n/g, '<br/>')}</blockquote>`;
    }

    const singleLine = !trimmed.includes('\n'), plainLen = trimmed.replace(/[~=*_\[\]#]/g, '').length;
    const secMatch = trimmed.match(/^#{2,3}\s+([\s\S]+)$/);
    if (secMatch) {
      secIdx++;
      const rawSec = secMatch[1].trim(), secTitle = HE.formatInlineLiteraryMarks(rawSec, pal, spanRules);
      if (layoutId === 'guofeng_poster') {
        const hanzi = rawSec.replace(/[^\u4e00-\u9fa5]/g, '').replace(/^[壹贰叁肆伍陆柒捌玖一二三四五六七八九十]+/, '');
        const wmChar = HE.escapeHtml(hanzi ? hanzi.charAt(0) : cnNums[(secIdx - 1) % 9]), stampNum = cnNums[(secIdx - 1) % 9];
        return `<div class="he-page-unit" style="position:relative; margin:2.1em 0 1.15em 0; padding:12px 0 9px 0; border-bottom:1px solid ${pal.border};"><span class="he-wm-char" style="position:absolute; right:4px; top:-18px; font-size:78px; line-height:1; color:${pal.accent}; opacity:0.11;">${wmChar}</span><div style="display:flex; align-items:center; gap:10px; position:relative; z-index:2;"><span style="background-color:${pal.accent}; color:${pal.paper}; padding:2px 7px; border-radius:2px; font-size:11.5px; font-weight:600; letter-spacing:1px;">${stampNum}</span><div style="font-family:${safeTitleStack}; font-size:${(basePx * 1.18).toFixed(1)}px; font-weight:600; color:${pal.text}; letter-spacing:0.08em;">${secTitle}</div></div></div>`;
      }
      if (layoutId === 'ancient_almanac') return `<div class="he-page-unit" style="margin:1.7em 0 1.05em 0; padding:7px 12px; border-top:1px solid ${pal.border}; border-bottom:1px solid ${pal.border}; text-align:center; font-family:${safeTitleStack}; font-size:${(basePx * 1.08).toFixed(1)}px; color:${pal.accent}; letter-spacing:0.16em;">◇ ${secTitle} ◇</div>`;
      if (layoutId === 'editorial_poster' || layoutId === 'midnight_qa') return `<div class="he-page-unit" style="margin:1.75em 0 1.05em 0; display:flex; align-items:center; gap:10px;"><span class="he-chrome-lock" style="background:${pal.text}; color:${pal.paper}; padding:2px 7px; border-radius:2px; font-size:10px; letter-spacing:1.2px; flex-shrink:0;">0${secIdx}</span><div style="flex:1; min-width:0; border-bottom:1px solid ${pal.border}; padding-bottom:4px; font-family:${safeTitleStack}; font-size:${(basePx * 1.10).toFixed(1)}px; font-weight:600; color:${pal.accent}; letter-spacing:0.05em;">${secTitle}</div></div>`;
      return `<div class="he-page-unit" style="margin:1.5em 0 0.95em 0; border-left:3px solid ${pal.accent}; padding-left:11px; font-family:${safeTitleStack}; font-size:${(basePx * 1.08).toFixed(1)}px; font-weight:600; color:${pal.accent};">${secTitle}</div>`;
    }

    const qMatch = trimmed.match(/^(?:Q\s*(\d{0,2})\s*[.、:：]|问\s*([0-9一二三四五六七八九十]*)\s*[:：])\s*([\s\S]+)$/i);
    if (qMatch) {
      qAutoIdx++;
      const numStr = qMatch[1] ? String(qMatch[1]).padStart(2, '0') : (qMatch[2] || String(qAutoIdx).padStart(2, '0'));
      const qBody = HE.formatInlineLiteraryMarks(qMatch[3].trim(), pal, spanRules).replace(/\n/g, '<br/>');
      return `<div class="he-page-unit he-qa-block" style="margin:1.35em 0 0.65em 0; padding:10px 13px; background:${pal.mark}; border:1px solid ${pal.border}; border-left:3px solid ${pal.accent}; border-radius:3px;"><div style="display:flex; align-items:baseline; gap:9px;"><span class="he-chrome-lock" style="background:${pal.accent}; color:${pal.paper}; padding:1.5px 6px; border-radius:2px; font-weight:700; letter-spacing:0.8px; flex-shrink:0;">Q.${HE.escapeHtml(numStr)}</span><div style="flex:1; min-width:0; font-family:${safeTitleStack}; font-size:${(basePx * 1.0).toFixed(1)}px; line-height:1.68; font-weight:600; color:${pal.text};">${qBody}</div></div></div>`;
    }

    const aMatch = trimmed.match(/^(?:A\s*\d{0,2}\s*[.、:：]|答\s*[:：])\s*([\s\S]+)$/i);
    if (aMatch) {
      const aBody = HE.formatInlineLiteraryMarks(aMatch[1].trim(), pal, spanRules).replace(/\n/g, '<br/>');
      return `<div class="he-page-unit he-qa-block" style="margin:0 0 1.4em 4px; padding:2px 0 4px 13px; border-left:1px solid ${pal.border}; display:flex; align-items:baseline; gap:9px;"><span class="he-chrome-lock" style="color:${pal.accent}; font-weight:700; flex-shrink:0;">A //</span><div style="flex:1; min-width:0; font-family:${safeFontStack}; font-size:${basePx}px; line-height:${baseLh}; color:${pal.text}; text-align:justify;">${aBody}</div></div>`;
    }

    const isSignOff = singleLine && idx >= Math.max(1, total - 2) && plainLen <= 32 && (
      /^(?:——|--|—|\s)*(?:.*(?:亲笔|手书|谨书|留字|敬上|顿首|立据|立状|封存|守岁书)|.*(?:立约人|立书人|检讨人|署名|落款)[:：].*)$/.test(trimmed) ||
      /^(?:[零一二三四五六七八九十百千万0-9]{2,4}年|\d{4}[./-]\d{1,2}|(?:甲|乙|丙|丁|戊|己|庚|辛|壬|癸)(?:子|丑|寅|卯|辰|巳|午|未|申|酉|戌|亥)年|岁除|新元)/.test(trimmed)
    );
    if (isSignOff) return `<p class="he-page-unit he-prose-sign-p" style="font-family:${safeFontStack}; font-size:${(basePx * 0.94).toFixed(1)}px; line-height:1.75; color:${pal.text}; margin:1em 0 0.3em 0; text-align:right; letter-spacing:0.06em;">${HE.formatInlineLiteraryMarks(trimmed, pal, spanRules)}</p>`;

    const isMetaHeader = singleLine && idx <= 3 && plainLen <= 34 && /^(?:立书人|立约人|检讨人|呈报|事由|时辰|地点|天气|时间|归档|抵押信物|附注)[:：]/.test(trimmed);
    if (isMetaHeader) return `<p class="he-page-unit he-prose-meta-p" style="font-family:${safeFontStack}; font-size:${(basePx * 0.92).toFixed(1)}px; line-height:1.68; color:${pal.sub}; margin:0 0 0.5em 0;">${HE.formatInlineLiteraryMarks(trimmed, pal, spanRules)}</p>`;

    const isFirstProse = !firstProseSeen; firstProseSeen = true;
    if (useDropCap && isFirstProse && plainLen > 8 && !/^[~=*\[「『“"（(]/.test(trimmed)) {
      const fc = HE.escapeHtml(trimmed.charAt(0)), rest = HE.formatInlineLiteraryMarks(trimmed.slice(1), pal, spanRules).replace(/\n/g, '<br/>');
      return `<p class="he-page-unit he-prose-p" style="${basePStyle}"><span class="he-drop-cap" style="float:left; font-family:${safeTitleStack}; font-size:${(basePx * 2.35).toFixed(1)}px; line-height:0.92; padding:3px 10px 2px 0; color:${pal.accent};">${fc}</span>${rest}</p>`;
    }
    return `<p class="he-page-unit he-prose-p" style="${basePStyle} ${useIndent ? 'text-indent:2em;' : ''}">${HE.formatInlineLiteraryMarks(trimmed, pal, spanRules).replace(/\n/g, '<br/>')}</p>`;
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
  const s = Math.max(0, 100 - f), span = 100 - s;
  const g = `linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) ${s.toFixed(1)}%, rgba(0,0,0,0.88) ${(s + span * 0.24).toFixed(1)}%, rgba(0,0,0,0.54) ${(s + span * 0.50).toFixed(1)}%, rgba(0,0,0,0.18) ${(s + span * 0.76).toFixed(1)}%, rgba(0,0,0,0.03) ${(s + span * 0.92).toFixed(1)}%, rgba(0,0,0,0) 100%)`;
  return `-webkit-mask-image:${g} !important; mask-image:${g} !important;`;
};

HE.renderLiterarySkinHtml = function (storyObj, overrideCfg, pagedSliceInfo) {
  const { cfg, palObj: pal, fontObj, titleFontObj, sizeObj } = HE.getStoryEffectiveSkinCfg(storyObj, overrideCfg);
  const parsed = HE.parseStoryMetaAndBody(storyObj);
  const { meta, tagList, plainText } = parsed;
  const bodyParas = pagedSliceInfo ? pagedSliceInfo.paras : parsed.bodyParas;
  const isSubPage = !!(pagedSliceInfo && pagedSliceInfo.pageIdx > 0);

  const rawTitle = String(storyObj?.title || '私密特刊').trim();
  const titleStyled = HE.applyCustomSpanRulesToHtml(HE.escapeHtml(rawTitle), cfg.spanRules, pal);
  const rawChar = String(storyObj?.charName || HE.getCtx().name2 || '').trim();
  const charName = HE.escapeHtml(rawChar);
  const showAttr = !!cfg.showCharAttr && !!rawChar;
  const timeStr = HE.escapeHtml((storyObj?.time || new Date().toLocaleDateString()).split(' ')[0]);
  const recNo = String(storyObj?.ts || 108).slice(-3);
  const curYear = new Date().getFullYear(), nextYearShort = String(curYear + 1).slice(-2);

  const safeStack = String(fontObj.stack || 'serif').replace(/"/g, "'");
  const safeTitleStack = String(titleFontObj.stack || safeStack).replace(/"/g, "'");
  const titleFw = titleFontObj.titleWeight || 500;
  const titleInlineBase = `font-family:${safeTitleStack}; font-size:${(sizeObj.px * 1.48).toFixed(1)}px; line-height:1.4; font-weight:${titleFw}; letter-spacing:0.06em; color:${pal.text}; margin:0 0 12px 0;`;

  let heroUrl = '';
  if (!isSubPage) {
    if (cfg.heroMode === 'avatar') heroUrl = HE.getActiveCharacterAvatarUrl(rawChar);
    else if (cfg.heroMode === 'custom') {
      const hList = HE.loadHeroAssets(), foundHero = hList.find(b => b.id === cfg.heroAssetId) || hList[0];
      if (foundHero?.dataUrl) heroUrl = foundHero.dataUrl;
    }
  }

  let bgUrl = '';
  if (cfg.bgMode === 'tavern') bgUrl = HE.getActiveTavernBgUrl();
  else if (cfg.bgMode === 'custom') {
    const bList = HE.loadBgAssets(), foundBg = bList.find(b => b.id === cfg.bgAssetId) || bList[0];
    if (foundBg?.dataUrl) bgUrl = foundBg.dataUrl;
  }
  const hasBgImg = !!bgUrl;
  const alphaRatio = Math.max(0, Math.min(1, (cfg.bgOpacity ?? 85) / 100));
  const paperFill = hasBgImg ? HE.hexToRgbaStr(pal.paper, alphaRatio) : pal.paper;

  const texDataUrl = HE.getProceduralPaperDataUrl(cfg.paperTex, pal.dark);
  const goboDataUrl = HE.getProceduralGoboLightDataUrl(cfg.lightFx, pal.dark);
  const candleCss = cfg.lightFx === 'candle'
    ? (pal.dark ? 'radial-gradient(circle at 50% 42%, rgba(255,195,120,0.08) 0%, rgba(0,0,0,0.08) 56%, rgba(0,0,0,0.46) 100%)' : 'radial-gradient(circle at 50% 42%, rgba(255,248,228,0.32) 0%, rgba(110,78,48,0.03) 58%, rgba(58,38,20,0.18) 100%)')
    : '';
  const hasActiveMotif = !isSubPage && cfg.motif && cfg.motif !== 'none';
  const motifHtml = hasActiveMotif ? HE.buildAnimatedHeaderMotifHtml(cfg.motif, pal) : '';

  const safeHeroCssUrl = heroUrl ? heroUrl.replace(/'/g, '%27').replace(/\)/g, '%29') : '';
  const vMaskCss = HE.buildSmoothFeatherMaskCss(cfg.heroFeather);
  const hScale = Number(cfg.heroScale || 100), posX = Number(cfg.heroPosX ?? 50), posY = Number(cfg.heroPos ?? 18), blurVal = Number(cfg.heroBlur || 0);
  const overlapBottom = cfg.heroFeather > 15 ? -Math.round(Math.min(34, cfg.heroHeight * (cfg.heroFeather / 100) * 0.25)) : 0;

  let innerBoxStyle = '';
  if (hScale < 100) {
    const leftPct = ((100 - hScale) * (posX / 100)).toFixed(2);
    const sideMask = `linear-gradient(to right, rgba(0,0,0,0) 0%, rgba(0,0,0,0.92) 13%, rgba(0,0,0,1) 22%, rgba(0,0,0,1) 78%, rgba(0,0,0,0.92) 87%, rgba(0,0,0,0) 100%)`;
    innerBoxStyle = `width:${hScale}%; height:${cfg.heroHeight}px; margin-left:${leftPct}%; background-image:url('${safeHeroCssUrl}'); background-size:cover; background-position:50% ${posY}%; background-repeat:no-repeat; -webkit-mask-image:${sideMask} !important; mask-image:${sideMask} !important; ${blurVal > 0 ? `filter:blur(${blurVal}px);` : ''}`;
  } else {
    const zoomFactor = (hScale / 100) + (blurVal > 0 ? blurVal * 0.008 : 0);
    const scaleCss = zoomFactor !== 1 ? `transform-origin:${posX}% ${posY}%; transform:scale(${zoomFactor.toFixed(3)});` : '';
    innerBoxStyle = `width:100%; height:${cfg.heroHeight}px; background-image:url('${safeHeroCssUrl}'); background-size:cover; background-position:${posX}% ${posY}%; background-repeat:no-repeat; ${scaleCss} ${blurVal > 0 ? `filter:blur(${blurVal}px);` : ''}`;
  }

  const heroHtml = safeHeroCssUrl
    ? `<div class="he-hero-clip" data-hero-url="${HE.escapeHtml(heroUrl)}" data-hero-scale="${hScale}" data-hero-posx="${posX}" data-hero-pos="${posY}" data-hero-feather="${cfg.heroFeather}" data-hero-blur="${blurVal}" style="width:100%; height:${cfg.heroHeight}px; overflow:hidden; position:relative; z-index:4; margin-bottom:${overlapBottom}px; ${vMaskCss}"><div class="he-hero-box" style="${innerBoxStyle}"></div></div>`
    : '';

  const outerPadCss = safeHeroCssUrl ? 'padding:0; border-radius:8px;' : `background:${pal.bg}; padding:8px; border-radius:8px;`;
  const stageVars = `--he-fs:${sizeObj.px}px; --he-lh:${sizeObj.lh}; --he-ff:${safeStack}; --he-title-ff:${safeTitleStack}; --he-title-fw:${titleFw}; --he-paper:${paperFill}; --he-ink:${pal.text}; --he-sub:${pal.sub}; --he-accent:${pal.accent}; --he-mark:${pal.mark}; --he-line:${pal.border};`;

  const coordsHtml = (!isSubPage && meta.coords) ? `<div class="he-coords-line" style="font-size:${(sizeObj.px * 0.8).toFixed(1)}px; color:${pal.accent}; margin:0 0 12px 0;">『 ${HE.escapeHtml(meta.coords)} 』</div>` : '';
  const tagsRowHtml = (!isSubPage && tagList.length)
    ? `<div style="display:flex; flex-wrap:wrap; gap:6px; margin:0 0 18px 0;">` + tagList.map(t => `<span style="font-size:${(sizeObj.px * 0.76).toFixed(1)}px; color:${pal.accent}; background:${pal.mark}; border:1px solid ${pal.border}; padding:2px 9px; border-radius:2px; letter-spacing:0.06em;">#${HE.escapeHtml(t)}</span>`).join('') + `</div>`
    : '';
  const epigraphHtml = (!isSubPage && meta.epigraph)
    ? `<blockquote class="he-page-unit he-prose-epigraph" style="font-family:${safeStack}; font-size:${(sizeObj.px * 0.90).toFixed(1)}px; line-height:1.8; color:${pal.sub}; border-left:2.5px solid ${pal.accent}; padding:4px 0 4px 14px; margin:0 0 22px 0;">${HE.formatInlineLiteraryMarks(meta.epigraph, pal, cfg.spanRules).replace(/\n/g, '<br/>')}</blockquote>`
    : '';

  // 实体纸张四周边框微米级压边厚度内阴影（让纸张立刻告别扁平塑料感）
  const paperEdgeInset = cfg.paperTex !== 'flat'
    ? (pal.dark ? 'inset 0 0 28px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,255,255,0.06), ' : 'inset 0 0 26px rgba(92,68,44,0.11), inset 0 1px 0 rgba(255,255,255,0.65), ')
    : '';

  const wrapCardShell = (radiusPx, shadowStr, innerHtml) => {
    const texOverlayHtml = texDataUrl ? `<div class="he-tex-overlay" data-tex-id="${cfg.paperTex}" data-tex-dark="${pal.dark ? '1' : '0'}" style="position:absolute; inset:0; background-image:url('${texDataUrl}'); background-repeat:repeat; background-size:240px 240px; pointer-events:none; z-index:1;"></div>` : '';
    let lightOverlayHtml = '';
    if (goboDataUrl) {
      const bgSizeCss = cfg.lightFx === 'bamboo' ? '480px auto' : '100% 680px';
      const bgRepCss = cfg.lightFx === 'bamboo' ? 'no-repeat' : 'repeat-y';
      const bgPosCss = cfg.lightFx === 'bamboo' ? 'right top' : 'center top';
      lightOverlayHtml = `<div class="he-light-overlay" data-light-id="${cfg.lightFx}" data-light-dark="${pal.dark ? '1' : '0'}" style="position:absolute; inset:0; background-image:url('${goboDataUrl}'); background-size:${bgSizeCss}; background-repeat:${bgRepCss}; background-position:${bgPosCss}; pointer-events:none; z-index:2;"></div>`;
    } else if (candleCss) {
      lightOverlayHtml = `<div class="he-light-overlay" data-light-id="candle" data-light-dark="${pal.dark ? '1' : '0'}" style="position:absolute; inset:0; background-image:${candleCss}; pointer-events:none; z-index:2;"></div>`;
    }
    const finalRad = safeHeroCssUrl ? 8 : radiusPx;
    const combinedShadow = paperEdgeInset + shadowStr;
    if (!hasBgImg) {
      return `<div class="he-card-shell" data-paper-hex="${pal.paper}" data-has-inset="${cfg.paperTex !== 'flat' ? '1' : '0'}" data-is-dark="${pal.dark ? '1' : '0'}" style="position:relative; background-color:${pal.paper}; color:${pal.text}; border:1px solid ${pal.border}; border-radius:${finalRad}px; overflow:hidden; box-shadow:${combinedShadow};">${texOverlayHtml}${lightOverlayHtml}${heroHtml}${innerHtml}</div>`;
    }
    const safeBgCssUrl = bgUrl.replace(/'/g, '%27').replace(/\)/g, '%29');
    let bgSizeVal = `${cfg.bgScale}% auto`, bgRepVal = 'repeat';
    if (cfg.bgRepeat === 'cover') { bgSizeVal = 'cover'; bgRepVal = 'no-repeat'; }
    else if (cfg.bgRepeat === 'top') { bgSizeVal = `${cfg.bgScale}% auto`; bgRepVal = 'no-repeat'; }
    return `<div class="he-card-shell" data-bg-url="${HE.escapeHtml(bgUrl)}" data-bg-op="${cfg.bgOpacity}" data-bg-scale="${cfg.bgScale}" data-bg-rep="${cfg.bgRepeat}" data-paper-hex="${pal.paper}" data-has-inset="${cfg.paperTex !== 'flat' ? '1' : '0'}" data-is-dark="${pal.dark ? '1' : '0'}" style="position:relative; background-color:${pal.paper}; background-image:linear-gradient(${paperFill}, ${paperFill}), url('${safeBgCssUrl}'); background-size:100% 100%, ${bgSizeVal}; background-repeat:no-repeat, ${bgRepVal}; background-position:center top, center top; color:${pal.text}; border:1px solid ${pal.border}; border-radius:${finalRad}px; overflow:hidden; box-shadow:${combinedShadow};">${texOverlayHtml}${lightOverlayHtml}${heroHtml}${innerHtml}</div>`;
  };

  if (cfg.layout === 'guofeng_poster') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, true, !isSubPage, cfg.spanRules, 'guofeng_poster', 26);
    const cleanKanji = rawTitle.replace(/[^\u4e00-\u9fa5]/g, '');
    const tiles = Array.from(cleanKanji.slice(0, 3) || '岁华录');
    const tileBadges = tiles.map((ch, i) => `<span style="display:inline-flex; align-items:center; justify-content:center; width:21px; height:21px; background:${i === 0 ? pal.accent : 'transparent'}; color:${i === 0 ? pal.paper : pal.accent}; border:1px solid ${pal.accent}; font-size:11.5px; font-weight:600;">${HE.escapeHtml(ch)}</span>`).join('');
    const bigGhostChar = HE.escapeHtml(cleanKanji ? cleanKanji.slice(-1) : '卷');
    // ★ 开启了任何顶饰时，自动隐藏小云纹，彻底避免图 3 双线打架！
    const cloudSvg = hasActiveMotif ? '' : `<svg width="88" height="20" viewBox="0 0 110 26" fill="none" stroke="${pal.accent}" stroke-width="1.05" opacity="0.52"><path d="M8 18c14-9 24 3 38-5s22-7 36 2 16 2 22-2"/></svg>`;
    const headerBlock = isSubPage
      ? `<div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid ${pal.border}; padding-bottom:8px; margin-bottom:20px; font-size:11.5px; color:${pal.sub};"><span>《${HE.escapeHtml(rawTitle)}》</span><span>第 ${pagedSliceInfo.pageIdx + 1} / ${pagedSliceInfo.totalPages} 页</span></div>`
      : `${motifHtml}<div style="position:relative; padding-bottom:18px; margin-bottom:22px; border-bottom:1.5px solid ${pal.border};"><span class="he-wm-char" style="position:absolute; right:0; top:-12px; font-size:104px; line-height:1; color:${pal.accent}; opacity:0.09;">${bigGhostChar}</span><div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:14px;"><div style="display:inline-flex; gap:4px;">${tileBadges}</div><span style="font-size:11.5px; color:${pal.sub}; letter-spacing:0.14em;">${showAttr ? `${charName} · 谨封` : timeStr}</span></div><div class="he-prose-zone" style="position:relative; z-index:2;"><h3 class="he-prose-title" style="${titleInlineBase} font-size:${(sizeObj.px * 1.66).toFixed(1)}px; letter-spacing:0.1em; margin-bottom:10px;">${titleStyled}</h3><div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">${meta.coords ? `<span style="font-size:${(sizeObj.px * 0.8).toFixed(1)}px; color:${pal.accent}; letter-spacing:0.06em;">✦ ${HE.escapeHtml(meta.coords)}</span>` : `<span></span>`}${cloudSvg}</div></div></div>${tagsRowHtml}${epigraphHtml}`;
    const inner = `<div style="position:relative; z-index:5; padding:30px 26px 28px;">${headerBlock}<div class="he-prose-zone"><div>${paras}</div></div><div style="clear:both; margin-top:26px; padding-top:11px; border-top:1px solid ${pal.border}; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:6px; font-size:11px; color:${pal.sub}; letter-spacing:0.14em;"><span>${showAttr ? `${charName} · 岁时卷` : '心语典藏 · 卷印'}</span><span style="display:inline-flex; gap:4px;"><i style="width:9px; height:9px; background:${pal.accent}; display:inline-block;"></i><i style="width:9px; height:9px; background:${pal.text}; opacity:0.65; display:inline-block;"></i></span></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} ${outerPadCss}">${wrapCardShell(4, '0 10px 30px rgba(0,0,0,0.22)', inner)}</div></div>`;
  }

  if (cfg.layout === 'editorial_poster') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, !isSubPage, cfg.spanRules, 'editorial_poster', 26);
    const gridCellRight = showAttr ? `ARCHIVE // ${charName}` : (meta.coords ? HE.escapeHtml(meta.coords) : `ISSUE // ${timeStr}`);
    const threeCellsHtml = (!isSubPage && tagList.length)
      ? `<div style="display:grid; grid-template-columns:repeat(${Math.min(3, tagList.length)}, minmax(0, 1fr)); border-top:1px solid ${pal.border}; border-bottom:1px solid ${pal.border}; margin-bottom:22px;">` +
        tagList.slice(0, 3).map((t, idx) => `<div style="padding:8px 9px; min-width:0; ${idx > 0 ? `border-left:1px solid ${pal.border};` : ''}"><div class="he-chrome-lock" style="color:${pal.sub}; font-size:9.5px; margin-bottom:2px;">KEY.0${idx + 1}</div><div style="font-size:${(sizeObj.px * 0.85).toFixed(1)}px; color:${pal.accent}; font-weight:600; word-break:break-word;">${HE.escapeHtml(t)}</div></div>`).join('') + `</div>`
      : '';
    const headerBlock = isSubPage
      ? `<div class="he-chrome-lock" style="border-bottom:1px solid ${pal.border}; padding-bottom:8px; margin-bottom:20px; display:flex; justify-content:space-between; color:${pal.sub};"><span>${HE.escapeHtml(rawTitle)}</span><span>PAGE ${pagedSliceInfo.pageIdx + 1}/${pagedSliceInfo.totalPages}</span></div>`
      : `${motifHtml}<div class="he-chrome-lock" style="background:${pal.text}; color:${pal.paper}; padding:5px 11px; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:4px 10px; letter-spacing:1.2px; margin-bottom:16px;"><span>SPECIAL EDITORIAL // NO.${recNo}</span><span>${curYear} → '${nextYearShort}</span></div><div style="display:flex; justify-content:space-between; align-items:flex-end; gap:12px; border-top:1.5px solid ${pal.text}; border-bottom:1px solid ${pal.border}; padding:16px 2px; margin-bottom:18px;"><div class="he-prose-zone" style="flex:1; min-width:0;">${meta.coords ? `<div style="font-size:${(sizeObj.px * 0.78).toFixed(1)}px; color:${pal.accent}; letter-spacing:0.08em; margin-bottom:7px;">✦ ${HE.escapeHtml(meta.coords)}</div>` : ''}<h3 class="he-prose-title" style="${titleInlineBase} font-size:${(sizeObj.px * 1.60).toFixed(1)}px; margin-bottom:0;">${titleStyled}</h3></div><div class="he-serif-num" style="font-size:38px; font-weight:600; color:${pal.accent}; opacity:0.28; flex-shrink:0;">${curYear.toString().slice(-2)}/${nextYearShort}</div></div>${threeCellsHtml}${epigraphHtml}`;
    const inner = `<div style="position:relative; z-index:5; padding:28px 26px 28px;">${headerBlock}<div class="he-prose-zone"><div>${paras}</div></div><div class="he-chrome-lock" style="clear:both; margin-top:26px; padding-top:10px; border-top:1.5px solid ${pal.text}; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:4px 12px; color:${pal.sub}; letter-spacing:1px;"><span style="flex:1; min-width:140px;">${gridCellRight}</span><span style="color:${pal.accent};">HEART·ECHO EDITION</span></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} ${outerPadCss}">${wrapCardShell(4, '0 10px 30px rgba(0,0,0,0.22)', inner)}</div></div>`;
  }

  if (cfg.layout === 'midnight_qa') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, false, cfg.spanRules, 'midnight_qa', 26);
    const interviewee = showAttr ? charName : 'CLASSIFIED';
    const headerBlock = isSubPage
      ? `<div class="he-chrome-lock" style="border-bottom:1px solid ${pal.border}; padding-bottom:8px; margin-bottom:20px; display:flex; justify-content:space-between; color:${pal.sub};"><span>Q&amp;A // ${HE.escapeHtml(rawTitle)}</span><span>P.${pagedSliceInfo.pageIdx + 1}/${pagedSliceInfo.totalPages}</span></div>`
      : `${motifHtml}<div style="display:flex; align-items:stretch; border:1px solid ${pal.text}; margin-bottom:20px; overflow:hidden;"><div class="he-serif-num" style="background:${pal.text}; color:${pal.paper}; padding:10px 13px; font-size:22px; font-weight:600; display:flex; align-items:center; justify-content:center; flex-shrink:0;">Q&amp;A</div><div style="flex:1; min-width:0; padding:7px 11px; display:flex; flex-direction:column; justify-content:center; gap:3px;"><div class="he-chrome-lock" style="color:${pal.accent}; letter-spacing:0.8px;">PRIVATE DIALOGUE // AFTER HOURS</div><div class="he-chrome-lock" style="color:${pal.sub}; display:flex; flex-wrap:wrap; justify-content:space-between; gap:2px 8px;"><span>SUBJECT: ${interviewee}</span><span>#${recNo} · ${timeStr}</span></div></div></div><h3 class="he-prose-title" style="${titleInlineBase} font-size:${(sizeObj.px * 1.52).toFixed(1)}px; margin-bottom:10px;">${titleStyled}</h3>${coordsHtml}${tagsRowHtml}${epigraphHtml}`;
    const inner = `<div style="position:relative; z-index:5; padding:28px 26px 28px;"><div class="he-prose-zone">${headerBlock}<div>${paras}</div></div><div class="he-chrome-lock" style="margin-top:24px; padding:6px 10px; background:${pal.mark}; border-top:1px solid ${pal.border}; display:flex; flex-wrap:wrap; justify-content:space-between; gap:4px 10px; color:${pal.sub}; letter-spacing:1px;"><span>[ UNEDITED TRANSCRIPT ]</span><span>END // ${recNo}</span></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} ${outerPadCss}">${wrapCardShell(4, '0 10px 28px rgba(0,0,0,0.22)', inner)}</div></div>`;
  }

  if (cfg.layout === 'ancient_almanac') {
    const cleanPool = (showAttr ? rawChar : rawTitle).replace(/[^\u4e00-\u9fa5]/g, '');
    const sealTxt = HE.escapeHtml(cleanPool.length >= 2 ? cleanPool.slice(-2) : (cleanPool || '新元'));
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, true, false, cfg.spanRules, 'ancient_almanac', 22);
    const topLeftNote = showAttr ? `${charName} · 手书` : '岁时私藏 · 谨封', topRightNote = meta.coords ? HE.escapeHtml(meta.coords) : '岁除守岁 · 新元吉日';
    const tagPillsAncient = (!isSubPage && tagList.length) ? `<div style="text-align:center; margin-bottom:18px; font-size:${(sizeObj.px * 0.8).toFixed(1)}px; color:${pal.sub}; letter-spacing:0.15em;">「 ${tagList.map(HE.escapeHtml).join(' · ')} 」</div>` : '';
    const inner = `<div style="position:relative; z-index:5; padding:10px;"><div style="border:2px solid ${pal.border}; padding:3px;"><div style="border:1px solid ${pal.border}; padding:28px 22px 26px;"><div class="he-prose-zone">${motifHtml}<div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:4px 8px; padding-bottom:8px; margin-bottom:20px; border-bottom:1px solid ${pal.border}; font-size:${(sizeObj.px * 0.78).toFixed(1)}px; color:${pal.sub}; letter-spacing:0.08em;"><span>${topLeftNote}</span><span style="color:${pal.accent};">❖</span><span>${isSubPage ? `卷页 ${pagedSliceInfo.pageIdx + 1}/${pagedSliceInfo.totalPages}` : topRightNote}</span></div>${!isSubPage ? `<div style="text-align:center; margin-bottom:18px;"><h3 class="he-prose-title" style="${titleInlineBase} text-align:center; font-size:${(sizeObj.px * 1.54).toFixed(1)}px; letter-spacing:0.12em; margin-bottom:9px;">${titleStyled}</h3><span style="display:inline-block; padding:2px 9px; border:1px solid ${pal.accent}; color:${pal.accent}; font-size:11px; letter-spacing:3px; border-radius:2px;">${sealTxt}印</span></div>` : ''}${tagPillsAncient}${epigraphHtml}<div>${paras}</div><div style="margin-top:26px; padding-top:10px; border-top:1px solid ${pal.border}; text-align:center; font-size:${(sizeObj.px * 0.76).toFixed(1)}px; color:${pal.sub}; letter-spacing:0.22em;">—— 岁华新元 · 谨藏 ——</div></div></div></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} ${outerPadCss}">${wrapCardShell(3, '0 8px 26px rgba(0,0,0,0.2)', inner)}</div></div>`;
  }

  if (cfg.layout === 'custom_tpl') {
    if (HE.state.globalSettings.ssUseTavernRegex) { const regOut = HE.tryRenderViaTavernRegex(storyObj, plainText); if (regOut) return regOut; }
    let tpl = String(HE.state.globalSettings.ssCustomHtmlTpl || HE.DEFAULT_CUSTOM_SKIN_TPL);
    const bodyBuilt = motifHtml + tagsRowHtml + epigraphHtml + HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, false, cfg.spanRules, 'custom_tpl', 26);
    tpl = tpl.replace(/\{\{title\}\}/gi, titleStyled).replace(/\{\{(?:char|charName|assistant)\}\}/gi, showAttr ? charName : '').replace(/\{\{avatar\}\}/gi, HE.escapeHtml(heroUrl || HE.getActiveCharacterAvatarUrl(rawChar) || '')).replace(/\{\{date\}\}/gi, timeStr).replace(/\{\{coords\}\}/gi, HE.escapeHtml(meta.coords || '')).replace(/\{\{epigraph\}\}/gi, meta.epigraph ? HE.formatInlineLiteraryMarks(meta.epigraph, pal, cfg.spanRules) : '').replace(/\{\{body\}\}/gi, bodyBuilt);
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars}">${HE.sanitizeTheaterHtml(tpl).replace(/^<div class="he-theater-sandbox">|<\/div>$/g, '')}</div></div>`;
  }

  if (cfg.layout === 'modern_note') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, false, cfg.spanRules, 'modern_note', 28);
    const topTag = showAttr ? `NOTE.${recNo} · ${charName}` : (meta.coords ? HE.escapeHtml(meta.coords) : `FRAGMENT · ${recNo}`);
    const subTag = (showAttr && meta.coords) ? `<div style="font-size:${(sizeObj.px * 0.78).toFixed(1)}px; color:${pal.accent}; margin-top:5px;">${HE.escapeHtml(meta.coords)}</div>` : '';
    const inner = `<div style="position:relative; z-index:5; padding:34px 28px 30px;">${motifHtml}${!isSubPage ? `<div style="border-left:2.5px solid ${pal.accent}; padding-left:15px; margin-bottom:24px;"><div class="he-chrome-lock" style="color:${pal.sub}; letter-spacing:1.2px; margin-bottom:7px;">${topTag}</div><div class="he-prose-zone"><h3 class="he-prose-title" style="${titleInlineBase} font-size:${(sizeObj.px * 1.54).toFixed(1)}px; margin-bottom:2px;">${titleStyled}</h3>${subTag}</div></div>` : ''}<div class="he-prose-zone">${tagsRowHtml}${epigraphHtml}<div>${paras}</div></div><div class="he-chrome-lock" style="margin-top:26px; padding-top:11px; border-top:1px solid ${pal.border}; display:flex; flex-wrap:wrap; justify-content:space-between; color:${pal.sub}; letter-spacing:1.2px;"><span>— ${isSubPage ? `${pagedSliceInfo.pageIdx + 1}/${pagedSliceInfo.totalPages}` : recNo} —</span><span>${timeStr}</span></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} ${outerPadCss}">${wrapCardShell(6, '0 8px 26px rgba(0,0,0,0.18)', inner)}</div></div>`;
  }

  if (cfg.layout === 'literary_page') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, true, false, cfg.spanRules, 'literary_page', 28);
    const displayTitle = /^[《「]/.test(rawTitle) ? titleStyled : `《${titleStyled}》`, leftMeta = showAttr ? `${charName} · 手札` : `卷 · ${recNo}`;
    const inner = `<div style="position:relative; z-index:5; padding:36px 28px 32px;"><div class="he-prose-zone">${motifHtml}${!isSubPage ? `<h3 class="he-prose-title" style="${titleInlineBase} text-align:center; margin-bottom:14px;">${displayTitle}</h3>` : ''}<div style="border-top:1px solid ${pal.border}; border-bottom:1px solid ${pal.border}; padding:6px 4px; margin-bottom:22px; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:4px 8px; font-size:${(sizeObj.px * 0.78).toFixed(1)}px; color:${pal.sub}; letter-spacing:0.08em;"><span>${leftMeta}</span><span>${HE.escapeHtml(meta.coords || timeStr)}</span></div>${tagsRowHtml}${epigraphHtml}<div>${paras}</div></div><div class="he-chrome-lock" style="margin-top:26px; text-align:center; color:${pal.sub}; letter-spacing:3px; opacity:0.8;">— ${isSubPage ? `${pagedSliceInfo.pageIdx + 1}/${pagedSliceInfo.totalPages}` : recNo} —</div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} ${outerPadCss}">${wrapCardShell(4, '0 8px 26px rgba(0,0,0,0.18)', inner)}</div></div>`;
  }

  if (cfg.layout === 'jiangnan') {
    const cleanPool = (showAttr ? rawChar : rawTitle).replace(/[^\u4e00-\u9fa5]/g, ''), sealChar = HE.escapeHtml(cleanPool ? cleanPool.slice(-1) : '笺');
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, true, false, cfg.spanRules, 'jiangnan', 28);
    const inkHorizonSvg = `<svg width="110" height="18" viewBox="0 0 120 20" fill="none" stroke="${pal.accent}" stroke-width="1" stroke-linecap="round" style="opacity:0.65;"><path d="M8 15c14-5 24-5 38 0s26 4 42-2 18-4 26-1"/></svg>`;
    const charSuffix = showAttr ? ` <span style="font-weight:300; color:${pal.border}; margin:0 4px;">｜</span> <span style="font-size:0.76em; color:${pal.accent};">${charName}</span>` : '';
    const inner = `<div style="position:relative; z-index:5; padding:34px 28px 30px;">${motifHtml}${!isSubPage ? `<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; padding-bottom:16px; margin-bottom:22px; border-bottom:1px solid ${pal.border};"><div class="he-prose-zone" style="flex:1; min-width:0;"><h3 class="he-prose-title" style="${titleInlineBase} margin-bottom:6px;">${titleStyled}${charSuffix}</h3><div style="font-size:${(sizeObj.px * 0.78).toFixed(1)}px; color:${pal.sub}; letter-spacing:0.06em;">${HE.escapeHtml(meta.coords || timeStr)}</div></div><div class="he-chrome-lock" style="width:26px; height:26px; border:1px solid ${pal.accent}; border-radius:2px; display:flex; align-items:center; justify-content:center; color:${pal.accent}; font-size:12px; flex-shrink:0;">${sealChar}</div></div>` : ''}<div class="he-prose-zone">${tagsRowHtml}${epigraphHtml}<div>${paras}</div></div><div style="margin-top:26px; padding-top:10px; border-top:1px dashed ${pal.border}; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:6px;">${inkHorizonSvg}<span class="he-chrome-lock" style="color:${pal.sub};">${timeStr}</span></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} ${outerPadCss}">${wrapCardShell(4, '0 8px 26px rgba(0,0,0,0.18)', inner)}</div></div>`;
  }

  if (cfg.layout === 'cyber_editorial') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, false, cfg.spanRules, 'cyber_editorial', 26);
    const scaleTicks = Array.from({ length: 18 }, (_, i) => `<span style="display:inline-block; width:${i % 5 === 0 ? '9px' : '3px'}; height:1.5px; background:${pal.accent}; opacity:${i % 5 === 0 ? '0.85' : '0.32'};"></span>`).join('');
    const inner = `<div style="height:2px; width:100%; background:${pal.accent}; opacity:0.75;"></div><div style="position:relative; z-index:5; padding:30px 26px 28px;">${motifHtml}<div class="he-chrome-lock" style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:4px 8px; padding-bottom:10px; margin-bottom:20px; border-bottom:1px solid ${pal.border}; color:${pal.sub};"><span style="display:inline-flex; align-items:center; gap:7px;"><span style="background:${pal.text}; color:${pal.paper}; padding:2px 7px; border-radius:2px; font-weight:700; letter-spacing:1px;">SIGNAL // ${recNo}</span>${showAttr ? `<span>${charName}</span>` : ''}</span><span style="color:${pal.accent};">[ ${timeStr} ]</span></div>${!isSubPage ? `<div class="he-prose-zone">${coordsHtml}<h3 class="he-prose-title" style="${titleInlineBase} margin-bottom:14px;">${titleStyled}</h3>${tagsRowHtml}</div>` : ''}<div class="he-prose-zone">${epigraphHtml}<div>${paras}</div></div><div class="he-chrome-lock" style="margin-top:26px; padding-top:11px; border-top:1px solid ${pal.border}; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:6px;"><div style="display:inline-flex; align-items:center; gap:3px;">${scaleTicks}</div><span style="color:${pal.sub}; letter-spacing:1.2px;">END OF LOG</span></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} ${outerPadCss}">${wrapCardShell(5, '0 10px 28px rgba(0,0,0,0.28)', inner)}</div></div>`;
  }

  if (cfg.layout === 'vintage_arch') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, true, !isSubPage, cfg.spanRules, 'vintage_arch', 24);
    const archTop = showAttr ? `◇ ${charName} ◇` : `◇ CHAPTER · ${recNo} ◇`;
    const inner = `<div style="position:relative; z-index:5; padding:9px;"><div style="border:1px solid ${pal.border}; border-radius:22px 22px 4px 4px; padding:32px 24px 26px;">${motifHtml}<div class="he-chrome-lock" style="text-align:center; color:${pal.accent}; letter-spacing:3px; margin-bottom:8px;">${archTop}</div><div class="he-prose-zone">${!isSubPage ? `<h3 class="he-prose-title" style="${titleInlineBase} text-align:center; margin-bottom:10px;">${titleStyled}</h3><div style="width:48px; height:1px; background:${pal.accent}; opacity:0.55; margin:0 auto 18px;"></div>${coordsHtml ? `<div style="text-align:center;">${coordsHtml}</div>` : ''}${tagsRowHtml}` : ''}${epigraphHtml}<div>${paras}</div></div><div class="he-chrome-lock" style="clear:both; margin-top:24px; padding-top:10px; border-top:1px solid ${pal.border}; display:flex; flex-wrap:wrap; justify-content:space-between; color:${pal.sub}; letter-spacing:1.5px;"><span>EX LIBRIS</span><span>${timeStr}</span></div></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} ${outerPadCss}">${wrapCardShell(6, '0 10px 28px rgba(0,0,0,0.26)', inner)}</div></div>`;
  }

  if (cfg.layout === 'harbor') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, false, cfg.spanRules, 'harbor', 26);
    const rightMeta = showAttr ? `${charName} · ${timeStr}` : timeStr;
    const inner = `<div style="position:relative; z-index:5; padding:32px 26px 28px;">${motifHtml}<div class="he-chrome-lock" style="display:flex; align-items:center; gap:8px; color:${pal.sub}; margin-bottom:20px;"><span style="color:${pal.accent}; letter-spacing:-1px; flex-shrink:0;">////////</span><span style="flex:1; height:1px; background:${pal.border};"></span><span>${rightMeta}</span></div><div class="he-prose-zone">${!isSubPage ? `<div style="text-align:center; padding:12px 6px; margin-bottom:20px; border-top:1px solid ${pal.border}; border-bottom:1px solid ${pal.border};"><h3 class="he-prose-title" style="${titleInlineBase} text-align:center; margin-bottom:4px;">${titleStyled}</h3>${meta.coords ? `<div style="font-size:${(sizeObj.px * 0.78).toFixed(1)}px; color:${pal.sub};">${HE.escapeHtml(meta.coords)}</div>` : ''}</div>${tagsRowHtml}` : ''}${epigraphHtml}<div>${paras}</div></div><div class="he-chrome-lock" style="margin-top:24px; display:flex; flex-wrap:wrap; justify-content:space-between; color:${pal.sub}; letter-spacing:1.5px;"><span>SCENE // ${recNo}</span><span>● ● ○</span></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} ${outerPadCss}">${wrapCardShell(6, '0 10px 28px rgba(0,0,0,0.26)', inner)}</div></div>`;
  }

  if (cfg.layout === 'noir_gold') {
    const paras = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, false, false, cfg.spanRules, 'noir_gold', 26);
    const bars = Array.from({ length: 20 }, (_, i) => `<span style="display:inline-block; width:1.5px; height:${4 + ((i * 5) % 10)}px; background:${pal.accent}; opacity:${i % 3 === 0 ? '0.82' : '0.32'};"></span>`).join('');
    const inner = `<div style="position:relative; z-index:5; padding:32px 26px 26px;"><div style="position:absolute; top:9px; left:9px; width:9px; height:9px; border-top:1px solid ${pal.accent}; border-left:1px solid ${pal.accent}; opacity:0.75;"></div><div style="position:absolute; top:9px; right:9px; width:9px; height:9px; border-top:1px solid ${pal.accent}; border-right:1px solid ${pal.accent}; opacity:0.75;"></div><div style="position:absolute; bottom:9px; left:9px; width:9px; height:9px; border-bottom:1px solid ${pal.accent}; border-left:1px solid ${pal.accent}; opacity:0.75;"></div><div style="position:absolute; bottom:9px; right:9px; width:9px; height:9px; border-bottom:1px solid ${pal.accent}; border-right:1px solid ${pal.accent}; opacity:0.75;"></div>${motifHtml}<div class="he-chrome-lock" style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:4px 8px; color:${pal.sub}; padding-bottom:9px; margin-bottom:20px; border-bottom:1px solid ${pal.border};"><span>ARCHIVE // ${recNo}</span><span style="color:${pal.accent};">${showAttr ? charName : timeStr}</span></div><div class="he-prose-zone">${!isSubPage ? `${coordsHtml}<h3 class="he-prose-title" style="${titleInlineBase}">${titleStyled}</h3>${tagsRowHtml}` : ''}${epigraphHtml}<div>${paras}</div></div><div class="he-chrome-lock" style="margin-top:24px; padding-top:11px; border-top:1px solid ${pal.border}; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:6px;"><div style="display:inline-flex; align-items:center; gap:3px;">${bars}</div><span style="color:${pal.sub};">${showAttr ? timeStr : 'NOCTURNE'}</span></div></div>`;
    return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} ${outerPadCss}">${wrapCardShell(5, '0 10px 30px rgba(0,0,0,0.3)', inner)}</div></div>`;
  }

  const cornerSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${pal.accent}" stroke-width="1.1" style="opacity:0.85;"><path d="M2 2h11M2 2v11M2 7a5 5 0 0 0 5-5"/></svg>`;
  const starDiv = `<svg width="108" height="15" viewBox="0 0 120 18" fill="none" style="color:${pal.accent}; opacity:0.8;"><line x1="8" y1="9" x2="48" y2="9" stroke="${pal.accent}" stroke-opacity="0.45"/><path d="M60 3l1.8 4.2L66 9l-4.2 1.8L60 15l-1.8-4.2L54 9l4.2-1.8L60 3z" stroke="${pal.accent}" stroke-width="1.1"/><line x1="72" y1="9" x2="112" y2="9" stroke="${pal.accent}" stroke-opacity="0.45"/></svg>`;
  const dropParas = HE.renderSmartBodyParagraphs(bodyParas, pal, safeStack, safeTitleStack, sizeObj, true, !isSubPage, cfg.spanRules, 'grimoire', 22);
  const grimoireTop = showAttr ? `Ⅰ · ${charName}` : `FOLIO · ${recNo}`;
  const inner = `<div style="position:relative; z-index:5; padding:8px;"><div style="position:relative; border:1px solid ${pal.border}; padding:28px 22px 24px;"><div style="position:absolute; top:4px; left:4px;">${cornerSvg}</div><div style="position:absolute; top:4px; right:4px; transform:scaleX(-1);">${cornerSvg}</div><div style="position:absolute; bottom:4px; left:4px; transform:scaleY(-1);">${cornerSvg}</div><div style="position:absolute; bottom:4px; right:4px; transform:scale(-1,-1);">${cornerSvg}</div>${motifHtml}<div class="he-chrome-lock" style="text-align:center; color:${pal.sub}; letter-spacing:2px; margin-bottom:6px;">${grimoireTop}</div><div class="he-prose-zone">${!isSubPage ? `<h3 class="he-prose-title" style="${titleInlineBase} text-align:center; margin-bottom:8px;">${titleStyled}</h3><div style="display:flex; justify-content:center; margin-bottom:16px;">${starDiv}</div>${coordsHtml ? `<div style="text-align:center;">${coordsHtml}</div>` : ''}${tagsRowHtml}` : ''}${epigraphHtml}<div>${dropParas}</div></div><div class="he-chrome-lock" style="clear:both; margin-top:22px; text-align:center; color:${pal.sub}; letter-spacing:2px;">◇ ${timeStr} ◇</div></div></div>`;
  return `<div class="he-theater-sandbox"><div class="he-stage-wrap" style="${stageVars} ${outerPadCss}">${wrapCardShell(4, '0 8px 26px rgba(0,0,0,0.22)', inner)}</div></div>`;
};

HE.renderStoryStageHtml = function (storyObj, forceSkinOverride, tempSkinCfg, pagedSliceInfo) {
  if (!storyObj) return '';
  const rawIsHtml = HE.storyContainsRawHtml(storyObj);
  const useSkin = forceSkinOverride === true || (forceSkinOverride !== false && !rawIsHtml);
  if (useSkin) return HE.renderLiterarySkinHtml(storyObj, tempSkinCfg, pagedSliceInfo);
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
// 四、单张完整超清 Canvas 2D 直绘引擎（1:1 导出纸浆肌理、压边纸厚、具象百叶/竹影与天顶圆弧裁剪！）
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

HE.exportElementAsPngImages = async function (sourceEl, titleName, outerBgColor, fontIdsToActivate) {
  if (!sourceEl) throw new Error('未找到剧场渲染节点');
  await HE.activateAllStageFontGlyphs(sourceEl, fontIdsToActivate);

  const rootRect = sourceEl.getBoundingClientRect();
  const pad = 12;
  const w = Math.max(320, Math.ceil(rootRect.width || 560));
  const fullH = Math.max(160, Math.ceil(rootRect.height || 600));
  const totalW = w + pad * 2;
  const totalH = fullH + pad * 2;
  const scale = Math.max(1.8, Math.min(3.0, Number((15600 / Math.max(totalW, totalH)).toFixed(2))));

  const imgMemo = new Map();
  const getCachedImg = async url => {
    if (!url) return null;
    if (imgMemo.has(url)) return imgMemo.get(url);
    try { const im = await loadImageForCanvas(url); imgMemo.set(url, im); return im; } catch (_) { imgMemo.set(url, null); return null; }
  };

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(totalW * scale);
  canvas.height = Math.round(totalH * scale);
  const c2d = canvas.getContext('2d');
  c2d.scale(scale, scale);
  c2d.imageSmoothingEnabled = true;
  c2d.imageSmoothingQuality = 'high';
  c2d.fillStyle = outerBgColor || '#141519';
  c2d.fillRect(0, 0, totalW, totalH);

  const allNodes = [sourceEl, ...Array.from(sourceEl.querySelectorAll('*'))];
  const dashPattern = [3, 3];

  for (const el of allNodes) {
    if (el.classList?.contains('he-hero-box')) continue;
    if (el.closest && el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    const cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 0.5 || r.height < 0.5) continue;
    const bx = r.left - rootRect.left + pad;
    const by = r.top - rootRect.top + pad;
    const bw = r.width, bh = r.height;
    const bRad = parseFloat(cs.borderTopLeftRadius) || 0;
    const tag = el.tagName.toLowerCase();

    if (el.classList?.contains('he-tex-overlay')) {
      const texId = el.getAttribute('data-tex-id'), isDark = el.getAttribute('data-tex-dark') === '1';
      const texIm = await getCachedImg(HE.getProceduralPaperDataUrl(texId, isDark));
      if (texIm) {
        const pat = c2d.createPattern(texIm, 'repeat');
        if (pat) { c2d.save(); c2d.fillStyle = pat; c2d.fillRect(bx, by, bw, bh); c2d.restore(); }
      }
      continue;
    } else if (el.classList?.contains('he-light-overlay')) {
      const lid = el.getAttribute('data-light-id'), isDark = el.getAttribute('data-light-dark') === '1';
      c2d.save();
      traceRoundedRect(c2d, bx, by, bw, bh, bRad);
      c2d.clip();
      if (lid === 'candle') {
        const g = c2d.createRadialGradient(bx + bw * 0.5, by + bh * 0.42, bw * 0.1, bx + bw * 0.5, by + bh * 0.5, Math.max(bw, bh) * 0.72);
        g.addColorStop(0, isDark ? 'rgba(255,195,120,0.08)' : 'rgba(255,248,228,0.32)');
        g.addColorStop(0.58, 'rgba(0,0,0,0)');
        g.addColorStop(1, isDark ? 'rgba(0,0,0,0.46)' : 'rgba(58,38,20,0.18)');
        c2d.fillStyle = g; c2d.fillRect(bx, by, bw, bh);
      } else {
        const goboIm = await getCachedImg(HE.getProceduralGoboLightDataUrl(lid, isDark));
        if (goboIm) {
          if (lid === 'bamboo') {
            const dw = Math.min(bw, 480), dh = dw * (goboIm.naturalHeight / (goboIm.naturalWidth || 1));
            c2d.drawImage(goboIm, bx + bw - dw, by, dw, dh);
          } else {
            const dh = 680;
            for (let yy = by; yy < by + bh; yy += dh) c2d.drawImage(goboIm, bx, yy, bw, dh);
          }
        }
      }
      c2d.restore();
      continue;
    } else if (el.hasAttribute('data-bg-url')) {
      c2d.save();
      traceRoundedRect(c2d, bx, by, bw, bh, bRad);
      c2d.clip();
      const paperHex = el.getAttribute('data-paper-hex') || '#f3efe6';
      c2d.fillStyle = paperHex; c2d.fillRect(bx, by, bw, bh);
      const bgIm = await getCachedImg(el.getAttribute('data-bg-url'));
      if (bgIm) {
        const bgSc = (parseFloat(el.getAttribute('data-bg-scale')) || 100) / 100;
        const bgRep = el.getAttribute('data-bg-rep') || 'repeat';
        if (bgRep === 'cover') {
          const ir = bgIm.naturalWidth / (bgIm.naturalHeight || 1), br = bw / bh;
          let dw = bw, dh = bh, dx = bx, dy = by;
          if (ir > br) { dw = bh * ir; dx = bx - (dw - bw) / 2; } else { dh = bw / ir; }
          c2d.drawImage(bgIm, dx, dy, dw, dh);
        } else {
          const tileW = Math.max(40, bw * bgSc), tileH = tileW * ((bgIm.naturalHeight || 1) / (bgIm.naturalWidth || 1));
          const maxY = bgRep === 'top' ? by + tileH : by + bh;
          for (let yy = by; yy < maxY; yy += tileH) {
            for (let xx = bx; xx < bx + bw; xx += tileW) c2d.drawImage(bgIm, xx, yy, tileW, tileH);
          }
        }
      }
      const opPct = parseFloat(el.getAttribute('data-bg-op') ?? 85) / 100;
      c2d.fillStyle = HE.hexToRgbaStr(paperHex, opPct);
      c2d.fillRect(bx, by, bw, bh);
      c2d.restore();
    } else if (el.classList?.contains('he-hero-clip') && el.hasAttribute('data-hero-url')) {
      const hIm = await getCachedImg(el.getAttribute('data-hero-url'));
      if (hIm) {
        const off = document.createElement('canvas');
        off.width = Math.max(2, Math.round(bw * scale));
        off.height = Math.max(2, Math.round(bh * scale));
        const octx = off.getContext('2d');
        octx.scale(scale, scale);
        octx.imageSmoothingEnabled = true; octx.imageSmoothingQuality = 'high';

        const hScale = parseFloat(el.getAttribute('data-hero-scale')) || 100;
        const posX = (parseFloat(el.getAttribute('data-hero-posx') ?? 50)) / 100;
        const posY = (parseFloat(el.getAttribute('data-hero-pos') ?? 18)) / 100;
        const hBlur = parseFloat(el.getAttribute('data-hero-blur')) || 0;
        const ir = (hIm.naturalWidth || 1) / (hIm.naturalHeight || 1);
        const bleed = hBlur > 0 ? hBlur * 1.8 : 0;

        if (hScale < 100) {
          const subW = bw * (hScale / 100), subX = (bw - subW) * posX;
          const subOff = document.createElement('canvas');
          subOff.width = Math.max(2, Math.round(subW * scale));
          subOff.height = Math.max(2, Math.round(bh * scale));
          const sctx = subOff.getContext('2d');
          sctx.scale(scale, scale);
          sctx.imageSmoothingEnabled = true; sctx.imageSmoothingQuality = 'high';
          if (hBlur > 0) sctx.filter = `blur(${hBlur}px)`;
          const subBr = subW / bh, dw = ir > subBr ? bh * ir : subW, dh = ir > subBr ? bh : subW / ir;
          sctx.drawImage(hIm, (subW - dw) * 0.5 - bleed, (bh - dh) * posY - bleed, dw + bleed * 2, dh + bleed * 2);
          sctx.filter = 'none';
          sctx.globalCompositeOperation = 'destination-in';
          const hGrad = sctx.createLinearGradient(0, 0, subW, 0);
          hGrad.addColorStop(0, 'rgba(0,0,0,0)'); hGrad.addColorStop(0.13, 'rgba(0,0,0,0.92)');
          hGrad.addColorStop(0.22, 'rgba(0,0,0,1)'); hGrad.addColorStop(0.78, 'rgba(0,0,0,1)');
          hGrad.addColorStop(0.87, 'rgba(0,0,0,0.92)'); hGrad.addColorStop(1, 'rgba(0,0,0,0)');
          sctx.fillStyle = hGrad; sctx.fillRect(0, 0, subW, bh);
          octx.drawImage(subOff, 0, 0, subOff.width, subOff.height, subX, 0, subW, bh);
        } else {
          if (hBlur > 0) octx.filter = `blur(${hBlur}px)`;
          const br = bw / bh, zoom = (hScale / 100) + (hBlur > 0 ? hBlur * 0.008 : 0);
          const dw = (ir > br ? bh * ir : bw) * zoom, dh = (ir > br ? bh : bw / ir) * zoom;
          octx.drawImage(hIm, (bw - dw) * posX - bleed, (bh - dh) * posY - bleed, dw + bleed * 2, dh + bleed * 2);
          octx.filter = 'none';
        }

        const fPct = Math.max(0, Math.min(95, parseFloat(el.getAttribute('data-hero-feather') ?? 55)));
        if (fPct > 1) {
          octx.globalCompositeOperation = 'destination-in';
          const grad = octx.createLinearGradient(0, 0, 0, bh);
          const s = Math.max(0, 1 - fPct / 100), sp = 1 - s;
          grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(s, 'rgba(0,0,0,1)');
          grad.addColorStop(s + sp * 0.24, 'rgba(0,0,0,0.88)'); grad.addColorStop(s + sp * 0.50, 'rgba(0,0,0,0.54)');
          grad.addColorStop(s + sp * 0.76, 'rgba(0,0,0,0.18)'); grad.addColorStop(s + sp * 0.92, 'rgba(0,0,0,0.03)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          octx.fillStyle = grad; octx.fillRect(0, 0, bw, bh);
        }
        c2d.save();
        if (bx <= pad + 2 && by <= pad + 2) { traceRoundedRect(c2d, bx, by, bw, bh + 12, 8); c2d.clip(); }
        c2d.drawImage(off, 0, 0, off.width, off.height, bx, by, bw, bh);
        c2d.restore();
      }
      continue;
    } else if (tag === 'svg') {
      try {
        const svgClone = el.cloneNode(true);
        svgClone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        const svgXml = new XMLSerializer().serializeToString(svgClone).replace(/currentColor/g, cs.color || '#888');
        const svgIm = await getCachedImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgXml));
        if (svgIm) {
          const pEl = el.parentElement;
          const pCs = pEl ? window.getComputedStyle(pEl) : null;
          const pOp = pCs ? (parseFloat(pCs.opacity) || 1) : 1;
          c2d.save();
          // 还原半圆天顶穹顶仪父级 overflow:hidden 裁剪
          if (pEl && pCs && pCs.overflow === 'hidden') {
            const pr = pEl.getBoundingClientRect();
            c2d.beginPath();
            c2d.rect(pr.left - rootRect.left + pad, pr.top - rootRect.top + pad, pr.width, pr.height);
            c2d.clip();
          }
          c2d.globalAlpha = (parseFloat(cs.opacity) || 1) * pOp;
          c2d.drawImage(svgIm, bx, by, bw, bh);
          c2d.restore();
        }
      } catch (_) {}
      continue;
    } else if (tag === 'img') {
      const im = await getCachedImg(el.currentSrc || el.src);
      if (im) c2d.drawImage(im, bx, by, bw, bh);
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

    // 导出实体纸张四周边框压边厚度微暗角
    if (el.classList?.contains('he-card-shell') && el.getAttribute('data-has-inset') === '1') {
      const isDark = el.getAttribute('data-is-dark') === '1';
      const edgeCol = isDark ? 'rgba(0,0,0,0.28)' : 'rgba(92,68,44,0.085)';
      c2d.save();
      traceRoundedRect(c2d, bx, by, bw, bh, bRad);
      c2d.clip();
      const ew = 18;
      const gTop = c2d.createLinearGradient(0, by, 0, by + ew); gTop.addColorStop(0, edgeCol); gTop.addColorStop(1, 'rgba(0,0,0,0)');
      c2d.fillStyle = gTop; c2d.fillRect(bx, by, bw, ew);
      const gBot = c2d.createLinearGradient(0, by + bh, 0, by + bh - ew); gBot.addColorStop(0, edgeCol); gBot.addColorStop(1, 'rgba(0,0,0,0)');
      c2d.fillStyle = gBot; c2d.fillRect(bx, by + bh - ew, bw, ew);
      const gL = c2d.createLinearGradient(bx, 0, bx + ew, 0); gL.addColorStop(0, edgeCol); gL.addColorStop(1, 'rgba(0,0,0,0)');
      c2d.fillStyle = gL; c2d.fillRect(bx, by, ew, bh);
      const gR = c2d.createLinearGradient(bx + bw, 0, bx + bw - ew, 0); gR.addColorStop(0, edgeCol); gR.addColorStop(1, 'rgba(0,0,0,0)');
      c2d.fillStyle = gR; c2d.fillRect(bx + bw - ew, by, ew, bh);
      c2d.restore();
    }

    const bt = parseFloat(cs.borderTopWidth) || 0, bb = parseFloat(cs.borderBottomWidth) || 0;
    const bl = parseFloat(cs.borderLeftWidth) || 0, brw = parseFloat(cs.borderRightWidth) || 0;
    if (bt > 0 || bb > 0 || bl > 0 || brw > 0) {
      c2d.save();
      c2d.globalAlpha = parseFloat(cs.opacity) || 1;
      if (bt > 0 && bt === bb && bt === bl && bt === brw) {
        c2d.strokeStyle = cs.borderTopColor; c2d.lineWidth = bt;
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
  return [dataUrl];
};

HE.exportElementAsPngImage = async function (sourceEl, titleName, outerBgColor, fontIdsToActivate) {
  const urls = await HE.exportElementAsPngImages(sourceEl, titleName, outerBgColor, fontIdsToActivate);
  return urls[0] || '';
};

HE.downloadStandaloneHtmlCard = function (storyObj, forceSkinOverride, tempSkinCfg) {
  const eff = HE.getStoryEffectiveSkinCfg(storyObj, tempSkinCfg);
  const renderedHtml = HE.renderStoryStageHtml(storyObj, forceSkinOverride, tempSkinCfg);
  const outerBg = (forceSkinOverride === true || !HE.storyContainsRawHtml(storyObj)) ? eff.palObj.bg : '#141519';
  const allFonts = HE.getAllAvailableSkinFonts(), urlSet = new Set();
  if (eff.fontObj?.url) urlSet.add(eff.fontObj.url);
  if (eff.titleFontObj?.url) urlSet.add(eff.titleFontObj.url);
  if (eff.cfg.layout === 'editorial_poster' || eff.cfg.layout === 'midnight_qa') { const cin = allFonts.find(x => x.id === 'en_cinzel'); if (cin?.url) urlSet.add(cin.url); }
  if (eff.cfg.layout === 'guofeng_poster') { const zm = allFonts.find(x => x.id === 'zhimang'); if (zm?.url) urlSet.add(zm.url); }
  (eff.cfg.spanRules || []).forEach(r => { const fo = allFonts.find(x => x.id === r.font); if (fo?.url) urlSet.add(fo.url); });
  const links = Array.from(urlSet).map(u => `<link rel="stylesheet" href="${HE.escapeHtml(u)}"/>`).join('');
  const doc = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${HE.escapeHtml(storyObj?.title || '心语回响特刊')}</title>${links}<style>body{margin:0;padding:24px 10px;background:${outerBg};display:flex;justify-content:center;-webkit-font-smoothing:antialiased;font-synthesis:none;}.he-theater-sandbox{width:100%;max-width:650px;}.he-chrome-lock{font-family:ui-monospace,Consolas,sans-serif!important;font-size:10.5px!important;line-height:1.35!important;word-break:break-word!important;}.he-serif-num{font-family:'Cinzel',Georgia,serif!important;line-height:0.92!important;}.he-redact-bar{background:#222;color:transparent;padding:0 5px;border-radius:2px;cursor:pointer;}.he-redact-bar.is-open{background:rgba(180,90,70,0.18);color:#984b3e;}@keyframes he-spin-cw{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}@keyframes he-spin-ccw{from{transform:rotate(360deg)}to{transform:rotate(0deg)}}@keyframes he-pulse-glow{0%,100%{opacity:.48;transform:scale(.96)}50%{opacity:.98;transform:scale(1.04)}}.he-anim-cw{transform-origin:50% 50%;animation:he-spin-cw 32s linear infinite}.he-anim-fast-cw{transform-origin:50% 50%;animation:he-spin-cw 14s linear infinite}.he-anim-ccw{transform-origin:50% 50%;animation:he-spin-ccw 40s linear infinite}.he-anim-pulse{transform-origin:50% 50%;animation:he-pulse-glow 4.2s ease-in-out infinite}</style></head><body style="background:${outerBg};margin:0;padding:20px 10px;" onclick="var r=event.target.closest('.he-redact-bar');if(r)r.classList.toggle('is-open');">${renderedHtml}</body></html>`;
  const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `心语特刊_${(storyObj?.title || '纪念卡').replace(/[\\/:*?"<>|]/g, '_')}_${Date.now()}.html`;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 350);
};

})();
