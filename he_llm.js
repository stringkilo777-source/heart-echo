(function () {
'use strict';

const HE = window.HeartEchoCore = window.HeartEchoCore || {};

// 核心调度：根治跨窗游标乱跳，引入语义游标锁
HE.computeCleanNextStartFloor = function (d) {
    // 强制绑定当前窗口的 chatId 作为查找索引
    const ctx = HE.getCtx();
    const currentChatId = ctx.chatId;
    
    // 如果游标记录的是别的 chatId，或者未记录，重置为 0
    if (!d.cursorMap || d.cursorMap.chatId !== currentChatId) {
        return 0;
    }
    return d.cursorMap.lastFloor + 1;
};

// 记录当前窗口的总结进度
HE.updateSummaryCursor = function (d, floorIdx) {
    const ctx = HE.getCtx();
    d.cursorMap = {
        chatId: ctx.chatId,
        lastFloor: floorIdx,
        timestamp: Date.now()
    };
    d.lastSummarizedFloor = floorIdx;
};

// 为每幕增加楼层标签（视觉映射）
HE.attachFloorLabelToAct = function (act, startFloor, endFloor) {
    act.floorRange = { start: startFloor, end: endFloor };
    act.displayLabel = `#${startFloor}~#${endFloor}`;
};

// 语义调度引擎：在发给 AI 前，自动识别当前窗口的上下文楼层段落
HE.extractChatSliceText = function (reqStart, reqEnd, skipRaw) {
    const ctx = HE.getCtx();
    const chat = ctx.chat || [];
    
    let start = parseInt(reqStart, 10);
    let end = parseInt(reqEnd, 10);
    
    // 智能兜底：如果未指定，自动寻找未总结过的新楼层
    if (isNaN(start)) start = 0;
    if (isNaN(end)) end = chat.length - 1;
    
    const skipList = HE.parseSkipFloors(skipRaw);
    let textArr = [];
    let actualStart = -1;
    let actualEnd = -1;
    let count = 0;

    for (let i = start; i <= end; i++) {
        if (!chat[i] || chat[i].is_system || skipList.has(i) || HE.isSummaryFloorMessage(chat[i])) continue;
        
        const msg = chat[i].mes || chat[i].content || '';
        textArr.push(`[楼层 #${i}] ${chat[i].name || 'User'}: ${msg}`);
        
        if (actualStart === -1) actualStart = i;
        actualEnd = i;
        count++;
    }

    return { 
        text: textArr.join('\n\n'), 
        count, 
        actualStart, 
        actualEnd,
        latestScoreHint: HE.scanLatestAffectionInActiveChat()
    };
};

// 自动识别哪些楼层是“总结楼”（防重复嵌套）
HE.isSummaryFloorMessage = function (msg) {
    const content = msg.mes || msg.content || '';
    return content.includes(HE.FLOOR_MARK) || content.includes('【心语回响】');
};

// 跨分支记忆一键搬运逻辑（新增）
HE.copyBranchMemoryToCurrent = async function (sourceBranchData) {
    const d = HE.getWorkingData();
    // 备份当前时光机
    HE.pushHistorySnapshot(d, '分支覆盖前备份');
    
    // 深度合并逻辑：保留当前窗口的 User 设定，覆盖角色心智与分幕
    d.profiles = JSON.parse(JSON.stringify(sourceBranchData.profiles));
    d.acts = JSON.parse(JSON.stringify(sourceBranchData.acts));
    d.mindTimeline = JSON.parse(JSON.stringify(sourceBranchData.mindTimeline));
    d.snapshot = JSON.parse(JSON.stringify(sourceBranchData.snapshot));
    
    await HE.saveWorkingData();
    HE.showToast('分支记忆已覆盖至当前窗口', 'ok');
    HE.renderedTabsSet.clear();
};

HE.parseSkipFloors = function (raw) {
    const set = new Set();
    if (!raw) return set;
    raw.split(',').forEach(part => {
        if (part.includes('-')) {
            const [s, e] = part.split('-').map(n => parseInt(n, 10));
            for (let i = s; i <= e; i++) set.add(i);
        } else {
            set.add(parseInt(part, 10));
        }
    });
    return set;
};

// 智能打捞：哪怕没手动总结，AI 也能感知到这一楼有好感度变动
HE.scanLatestAffectionInActiveChat = function () {
    const ctx = HE.getCtx();
    const chat = ctx.chat || [];
    for (let i = chat.length - 1; i >= Math.max(0, chat.length - 15); i--) {
        const msg = chat[i].mes || chat[i].content || '';
        const m = msg.match(/(好感度|爱意值|关系值)[:：\s]*(\d+[\d\.]*)/i);
        if (m) return `${m[1]} ${m[2]}`;
    }
    return null;
};

console.log('[HeartEcho] LLM Scheduling Engine v1.8.9 Ready.');
})();
