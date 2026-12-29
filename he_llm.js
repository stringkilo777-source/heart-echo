(function () {
'use strict';

// =========================================================================
// HeartEcho v1.8.9 模块 3/5：he_llm.js（完整无删减版）
// 职责：跨窗游标隔离、分支记忆跨窗搬运、Char/User严格视角分离、好感打捞与600s流式通信
// =========================================================================

const HE = window.HeartEchoCore = window.HeartEchoCore || {};

// ★ 跨年特刊与长卷番外专用：存档厚度自动诊断探针（严格区分 Char 与 User）
HE.buildArchiveDepthContextHint = function (d, charName, userName) {
  const cLabel = charName || '对方角色(Char)';
  const uLabel = userName || '玩家(User)';
  const actsCnt = Array.isArray(d?.acts) ? d.acts.filter(a => a && a.summary).length : 0;
  const chatLen = HE.isValidActiveChat() ? (HE.getCtx().chat || []).length : 0;
  const povLock = `【第一人称/叙事主体死锁】：全文必须严格站在角色「${cLabel}」（Char/AI角色）的视角与心理立场展开！严禁把玩家「${uLabel}」（User）当作第一人称“我”来代写！`;
  if (actsCnt >= 2 || chatLen >= 28) {
    return `${povLock}\n【当前存档厚度诊断：深厚长线羁绊（已有 ${actsCnt} 幕卷宗 / ${chatLen} 楼互动）】请充分调用下方分幕卷宗中的真实名场面原话、心路轨迹与未完约定，写出厚重细腻的岁月回响与拉扯张力，严禁流于空泛套话。`;
  }
  return `${povLock}\n【当前存档厚度诊断：初逢浅存档（当前仅 ${actsCnt} 幕卷宗 / ${chatLen} 楼开篇互动）】注意：${cLabel} 与 ${uLabel} 刚认识或故事刚刚启幕！严禁凭空捏造不存在的“过去一年共同回忆”！请依据【角色(${cLabel})原卡前史人设】与【当前初遇切口】，深度描摹 ${cLabel} 遇到 ${uLabel} 之前的孤寂/暗流旧岁日常、初逢 ${uLabel} 时的微妙直觉与试探欲，以及对新一年故事正式展开的隐秘期许！`;
};

HE.isSummaryFloorMessage = function (m) {
  if (!m) return false;
  if (m.extra?.model === HE.PLUGIN_ID || m.name === HE.PLUGIN_NAME) return true;
  const raw = String(m.mes || m.content || '');
  return raw.includes(HE.FLOOR_MARK) || raw.includes('<summary>心语回响') || raw.includes('<summary>大总结');
};

// ★ 根治跨窗总结楼层串号：严格校验当前窗口 chatId 专属游标、本窗分幕楼层标签与本窗挂载楼
HE.getEffectiveWindowLastFloor = function (d) {
  if (!HE.isValidActiveChat()) return -1;
  const ctx = HE.getCtx();
  const cid = ctx.chatId || '';
  const chat = ctx.chat || [];
  const maxIdx = chat.length - 1;
  if (maxIdx < 0) return -1;

  let cur = -1;
  if (cid && d.cursorByChat && typeof d.cursorByChat[cid] === 'number') {
    cur = d.cursorByChat[cid];
  } else if (!d.ownerChatId || d.ownerChatId === cid) {
    cur = typeof d.lastSummarizedFloor === 'number' ? d.lastSummarizedFloor : -1;
  }

  // 若游标超出本窗口实际总楼层（例如从长分支切到了短分支），自动回退校准为本窗真实最后总结楼
  if (cur > maxIdx) {
    let best = -1;
    (d.acts || []).forEach(a => {
      if (typeof a.endFloor === 'number' && a.endFloor <= maxIdx) best = Math.max(best, a.endFloor);
    });
    for (let k = maxIdx; k >= 0; k--) {
      if (HE.isSummaryFloorMessage(chat[k])) { best = Math.max(best, k); break; }
    }
    cur = best;
    HE.setChatSummaryCursor(d, cur, cid);
  }
  return cur;
};

HE.computeCleanNextStartFloor = function (d) {
  if (!HE.isValidActiveChat()) return 0;
  const chat = HE.getCtx().chat || [];
  const lastF = HE.getEffectiveWindowLastFloor(d);
  let next = lastF >= 0 ? lastF + 1 : 0;
  while (next < chat.length) {
    const m = chat[next];
    if (!m || m.is_system || HE.isSummaryFloorMessage(m)) next++;
    else break;
  }
  return next;
};

// ★ 分支记忆跨窗一键覆盖引擎（支持全量覆盖或仅截取前 N 幕公共前置记忆，自动留存时光机备份！）
HE.copyBranchMemoryToActiveChat = async function (sourceStructured, sourceCharName, sourceChatId, keepActsCount) {
  if (!HE.isValidActiveChat()) {
    HE.showToast('请先进入要被覆盖的目标聊天窗口，再执行复制覆盖！', 'err');
    return false;
  }
  if (!sourceStructured || typeof sourceStructured !== 'object') {
    HE.showToast('源分支没有可复制的结构化记忆数据', 'err');
    return false;
  }
  const ctx = HE.getCtx();
  const targetCid = ctx.chatId;
  const d = HE.getActiveChatData();

  HE.pushHistorySnapshot(d, `从分支[${String(sourceChatId).slice(-10)}]覆盖前自动备份`);

  const src = HE.normalizeDataShape(JSON.parse(JSON.stringify(sourceStructured)), sourceCharName || ctx.name2 || '当前角色', sourceChatId);
  const allSrcActs = Array.isArray(src.acts) ? src.acts : [];
  const limitN = (typeof keepActsCount === 'number' && keepActsCount > 0 && keepActsCount < allSrcActs.length)
    ? keepActsCount
    : allSrcActs.length;
  const copiedActs = allSrcActs.slice(0, limitN);

  d.profiles = JSON.parse(JSON.stringify(src.profiles || d.profiles));
  d.activeCharIdx = Math.min(src.activeCharIdx || 0, Math.max(0, d.profiles.length - 1));
  d.userNote = JSON.parse(JSON.stringify(src.userNote || d.userNote));
  d.secretLedger = JSON.parse(JSON.stringify(src.secretLedger || d.secretLedger));
  d.acts = copiedActs;
  d.snapshot = JSON.parse(JSON.stringify(src.snapshot || d.snapshot));
  d.npcs = src.npcs || '';
  d.todoList = JSON.parse(JSON.stringify(src.todoList || []));
  d.flashbacks = JSON.parse(JSON.stringify(src.flashbacks || []));
  d.mindTimeline = JSON.parse(JSON.stringify(src.mindTimeline || []));
  d.initiativeGear = src.initiativeGear || d.initiativeGear;
  d.secretGear = src.secretGear || d.secretGear;
  d.actionLock = src.actionLock || d.actionLock;
  d.affectionBoost = src.affectionBoost !== false;

  // 智能校准搬运后在当前窗口的总结截止楼层游标
  const curMaxIdx = Math.max(0, (ctx.chat || []).length - 1);
  let inferredCursor = -1;
  copiedActs.forEach(a => {
    if (typeof a.endFloor === 'number' && a.endFloor <= curMaxIdx) inferredCursor = Math.max(inferredCursor, a.endFloor);
  });
  if (inferredCursor < 0 && limitN === allSrcActs.length && typeof src.lastSummarizedFloor === 'number' && src.lastSummarizedFloor >= 0) {
    inferredCursor = Math.min(src.lastSummarizedFloor, curMaxIdx);
  }
  HE.setChatSummaryCursor(d, inferredCursor, targetCid);

  HE.state.remoteEditTarget = null;
  HE.state.renderedTabsSet.clear();
  await HE.saveWorkingData(true);
  return { copiedCount: copiedActs.length, newCursor: inferredCursor };
};

HE.formatActFloorBadgeText = function (act) {
  if (!act) return '';
  const hasS = typeof act.startFloor === 'number' && !isNaN(act.startFloor);
  const hasE = typeof act.endFloor === 'number' && !isNaN(act.endFloor);
  if (hasS && hasE) return `#${act.startFloor}~#${act.endFloor}楼`;
  if (hasE) return `至#${act.endFloor}楼`;
  if (hasS) return `#${act.startFloor}楼起`;
  return '';
};

HE.estimateTokenCount = function (str) {
  const s = String(str || '');
  if (!s) return 0;
  let cjk = 0, other = 0;
  for (let i = 0; i < s.length; i++) {
    if (s.charCodeAt(i) > 255) cjk++;
    else other++;
  }
  return Math.round(cjk * 0.85 + other * 0.3);
};

HE.getRecentTwoFloorsHaystack = function () {
  if (!HE.isValidActiveChat()) return '';
  const chat = HE.getCtx().chat || [];
  const recentTexts = [];
  for (let i = chat.length - 1; i >= 0 && recentTexts.length < 2; i--) {
    const m = chat[i];
    if (!m || m.is_system || HE.isSummaryFloorMessage(m)) continue;
    recentTexts.push(String(m.mes || m.content || '').toLowerCase());
  }
  return recentTexts.join('\n');
};

HE.deriveFallbackActKeywords = function (act) {
  const rawKw = String(act?.keywords || '').trim();
  if (rawKw) return rawKw.split(/[,，、|/\s]+/).map(s => s.trim()).filter(s => s.length >= 2);
  const title = String(act?.title || '').replace(/第[0-9一二三四五六七八九十百]+[幕章回阶段楼]/g, '');
  return title.split(/[·—\-：:、，,《》()（）【】\[\]\s]+/)
    .map(s => s.trim())
    .filter(s => s.length >= 2 && s.length <= 7 && !/^(阶段记录|未命名|手写分幕|合并卷宗|\d+~\d+)$/.test(s))
    .slice(0, 4);
};

HE.getEffectiveActsForPrompt = function (d, allowKeywordWake) {
  const all = Array.isArray(d?.acts) ? d.acts : [];
  const hay = allowKeywordWake ? HE.getRecentTwoFloorsHaystack() : '';
  const result = [];
  all.forEach((act, idx) => {
    if (!act || !act.summary) return;
    const mode = act.sendMode || (act.includeInSend === false ? 'off' : 'always');
    if (mode === 'always') result.push({ act, idx, woke: false });
    else if (mode === 'keyword' && hay) {
      const kws = HE.deriveFallbackActKeywords(act);
      if (kws.some(k => hay.includes(k.toLowerCase()))) {
        result.push({ act, idx, woke: true, hitKws: kws.filter(k => hay.includes(k.toLowerCase())) });
      }
    }
  });
  return result;
};

HE.buildCompactArcTrajectory = function (d, charName) {
  const nodes = (Array.isArray(d?.mindTimeline) ? d.mindTimeline : []).filter(n => n && (!charName || n.charName === charName));
  if (nodes.length < 2) return '';
  const picked = [nodes[0]];
  if (nodes.length >= 4) picked.push(nodes[Math.floor(nodes.length / 2)]);
  if (nodes.length >= 3) picked.push(nodes[nodes.length - 2]);
  picked.push(nodes[nodes.length - 1]);
  const steps = Array.from(new Set(picked)).map(n => {
    const brief = String(n.selfBase || n.innerVoice || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 26);
    return `[${String(n.actTitle || '阶段').slice(0, 10)}]${brief}`;
  }).filter(Boolean);
  return steps.length >= 2 ? steps.join(' → ') : '';
};

HE.applyAiTodosUpdate = function (d, todosUpdateObj) {
  if (!todosUpdateObj || typeof todosUpdateObj !== 'object') return;
  d.todoList = Array.isArray(d.todoList) ? d.todoList : [];
  (Array.isArray(todosUpdateObj.complete) ? todosUpdateObj.complete : []).forEach(kw => {
    const cleanKw = String(kw || '').trim();
    if (cleanKw.length < 2) return;
    d.todoList.forEach(item => {
      if (item && !item.done && item.text && (item.text.includes(cleanKw) || cleanKw.includes(item.text))) item.done = true;
    });
  });
  (Array.isArray(todosUpdateObj.add) ? todosUpdateObj.add : []).slice().reverse().forEach((rawTxt, idx) => {
    const txt = String(rawTxt || '').trim();
    if (txt.length < 2) return;
    const exists = d.todoList.some(it => it && it.text && (it.text === txt || (txt.length > 6 && it.text.includes(txt.slice(0, 8)))));
    if (!exists) d.todoList.unshift({ id: 'td_' + Date.now() + '_' + idx, text: txt, done: false });
  });
};

HE.applyAiFlashbacksUpdate = function (d, fbArr) {
  if (!Array.isArray(fbArr) || !fbArr.length) return;
  d.flashbacks = Array.isArray(d.flashbacks) ? d.flashbacks : [];
  const defaultChar = HE.getCurrentProfile(d)?.name || '当前角色';
  fbArr.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object') return;
    const kw = String(rawItem.keywords || '').trim();
    const content = String(rawItem.content || '').trim();
    if (kw.length < 1 || content.length < 4) return;
    const cName = String(rawItem.charName || defaultChar).trim();
    const newKws = kw.split(/[,，、\s]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
    if (!newKws.length) return;
    const dup = d.flashbacks.find(old => {
      if (!old || !old.content) return false;
      if (old.content === content || (content.length > 10 && old.content.includes(content.slice(0, 10)))) return true;
      const oldKws = String(old.keywords || '').split(/[,，、\s]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
      return (old.charName || defaultChar) === cName && newKws.every(k => oldKws.includes(k));
    });
    if (dup) { if (!dup.pinned) dup.content = content; return; }
    d.flashbacks.push({ id: 'fb_auto_' + Date.now() + '_' + idx, charName: cName, keywords: kw, content, enabled: true, pinned: false, auto: true });
  });
  const unpinnedIndices = [];
  d.flashbacks.forEach((item, i) => { if (item && !item.pinned) unpinnedIndices.push(i); });
  if (unpinnedIndices.length > 8) {
    const toDrop = new Set(unpinnedIndices.slice(0, unpinnedIndices.length - 8));
    d.flashbacks = d.flashbacks.filter((_, i) => !toDrop.has(i));
  }
};

HE.getActiveCharacterBaseBio = function () {
  try {
    const ctx = HE.getCtx();
    const ch = ctx.characters?.[ctx.characterId];
    if (!ch) return '';
    const desc = String(ch.description || ch.data?.description || '').trim();
    const pers = String(ch.personality || ch.data?.personality || '').trim();
    const parts = [];
    if (desc) parts.push(desc);
    if (pers) parts.push('性格补充：' + pers);
    return parts.join('\n').slice(0, 4200);
  } catch (_) { return ''; }
};

// ★ 明确标注为「玩家(User)」人设面具，绝不再用“主控”二字与角色撞词！
HE.getActiveUserPersonaBio = function () {
  try {
    const ctx = HE.getCtx();
    const pu = ctx.powerUserSettings || window.power_user || {};
    const descs = pu.persona_descriptions || {};
    const personasMap = pu.personas || {};
    const ch = ctx.characters?.[ctx.characterId];
    const charAvatar = ch?.avatar || '';
    const chatMeta = ctx.chatMetadata || window.chat_metadata || {};
    let matchedDesc = '', matchedName = '';

    if (chatMeta.persona && descs[chatMeta.persona]?.description) {
      matchedDesc = String(descs[chatMeta.persona].description).trim();
      matchedName = personasMap[chatMeta.persona] || '';
    }
    if (!matchedDesc && (charAvatar || ctx.characterId !== undefined)) {
      const extPersona = ch?.data?.extensions?.persona;
      if (extPersona && descs[extPersona]?.description) {
        matchedDesc = String(descs[extPersona].description).trim();
        matchedName = personasMap[extPersona] || '';
      } else {
        for (const [pKey, pObj] of Object.entries(descs)) {
          if (!pObj?.description || !Array.isArray(pObj.connections)) continue;
          const hit = pObj.connections.some(c => c && (c.id === charAvatar || String(c.id) === String(ctx.characterId)));
          if (hit) { matchedDesc = String(pObj.description).trim(); matchedName = personasMap[pKey] || ''; break; }
        }
      }
    }
    if (!matchedDesc) matchedDesc = String(pu.persona_description || document.querySelector('#persona_description')?.value || '').trim();
    if (!matchedDesc) return '';
    const uName = matchedName || ctx.name1 || window.name1 || 'User';
    return `玩家(User · ${uName})互动对象设定（仅供角色认知参考，切勿将此人当作第一人称叙述者！）：\n${matchedDesc.slice(0, 2400)}`;
  } catch (_) { return ''; }
};

HE.getTriggeredFlashbacks = function (d) {
  const list = Array.isArray(d?.flashbacks) ? d.flashbacks.filter(f => f && f.enabled !== false && f.content && f.keywords) : [];
  if (!list.length) return [];
  const hay = HE.getRecentTwoFloorsHaystack();
  if (!hay) return [];
  return list.filter(f => {
    const kws = String(f.keywords).split(/[,，、\s]+/).map(k => k.trim().toLowerCase()).filter(Boolean);
    return kws.some(k => hay.includes(k));
  });
};

HE.buildMacroArchiveBlock = function (d, includeSnapshotInChronology) {
  const mods = d.sendModules || { acts: true, mind: true, userNote: true, secret: true, snapshot: true };
  const pickedActs = HE.getEffectiveActsForPrompt(d, true);
  const lines = [];
  if (mods.acts !== false && pickedActs.length > 0) {
    lines.push('### 一、【过往阶段分幕剧情脉络（按时间先后排列；含关键词唤醒的旧日卷宗）】');
    pickedActs.forEach(({ act, idx, woke, hitKws }) => {
      const flTag = HE.formatActFloorBadgeText(act);
      const flPart = flTag ? ` (${flTag})` : '';
      const wakeTag = woke ? ` [★当轮提及「${hitKws.join('/')}」唤醒旧忆]` : '';
      lines.push(`- [第${idx + 1}幕${flPart} · ${act.title || '剧情记录'}${wakeTag}]：${act.summary}`);
    });
  }
  if (includeSnapshotInChronology && mods.snapshot !== false) {
    const hasSnap = d.snapshot?.sceneBridge || d.snapshot?.attireAndBody || d.snapshot?.itemsAndTodos;
    if (hasSnap) {
      lines.push('### 附一、【上次总结截止时的现场衔接快照（此后紧接的聊天消息即为最新后续发展）】');
      if (d.snapshot?.sceneBridge) lines.push('- 上次总结截止切口：' + d.snapshot.sceneBridge);
      if (d.snapshot?.attireAndBody) lines.push('- 当时衣着与身体状态：' + d.snapshot.attireAndBody);
      if (d.snapshot?.itemsAndTodos) lines.push('- 随身关键道具与信物：' + d.snapshot.itemsAndTodos);
    }
  }
  if (mods.snapshot !== false && d.npcs) lines.push('### 附二、【重要配角与 NPC 名册】\n' + d.npcs);
  if (!lines.length) return '';
  return `<heart_echo_archive>\n【时空顺序护栏：①若上方存在第0楼开场白，第0楼仅作文风质感参考，其初始时间与初始低好感度早已过去；②本档案记录按时间先后排列的过往历史与上次截止切口；③紧接在本档案之后的所有聊天楼层，均为上次总结之后最新发生的实时对话！】\n${lines.join('\n')}\n</heart_echo_archive>`;
};

HE.buildDynamicControlBlock = function (d, includeTriggeredFlashbacks, alsoIncludeFullSnapshot) {
  const mods = d.sendModules || { acts: true, mind: true, userNote: true, secret: true, snapshot: true };
  const lines = [];
  if (mods.mind !== false) {
    const presentProfs = (d.profiles || []).filter(p => p.present !== false);
    const nonEmptyProfs = presentProfs.filter(HE.isProfileHasContent);
    const profsToRender = nonEmptyProfs.length ? nonEmptyProfs : presentProfs.slice(0, 1);
    lines.push('### 二、【在场角色个人主线与动态心智】');
    profsToRender.forEach(p => {
      lines.push(`#### 角色：${p.name || '当前角色'}`);
      if (p.affectionNote && p.affectionNote.trim()) {
        lines.push(`- 【当前状态栏好感/关系累计基准锁】：${p.affectionNote.trim()}（后续状态栏结算必须在此最新累计基础上顺势承接累加，严禁退回初始低分或无故倒扣！）`);
      }
      const arcStr = HE.buildCompactArcTrajectory(d, p.name);
      if (arcStr) lines.push('- 慢热心路演变轨迹：' + arcStr);
      if (p.careerLine) lines.push('- 角色独立事业/个人主线动态：' + p.careerLine);
      if (p.selfBase) lines.push('- 当下最新心境与防线微变：' + p.selfBase);
      if (p.surfaceView) lines.push('- 对User表层认知(仅知信息)：' + p.surfaceView);
      if (p.subconscious) lines.push('- 潜意识态度与身体惯性：' + p.subconscious);
      if (p.innerVoice) lines.push('- 此刻潜台词心声：「' + p.innerVoice + '」');
      if (p.anchors) lines.push('- 核心触动心理钢印（★为永久誓言底线）：\n' + p.anchors);
    });
    if (includeTriggeredFlashbacks) {
      const hits = HE.getTriggeredFlashbacks(d);
      if (hits.length) {
        lines.push('- 【当轮关键词唤醒的条件反射与旧日闪回（请自然流露细微肌肉记忆或情绪反应，勿生硬报菜名）】：');
        hits.forEach(h => lines.push(`  * [${h.charName || '角色'} · 触发:${h.keywords}]：${h.content}`));
      }
    }
    lines.push('- ' + (HE.INITIATIVE_INSTRUCTIONS[d.initiativeGear] || HE.INITIATIVE_INSTRUCTIONS[1]));
    if (d.affectionBoost !== false) {
      lines.push('- 【状态栏好感宽松涨分护航】：若当前预设包含好感度/心动值等数值模块，请完全遵循预设自身的宽松攻略规则——面对日常温馨互动、默契交锋或情绪拉扯时积极大方给予正向数值增长，严禁抠门压分、卡死上限或停滞不涨！');
    }
    if (d.actionLock === 'substantive') {
      lines.push('- 【防口头挡刀复读机铁律】：面对矛盾或追妻赎罪情境，角色必须做出有实质代价的偏执护短或破局行动！严禁站在原地当道德复读机、严禁空喊“冲我来/杀了我/不碰你/一起死”等逃避式口号！');
    }
  }
  if (mods.userNote !== false && (d.userNote?.attitude || d.userNote?.bottomLine)) {
    lines.push('### 三、【User当前扮演姿态（仅约束角色勿开天眼读心，不影响角色对User自身好感度数值的正常上涨）】');
    if (d.userNote.attitude) lines.push('- User当前真实心境分寸：' + d.userNote.attitude);
    if (d.userNote.bottomLine) lines.push('- User人设与互动底线：' + d.userNote.bottomLine);
  }
  if (mods.secret !== false) {
    lines.push('### 四、【暗线/伏笔推进器与防吃书物理铁律】');
    lines.push('- ' + (HE.SECRET_GEAR_INSTRUCTIONS[d.secretGear] || HE.SECRET_GEAR_INSTRUCTIONS[2]));
    if (d.secretGear >= 2 && d.secretLedger?.truthAndMask) lines.push('- 导演暗线底牌(未到4档严禁角色开天眼说破)：' + d.secretLedger.truthAndMask);
    if (d.secretLedger?.charClues) lines.push('- 当前已铺垫线索与进度：' + d.secretLedger.charClues);
    if (d.secretLedger?.hardFacts) lines.push('- 【不可逆物理/战力上限/已痊愈伤病黑名单(严禁违背或乱编旧伤复发卖惨)】：' + d.secretLedger.hardFacts);
  }
  if (mods.snapshot !== false) {
    const activeTodos = (d.todoList || []).filter(t => t && !t.done && t.text).map(t => t.text);
    if (alsoIncludeFullSnapshot) {
      const hasSnap = d.snapshot?.sceneBridge || d.snapshot?.attireAndBody || d.snapshot?.itemsAndTodos || activeTodos.length;
      if (hasSnap) {
        lines.push('### 五、【当时情况·切口现场快照与未完约定】');
        if (d.snapshot?.sceneBridge) lines.push('- 切口场景与情绪余温：' + d.snapshot.sceneBridge);
        if (d.snapshot?.attireAndBody) lines.push('- 当下衣着与真实身体微状态：' + d.snapshot.attireAndBody);
        if (d.snapshot?.itemsAndTodos) lines.push('- 随身关键道具与信物：' + d.snapshot.itemsAndTodos);
        if (activeTodos.length) lines.push('- 尚未兑现的重要约定/长线Flag：' + activeTodos.join('；'));
      }
    } else if (activeTodos.length) {
      lines.push('### 五、【尚未兑现的重要约定与长线Flag（请留意伏笔与兑现时机）】\n- ' + activeTodos.join('；'));
    }
  }
  if (!lines.length) return '';
  return `<heart_echo_live_state>\n${lines.join('\n')}\n</heart_echo_live_state>`;
};

HE.buildSummaryReferenceBlock = function (d, includeOldActs) {
  const cloned = Object.assign({}, d, { sendModules: Object.assign({}, d.sendModules, { acts: !!includeOldActs }) });
  const baseRef = HE.buildFormattedPromptBlock(cloned, false, false);
  const activeTodos = (d.todoList || []).filter(t => t && !t.done && t.text).map(t => t.text);
  const todoRef = activeTodos.length
    ? `\n\n【当前既有待兑现约定清单（若本段已兑现请填入 todosUpdate.complete 自动归档）】\n` + activeTodos.map((t, i) => `${i + 1}. ${t}`).join('\n')
    : '\n\n【当前既有待兑现约定清单】：暂无';
  const curFbs = (d.flashbacks || []).filter(f => f && f.content).map((f, i) => `${i + 1}. [${f.charName || '角色'} | 触发词:${f.keywords}] ${f.content}`);
  const fbRef = curFbs.length
    ? `\n\n【当前既有条件反射闪回库（已有同类项切勿重复生成；仅在本段出现全新下意识反应时填入 flashbacksUpdate）】\n` + curFbs.join('\n')
    : '\n\n【当前既有条件反射闪回库】：暂无';
  return baseRef + todoRef + fbRef;
};

HE.buildFormattedPromptBlock = function (d, forFloorDetails, onlyActsForHybridFloor) {
  const mods = d.sendModules || { acts: true, mind: true, userNote: true, secret: true, snapshot: true };
  const lines = [];
  if (forFloorDetails) {
    lines.push(HE.FLOOR_MARK);
    lines.push(`<details><summary>心语回响 · ${onlyActsForHybridFloor ? '分幕故事卷宗（状态档位由后台实时喂给AI）' : '记忆与心智锚点档案'}</summary><br>`);
  } else {
    lines.push('<heart_echo_memory>');
    lines.push('【系统护栏：若上文存在第0楼开场白，第0楼仅作行文质感与文风参考，其初始时间线与初始低好感度已过去；当前真实时空、剧情进展与累计好感基准严格以本档案为准】');
  }
  const pickedActs = HE.getEffectiveActsForPrompt(d, !forFloorDetails);
  if (mods.acts !== false && pickedActs.length > 0) {
    lines.push('### 一、【阶段分幕剧情脉络（核心客观记忆与原话典藏）】');
    pickedActs.forEach(({ act, idx }) => {
      const flTag = HE.formatActFloorBadgeText(act);
      lines.push(`- [第${idx + 1}幕${flTag ? ' (' + flTag + ')' : ''} · ${act.title || '阶段记录'}]：${act.summary}`);
    });
  }
  if (!onlyActsForHybridFloor) {
    const dynRaw = HE.buildDynamicControlBlock(d, !forFloorDetails, true)
      .replace('<heart_echo_live_state>\n', '')
      .replace('\n</heart_echo_live_state>', '');
    if (dynRaw) lines.push(dynRaw);
    if (mods.snapshot !== false && d.npcs) lines.push('- 重要配角/NPC名册：' + d.npcs);
  } else {
    if (mods.snapshot !== false && (d.snapshot?.sceneBridge || d.snapshot?.attireAndBody || d.snapshot?.itemsAndTodos)) {
      lines.push('### 附一、【本阶段截止切口快照】');
      if (d.snapshot?.sceneBridge) lines.push('- 切口场景：' + d.snapshot.sceneBridge);
      if (d.snapshot?.attireAndBody) lines.push('- 衣着与身体状态：' + d.snapshot.attireAndBody);
      if (d.snapshot?.itemsAndTodos) lines.push('- 随身关键道具与信物：' + d.snapshot.itemsAndTodos);
    }
    if (mods.snapshot !== false && d.npcs) lines.push('### 附二、【重要配角与 NPC 名册】\n' + d.npcs);
  }
  lines.push(forFloorDetails ? '</details>' : '</heart_echo_memory>');
  return forFloorDetails ? lines.join('<br>\n') : lines.join('\n');
};

HE.computeEffectivePayloadPreview = function (d) {
  const ctx = HE.getCtx();
  const hasVisFloor = HE.isValidActiveChat() && HE.hasVisibleFloorSummary(ctx.chat || []);
  if (d.injectMode === 'none') return { modeDesc: '只存仓库不发给AI（0 Token 消耗）', totalTokens: 0, previewText: '（当前处于「只存仓库不发给AI」模式，0 Token 消耗）' };
  if (d.injectMode === 'floor') {
    if (hasVisFloor) {
      const vFloors = HE.findMountedSummaryFloors().filter(i => ctx.chat[i] && !ctx.chat[i].is_system);
      const combinedFloors = vFloors.map(fIdx => `【聊天第 ${fIdx} 楼挂载内容】：\n` + String(ctx.chat[fIdx]?.mes || '')).join('\n\n');
      return { modeDesc: `传统插楼生效中（共 ${vFloors.length} 处可见总结楼）`, totalTokens: HE.estimateTokenCount(combinedFloors), previewText: combinedFloors };
    }
    const macro = HE.buildMacroArchiveBlock(d, true), dyn = HE.buildDynamicControlBlock(d, true, false);
    return { modeDesc: '旧总结楼已隐藏/未插 · 自动由后台按时间序接管中', totalTokens: HE.estimateTokenCount(macro + '\n' + dyn), previewText: [macro, dyn].filter(Boolean).join('\n\n====================\n\n') || '（当前档案为空）' };
  }
  if (d.injectMode === 'hybrid') {
    if (hasVisFloor) {
      const vFloors = HE.findMountedSummaryFloors().filter(i => ctx.chat[i] && !ctx.chat[i].is_system);
      const combinedFloors = vFloors.map(fIdx => `【第 ${fIdx} 楼故事卷宗】：\n` + String(ctx.chat[fIdx]?.mes || '')).join('\n\n');
      const wokeOnly = HE.getEffectiveActsForPrompt(d, true).filter(x => x.woke);
      const wokeStr = wokeOnly.length ? '【当轮关键词临时唤醒的休眠旧幕】\n' + wokeOnly.map(w => `- [第${w.idx + 1}幕 · ${w.act.title}]：${w.act.summary}`).join('\n') + '\n\n' : '';
      const dyn = HE.buildDynamicControlBlock(d, true, false);
      return { modeDesc: `故事插在楼层(共${vFloors.length}处) + 实时心智档位后台喂给AI`, totalTokens: HE.estimateTokenCount(combinedFloors + '\n' + wokeStr + dyn), previewText: `${combinedFloors}\n\n====================\n\n${wokeStr}【后台实时心智与档位】\n${dyn || '（无）'}` };
    }
    const macro = HE.buildMacroArchiveBlock(d, true), dyn = HE.buildDynamicControlBlock(d, true, false);
    return { modeDesc: '故事插楼+状态后台喂（当前未插可见楼层，暂由后台全量接管）', totalTokens: HE.estimateTokenCount(macro + '\n' + dyn), previewText: [macro, dyn].filter(Boolean).join('\n\n====================\n\n') || '（当前档案为空）' };
  }
  const macro = HE.buildMacroArchiveBlock(d, true), dyn = HE.buildDynamicControlBlock(d, true, false);
  return { modeDesc: '全后台隐形喂AI生效中（严格按过往->新对话时间序排列）', totalTokens: HE.estimateTokenCount(macro + '\n' + dyn), previewText: [macro, dyn].filter(Boolean).join('\n\n====================\n\n') || '（当前档案为空）' };
};

HE.invalidateMountedCache = function () { HE.state.mountedCache.len = -1; };

HE.findMountedSummaryFloors = function () {
  if (!HE.isValidActiveChat()) return [];
  const ctx = HE.getCtx(), chat = ctx.chat || [], mc = HE.state.mountedCache;
  const lastRef = chat.length ? chat[chat.length - 1] : null;
  if (mc.chatId === ctx.chatId && mc.len === chat.length && mc.lastMesRef === lastRef) return mc.indices;
  const indices = [];
  for (let i = 0; i < chat.length; i++) {
    if (chat[i] && String(chat[i].mes || chat[i].content || '').includes(HE.FLOOR_MARK)) indices.push(i);
  }
  HE.state.mountedCache = { chatId: ctx.chatId, len: chat.length, lastMesRef: lastRef, indices };
  return indices;
};

HE.hasVisibleFloorSummary = function (chatArr) { return HE.findMountedSummaryFloors().some(idx => chatArr[idx] && !chatArr[idx].is_system); };

HE.syncSingleFloorDomText = function (floorIdx, htmlContent) {
  try {
    const ctx = HE.getCtx();
    const mesEl = document.querySelector(`#chat .mes[mesid="${floorIdx}"] .mes_text`);
    if (mesEl) {
      mesEl.innerHTML = typeof ctx.messageFormatting === 'function'
        ? ctx.messageFormatting(htmlContent, ctx.chat?.[floorIdx]?.name || HE.PLUGIN_NAME, false, false, floorIdx)
        : htmlContent;
    }
    if (Array.isArray(ctx.chat?.[floorIdx]?.swipes)) {
      const cntEl = document.querySelector(`#chat .mes[mesid="${floorIdx}"] .swipes-counter`);
      if (cntEl) cntEl.textContent = `${(ctx.chat[floorIdx].swipe_id || 0) + 1}/${ctx.chat[floorIdx].swipes.length}`;
    }
  } catch (_) {}
};

HE.removeSingleFloorDom = function (floorIdx) {
  try {
    document.querySelector(`#chat .mes[mesid="${floorIdx}"]`)?.remove();
    document.querySelectorAll('#chat .mes[mesid]').forEach(el => {
      const id = parseInt(el.getAttribute('mesid'), 10);
      if (!isNaN(id) && id > floorIdx) el.setAttribute('mesid', String(id - 1));
    });
  } catch (_) {}
};

HE.insertMessageAtPositionSafe = function (insertIdx, msgObj) {
  const ctx = HE.getCtx(), chat = ctx.chat, isAtEnd = insertIdx >= chat.length;
  chat.splice(insertIdx, 0, msgObj);
  HE.invalidateMountedCache();
  try {
    if (typeof ctx.addOneMessage === 'function') {
      ctx.addOneMessage(msgObj);
      if (!isAtEnd) {
        const allDom = document.querySelectorAll('#chat .mes');
        const newlyAdded = allDom[allDom.length - 1];
        const anchorDom = document.querySelector(`#chat .mes[mesid="${insertIdx}"]`);
        if (newlyAdded && anchorDom && newlyAdded !== anchorDom) {
          anchorDom.parentNode.insertBefore(newlyAdded, anchorDom);
          document.querySelectorAll('#chat .mes').forEach((el, idx) => el.setAttribute('mesid', String(idx)));
        }
      }
    }
  } catch (_) {}
};

// =========================================================================
// 预设与世界书瞬读引擎
// =========================================================================

HE.getStHeaders = function () {
  const ctx = HE.getCtx();
  if (typeof ctx.getRequestHeaders === 'function') return ctx.getRequestHeaders();
  const headers = { 'Content-Type': 'application/json' };
  if (window.token) headers['X-CSRF-Token'] = window.token;
  return headers;
};

HE.getFastPresetNamesList = function () {
  const names = [], seen = new Set();
  const add = n => {
    const clean = String(n || '').trim();
    if (clean && !seen.has(clean) && !clean.includes('---') && clean !== 'None') { seen.add(clean); names.push(clean); }
  };
  const curSel = document.querySelector('#settings_preset_openai option:checked');
  if (curSel) add(curSel.textContent || curSel.value);
  document.querySelectorAll('#settings_preset_openai option').forEach(opt => add(opt.textContent || opt.value));
  if (window.openai_setting_names && typeof window.openai_setting_names === 'object') Object.keys(window.openai_setting_names).forEach(add);
  if (!names.length) add('当前使用中的预设');
  return { names, activeName: names[0] || '' };
};

HE.fetchPromptsOfSinglePreset = async function (presetName, isCurrentActive) {
  const formatPrompts = arr => (Array.isArray(arr) ? arr : [])
    .filter(p => p && p.content && String(p.content).trim().length > 6)
    .map(p => ({ name: p.name || p.identifier || '未命名条目', content: String(p.content).trim() }));
  if (isCurrentActive) {
    const curOai = window.oai_settings || HE.getCtx().chatCompletionSettings;
    if (Array.isArray(curOai?.prompts) && curOai.prompts.length) return formatPrompts(curOai.prompts);
  }
  try {
    const idx = window.openai_setting_names?.[presetName];
    if (idx !== undefined && window.openai_settings?.[idx]?.prompts) return formatPrompts(window.openai_settings[idx].prompts);
  } catch (_) {}
  try {
    const pm = HE.getCtx().getPresetManager?.('openai');
    if (pm && typeof pm.getCompletionPresetByName === 'function') {
      const pObj = await pm.getCompletionPresetByName(presetName);
      if (pObj?.prompts) return formatPrompts(pObj.prompts);
    }
  } catch (_) {}
  for (const ep of [
    { url: '/api/presets/get', body: { name: presetName, apiId: 'openai' } },
    { url: '/api/presets/get', body: { name: presetName, preset_manager: 'openai' } },
    { url: '/api/settings/get_preset', body: { name: presetName } }
  ]) {
    try {
      const res = await fetch(ep.url, { method: 'POST', headers: HE.getStHeaders(), body: JSON.stringify(ep.body) });
      if (!res.ok) continue;
      const data = await res.json();
      const list = data?.prompts || data?.preset?.prompts;
      if (Array.isArray(list) && list.length) return formatPrompts(list);
    } catch (_) {}
  }
  return formatPrompts((window.oai_settings || HE.getCtx().chatCompletionSettings)?.prompts);
};

HE.getFastWorldBookNamesList = function () {
  const names = new Set();
  if (Array.isArray(window.world_names)) window.world_names.forEach(n => n && names.add(String(n).trim()));
  document.querySelectorAll('#world_editor_select option, #character_world option, #world_info option').forEach(opt => {
    const v = (opt.textContent || opt.value || '').trim();
    if (v && v !== 'None' && !v.includes('---') && !v.includes('选择') && !/^\d+$/.test(v)) names.add(v);
  });
  return Array.from(names);
};

HE.fetchEntriesOfWorldBook = async function (worldName) {
  if (!worldName) return [];
  try {
    const res = await fetch('/api/worldinfo/get', { method: 'POST', headers: HE.getStHeaders(), body: JSON.stringify({ name: worldName }) });
    if (!res.ok) return [];
    const data = await res.json();
    return Object.values(data?.entries || {})
      .filter(e => e && e.content && String(e.content).trim().length > 0)
      .sort((a, b) => (Number(a.order) || 100) - (Number(b.order) || 100))
      .map(e => ({
        uid: String(e.uid ?? Math.random()),
        name: e.comment || (Array.isArray(e.key) && e.key.length ? e.key.join(', ') : `条目 #${e.uid ?? 0}`),
        disabled: !!e.disable,
        content: String(e.content).trim()
      }));
  } catch (_) { return []; }
};

HE.getCharacterBoundWorldBook = function () {
  try {
    const ctx = HE.getCtx();
    const ch = ctx.characters?.[ctx.characterId];
    return ch?.data?.extensions?.world || document.querySelector('#character_world')?.selectedOptions?.item(0)?.text?.trim() || '';
  } catch (_) { return ''; }
};

HE.injectIntoExistingWorldBook = async function (worldName, contentText, entryTitle, isConstant, keywordsStr, overwriteSame) {
  try {
    const resGet = await fetch('/api/worldinfo/get', { method: 'POST', headers: HE.getStHeaders(), body: JSON.stringify({ name: worldName }) });
    if (!resGet.ok) throw new Error('HTTP ' + resGet.status);
    const worldData = await resGet.json();
    worldData.entries = worldData.entries || {};
    const keysArr = String(keywordsStr || '记忆,回响').split(/[,，\s]+/).map(s => s.trim()).filter(Boolean);
    let targetKey = null;
    if (overwriteSame) {
      for (const [k, ent] of Object.entries(worldData.entries)) {
        if (ent && String(ent.comment || '').includes('[心语回响]')) { targetKey = k; break; }
      }
    }
    if (targetKey !== null) {
      const ent = worldData.entries[targetKey];
      ent.comment = entryTitle; ent.content = contentText; ent.constant = !!isConstant; ent.key = keysArr; ent.disable = false;
    } else {
      const existingUids = Object.values(worldData.entries).map(e => Number(e?.uid) || 0);
      const nextUid = existingUids.length ? Math.max(...existingUids) + 1 : 0;
      worldData.entries[String(nextUid)] = {
        uid: nextUid, key: keysArr, keysecondary: [], comment: entryTitle, content: contentText,
        constant: !!isConstant, selective: false, order: 100, position: 0, disable: false,
        excludeRecursion: true, probability: 100, useProbability: true
      };
    }
    const resSave = await fetch('/api/worldinfo/edit', { method: 'POST', headers: HE.getStHeaders(), body: JSON.stringify({ name: worldName, data: worldData }) });
    if (!resSave.ok) throw new Error('HTTP ' + resSave.status);
    return true;
  } catch (e) {
    HE.showErrorAlertModal?.('写入世界书', e.message || '世界书保存失败', '请确认目标世界书未被锁定。');
    return false;
  }
};

HE.downloadWorldBookJsonFile = function (charName, contentText) {
  const wbObj = { entries: { '0': { uid: 0, key: [charName || '记忆'], keysecondary: [], comment: `[心语回响] ${charName || '角色'} 长期记忆档案`, content: contentText, constant: true, selective: false, order: 100, position: 0, disable: false } } };
  const blob = new Blob([JSON.stringify(wbObj, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `心语回响_${charName || '记忆书'}_${Date.now()}.json`;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 300);
};

HE.runViaRealTavernPipeline = async function (metaInstructionText) {
  const ctx = HE.getCtx(), es = ctx.eventSource || window.eventSource, et = ctx.event_types || window.event_types;
  if (!HE.isValidActiveChat()) return null;
  const beforeLen = ctx.chat.length;
  const slashFn = ctx.executeSlashCommandsWithOptions || window.executeSlashCommandsWithOptions || window.executeSlashCommands;
  if (typeof slashFn === 'function' && es && et) {
    return new Promise(async resolve => {
      let settled = false;
      const finish = async capturedText => {
        if (settled) return;
        settled = true;
        cleanupListeners();
        while (ctx.chat.length > beforeLen) {
          const popIdx = ctx.chat.length - 1;
          ctx.chat.pop();
          HE.removeSingleFloorDom(popIdx);
        }
        resolve(HE.state.userAbortedCurrentTask ? null : capturedText);
      };
      const onRecv = () => {
        setTimeout(() => {
          if (ctx.chat.length > beforeLen) {
            const lastMsg = ctx.chat[ctx.chat.length - 1];
            if (lastMsg && !lastMsg.is_user) finish(String(lastMsg.mes || '').trim());
          }
        }, 350);
      };
      const timer = setTimeout(() => finish(null), 620000);
      function cleanupListeners() {
        clearTimeout(timer);
        try { es.removeListener?.(et.MESSAGE_RECEIVED, onRecv); } catch (_) {}
        try { es.off?.(et.MESSAGE_RECEIVED, onRecv); } catch (_) {}
      }
      if (et.MESSAGE_RECEIVED) es.on(et.MESSAGE_RECEIVED, onRecv);
      try {
        const escaped = metaInstructionText.replace(/\|/g, '\\|');
        await slashFn(`/send ${escaped} || /trigger`, { handleParserErrors: false });
      } catch (_) { finish(null); }
    });
  }
  return null;
};

// =========================================================================
// 600s SSE 流式自适应 LLM 引擎（完美支持 8000 字长篇无截断输出）
// =========================================================================

function isGatewayHtmlWebpage(txt, contentType) {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('text/html')) return true;
  const head = String(txt || '').trim().slice(0, 320).toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html') || (head.includes('<title>new api') && head.includes('<div id="root"'));
}

function mergePrefillWithoutDuplicate(prefillStr, bodyStr) {
  const p = String(prefillStr || '').trim(), b = String(bodyStr || '');
  if (!p) return b;
  if (b.trimStart().startsWith(p)) return b.trimStart();
  return p + b;
}

function sleepMs(ms) { return new Promise(r => setTimeout(r, ms)); }

HE.callCleanLLM = async function (systemPrompt, userContent, onStreamProgress, skipPrefill, taskLabel, minRequiredTokens) {
  const gs = HE.state.globalSettings;
  const label = taskLabel || 'AI 生成任务';
  const base = String(gs.baseUrl || '').trim().replace(/\/+$/, '');
  const key = String(gs.apiKey || '').trim();
  const model = String(gs.model || '').trim();
  if (!base || !key || !model) {
    HE.showErrorAlertModal?.(label, '未填写独立 API 配置', '请先打开面板 -> 切至【设置与预设】页签，填写完整的 API 地址、密钥与模型名称后再试。');
    return null;
  }
  HE.state.userAbortedCurrentTask = false;
  HE.setStatus(`正在请求：${label}...`);
  HE.syncAbortButtonsVisibility();

  const sysParts = [];
  if (gs.enableJailbreak && gs.jailbreakPrompt) sysParts.push(gs.jailbreakPrompt.trim());
  sysParts.push(systemPrompt);
  if (gs.enableExtraRef && gs.extraRefPrompt) sysParts.push('【附加预设与世界书参考要求】：\n' + gs.extraRefPrompt.trim());
  const postJbText = (gs.enablePostJailbreak && gs.postJailbreakPrompt && gs.postJailbreakPrompt.trim()) ? gs.postJailbreakPrompt.trim() : '';
  const mergedUserContent = postJbText ? `${userContent}\n\n[System Final Directive]\n${postJbText}` : userContent;

  const baseMessages = [
    { role: 'system', content: sysParts.join('\n\n') },
    { role: 'user', content: mergedUserContent }
  ];
  const configuredPrefill = (!skipPrefill && gs.enablePrefill && gs.prefillText) ? gs.prefillText.trim() : '';
  const configuredEffort = String(gs.reasoningEffort || '').trim();
  const userMaxTok = parseInt(gs.maxTokens, 10);
  // 若用户设置了较小的 maxTokens 但当前是 8000 字长篇任务，自动抬升或释放上限防腰斩
  const effectiveMaxTok = (!isNaN(userMaxTok) && userMaxTok > 0)
    ? Math.max(userMaxTok, minRequiredTokens || 0)
    : 0;
  const hasCustomMaxTok = effectiveMaxTok > 0;

  let primaryUrl = '', altUrl = '';
  if (/\/chat\/completions$/i.test(base)) primaryUrl = base;
  else if (/\/v\d+$/i.test(base)) primaryUrl = base + '/chat/completions';
  else { primaryUrl = base + '/v1/chat/completions'; altUrl = base + '/chat/completions'; }

  const targetPlans = [{ url: primaryUrl, prefill: configuredPrefill, effort: configuredEffort, sendMaxTok: hasCustomMaxTok, isRetry: false }];
  if (configuredPrefill || hasCustomMaxTok) targetPlans.push({ url: primaryUrl, prefill: '', effort: configuredEffort, sendMaxTok: false, isRetry: true, fast400: true });
  if (configuredEffort) targetPlans.push({ url: primaryUrl, prefill: '', effort: '', sendMaxTok: false, isRetry: true, fast400: true });
  else if (targetPlans.length === 1) targetPlans.push({ url: primaryUrl, prefill: '', effort: '', sendMaxTok: false, isRetry: true, fast400: false });
  if (altUrl) targetPlans.push({ url: altUrl, prefill: '', effort: '', sendMaxTok: false, isRetry: true, fast400: true });

  const timeoutMs = Math.max(30, parseInt(gs.timeoutSec, 10) || 600) * 1000;
  const useStream = gs.streamMode !== false;
  let shortErrCode = '网络或接口异常', lastHttpStatus = 0;
  const logItem = { time: new Date().toLocaleTimeString(), model, status: '请求中...', rawText: '', parsedObj: null, errorDetail: '' };

  for (let idx = 0; idx < targetPlans.length; idx++) {
    if (HE.state.userAbortedCurrentTask) break;
    const plan = targetPlans[idx];
    if (plan.isRetry) {
      HE.updateFabBusyBadge(true, '自适应重连');
      HE.setStatus(lastHttpStatus === 400 || lastHttpStatus === 422 ? '正在自动净身适配重连...' : '网关偶发抖动，正在重连...');
      await sleepMs((lastHttpStatus === 400 || lastHttpStatus === 422) && plan.fast400 ? 350 : 1200);
      if (HE.state.userAbortedCurrentTask) break;
    }
    const messages = plan.prefill ? [...baseMessages, { role: 'assistant', content: plan.prefill }] : [...baseMessages];
    const controller = new AbortController();
    HE.state.activeAbortController = controller;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const bodyPayload = { model, temperature: 0.80, stream: useStream, messages };
      if (plan.sendMaxTok && effectiveMaxTok > 0) bodyPayload.max_tokens = effectiveMaxTok;
      if (plan.effort) bodyPayload.reasoning_effort = plan.effort;
      const res = await fetch(plan.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal
      });
      lastHttpStatus = res.status;
      const respCT = res.headers?.get?.('content-type') || '';
      if (!res.ok) {
        clearTimeout(timer); HE.state.activeAbortController = null;
        let errBody = ''; try { errBody = await res.text(); } catch (_) {}
        const gotHtml = isGatewayHtmlWebpage(errBody, respCT);
        shortErrCode = `HTTP ${res.status}`;
        logItem.status = `HTTP ${res.status} 报错`;
        logItem.rawText = gotHtml ? `【反代网关返回了网页 (${plan.url})】\n` + errBody.slice(0, 600) : (errBody || `（HTTP ${res.status}）`);
        logItem.errorDetail = gotHtml ? `反代网关返回了 HTML 网页（HTTP ${res.status}），请确认地址末尾含 /v1。` : errBody.slice(0, 280);
        if (idx < targetPlans.length - 1 && [400, 404, 408, 422, 429, 500, 502, 503, 504, 520, 522, 524].includes(res.status)) continue;
        break;
      }
      if (respCT.toLowerCase().includes('text/html')) {
        const htmlSample = await res.text();
        clearTimeout(timer); HE.state.activeAbortController = null;
        shortErrCode = '反代返回了网页而非AI内容'; logItem.status = shortErrCode; logItem.rawText = htmlSample.slice(0, 800);
        if (idx < targetPlans.length - 1) continue;
        break;
      }
      if (useStream && res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '', streamedBody = '', reasoningBody = '', finishReason = '', rawFallbackSample = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunkTxt = decoder.decode(value, { stream: true });
          if (rawFallbackSample.length < 1500) rawFallbackSample += chunkTxt;
          buffer += chunkTxt;
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const ln of lines) {
            const trimmed = ln.trim();
            if (!trimmed) continue;
            if (!trimmed.startsWith('data:')) {
              if (trimmed.startsWith('{') && trimmed.includes('error')) logItem.errorDetail = trimmed.slice(0, 260);
              continue;
            }
            const dataStr = trimmed.slice(5).trim();
            if (dataStr === '[DONE]') continue;
            try {
              const j = JSON.parse(dataStr);
              if (j?.error) logItem.errorDetail = String(j.error.message || JSON.stringify(j.error)).slice(0, 260);
              if (j?.promptFeedback?.blockReason) finishReason = 'BLOCK:' + j.promptFeedback.blockReason;
              const ch0 = Array.isArray(j?.choices) ? j.choices[0] : null;
              if (ch0?.finish_reason) finishReason = ch0.finish_reason;
              const rDelta = ch0?.delta?.reasoning_content ?? ch0?.delta?.thinking ?? '';
              if (rDelta) { reasoningBody += rDelta; if (!streamedBody.length) HE.updateFabBusyBadge(true, `思${reasoningBody.length}`); }
              const delta = ch0?.delta?.content ?? ch0?.text ?? '';
              if (delta) { streamedBody += delta; if (typeof onStreamProgress === 'function') onStreamProgress(streamedBody.length); }
            } catch (_) {}
          }
        }
        clearTimeout(timer); HE.state.activeAbortController = null;
        if (isGatewayHtmlWebpage(rawFallbackSample, '')) {
          shortErrCode = '反代网关返回了HTML网页'; logItem.status = shortErrCode; logItem.rawText = rawFallbackSample.slice(0, 800);
          if (idx < targetPlans.length - 1) continue;
          break;
        }
        const finalText = streamedBody.trim() ? mergePrefillWithoutDuplicate(plan.prefill, streamedBody) : '';
        if (finalText) {
          logItem.status = `HTTP 200 流式完成 (${finalText.length}字)`;
          logItem.rawText = finalText;
          HE.pushDiagnosticLog(logItem);
          return { text: finalText, logRef: logItem };
        }
        if (idx < targetPlans.length - 1) continue;
        shortErrCode = finishReason ? `空正文(${finishReason})` : 'HTTP 200 但正文为空';
        logItem.status = shortErrCode;
        logItem.rawText = reasoningBody ? `【思考链】：\n${reasoningBody}` : (rawFallbackSample || '（空流）');
        break;
      } else {
        const rawTxt = await res.text();
        clearTimeout(timer); HE.state.activeAbortController = null;
        if (isGatewayHtmlWebpage(rawTxt, respCT)) {
          shortErrCode = '反代网关返回了HTML网页'; logItem.status = shortErrCode; logItem.rawText = rawTxt.slice(0, 800);
          if (idx < targetPlans.length - 1) continue;
          break;
        }
        let data = null; try { data = JSON.parse(rawTxt); } catch (_) {}
        if (data?.error) {
          shortErrCode = data.error.code || '接口错误'; logItem.status = String(data.error.message || shortErrCode); logItem.errorDetail = logItem.status; logItem.rawText = rawTxt.slice(0, 1200);
          if (idx < targetPlans.length - 1) continue;
          break;
        }
        const firstChoice = Array.isArray(data?.choices) ? data.choices[0] : null;
        const msgBody = firstChoice?.message?.content || '';
        if (msgBody && msgBody.trim()) {
          const content = mergePrefillWithoutDuplicate(plan.prefill, msgBody);
          logItem.status = `HTTP 200 完成`; logItem.rawText = content; HE.pushDiagnosticLog(logItem);
          return { text: content, logRef: logItem };
        }
        if (idx < targetPlans.length - 1) continue;
        shortErrCode = '正文为空'; logItem.status = 'HTTP 200 但正文为空'; logItem.rawText = rawTxt.slice(0, 1200);
        break;
      }
    } catch (e) {
      clearTimeout(timer); HE.state.activeAbortController = null;
      if (HE.state.userAbortedCurrentTask) { logItem.status = '用户手动停止'; HE.pushDiagnosticLog(logItem); return null; }
      const isTimeout = e?.name === 'AbortError';
      shortErrCode = isTimeout ? `请求超时(${Math.round(timeoutMs / 1000)}s)` : '网络连接中断';
      logItem.status = shortErrCode; logItem.errorDetail = String(e?.message || e);
      if (!isTimeout && idx < targetPlans.length - 1) continue;
      break;
    }
  }
  HE.pushDiagnosticLog(logItem);
  HE.setStatus('就绪');
  if (!HE.state.userAbortedCurrentTask) {
    HE.showErrorAlertModal?.(label, shortErrCode, logItem.errorDetail || '请点击「查看诊断源码」检查 API 返回详情。');
  }
  return null;
};

HE.stripModelReasoningBlocks = function (raw) {
  let s = String(raw || '');
  const r1 = new RegExp('\\x3cthink\\x3e[\\s\\S]*?\\x3c/think\\x3e', 'gi');
  const r2 = new RegExp('\\x3cthought\\x3e[\\s\\S]*?\\x3c/thought\\x3e', 'gi');
  const r3 = new RegExp('\\x3creasoning\\x3e[\\s\\S]*?\\x3c/reasoning\\x3e', 'gi');
  return s.replace(r1, '').replace(r2, '').replace(r3, '').replace(/```json/gi, '').replace(/```/g, '').trim();
};

HE.parseAiJson = function (rawText, logRef) {
  if (!rawText) return null;
  const cleaned = HE.stripModelReasoningBlocks(rawText);
  const b1 = cleaned.indexOf('{'), a1 = cleaned.indexOf('[');
  let isArr = false;
  if (a1 !== -1 && (b1 === -1 || a1 < b1)) isArr = true;
  const first = isArr ? a1 : b1, last = isArr ? cleaned.lastIndexOf(']') : cleaned.lastIndexOf('}');
  if (first === -1 || last <= first) {
    if (logRef) logRef.errorDetail = '未找到完整的 JSON 结构';
    return null;
  }
  const candidate = cleaned.slice(first, last + 1);
  try {
    const obj = JSON.parse(candidate);
    if (logRef) logRef.parsedObj = obj;
    return obj;
  } catch (_) {
    try {
      const obj2 = JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1'));
      if (logRef) logRef.parsedObj = obj2;
      return obj2;
    } catch (e2) {
      if (logRef) logRef.errorDetail = 'JSON 语法错误：' + e2.message;
      return null;
    }
  }
};

HE.getSpanRuleText = function (floorCount, extraNote, presentNames) {
  const modeHint = floorCount <= 35
    ? `【短跨度增量更新（共 ${floorCount} 楼）】：在 newAct.summary 完整记录本段剧情与 1~3 句原话台词，配好 keywords；推进角色个人主线 careerLine 与最新好感数值 affectionNote，保留所有 ★ 核心誓言锚点；自动捕捉 0~2 条条件反射。`
    : `【长跨度阶段大总结（共 ${floorCount} 楼）】：第一优先在 newAct.summary 详实完整记录本阶段故事脉络（含全部登场人物互动）与高光原话台词（绝不可留空！），提取 3~5 个专属 keywords；推进角色个人主线 careerLine 与最新好感数值 affectionNote，严格保留 ★ 免死心智锚点，自动更新待办与条件反射。`;
  return modeHint + `\n【当前在场主要角色名单】：${presentNames.join('、')}` + (extraNote ? '\n【用户额外润色叮嘱】：' + extraNote : '');
};

HE.salvageAffectionScoreFromRaw = function (rawStr) {
  const s = String(rawStr || '').replace(/<[^>]+>/g, ' ');
  const matches = [];
  const reg = new RegExp('(好感度?|爱意值?|心动值?|信任度?|羁绊值?|亲密度?|攻略度?|Affection|Favorability)\\s*[:：=】\\]\\|]?\\s*([+\\-]?\\d+(?:\\.\\d+)?(?:\\s*\\/\\s*\\d+|%)?)', 'gi');
  let m;
  while ((m = reg.exec(s)) !== null) {
    const kLabel = m[1] || '好感度', vVal = (m[2] || '').trim();
    if (vVal) matches.push(`${kLabel}: ${vVal}`);
    if (matches.length >= 4) break;
  }
  return Array.from(new Set(matches)).join('；');
};

HE.scanLatestAffectionInActiveChat = function () {
  if (!HE.isValidActiveChat()) return '';
  const chat = HE.getCtx().chat || [];
  for (let i = chat.length - 1; i >= Math.max(0, chat.length - 15); i--) {
    const m = chat[i];
    if (!m || m.is_user || HE.isSummaryFloorMessage(m)) continue;
    const hit = HE.salvageAffectionScoreFromRaw(m.mes || m.content || '');
    if (hit) return `${hit}（抓自第${i}楼）`;
  }
  return '';
};

HE.stripBlacklistedXmlTags = function (rawStr) {
  const gs = HE.state.globalSettings;
  let s = String(rawStr || '');
  if (!s || gs.enableCleanTags === false) return s;
  const tagNames = String(gs.cleanTags || HE.DEFAULT_CLEAN_TAGS)
    .split(/[,，、|\s]+/)
    .map(t => t.replace(/[<>/]/g, '').trim())
    .filter(Boolean);
  for (const tag of tagNames) {
    const esc = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const reg = new RegExp('<' + esc + '(?:\\s[^>]*)?>[\\s\\S]*?<\\/' + esc + '>', 'gi');
    s = s.replace(reg, '');
  }
  return s.replace(/<!--[\s\S]*?-->/g, '').replace(/\n{3,}/g, '\n\n').trim();
};

HE.extractChatSliceText = function (startFloor, endFloor, skipSpec) {
  if (!HE.isValidActiveChat()) return { text: '', count: 0, actualStart: 0, actualEnd: 0, latestScoreHint: '' };
  const ctx = HE.getCtx(), chat = ctx.chat || [];
  if (!chat.length) return { text: '', count: 0, actualStart: 0, actualEnd: 0, latestScoreHint: '' };
  const s = Math.max(0, parseInt(startFloor, 10) || 0);
  const e = Math.min(chat.length - 1, isNaN(parseInt(endFloor, 10)) ? chat.length - 1 : parseInt(endFloor, 10));
  const skipSet = new Set();
  if (skipSpec) {
    String(skipSpec).split(/[,，\s]+/).forEach(part => {
      if (part.includes('-')) {
        const [a, b] = part.split('-').map(n => parseInt(n, 10));
        if (!isNaN(a) && !isNaN(b)) for (let k = Math.min(a, b); k <= Math.max(a, b); k++) skipSet.add(k);
      } else {
        const n = parseInt(part, 10);
        if (!isNaN(n)) skipSet.add(n);
      }
    });
  }
  const picked = [];
  let latestScoreHint = '';
  for (let i = s; i <= e; i++) {
    if (skipSet.has(i)) continue;
    const m = chat[i];
    if (!m || m.is_system) continue;
    const rawMsg = String(m.mes || m.content || '').replace(HE.FLOOR_MARK, '').trim();
    if (!rawMsg) continue;
    const isSumMsg = HE.isSummaryFloorMessage(m);
    if (!m.is_user && !isSumMsg) {
      const salvaged = HE.salvageAffectionScoreFromRaw(rawMsg);
      if (salvaged) latestScoreHint = `第${i}楼状态栏最新累计数值：${salvaged}`;
    }
    const cleaned = (!m.is_user && !isSumMsg) ? HE.stripBlacklistedXmlTags(rawMsg) : rawMsg;
    const finalTxt = cleaned || rawMsg;
    const speaker = isSumMsg ? '阶段总结档案(过往背景与状态记录)' : (m.is_user ? `玩家(${ctx.name1 || 'User'})` : `角色(${m.name || ctx.name2 || 'Char'})`);
    picked.push(`【第${i}楼 · ${speaker}】\n${finalTxt}`);
  }
  if (latestScoreHint && picked.length) {
    picked.push(`【系统自动打捞的状态栏最新累计数值（请原样继承至 characterMinds.affectionNote，严禁重置清零！）】\n${latestScoreHint}`);
  }
  return { text: picked.join('\n\n'), count: picked.length, actualStart: s, actualEnd: e, latestScoreHint };
};

})();
