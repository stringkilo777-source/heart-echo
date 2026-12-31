(function () {
'use strict';

// =========================================================================
// HeartEcho v1.9.5 模块 4/5：he_theater.js（上篇 · Web Worker 独立线程 + 55fps稳帧防顿挫版）
// =========================================================================

const HE = window.HeartEchoCore = window.HeartEchoCore || {};

// =========================================================================
// 一、Web Worker + OffscreenCanvas 独立后台线程粒子引擎（含高刷屏 55fps 稳帧器，彻底告别显卡降频微顿）
// =========================================================================

const fxState = {
  worker: null,
  workerFailed: false,
  transferredCv: null,
  bootRaf: 0,
  fbRaf: 0,
  fbLastTs: 0,
  fbParts: [],
  mode: 'off'
};

function fxWorkerKernel() {
  let cv = null, ctx = null, rafId = 0, lastTs = 0;
  let mode = 'off', w = 520, h = 680, wind = 0;
  let parts = [], sprites = [];
  const spriteCache = new Map();

  function hexRgba(hex, a) {
    const clean = String(hex || '#c44967').replace('#', '').trim();
    const full = clean.length === 3 ? clean.split('').map(ch => ch + ch).join('') : clean;
    const n = parseInt(full, 16) || 0xc44967;
    const alpha = Math.max(0, Math.min(1, a)).toFixed(3);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
  }

  function makeOffSprite(sz, fn) {
    const oc = new OffscreenCanvas(sz, sz);
    const g = oc.getContext('2d');
    g.imageSmoothingEnabled = true;
    fn(g, sz);
    return oc;
  }

  function getSprites(m, accentHex, isDark) {
    const key = m + '_' + accentHex + '_' + (isDark ? '1' : '0');
    if (spriteCache.has(key)) return spriteCache.get(key);
    let list = [];

    if (m === 'petals') {
      list = [
        { bend: 0.0, notch: 0.72, wid: 0.82, soft: false },
        { bend: 0.16, notch: 0.66, wid: 0.74, soft: false },
        { bend: -0.14, notch: 0.76, wid: 0.88, soft: false },
        { bend: 0.08, notch: 0.70, wid: 0.86, soft: true }
      ].map(v => makeOffSprite(68, (g, s) => {
        const r = 21, bx = r * v.bend;
        g.translate(s / 2, s / 2);
        if (v.soft && 'filter' in g) { try { g.filter = 'blur(2.8px)'; } catch (_) {} }
        g.beginPath();
        g.moveTo(bx * 0.3, r);
        g.bezierCurveTo(-r * v.wid + bx, r * 0.44, -r * (v.wid + 0.1) + bx, -r * 0.56, -r * 0.24 + bx, -r);
        g.quadraticCurveTo(bx, -r * v.notch, r * 0.24 + bx, -r);
        g.bezierCurveTo(r * (v.wid + 0.1) + bx, -r * 0.56, r * v.wid + bx, r * 0.44, bx * 0.3, r);
        g.closePath();
        const gr = g.createRadialGradient(bx * 0.3, r * 0.62, r * 0.06, bx * 0.2, -r * 0.1, r * 1.55);
        gr.addColorStop(0, hexRgba(accentHex, isDark ? 0.88 : 0.76));
        gr.addColorStop(0.5, isDark ? 'rgba(255,224,234,0.58)' : hexRgba(accentHex, 0.36));
        gr.addColorStop(1, 'rgba(255,246,249,0.12)');
        g.fillStyle = gr; g.fill();
        if (!v.soft) {
          g.strokeStyle = isDark ? 'rgba(255,245,248,0.26)' : 'rgba(255,255,255,0.52)';
          g.lineWidth = 0.75; g.stroke();
          g.beginPath();
          g.moveTo(bx * 0.3, r * 0.76); g.quadraticCurveTo(-r * 0.14 + bx, 0, -r * 0.18 + bx, -r * 0.54);
          g.moveTo(bx * 0.3, r * 0.76); g.quadraticCurveTo(r * 0.14 + bx, 0, r * 0.18 + bx, -r * 0.54);
          g.strokeStyle = isDark ? 'rgba(255,240,245,0.16)' : 'rgba(255,255,255,0.38)';
          g.lineWidth = 0.6; g.stroke();
        }
      }));
    } else if (m === 'bigsnow') {
      const far = makeOffSprite(32, (g, s) => {
        const gr = g.createRadialGradient(s / 2, s / 2, 0.5, s / 2, s / 2, 11);
        gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.55, 'rgba(246,250,255,0.55)'); gr.addColorStop(1, 'rgba(240,246,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(s / 2, s / 2, 11, 0, Math.PI * 2); g.fill();
      });
      const mid = makeOffSprite(68, (g, s) => {
        g.translate(s / 2, s / 2);
        if (!isDark) {
          const sh = g.createRadialGradient(0, 2, 2, 0, 2, 23);
          sh.addColorStop(0, 'rgba(86,102,124,0.24)'); sh.addColorStop(1, 'rgba(86,102,124,0)');
          g.fillStyle = sh; g.beginPath(); g.arc(0, 2, 23, 0, Math.PI * 2); g.fill();
        }
        [[0, 0, 16], [-5, -3.2, 11.5], [5.5, -2.2, 11], [1, 5, 11.5]].forEach(([lx, ly, lr], idx) => {
          const gr = g.createRadialGradient(lx - 1.5, ly - 1.5, 1, lx, ly, lr);
          gr.addColorStop(0, idx === 0 ? 'rgba(255,255,255,0.98)' : 'rgba(255,255,255,0.76)');
          gr.addColorStop(0.55, 'rgba(248,252,255,0.52)'); gr.addColorStop(1, 'rgba(245,250,255,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(lx, ly, lr, 0, Math.PI * 2); g.fill();
        });
      });
      const near = makeOffSprite(72, (g, s) => {
        const gr = g.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, 30);
        gr.addColorStop(0, isDark ? 'rgba(255,255,255,0.50)' : 'rgba(255,255,255,0.70)');
        gr.addColorStop(0.5, 'rgba(245,250,255,0.26)'); gr.addColorStop(1, 'rgba(240,246,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(s / 2, s / 2, 30, 0, Math.PI * 2); g.fill();
      });
      list = [far, mid, near];
    } else if (m === 'rain') {
      list = [makeOffSprite(64, g => {
        const gr = g.createLinearGradient(32, 4, 24, 58);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(0.75, isDark ? 'rgba(208,228,255,0.44)' : hexRgba(accentHex, 0.35));
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.strokeStyle = gr; g.lineWidth = 1.6; g.lineCap = 'round';
        g.beginPath(); g.moveTo(32, 4); g.lineTo(24, 58); g.stroke();
      })];
    } else {
      list = [makeOffSprite(44, (g, s) => {
        const gr = g.createRadialGradient(s / 2, s / 2, 0.5, s / 2, s / 2, 18);
        gr.addColorStop(0, isDark ? 'rgba(255,250,232,0.95)' : 'rgba(255,255,255,0.98)');
        gr.addColorStop(0.42, isDark ? 'rgba(255,232,185,0.42)' : hexRgba(accentHex, 0.26));
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(s / 2, s / 2, 18, 0, Math.PI * 2); g.fill();
      })];
    }

    if (spriteCache.size > 20) spriteCache.clear();
    spriteCache.set(key, list);
    return list;
  }

  function spawn(m, init, layerHint) {
    const layer = layerHint !== undefined ? layerHint : (Math.random() < 0.15 ? 2 : (Math.random() < 0.36 ? 0 : 1));
    const dSc = layer === 2 ? 1.82 : (layer === 0 ? 0.58 : 1.0);
    const vSc = layer === 2 ? 1.24 : (layer === 0 ? 0.64 : 1.0);
    if (m === 'petals') {
      return {
        layer, sp: layer === 2 ? 3 : Math.floor(Math.random() * 3),
        x: Math.random() * w, y: init ? Math.random() * h : -30,
        vx: (-0.20 + Math.random() * 0.70) * vSc, vy: (0.52 + Math.random() * 0.66) * vSc,
        sz: (18 + Math.random() * 10) * dSc, rot: Math.random() * 6.28, vRot: (Math.random() - 0.5) * 0.022,
        flip: Math.random() * 6.28, vFlip: 0.018 + Math.random() * 0.022, sway: Math.random() * 6.28,
        a: layer === 2 ? 0.42 : (layer === 0 ? 0.52 : 0.88)
      };
    }
    if (m === 'bigsnow') {
      return {
        layer, x: Math.random() * (w + 60) - 30, y: init ? Math.random() * h : -34,
        vx: (Math.random() - 0.5) * 0.34 * vSc, vy: (0.42 + Math.random() * 0.55) * vSc,
        sz: layer === 2 ? (34 + Math.random() * 14) : (layer === 0 ? (10 + Math.random() * 6) : (20 + Math.random() * 11)),
        sq: 0.76 + Math.random() * 0.24, rot: Math.random() * 6.28, vRot: (Math.random() - 0.5) * 0.012,
        sway: Math.random() * 6.28, amp: (0.36 + Math.random() * 0.44) * (layer === 0 ? 0.6 : 1.05),
        a: layer === 2 ? 0.64 : (layer === 0 ? 0.68 : 0.94)
      };
    }
    if (m === 'rain') {
      const far = Math.random() < 0.46;
      return {
        x: Math.random() * (w + 110) - 30, y: init ? Math.random() * h : -45,
        vx: far ? -0.95 : -1.55, vy: far ? (7.2 + Math.random() * 2.8) : (11.5 + Math.random() * 4.0),
        sz: far ? (24 + Math.random() * 11) : (40 + Math.random() * 18), a: far ? 0.48 : 0.84
      };
    }
    return {
      layer, x: Math.random() * w, y: init ? Math.random() * h : h + 16,
      vx: (Math.random() - 0.5) * 0.22, vy: -0.15 - Math.random() * 0.25,
      sz: (layer === 2 ? 26 : (layer === 0 ? 9 : 15)) * (0.82 + Math.random() * 0.42),
      ph: Math.random() * 6.28, vPh: 0.016 + Math.random() * 0.022,
      a: layer === 2 ? 0.34 : (layer === 0 ? 0.48 : 0.82)
    };
  }

  function tick(now) {
    if (mode === 'off' || !ctx) return;
    rafId = requestAnimationFrame(tick);
    // ★ 高刷屏 ~55fps 稳帧锁：防止 144Hz/165Hz/240Hz 游戏本显卡过载降频导致偶发微顿
    if (lastTs && (now - lastTs) < 17.5) return;
    const rawDt = lastTs ? (now - lastTs) / 16.6667 : 1;
    lastTs = now;
    const dt = Math.max(0.1, Math.min(2.4, rawDt));
    wind += 0.008 * dt;
    const gust = Math.sin(wind) * 0.35;

    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i], half = p.sz * 0.5;
      if (mode === 'petals') {
        p.sway += 0.019 * dt; p.flip += p.vFlip * dt; p.rot += p.vRot * dt;
        p.x += (p.vx + Math.sin(p.sway) * 0.44 + gust * 0.4) * dt; p.y += p.vy * dt;
        if (p.y > h + 34 || p.x < -45 || p.x > w + 45) { parts[i] = spawn(mode, false, p.layer); continue; }
        ctx.save(); ctx.globalAlpha = p.a; ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        if (p.layer !== 2) ctx.scale(Math.max(0.32, Math.abs(Math.cos(p.flip))), 0.86 + 0.14 * Math.sin(p.flip));
        ctx.drawImage(sprites[p.sp] || sprites[0], -half, -half, p.sz, p.sz); ctx.restore();
      } else if (mode === 'bigsnow') {
        p.sway += 0.018 * dt; p.rot += p.vRot * dt;
        p.x += (p.vx + Math.sin(p.sway) * p.amp + gust) * dt; p.y += p.vy * (0.88 + 0.15 * Math.cos(p.sway)) * dt;
        if (p.y > h + 38 || p.x < -50 || p.x > w + 50) { parts[i] = spawn(mode, false, p.layer); continue; }
        ctx.save(); ctx.globalAlpha = p.a; ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, p.sq);
        ctx.drawImage(sprites[p.layer] || sprites[1], -half, -half, p.sz, p.sz); ctx.restore();
      } else if (mode === 'rain') {
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y > h + 45 || p.x < -55) { parts[i] = spawn(mode, false); continue; }
        ctx.globalAlpha = p.a; ctx.drawImage(sprites[0], p.x - half, p.y - half, p.sz, p.sz);
      } else {
        p.ph += p.vPh * dt; p.x += (p.vx + Math.sin(p.ph * 0.7) * 0.22) * dt; p.y += p.vy * dt;
        if (p.y < -24 || p.x < -24 || p.x > w + 24) { parts[i] = spawn(mode, false, p.layer); continue; }
        ctx.globalAlpha = p.a * (0.22 + 0.78 * Math.pow(Math.abs(Math.sin(p.ph)), 1.4));
        ctx.drawImage(sprites[0], p.x - half, p.y - half, p.sz, p.sz);
      }
    }
    ctx.globalAlpha = 1;
  }

  self.onmessage = function (ev) {
    const msg = ev.data || {};
    if (msg.type === 'init' && msg.canvas) {
      cv = msg.canvas;
      ctx = cv.getContext('2d');
    } else if (msg.type === 'stop') {
      mode = 'off';
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (ctx && cv) ctx.clearRect(0, 0, cv.width, cv.height);
    } else if (msg.type === 'start' && cv && ctx) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      w = Math.max(300, msg.w || 520);
      h = Math.max(400, msg.h || 680);
      const dpr = Math.min(1.35, Math.max(1, msg.dpr || 1));
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      mode = msg.mode;
      wind = 0; lastTs = 0;
      sprites = getSprites(mode, msg.accentHex || '#c44967', !!msg.isDark);
      const cnt = ({ petals: 22, bigsnow: 28, rain: 38, dust: 24 })[mode] || 22;
      parts = Array.from({ length: cnt }, (_, i) => spawn(mode, true, i < 3 ? 2 : (i < 12 ? 0 : 1)));
      rafId = requestAnimationFrame(tick);
    }
  };
}

HE.stopTheaterAnimFx = function () {
  fxState.mode = 'off';
  if (fxState.bootRaf) { cancelAnimationFrame(fxState.bootRaf); fxState.bootRaf = 0; }
  if (fxState.fbRaf) { cancelAnimationFrame(fxState.fbRaf); fxState.fbRaf = 0; }
  if (fxState.worker) {
    try { fxState.worker.postMessage({ type: 'stop' }); } catch (_) {}
  }
  const oldGpuStage = document.getElementById('he-tv-fx-gpu-stage');
  if (oldGpuStage) oldGpuStage.remove();
  const cv = document.getElementById('he-tv-fx-canvas');
  if (cv) {
    if (!fxState.transferredCv) {
      try { cv.getContext('2d')?.clearRect(0, 0, cv.width, cv.height); } catch (_) {}
    }
    cv.style.display = 'none';
  }
};

function ensureFxWorkerAttached(cv) {
  if (fxState.workerFailed) return false;
  if (fxState.worker && fxState.transferredCv === cv) return true;
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof cv.transferControlToOffscreen !== 'function') {
    fxState.workerFailed = true;
    return false;
  }
  try {
    if (fxState.transferredCv && fxState.transferredCv !== cv) {
      try { fxState.worker?.terminate(); } catch (_) {}
      fxState.worker = null;
    }
    const blob = new Blob(['(' + fxWorkerKernel.toString() + ')();'], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const wk = new Worker(url);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    const offscreen = cv.transferControlToOffscreen();
    wk.postMessage({ type: 'init', canvas: offscreen }, [offscreen]);
    fxState.worker = wk;
    fxState.transferredCv = cv;
    return true;
  } catch (_) {
    fxState.workerFailed = true;
    return false;
  }
}

HE.startTheaterAnimFx = function (effectId, palObj) {
  HE.stopTheaterAnimFx();
  if (!effectId || effectId === 'off') return;
  const cv = document.getElementById('he-tv-fx-canvas');
  if (!cv) return;

  fxState.mode = effectId;
  cv.style.setProperty('transform', 'translateZ(0)', 'important');
  cv.style.display = 'block';

  fxState.bootRaf = requestAnimationFrame(() => {
    fxState.bootRaf = 0;
    if (fxState.mode !== effectId) return;
    const viewer = document.getElementById('he-theater-viewer');
    if (!viewer || !viewer.classList.contains('he-open')) { HE.stopTheaterAnimFx(); return; }

    const box = cv.parentElement;
    const w = Math.max(320, box?.clientWidth || 560);
    const h = Math.max(420, (box?.clientHeight || 720) - 42);
    const accentHex = palObj?.accent || '#c44967';
    const isDark = !!palObj?.dark;

    if (ensureFxWorkerAttached(cv)) {
      fxState.worker.postMessage({
        type: 'start',
        mode: effectId,
        w,
        h,
        dpr: window.devicePixelRatio || 1,
        accentHex,
        isDark
      });
      return;
    }

    cv.width = w; cv.height = h;
    const c = cv.getContext('2d');
    if (!c) return;
    fxState.fbParts = Array.from({ length: 18 }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.3) * 0.6, vy: effectId === 'dust' ? -0.25 : (effectId === 'rain' ? 9 : 0.7),
      r: effectId === 'bigsnow' ? 4.5 : 3.2, ph: Math.random() * 6.28
    }));
    fxState.fbLastTs = 0;
    const fbTick = now => {
      if (fxState.mode !== effectId || !viewer.classList.contains('he-open')) { HE.stopTheaterAnimFx(); return; }
      fxState.fbRaf = requestAnimationFrame(fbTick);
      if (fxState.fbLastTs && (now - fxState.fbLastTs) < 17.5) return;
      const dt = Math.max(0.1, Math.min(2.4, fxState.fbLastTs ? (now - fxState.fbLastTs) / 16.6667 : 1));
      fxState.fbLastTs = now;
      c.clearRect(0, 0, w, h);
      c.fillStyle = isDark ? 'rgba(255,255,255,0.65)' : HE.hexToRgbaStr(accentHex, 0.52);
      fxState.fbParts.forEach(p => {
        p.ph += 0.02 * dt; p.x += (p.vx + Math.sin(p.ph) * 0.35) * dt; p.y += p.vy * dt;
        if (p.y > h + 20) p.y = -15; else if (p.y < -20) p.y = h + 15;
        if (p.x > w + 20) p.x = -15; else if (p.x < -20) p.x = w + 15;
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill();
      });
    };
    fxState.fbRaf = requestAnimationFrame(fbTick);
  });
};

// =========================================================================
// 二、字库扩展、局部混排笔与自由工坊
// =========================================================================

HE.openCustomFontManagerModal = function (onUpdated) {
  HE.ensureMainPanelMounted();
  const alertEl = document.getElementById('he-finish-alert'), bodyEl = document.getElementById('he-finish-alert-body');
  if (!alertEl || !bodyEl) return;
  bodyEl.classList.remove('he-is-err'); bodyEl.style.maxWidth = '580px';
  const closeSelf = () => { try { document.activeElement?.blur?.(); } catch (_) {} bodyEl.style.maxWidth = ''; alertEl.classList.remove('he-open'); };
  const curList = HE.loadImportedCustomFonts(), { ICONS, escapeHtml, BUILTIN_SS_FONTS } = HE;

  bodyEl.innerHTML =
    '<div class="he-card-head" style="flex-wrap:nowrap;"><span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + ICONS.feather + ' 云端字库扩展（内置17款 · 已自添 ' + curList.length + ' 款）</span><button type="button" class="he-btn" id="he-cfm-x">' + ICONS.close + '</button></div>' +
    '<div class="he-card" style="padding:8px 10px;">' +
      '<div class="he-label"><span>懒人一键解析：粘贴 ZeoSeven / Google Fonts 网页上的整段 CSS 引入代码</span></div>' +
      '<textarea class="he-textarea" id="he-cf-smart-paste" style="min-height:54px; font-family:monospace; font-size:11.5px !important;" placeholder="直接把网页复制的 @import url(\'https://...\'); font-family: \'...\'; 贴进来点解析！"></textarea>' +
      '<div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn" id="he-cf-parse-btn">' + ICONS.spark + ' <span>自动提取填入下方</span></button></div>' +
      '<div class="he-grid-2" style="margin-top:4px;"><input class="he-input" id="he-cf-name" placeholder="显示简称（如：江湖行书）" /><input class="he-input" id="he-cf-family" placeholder="fontFamily真名（如：Zhi Mang Xing）" /></div>' +
      '<div class="he-row"><input class="he-input" id="he-cf-url" placeholder="CSS链接（如 https://fontsapi.zeoseven.com/.../result.css）" style="flex:1;" /><button type="button" class="he-btn he-btn-primary" id="he-cf-add-one">' + ICONS.plus + ' <span>保存启用</span></button></div>' +
    '</div>' +
    '<div class="he-card" style="padding:8px 10px;"><div class="he-row" style="justify-content:space-between;"><span class="he-hint">批量导入字库 <code>.json</code> 文件</span><div class="he-row"><input type="file" id="he-cf-json-file" accept=".json,application/json" style="display:none !important;" /><button type="button" class="he-btn" id="he-cf-imp-btn">' + ICONS.download + ' <span>选字库JSON导入</span></button>' + (curList.length ? ('<button type="button" class="he-btn he-btn-danger" id="he-cf-clear-all">' + ICONS.trash + ' <span>清空自添</span></button>') : '') + '</div></div></div>';

  alertEl.classList.add('he-open');
  alertEl.onclick = e => { if (e.target === alertEl) closeSelf(); };
  bodyEl.querySelector('#he-cfm-x')?.addEventListener('click', closeSelf);

  bodyEl.querySelector('#he-cf-parse-btn')?.addEventListener('click', () => {
    const raw = bodyEl.querySelector('#he-cf-smart-paste')?.value || '';
    const urlM = raw.match(/https?:\/\/[^\s'")<>]+/i), famM = raw.match(/font-family\s*:\s*['"]?([^;,'"\n}]+)['"]?/i);
    if (urlM && urlM[0]) bodyEl.querySelector('#he-cf-url').value = urlM[0];
    const famHit = famM ? famM.at(1) : '';
    if (famHit) {
      const cleanFam = famHit.trim(); bodyEl.querySelector('#he-cf-family').value = cleanFam;
      const nameInp = bodyEl.querySelector('#he-cf-name'); if (nameInp && !nameInp.value.trim()) nameInp.value = cleanFam.slice(0, 8);
    }
    if (urlM || famHit) HE.showToast('已自动识别提取！点「保存启用」即可', 'ok');
    else HE.showToast('未识别到链接或 font-family', 'err');
  });

  bodyEl.querySelector('#he-cf-add-one')?.addEventListener('click', () => {
    const nm = (bodyEl.querySelector('#he-cf-name')?.value || '').trim(), fam = (bodyEl.querySelector('#he-cf-family')?.value || '').replace(/['"]/g, '').trim(), url = (bodyEl.querySelector('#he-cf-url')?.value || '').trim();
    if (!nm || !fam || !url) { HE.showToast('请填写完整的简称、fontFamily 与链接', 'err'); return; }
    const next = HE.loadImportedCustomFonts().slice(), id = 'uf_' + Date.now();
    next.push({ id, cat: 'custom', short: nm.slice(0, 8), name: '自添 · ' + nm, url, stack: "'" + fam + "', serif", titleWeight: 400 });
    HE.saveImportedCustomFonts(next); HE.ensureCloudFontLoaded(id); closeSelf();
    if (typeof onUpdated === 'function') onUpdated(id);
    HE.showToast('已添加并启用字体「' + nm + '」', 'ok');
  });

  const fInp = bodyEl.querySelector('#he-cf-json-file');
  bodyEl.querySelector('#he-cf-imp-btn')?.addEventListener('click', () => fInp?.click());
  fInp?.addEventListener('change', async e => {
    const f = Array.from(e.target.files || []).shift(); if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      const rawArr = Array.isArray(parsed?.fonts) ? parsed.fonts : (Array.isArray(parsed) ? parsed : []);
      const next = HE.loadImportedCustomFonts().slice(), seenFam = new Set([...BUILTIN_SS_FONTS, ...next].map(x => x.stack));
      let added = 0;
      rawArr.forEach((it, idx) => {
        const fam = String(it?.fontFamily || '').replace(/['"]/g, '').trim(), url = String(it?.url || '').trim(), nm = String(it?.displayName || it?.name || '').trim();
        if (!fam || fam === 'undefined' || !url || !nm) return;
        const st = "'" + fam + "', serif"; if (seenFam.has(st)) return; seenFam.add(st);
        next.push({ id: 'uf_' + Date.now() + '_' + idx, cat: 'custom', short: nm.slice(0, 7), name: '自添 · ' + nm, url, stack: st, titleWeight: 400 });
        added++;
      });
      HE.saveImportedCustomFonts(next); closeSelf();
      if (typeof onUpdated === 'function') onUpdated();
      HE.showToast('已导入 ' + added + ' 款有效云端字体', 'ok');
    } catch (_) { HE.showToast('JSON 解析失败', 'err'); }
  });

  bodyEl.querySelector('#he-cf-clear-all')?.addEventListener('click', () => {
    HE.saveImportedCustomFonts([]);
    const gs = HE.state.globalSettings;
    if (!BUILTIN_SS_FONTS.some(x => x.id === gs.ssSkinFont)) gs.ssSkinFont = 'chuxia';
    if (gs.ssTitleFont !== 'same' && !BUILTIN_SS_FONTS.some(x => x.id === gs.ssTitleFont)) gs.ssTitleFont = 'same';
    HE.saveGlobalSettings(); closeSelf();
    if (typeof onUpdated === 'function') onUpdated('chuxia');
    HE.showToast('已清空自添字体', 'ok');
  });
};

HE.openSpanBrushModal = function (curCfg, prefillText, onChanged) {
  HE.ensureMainPanelMounted();
  const alertEl = document.getElementById('he-finish-alert'), bodyEl = document.getElementById('he-finish-alert-body');
  if (!alertEl || !bodyEl) return;
  bodyEl.classList.remove('he-is-err'); bodyEl.style.maxWidth = '560px';
  const { ICONS, escapeHtml } = HE;

  let draftTxt = String(prefillText || '').trim(), pickedFont = 'zhimang', ddOpen = false, fontKw = '', pickedCol = 'accent', customHex = '#b84a39', scaleVal = '1.5';
  const closeSelf = () => { ddOpen = false; try { document.activeElement?.blur?.(); } catch (_) {} bodyEl.style.maxWidth = ''; alertEl.classList.remove('he-open'); };

  function renderBrushModal() {
    const prevTxtInp = bodyEl.querySelector('#he-sbm-txt'); if (prevTxtInp) draftTxt = prevTxtInp.value;
    const prevScInp = bodyEl.querySelector('#he-sbm-scale'); if (prevScInp) scaleVal = prevScInp.value;
    const prevHexInp = bodyEl.querySelector('#he-sbm-hex'); if (prevHexInp) customHex = prevHexInp.value;

    const allFonts = HE.getAllAvailableSkinFonts();
    const curFontObj = allFonts.find(x => x.id === pickedFont);
    const curFontLabel = pickedFont === 'same' ? '保持段落原字体' : (curFontObj ? curFontObj.name : '江湖书 · 钟齐志莽行书');
    const rules = Array.isArray(curCfg.spanRules) ? curCfg.spanRules : [];
    const q = fontKw.trim().toLowerCase();
    const filteredFonts = allFonts.filter(f => !q || f.name.toLowerCase().includes(q) || f.short.toLowerCase().includes(q));

    const ddItemsHtml = ddOpen
      ? ('<div class="he-custom-dd-list"><input class="he-input" id="he-sbm-fsearch" value="' + escapeHtml(fontKw) + '" placeholder="搜索字体名..." style="height:28px !important; font-size:12px !important; margin-bottom:4px;" /><button type="button" class="he-custom-dd-opt ' + (pickedFont === 'same' ? 'is-on' : '') + '" data-sbm-fnt="same"><span>保持段落原字体</span>' + (pickedFont === 'same' ? '<span>✓</span>' : '') + '</button>' + filteredFonts.map(f => '<button type="button" class="he-custom-dd-opt ' + (pickedFont === f.id ? 'is-on' : '') + '" data-sbm-fnt="' + escapeHtml(f.id) + '"><span>' + escapeHtml(f.name) + '</span>' + (pickedFont === f.id ? '<span>✓</span>' : '') + '</button>').join('') + '</div>')
      : '';

    const colPillsHtml = [{ id: 'accent', label: '强调色' }, { id: '', label: '原墨色' }, { id: 'sub', label: '浅副色' }, { id: 'custom', label: '自填#色号' }].map(c => '<button type="button" class="he-pill-chip ' + (pickedCol === c.id ? 'is-on' : '') + '" data-sbm-col="' + c.id + '">' + c.label + '</button>').join('');
    const rulesHtml = !rules.length ? '<div class="he-hint">涂选文字点「混排」，或在上方手输词句即可单独放大换书法或罗马体！</div>' : rules.map((r, idx) => {
      const fo = allFonts.find(x => x.id === r.font);
      return '<div class="he-row" style="justify-content:space-between; padding:5px 8px; background:var(--he-input-bg); border:1px solid var(--he-border); border-radius:6px;"><span style="font-size:12px;"><b>「' + escapeHtml(r.text.slice(0, 16)) + '」</b> · ' + escapeHtml(fo ? fo.short : '原字体') + ' · ' + (r.scale || 1) + 'x · ' + escapeHtml(r.color || '原色') + '</span><button type="button" class="he-btn he-btn-danger" data-del-span="' + idx + '" style="height:24px !important; min-height:24px !important; padding:0 7px !important;">' + ICONS.trash + '</button></div>';
    }).join('');

    bodyEl.innerHTML =
      '<div class="he-card-head" style="flex-wrap:nowrap;"><span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + ICONS.feather + ' 局部混排笔 · 单独改词句字体与字号</span><button type="button" class="he-btn" id="he-sbm-x">' + ICONS.close + '</button></div>' +
      '<div class="he-card" style="padding:9px 11px; gap:7px; overflow:visible !important;">' +
        '<input class="he-input" id="he-sbm-txt" value="' + escapeHtml(draftTxt) + '" placeholder="输入目标字词（例：2027 / 岁除 / 唯独你）" />' +
        '<div class="he-custom-dd"><button type="button" class="he-custom-dd-btn" id="he-sbm-dd-toggle"><span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + escapeHtml(curFontLabel) + '</span><span style="color:var(--he-accent); font-size:11px; flex-shrink:0;">' + (ddOpen ? '收起 ▲' : '搜字体 ▼') + '</span></button>' + ddItemsHtml + '</div>' +
        '<div class="he-drawer-row"><span class="he-drawer-lbl">倍率</span><div class="he-chip-scroll"><span class="he-num-chip">缩放<input type="number" step="0.1" min="0.6" max="3.5" id="he-sbm-scale" value="' + escapeHtml(scaleVal) + '" />x</span><button type="button" class="he-pill-chip" data-quick-sc="1.3">1.3x</button><button type="button" class="he-pill-chip" data-quick-sc="1.6">1.6x</button><button type="button" class="he-pill-chip" data-quick-sc="2.0">2.0x</button><button type="button" class="he-pill-chip" data-quick-sc="2.5">2.5x</button></div></div>' +
        '<div class="he-drawer-row"><span class="he-drawer-lbl">颜色</span><div class="he-chip-scroll">' + colPillsHtml + (pickedCol === 'custom' ? ('<input class="he-input he-inline-inp" id="he-sbm-hex" value="' + escapeHtml(customHex) + '" style="width:82px !important; height:26px !important; padding:2px 6px !important; font-size:12px !important;" />') : '') + '</div></div>' +
        '<div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn he-btn-primary" id="he-sbm-add">' + ICONS.check + ' <span>应用到该词句</span></button></div>' +
      '</div>' +
      '<div class="he-card" style="padding:8px 10px;"><div class="he-row" style="justify-content:space-between;"><span class="he-label" style="margin:0;">本篇已生效混排 (' + rules.length + ')</span>' + (rules.length ? '<button type="button" class="he-btn he-btn-danger" id="he-sbm-clear-all" style="height:24px !important; min-height:24px !important;"><span>全部清除</span></button>' : '') + '</div><div style="display:flex; flex-direction:column; gap:5px; max-height:135px; overflow-y:auto; margin-top:4px;">' + rulesHtml + '</div></div>';

    bodyEl.querySelector('#he-sbm-x')?.addEventListener('click', closeSelf);
    bodyEl.querySelector('#he-sbm-dd-toggle')?.addEventListener('click', e => { e.stopPropagation(); ddOpen = !ddOpen; fontKw = ''; renderBrushModal(); });
    const fSearch = bodyEl.querySelector('#he-sbm-fsearch');
    fSearch?.addEventListener('click', e => e.stopPropagation());
    fSearch?.addEventListener('input', e => { fontKw = e.target.value; renderBrushModal(); const ni = bodyEl.querySelector('#he-sbm-fsearch'); if (ni) { ni.focus(); ni.setSelectionRange(fontKw.length, fontKw.length); } });
    bodyEl.querySelectorAll('[data-sbm-fnt]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); pickedFont = b.getAttribute('data-sbm-fnt') || 'same'; ddOpen = false; if (pickedFont !== 'same') HE.ensureCloudFontLoaded(pickedFont); renderBrushModal(); }));
    bodyEl.querySelectorAll('[data-sbm-col]').forEach(b => b.addEventListener('click', () => { pickedCol = b.getAttribute('data-sbm-col') || ''; renderBrushModal(); }));
    bodyEl.querySelectorAll('[data-quick-sc]').forEach(b => b.addEventListener('click', () => { scaleVal = b.getAttribute('data-quick-sc') || '1.5'; const scInp = bodyEl.querySelector('#he-sbm-scale'); if (scInp) scInp.value = scaleVal; }));
    bodyEl.querySelector('#he-sbm-add')?.addEventListener('click', () => {
      const txt = (bodyEl.querySelector('#he-sbm-txt')?.value || '').trim();
      if (!txt) { HE.showToast('请先输入目标字词', 'err'); return; }
      const scaleRaw = parseFloat(bodyEl.querySelector('#he-sbm-scale')?.value);
      const scale = isNaN(scaleRaw) ? 1.5 : Math.max(0.6, Math.min(3.5, scaleRaw));
      const color = pickedCol === 'custom' ? (bodyEl.querySelector('#he-sbm-hex')?.value || '#b84a39').trim() : pickedCol;
      if (pickedFont !== 'same') HE.ensureCloudFontLoaded(pickedFont);
      curCfg.spanRules = (Array.isArray(curCfg.spanRules) ? curCfg.spanRules : []).filter(x => x.text !== txt);
      curCfg.spanRules.push({ text: txt, font: pickedFont, scale, color });
      draftTxt = ''; ddOpen = false;
      if (typeof onChanged === 'function') onChanged();
      renderBrushModal();
    });
    bodyEl.querySelectorAll('[data-del-span]').forEach(b => b.addEventListener('click', () => { curCfg.spanRules.splice(parseInt(b.getAttribute('data-del-span'), 10), 1); if (typeof onChanged === 'function') onChanged(); renderBrushModal(); }));
    bodyEl.querySelector('#he-sbm-clear-all')?.addEventListener('click', () => { curCfg.spanRules = []; if (typeof onChanged === 'function') onChanged(); renderBrushModal(); });
  }
  renderBrushModal();
  alertEl.classList.add('he-open');
  alertEl.onclick = e => { if (e.target === alertEl) closeSelf(); };
};

HE.openCustomSkinWorkshopModal = function (onSavedCallback) {
  HE.ensureMainPanelMounted();
  const alertEl = document.getElementById('he-finish-alert'), bodyEl = document.getElementById('he-finish-alert-body');
  if (!alertEl || !bodyEl) return;
  bodyEl.classList.remove('he-is-err'); bodyEl.style.maxWidth = '620px';
  const gs = HE.state.globalSettings, { ICONS, escapeHtml, DEFAULT_CUSTOM_SKIN_TPL } = HE;
  const closeSelf = () => { try { document.activeElement?.blur?.(); } catch (_) {} bodyEl.style.maxWidth = ''; alertEl.classList.remove('he-open'); };

  bodyEl.innerHTML =
    '<div class="he-card-head" style="flex-wrap:nowrap;"><span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + ICONS.code + ' 自由工坊 · 自定义 HTML 模板与正则联动</span><button type="button" class="he-btn" id="he-csw-x">' + ICONS.close + '</button></div>' +
    '<div class="he-card" style="padding:8px 10px;"><div class="he-row" style="justify-content:space-between;"><label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-csw-use-regex" ' + (gs.ssUseTavernRegex ? 'checked' : '') + ' /><span>优先交由酒馆全局正则渲染</span></label><div class="he-row"><span class="he-hint">包裹标签：</span><input class="he-input he-inline-inp" id="he-csw-reg-tag" value="' + escapeHtml(gs.ssRegexWrapTag || 'theater') + '" style="width:90px !important;" /></div></div></div>' +
    '<textarea class="he-textarea" id="he-csw-tpl-ta" style="min-height:190px; font-family:monospace; font-size:12px !important;">' + escapeHtml(gs.ssCustomHtmlTpl || DEFAULT_CUSTOM_SKIN_TPL) + '</textarea>' +
    '<div class="he-row" style="justify-content:space-between; margin-top:4px;"><button type="button" class="he-btn" id="he-csw-reset">' + ICONS.undo + ' <span>恢复默认模板</span></button><div class="he-row"><button type="button" class="he-btn" id="he-csw-cancel"><span>取消</span></button><button type="button" class="he-btn he-btn-primary" id="he-csw-save">' + ICONS.check + ' <span>保存并启用</span></button></div></div>';
  alertEl.classList.add('he-open');
  alertEl.onclick = e => { if (e.target === alertEl) closeSelf(); };
  bodyEl.querySelector('#he-csw-x')?.addEventListener('click', closeSelf);
  bodyEl.querySelector('#he-csw-cancel')?.addEventListener('click', closeSelf);
  bodyEl.querySelector('#he-csw-reset')?.addEventListener('click', () => { const ta = bodyEl.querySelector('#he-csw-tpl-ta'); if (ta) ta.value = DEFAULT_CUSTOM_SKIN_TPL; });
  bodyEl.querySelector('#he-csw-save')?.addEventListener('click', () => {
    gs.ssUseTavernRegex = !!bodyEl.querySelector('#he-csw-use-regex')?.checked;
    gs.ssRegexWrapTag = (bodyEl.querySelector('#he-csw-reg-tag')?.value || 'theater').trim() || 'theater';
    gs.ssCustomHtmlTpl = (bodyEl.querySelector('#he-csw-tpl-ta')?.value || '').trim() || DEFAULT_CUSTOM_SKIN_TPL;
    HE.saveGlobalSettings(); closeSelf();
    if (typeof onSavedCallback === 'function') onSavedCallback();
  });
};
// === [he_theater.js 上篇替换结束！下方紧接原有的「// === [he_theater.js 中篇起点...」即可] ===

  // === [he_theater.js 中篇起点：紧接上篇末尾粘贴（WPS文档式两行搜索装帧栏 + 全屏阅读器）] ===

let cachedStageSelection = '', selectionWatcherBound = false, cachedWheelImageData = null;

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
  const size = 112, r = size / 2, c2d = cv.getContext('2d');
  if (!cachedWheelImageData) {
    const imgData = c2d.createImageData(size, size), data = imgData.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - r + 0.5, dy = y - r + 0.5, dist = Math.sqrt(dx * dx + dy * dy), idx = (y * size + x) * 4;
        if (dist > r) { data[idx + 3] = 0; continue; }
        const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360, sat = Math.min(100, (dist / r) * 100);
        const num = parseInt(HE.hslToHex(hue, sat, 52).slice(1), 16);
        data[idx] = (num >> 16) & 255; data[idx + 1] = (num >> 8) & 255; data[idx + 2] = num & 255;
        data[idx + 3] = dist > r - 1.2 ? Math.round((r - dist) * 210) : 255;
      }
    }
    cachedWheelImageData = imgData;
  }
  c2d.clearRect(0, 0, size, size);
  c2d.putImageData(cachedWheelImageData, 0, 0);
  const rad = (curH * Math.PI) / 180, dist = (Math.max(0, Math.min(100, curS)) / 100) * (r - 4);
  c2d.beginPath(); c2d.arc(r + Math.cos(rad) * dist, r + Math.sin(rad) * dist, 5.2, 0, Math.PI * 2);
  c2d.fillStyle = HE.hslToHex(curH, curS, curL); c2d.fill();
  c2d.lineWidth = 2; c2d.strokeStyle = curL > 55 ? '#1a1a1d' : '#ffffff'; c2d.stroke();
}

function buildBalancedPagesFromStory(storyObj) {
  const parsed = HE.parseStoryMetaAndBody(storyObj);
  const allParas = parsed.bodyParas || [];
  if (allParas.length <= 6) return [allParas];
  const pages = [];
  let cur = [], curWeight = 0;
  allParas.forEach((p, idx) => {
    const isChap = /^#{2,3}\s+/.test(p);
    const w = isChap ? 140 : Math.max(60, p.length);
    if ((isChap && cur.length >= 2 && curWeight >= 260) || (curWeight + w > 680 && cur.length >= 2)) {
      pages.push(cur); cur = []; curWeight = 0;
    }
    cur.push(p); curWeight += w;
    if (idx === allParas.length - 1 && cur.length) pages.push(cur);
  });
  return pages.length ? pages : [allParas];
}

HE.openTheaterViewerModal = function (storyObj) {
  HE.ensureMainPanelMounted();
  ensureStageSelectionWatcher();
  cachedStageSelection = '';

  const viewer = document.getElementById('he-theater-viewer');
  const titleEl = document.getElementById('he-tv-title');
  const drawerEl = document.getElementById('he-tv-skin-drawer');
  const toggleBtn = document.getElementById('he-tv-toggle-skin');
  const brushTopBtn = document.getElementById('he-tv-brush-btn');
  const pageTopBtn = document.getElementById('he-tv-page-btn');
  const pageBarEl = document.getElementById('he-tv-page-bar');
  const bodyEl = document.getElementById('he-tv-body');
  if (!viewer || !titleEl || !bodyEl || !storyObj) return;

  const { ICONS, escapeHtml, SS_LAYOUTS, SS_PALETTES, SS_SIZES, SS_PAPER_TEXTURES, SS_ANIM_FX } = HE;
  const hasRawHtml = HE.storyContainsRawHtml(storyObj);
  let forceSkinView = !hasRawHtml;
  let drawerOpen = false, activePop = '', popSearchKw = '', wheelTarget = 'paper', showWheelInPal = false;
  let isPagedMode = false, curPageIdx = 0;
  let pagesArr = buildBalancedPagesFromStory(storyObj);

  const effInit = HE.getStoryEffectiveSkinCfg(storyObj);
  let curCfg = JSON.parse(JSON.stringify(effInit.cfg));
  const getEffNow = () => HE.getStoryEffectiveSkinCfg(storyObj, curCfg);

  function syncTopModalTitle() {
    const prefix = (curCfg.showCharAttr && storyObj.charName) ? ('[' + storyObj.charName + '] ') : '';
    titleEl.textContent = prefix + (storyObj.title || '番外特刊');
    if (brushTopBtn) {
      const cnt = Array.isArray(curCfg.spanRules) ? curCfg.spanRules.length : 0;
      brushTopBtn.style.display = forceSkinView ? 'inline-flex' : 'none';
      brushTopBtn.classList.toggle('he-btn-primary', cnt > 0);
      brushTopBtn.innerHTML = ICONS.edit + ' <span>混排' + (cnt ? ('(' + cnt + ')') : '') + '</span>';
    }
    if (pageTopBtn) {
      pageTopBtn.style.display = (forceSkinView && pagesArr.length > 1) ? 'inline-flex' : 'none';
      pageTopBtn.classList.toggle('he-btn-primary', isPagedMode);
      pageTopBtn.innerHTML = ICONS.book + ' <span>' + (isPagedMode ? '长卷' : '翻页') + '</span>';
    }
  }

  function persistSkinToVault(alsoSetAsGlobalDefault) {
    const clonedCfg = JSON.parse(JSON.stringify(curCfg));
    const vault = HE.loadSideStoryVault().slice();
    const found = vault.find(x => x.id === storyObj.id);
    if (found) { found.skinCfg = clonedCfg; if (!hasRawHtml) found.renderMode = 'skin'; HE.saveSideStoryVault(vault); }
    storyObj.skinCfg = JSON.parse(JSON.stringify(clonedCfg));

    if (alsoSetAsGlobalDefault) {
      const gs = HE.state.globalSettings;
      gs.ssSkinLayout = clonedCfg.layout; gs.ssSkinPalette = clonedCfg.palette;
      gs.ssCustomPalObj = clonedCfg.customPalObj ? JSON.parse(JSON.stringify(clonedCfg.customPalObj)) : null;
      gs.ssSkinFont = clonedCfg.font; gs.ssTitleFont = clonedCfg.titleFont || 'same'; gs.ssSkinSize = clonedCfg.size;
      gs.ssPaperTex = clonedCfg.paperTex || 'flat'; gs.ssAnimFx = clonedCfg.animFx || 'off';
      gs.ssBgBlend = clonedCfg.bgBlend || 'multiply'; gs.ssShowCharAttr = !!clonedCfg.showCharAttr;
      HE.saveGlobalSettings();
      HE.showToast('已将当前装帧设为今后新文章的默认样式！', 'ok');
    }
    syncTopModalTitle();
    if (typeof HE.state.activeSideStoryRefreshHook === 'function') HE.state.activeSideStoryRefreshHook();
  }

  function syncPageBar() {
    if (!pageBarEl) return;
    if (!isPagedMode || !forceSkinView || pagesArr.length <= 1) { pageBarEl.classList.remove('he-open'); return; }
    pageBarEl.classList.add('he-open');
    pageBarEl.innerHTML =
      '<button type="button" class="he-btn" id="he-pg-prev" ' + (curPageIdx <= 0 ? 'disabled style="opacity:0.4;"' : '') + '>' + ICONS.back + ' <span>上一页</span></button>' +
      '<span style="font-size:12px; color:var(--he-text); font-weight:600;">第 ' + (curPageIdx + 1) + ' / ' + pagesArr.length + ' 页 <small style="color:var(--he-muted); font-weight:normal;">(点纸面左右边缘翻页)</small></span>' +
      '<button type="button" class="he-btn he-btn-primary" id="he-pg-next" ' + (curPageIdx >= pagesArr.length - 1 ? 'disabled style="opacity:0.4;"' : '') + '><span>下一页 →</span></button>';
    pageBarEl.querySelector('#he-pg-prev')?.addEventListener('click', e => { e.stopPropagation(); if (curPageIdx > 0) { curPageIdx--; refreshStageOnly(true); bodyEl.scrollTop = 0; } });
    pageBarEl.querySelector('#he-pg-next')?.addEventListener('click', e => { e.stopPropagation(); if (curPageIdx < pagesArr.length - 1) { curPageIdx++; refreshStageOnly(true); bodyEl.scrollTop = 0; } });
  }

  if (pageTopBtn) pageTopBtn.onclick = e => { e.stopPropagation(); isPagedMode = !isPagedMode; curPageIdx = 0; syncTopModalTitle(); refreshStageOnly(true); bodyEl.scrollTop = 0; };

  function triggerOpenSpanBrush() {
    const liveSel = String(window.getSelection?.()?.toString() || '').replace(/[\r\n]+/g, ' ').trim();
    HE.openSpanBrushModal(curCfg, liveSel || cachedStageSelection, () => { persistSkinToVault(false); if (drawerOpen) renderWpsToolbar(); refreshStageOnly(false); });
  }
  if (brushTopBtn) brushTopBtn.onclick = e => { e.stopPropagation(); triggerOpenSpanBrush(); };

  function wpsSlotBtnHtml(popKey, kLabel, vLabel, dotColor) {
    const isOn = activePop === popKey;
    const dotHtml = dotColor ? ('<span class="he-wps-dot" style="background:' + escapeHtml(dotColor) + ' !important;"></span>') : '';
    return '<button type="button" class="he-wps-slot ' + (isOn ? 'is-open' : '') + '" data-wps-pop="' + popKey + '">' + dotHtml + '<span class="he-wps-k">' + escapeHtml(kLabel) + '</span><span class="he-wps-v">' + escapeHtml(vLabel) + '</span><span class="he-wps-arr">' + (isOn ? '▲' : '▼') + '</span></button>';
  }

  function buildSearchableFontListHtml(allFonts, curVal, dataAttr, includeSame) {
    const q = popSearchKw.trim().toLowerCase();
    const groups = [
      { key: 'song', title: '清瘦宋明 · 正文耐读' }, { key: 'calli', title: '江湖行楷 · 手写书法' },
      { key: 'en', title: '西文花体 · 画报混排' }, { key: 'other', title: '现代黑体 & 自添字库' }
    ];
    let html = '<div class="he-row" style="gap:6px;"><input class="he-input" id="he-wps-search" value="' + escapeHtml(popSearchKw) + '" placeholder="🔍 搜索字体名称（如：宋、行书、罗马）..." style="flex:1; height:29px !important; font-size:12px !important;" /><button type="button" class="he-btn" id="he-tv-add-font" style="height:29px !important;">' + ICONS.plus + '<span>加字库</span></button></div>';
    if (includeSame && (!q || '跟随正文字体同正文'.includes(q))) {
      html += '<button type="button" class="he-pill-chip ' + (curVal === 'same' ? 'is-on' : '') + '" ' + dataAttr + '="same" style="width:100% !important;">跟随正文字体（同正文）</button>';
    }
    groups.forEach(g => {
      const items = allFonts.filter(f => {
        const matchCat = g.key === 'other' ? (f.cat === 'other' || f.cat === 'custom' || !f.cat) : f.cat === g.key;
        return matchCat && (!q || f.name.toLowerCase().includes(q) || f.short.toLowerCase().includes(q));
      });
      if (!items.length) return;
      html += '<div style="font-size:11px; color:var(--he-muted); font-weight:600; margin-top:2px;">' + g.title + '</div><div class="he-expand-grid">' +
        items.map(f => '<button type="button" class="he-pill-chip ' + (curVal === f.id ? 'is-on' : '') + '" ' + dataAttr + '="' + escapeHtml(f.id) + '" title="' + escapeHtml(f.name) + '" style="justify-content:center !important;">' + escapeHtml(f.short) + '</button>').join('') + '</div>';
    });
    return html;
  }

  function renderWpsToolbar() {
    if (!drawerEl) return;
    drawerEl.classList.toggle('he-open', drawerOpen);
    if (toggleBtn) {
      toggleBtn.classList.toggle('he-btn-primary', drawerOpen);
      toggleBtn.innerHTML = ICONS.palette + ' <span>' + (drawerOpen ? '收起' : '装帧') + '</span>';
    }
    if (!drawerOpen) return;

    if (!forceSkinView && hasRawHtml) {
      drawerEl.innerHTML = '<div class="he-row" style="justify-content:space-between; width:100%;"><span class="he-hint">当前正在浏览「AI 原版网页排版」</span><button type="button" class="he-btn he-btn-primary" id="he-tv-try-skin">' + ICONS.palette + ' <span>试穿海报/书页装帧</span></button></div>';
      drawerEl.querySelector('#he-tv-try-skin')?.addEventListener('click', e => { e.stopPropagation(); forceSkinView = true; syncTopModalTitle(); renderWpsToolbar(); refreshStageOnly(false); });
      return;
    }

    const eff = getEffNow(), activePal = eff.palObj;
    const allFonts = HE.getAllAvailableSkinFonts(), customPals = HE.loadCustomPalettes();
    const heroAssets = HE.loadHeroAssets(), bgAssets = HE.loadBgAssets();
    const curTitleLabel = (!curCfg.titleFont || curCfg.titleFont === 'same') ? '同正文' : eff.titleFontObj.short;
    const heroStatus = curCfg.heroMode === 'avatar' ? '角色头像' : (curCfg.heroMode === 'custom' ? '自选图' : '关');
    const bgStatus = curCfg.bgMode === 'off' ? (curCfg.paperTex === 'laid' ? '细竹帘' : '纯净素纸') : (curCfg.bgBlend === 'multiply' ? '正片叠底' : '透底图');
    const animObj = SS_ANIM_FX.find(a => a.id === curCfg.animFx) || SS_ANIM_FX[0];

    let popInnerHtml = '';
    if (activePop === 'lay') {
      const q = popSearchKw.trim().toLowerCase();
      const shownLays = SS_LAYOUTS.filter(x => !q || x.name.toLowerCase().includes(q) || x.short.toLowerCase().includes(q));
      popInnerHtml =
        '<div class="he-row" style="gap:6px;"><input class="he-input" id="he-wps-search" value="' + escapeHtml(popSearchKw) + '" placeholder="🔍 搜索版式（如：竖题、访谈、古风）..." style="flex:1; height:29px !important; font-size:12px !important;" />' +
        (curCfg.layout === 'custom_tpl' ? '<button type="button" class="he-btn he-btn-primary" id="he-tv-edit-tpl" style="height:29px !important;"><span>编辑工坊模板</span></button>' : '') + '</div>' +
        '<div style="display:flex; flex-direction:column; gap:4px; max-height:34vh; overflow-y:auto;">' +
        shownLays.map(x => '<button type="button" class="he-custom-dd-opt ' + (x.id === curCfg.layout ? 'is-on' : '') + '" data-tv-lay="' + x.id + '"><span>' + escapeHtml(x.name) + '</span>' + (x.id === curCfg.layout ? '<span>✓</span>' : '') + '</button>').join('') + '</div>';
    } else if (activePop === 'fnt') {
      popInnerHtml = buildSearchableFontListHtml(allFonts, curCfg.font, 'data-tv-fnt', false);
    } else if (activePop === 'tfnt') {
      popInnerHtml = buildSearchableFontListHtml(allFonts, curCfg.titleFont || 'same', 'data-tv-tfnt', true);
    } else if (activePop === 'sz') {
      popInnerHtml =
        '<div class="he-label"><span>正文字号与行距</span></div>' +
        '<div class="he-row" style="flex-wrap:wrap; gap:6px;">' + SS_SIZES.map(s => '<button type="button" class="he-pill-chip ' + (s.id === curCfg.size ? 'is-on' : '') + '" data-tv-sz="' + s.id + '">' + escapeHtml(s.name) + '</button>').join('') + '</div>' +
        '<div class="he-row" style="justify-content:space-between; border-top:1px solid var(--he-border); padding-top:8px; margin-top:2px;">' +
          '<div class="he-row"><button type="button" class="he-pill-chip ' + ((curCfg.spanRules && curCfg.spanRules.length) ? 'is-on' : '') + '" id="he-tv-drawer-brush">局部混排笔 (' + (curCfg.spanRules || []).length + ')</button><button type="button" class="he-pill-chip ' + (curCfg.showCharAttr ? 'is-on' : '') + '" id="he-tv-toggle-attr">' + (curCfg.showCharAttr ? '角色署名: 显示' : '角色署名: 隐藏') + '</button></div>' +
          '<div class="he-row"><button type="button" class="he-btn" id="he-tv-set-global-def"><span>设为默认装帧</span></button>' + (hasRawHtml ? '<button type="button" class="he-btn he-btn-primary" id="he-tv-back-raw"><span>回原版HTML</span></button>' : '') + '</div>' +
        '</div>';
    } else if (activePop === 'pal') {
      const builtinSwatches = SS_PALETTES.map(p => '<button type="button" class="he-swatch-a ' + (p.id === curCfg.palette ? 'is-on' : '') + '" data-tv-pal="' + p.id + '" title="' + escapeHtml(p.name) + '" style="background:' + p.paper + ' !important; color:' + p.text + ' !important; -webkit-text-fill-color:' + p.text + ' !important;">A<i style="background:' + p.accent + ' !important;"></i></button>').join('');
      const customSwatches = customPals.map(p => '<span class="he-asset-wrap"><button type="button" class="he-swatch-a ' + (p.id === curCfg.palette ? 'is-on' : '') + '" data-tv-pal="' + escapeHtml(p.id) + '" title="' + escapeHtml(p.name) + '" style="background:' + p.paper + ' !important; color:' + p.text + ' !important; -webkit-text-fill-color:' + p.text + ' !important;">A<i style="background:' + p.accent + ' !important;"></i></button><button type="button" class="he-mini-del" data-del-cpal="' + escapeHtml(p.id) + '">×</button></span>').join('');
      const curHex = wheelTarget === 'text' ? activePal.text : (wheelTarget === 'accent' ? activePal.accent : activePal.paper);
      const curHsl = HE.hexToHsl(curHex);
      popInnerHtml =
        '<div class="he-row" style="justify-content:space-between;"><span class="he-hint">当前：<b>' + escapeHtml(activePal.name) + '</b></span><button type="button" class="he-pill-chip ' + (showWheelInPal ? 'is-on' : '') + '" id="he-tv-toggle-wheel">' + (showWheelInPal ? '收起色环 ▲' : '🎨 自由调色环 ▼') + '</button></div>' +
        '<div style="display:flex; flex-wrap:wrap; gap:7px;">' + customSwatches + builtinSwatches + '</div>' +
        (showWheelInPal ? (
          '<div class="he-expand-box" style="margin-top:4px;">' +
            '<div class="he-row" style="justify-content:space-between;"><div class="he-row"><button type="button" class="he-pill-chip ' + (wheelTarget === 'paper' ? 'is-on' : '') + '" data-wh-target="paper">纸底(自动配字)</button><button type="button" class="he-pill-chip ' + (wheelTarget === 'text' ? 'is-on' : '') + '" data-wh-target="text">字色</button><button type="button" class="he-pill-chip ' + (wheelTarget === 'accent' ? 'is-on' : '') + '" data-wh-target="accent">强调色</button></div><button type="button" class="he-btn he-btn-primary" id="he-wh-save-card" style="height:26px !important;">' + ICONS.plus + '<span>存色卡</span></button></div>' +
            '<div class="he-row" style="gap:12px !important; flex-wrap:nowrap !important;"><canvas id="he-hsl-wheel-cv" width="112" height="112" style="width:112px !important; height:112px !important; flex:0 0 112px !important; border-radius:50% !important; touch-action:none !important;"></canvas><div style="flex:1; min-width:0; display:flex; flex-direction:column; gap:6px;"><div class="he-row" style="justify-content:space-between;"><span class="he-hint">明度 <span id="he-wh-l-lbl">' + curHsl.l + '</span>%</span><input class="he-input he-inline-inp" id="he-wh-hex-inp" value="' + escapeHtml(curHex) + '" style="width:84px !important; height:25px !important; font-family:monospace; font-size:12px !important;" /></div><input type="range" id="he-wh-l-range" min="4" max="98" value="' + curHsl.l + '" style="width:100% !important; accent-color:var(--he-accent) !important;" /></div></div>' +
          '</div>'
        ) : '');
    } else if (activePop === 'hero') {
      const heroThumbs = heroAssets.map(a => '<span class="he-asset-wrap"><button type="button" class="he-asset-thumb ' + (curCfg.heroMode === 'custom' && curCfg.heroAssetId === a.id ? 'is-on' : '') + '" data-tv-hero-ast="' + escapeHtml(a.id) + '"><img src="' + escapeHtml(a.dataUrl) + '" alt=""/></button><button type="button" class="he-mini-del" data-del-hero-id="' + escapeHtml(a.id) + '">×</button></span>').join('');
      popInnerHtml =
        '<div class="he-row" style="justify-content:space-between;"><div class="he-row"><input type="file" id="he-tv-up-hero" accept="image/*" style="display:none !important;" /><button type="button" class="he-pill-chip ' + (curCfg.heroMode === 'off' ? 'is-on' : '') + '" data-tv-hmode="off">关闭顶图</button><button type="button" class="he-pill-chip ' + (curCfg.heroMode === 'avatar' ? 'is-on' : '') + '" data-tv-hmode="avatar">用角色头像</button></div><button type="button" class="he-btn he-btn-primary" id="he-tv-btn-up-hero" style="height:27px !important;">' + ICONS.plus + '<span>上传顶图</span></button></div>' +
        (heroAssets.length ? ('<div style="display:flex; flex-wrap:wrap; gap:8px; padding:4px 0;">' + heroThumbs + '</div>') : '<div class="he-hint">尚无已上传顶图，点右上角可上传高清立绘或插画（1600px无损感直出）。</div>') +
        (curCfg.heroMode !== 'off' ? (
          '<div class="he-row" style="flex-wrap:wrap; gap:6px; border-top:1px solid var(--he-border); padding-top:8px;">' +
            '<span class="he-num-chip">缩放<input type="number" id="he-tv-inp-hsc" min="50" max="300" value="' + (curCfg.heroScale ?? 100) + '" />%</span>' +
            '<span class="he-num-chip">横焦X<input type="number" id="he-tv-inp-hpx" min="0" max="100" value="' + (curCfg.heroPosX ?? 50) + '" />%</span>' +
            '<span class="he-num-chip">纵焦Y<input type="number" id="he-tv-inp-hp" min="0" max="100" value="' + (curCfg.heroPos ?? 18) + '" />%</span>' +
            '<span class="he-num-chip">高度<input type="number" id="he-tv-inp-hh" min="60" max="600" value="' + curCfg.heroHeight + '" />px</span>' +
            '<span class="he-num-chip">羽化<input type="number" id="he-tv-inp-hf" min="0" max="95" value="' + (curCfg.heroFeather ?? 55) + '" />%</span>' +
            '<span class="he-num-chip">柔焦<input type="number" id="he-tv-inp-hb" min="0" max="15" step="0.5" value="' + (curCfg.heroBlur ?? 0) + '" />px</span>' +
          '</div>'
        ) : '');
    } else if (activePop === 'bg') {
      const bgThumbs = bgAssets.map(a => '<span class="he-asset-wrap"><button type="button" class="he-asset-thumb ' + (curCfg.bgMode === 'custom' && curCfg.bgAssetId === a.id ? 'is-on' : '') + '" data-tv-bg-ast="' + escapeHtml(a.id) + '"><img src="' + escapeHtml(a.dataUrl) + '" alt=""/></button><button type="button" class="he-mini-del" data-del-bg-id="' + escapeHtml(a.id) + '">×</button></span>').join('');
      const repLabelMap = { repeat: '平铺不拉伸', cover: '单张铺满', top: '顶部单张' };
      popInnerHtml =
        '<div class="he-row" style="justify-content:space-between;"><div class="he-row"><input type="file" id="he-tv-up-bg" accept="image/*" style="display:none !important;" /><button type="button" class="he-pill-chip ' + (curCfg.bgMode === 'off' ? 'is-on' : '') + '" data-tv-bgmode="off">纯纸无底图</button><button type="button" class="he-pill-chip ' + (curCfg.bgMode === 'tavern' ? 'is-on' : '') + '" data-tv-bgmode="tavern">酒馆背景</button></div><button type="button" class="he-btn he-btn-primary" id="he-tv-btn-up-bg" style="height:27px !important;">' + ICONS.plus + '<span>传宣纸/肌理图</span></button></div>' +
        (bgAssets.length ? ('<div style="display:flex; flex-wrap:wrap; gap:8px; padding:4px 0;">' + bgThumbs + '</div>') : '<div class="he-hint">小贴士：上传一张白底宣纸/羊皮纸照片并开启「正片叠底」，即可在任意色卡上呈现照片级真实纸张纤维！</div>') +
        (curCfg.bgMode !== 'off' ? (
          '<div class="he-row" style="flex-wrap:wrap; gap:6px; border-top:1px solid var(--he-border); padding-top:8px;">' +
            '<button type="button" class="he-pill-chip ' + (curCfg.bgBlend === 'multiply' ? 'is-on' : '') + '" data-tv-blend="multiply">✦正片叠底融色(真纸纹)</button>' +
            '<button type="button" class="he-pill-chip ' + (curCfg.bgBlend !== 'multiply' ? 'is-on' : '') + '" data-tv-blend="normal">常规纸雾遮罩</button>' +
            '<span class="he-num-chip">' + (curCfg.bgBlend === 'multiply' ? '纹理浓度' : '纸雾浓度') + '<input type="number" id="he-tv-inp-bgop" min="0" max="100" value="' + curCfg.bgOpacity + '" />%</span>' +
            '<span class="he-num-chip">纹路缩放<input type="number" id="he-tv-inp-bgsc" min="20" max="250" value="' + curCfg.bgScale + '" />%</span>' +
            '<button type="button" class="he-pill-chip is-on" id="he-tv-cycle-bgrep">' + (repLabelMap[curCfg.bgRepeat] || '平铺不拉伸') + '</button>' +
          '</div>'
        ) : '') +
        '<div class="he-row" style="border-top:1px solid var(--he-border); padding-top:7px;"><span class="he-hint">轻度内置底纹：</span>' + SS_PAPER_TEXTURES.map(t => '<button type="button" class="he-pill-chip ' + (t.id === curCfg.paperTex ? 'is-on' : '') + '" data-tv-tex="' + t.id + '">' + escapeHtml(t.short) + '</button>').join('') + '</div>';
    } else if (activePop === 'fx') {
      popInnerHtml =
        '<div class="he-label"><span>屏幕阅读氛围动效（仅保留 4 款最耐看的克制微效）</span></div>' +
        '<div class="he-row" style="flex-wrap:wrap; gap:6px;">' + SS_ANIM_FX.map(a => '<button type="button" class="he-pill-chip ' + (a.id === curCfg.animFx ? 'is-on' : '') + '" data-tv-anim="' + a.id + '">' + escapeHtml(a.short) + '</button>').join('') + '</div>';
    }

    drawerEl.innerHTML =
      '<div class="he-wps-ribbon">' +
        wpsSlotBtnHtml('lay', '版式', eff.layoutObj.short, '') +
        wpsSlotBtnHtml('fnt', '正文', eff.fontObj.short, '') +
        wpsSlotBtnHtml('tfnt', '标题', curTitleLabel, '') +
        wpsSlotBtnHtml('sz', '字号', eff.sizeObj.short, '') +
      '</div>' +
      '<div class="he-wps-ribbon">' +
        wpsSlotBtnHtml('pal', '纸墨', activePal.short, activePal.paper) +
        wpsSlotBtnHtml('hero', '顶图', heroStatus, '') +
        wpsSlotBtnHtml('bg', '纸底', bgStatus, '') +
        wpsSlotBtnHtml('fx', '动效', animObj.short, '') +
      '</div>' +
      (activePop ? ('<div class="he-wps-popover" id="he-tv-wps-pop">' + popInnerHtml + '</div>') : '');

    drawerEl.querySelectorAll('[data-wps-pop]').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation();
      const k = btn.getAttribute('data-wps-pop');
      activePop = (activePop === k) ? '' : k;
      popSearchKw = '';
      renderWpsToolbar();
    }));

    const searchInp = drawerEl.querySelector('#he-wps-search');
    searchInp?.addEventListener('click', e => e.stopPropagation());
    searchInp?.addEventListener('input', e => {
      popSearchKw = e.target.value;
      renderWpsToolbar();
      const ni = drawerEl.querySelector('#he-wps-search');
      if (ni) { ni.focus(); ni.setSelectionRange(popSearchKw.length, popSearchKw.length); }
    });

    drawerEl.querySelector('#he-tv-toggle-wheel')?.addEventListener('click', e => { e.stopPropagation(); showWheelInPal = !showWheelInPal; renderWpsToolbar(); });
    if (activePop === 'pal' && showWheelInPal) {
      const wheelCv = drawerEl.querySelector('#he-hsl-wheel-cv'), lRange = drawerEl.querySelector('#he-wh-l-range'), lLbl = drawerEl.querySelector('#he-wh-l-lbl'), hexInp = drawerEl.querySelector('#he-wh-hex-inp');
      const curHex = wheelTarget === 'text' ? activePal.text : (wheelTarget === 'accent' ? activePal.accent : activePal.paper);
      const curHsl = HE.hexToHsl(curHex);
      let liveH = curHsl.h, liveS = curHsl.s, liveL = curHsl.l;
      drawHueSatWheelOnCanvas(wheelCv, liveH, liveS, liveL);
      const applyWheelHex = newHex => {
        const basePal = getEffNow().palObj;
        curCfg.customPalObj = HE.buildSmartPaletteFromPaperHex(basePal.paper, basePal, wheelTarget, newHex);
        curCfg.palette = 'custom_live';
        if (hexInp && document.activeElement !== hexInp) hexInp.value = newHex;
        if (lLbl) lLbl.textContent = String(liveL);
        drawHueSatWheelOnCanvas(wheelCv, liveH, liveS, liveL);
        refreshStageOnly(false);
      };
      let wheelDragging = false;
      const pickFromPointer = ev => {
        const rect = wheelCv.getBoundingClientRect(), r = rect.width / 2;
        const dx = ev.clientX - rect.left - r, dy = ev.clientY - rect.top - r;
        liveH = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360);
        liveS = Math.round(Math.min(100, (Math.sqrt(dx * dx + dy * dy) / r) * 100));
        applyWheelHex(HE.hslToHex(liveH, liveS, liveL));
      };
      wheelCv?.addEventListener('pointerdown', ev => { ev.stopPropagation(); wheelDragging = true; try { wheelCv.setPointerCapture(ev.pointerId); } catch (_) {} pickFromPointer(ev); });
      wheelCv?.addEventListener('pointermove', ev => { if (wheelDragging) pickFromPointer(ev); });
      const endWheelDrag = ev => { if (!wheelDragging) return; wheelDragging = false; try { wheelCv.releasePointerCapture(ev.pointerId); } catch (_) {} persistSkinToVault(false); };
      wheelCv?.addEventListener('pointerup', endWheelDrag); wheelCv?.addEventListener('pointercancel', endWheelDrag);
      lRange?.addEventListener('input', () => { liveL = parseInt(lRange.value, 10) || 50; applyWheelHex(HE.hslToHex(liveH, liveS, liveL)); });
      lRange?.addEventListener('change', () => persistSkinToVault(false));
      hexInp?.addEventListener('change', () => {
        let v = (hexInp.value || '').trim(); if (/^[0-9a-fA-F]{6}$/.test(v)) v = '#' + v;
        if (/^#[0-9a-fA-F]{3,6}$/.test(v)) { const p = HE.hexToHsl(v); liveH = p.h; liveS = p.s; liveL = p.l; if (lRange) lRange.value = String(liveL); applyWheelHex(v); persistSkinToVault(false); renderWpsToolbar(); }
      });
      drawerEl.querySelectorAll('[data-wh-target]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); wheelTarget = b.getAttribute('data-wh-target') || 'paper'; renderWpsToolbar(); }));
      drawerEl.querySelector('#he-wh-save-card')?.addEventListener('click', e => {
        e.stopPropagation(); const palNow = getEffNow().palObj, list = HE.loadCustomPalettes().slice(), newId = 'cpal_' + Date.now();
        list.unshift(Object.assign({}, palNow, { id: newId, short: '自定' + (list.length + 1), name: '自定色卡 #' + (list.length + 1) + ' (' + palNow.paper + ')' }));
        HE.saveCustomPalettes(list); curCfg.palette = newId; persistSkinToVault(false); renderWpsToolbar(); refreshStageOnly(false);
        HE.showToast('已存入纸墨色板！', 'ok');
      });
    }

    const bindPick = (attr, field, autoClosePop) => {
      drawerEl.querySelectorAll('[' + attr + ']').forEach(b => b.addEventListener('click', e => {
        e.stopPropagation(); curCfg[field] = b.getAttribute(attr);
        if (field === 'paperTex') curCfg._v192Tex = true;
        if (field === 'font' || (field === 'titleFont' && curCfg.titleFont !== 'same')) HE.ensureCloudFontLoaded(curCfg[field]);
        if (autoClosePop && !(field === 'layout' && curCfg.layout === 'custom_tpl')) activePop = '';
        persistSkinToVault(false); renderWpsToolbar(); refreshStageOnly(false);
      }));
    };
    bindPick('data-tv-lay', 'layout', true);
    bindPick('data-tv-fnt', 'font', true);
    bindPick('data-tv-tfnt', 'titleFont', true);
    bindPick('data-tv-sz', 'size', false);
    bindPick('data-tv-pal', 'palette', false);
    bindPick('data-tv-tex', 'paperTex', false);
    bindPick('data-tv-blend', 'bgBlend', false);
    bindPick('data-tv-anim', 'animFx', true);
    bindPick('data-tv-hmode', 'heroMode', false);
    bindPick('data-tv-bgmode', 'bgMode', false);

    drawerEl.querySelectorAll('[data-del-cpal]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const cid = b.getAttribute('data-del-cpal');
      HE.saveCustomPalettes(HE.loadCustomPalettes().filter(x => x.id !== cid));
      if (curCfg.palette === cid) curCfg.palette = 'warm_book';
      persistSkinToVault(false); renderWpsToolbar(); refreshStageOnly(false);
    }));
    drawerEl.querySelector('#he-tv-drawer-brush')?.addEventListener('click', e => { e.stopPropagation(); activePop = ''; renderWpsToolbar(); triggerOpenSpanBrush(); });
    drawerEl.querySelector('#he-tv-toggle-attr')?.addEventListener('click', e => { e.stopPropagation(); curCfg.showCharAttr = !curCfg.showCharAttr; persistSkinToVault(false); renderWpsToolbar(); refreshStageOnly(false); });
    drawerEl.querySelector('#he-tv-set-global-def')?.addEventListener('click', e => { e.stopPropagation(); persistSkinToVault(true); });

    const bindNumLive = (sel, field, minV, maxV, defV, isFloat) => {
      const inp = drawerEl.querySelector(sel); if (!inp) return;
      inp.addEventListener('input', () => { const v = isFloat ? parseFloat(inp.value) : parseInt(inp.value, 10); if (!isNaN(v) && v >= minV && v <= maxV) { curCfg[field] = v; refreshStageOnly(false); } });
      inp.addEventListener('change', () => { const v = isFloat ? parseFloat(inp.value) : parseInt(inp.value, 10); curCfg[field] = isNaN(v) ? defV : Math.max(minV, Math.min(maxV, v)); inp.value = String(curCfg[field]); persistSkinToVault(false); refreshStageOnly(false); });
    };
    bindNumLive('#he-tv-inp-hsc', 'heroScale', 50, 300, 100, false);
    bindNumLive('#he-tv-inp-hpx', 'heroPosX', 0, 100, 50, false);
    bindNumLive('#he-tv-inp-hp', 'heroPos', 0, 100, 18, false);
    bindNumLive('#he-tv-inp-hh', 'heroHeight', 60, 600, 260, false);
    bindNumLive('#he-tv-inp-hf', 'heroFeather', 0, 95, 55, false);
    bindNumLive('#he-tv-inp-hb', 'heroBlur', 0, 15, 0, true);
    bindNumLive('#he-tv-inp-bgop', 'bgOpacity', 0, 100, 85, false);
    bindNumLive('#he-tv-inp-bgsc', 'bgScale', 20, 250, 100, false);

    const upHeroInp = drawerEl.querySelector('#he-tv-up-hero');
    drawerEl.querySelector('#he-tv-btn-up-hero')?.addEventListener('click', e => { e.stopPropagation(); upHeroInp?.click(); });
    upHeroInp?.addEventListener('change', async e => {
      const f = Array.from(e.target.files || []).shift(); if (!f) return;
      try {
        const dataUrl = await HE.compressVisualFileToDataUrl(f), list = HE.loadHeroAssets().slice(), newId = 'hero_' + Date.now();
        list.unshift({ id: newId, dataUrl }); HE.saveHeroAssets(list);
        curCfg.heroMode = 'custom'; curCfg.heroAssetId = newId;
        persistSkinToVault(false); renderWpsToolbar(); refreshStageOnly(false);
      } catch (_) { HE.showToast('读取顶图失败', 'err'); }
    });
    drawerEl.querySelectorAll('[data-tv-hero-ast]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const aid = b.getAttribute('data-tv-hero-ast');
      if (curCfg.heroMode === 'custom' && curCfg.heroAssetId === aid) curCfg.heroMode = 'off'; else { curCfg.heroMode = 'custom'; curCfg.heroAssetId = aid; }
      persistSkinToVault(false); renderWpsToolbar(); refreshStageOnly(false);
    }));
    drawerEl.querySelectorAll('[data-del-hero-id]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const delId = b.getAttribute('data-del-hero-id');
      HE.saveHeroAssets(HE.loadHeroAssets().filter(x => x.id !== delId));
      if (curCfg.heroMode === 'custom' && curCfg.heroAssetId === delId) { curCfg.heroAssetId = ''; curCfg.heroMode = 'off'; }
      persistSkinToVault(false); renderWpsToolbar(); refreshStageOnly(false);
    }));

    const upBgInp = drawerEl.querySelector('#he-tv-up-bg');
    drawerEl.querySelector('#he-tv-btn-up-bg')?.addEventListener('click', e => { e.stopPropagation(); upBgInp?.click(); });
    upBgInp?.addEventListener('change', async e => {
      const f = Array.from(e.target.files || []).shift(); if (!f) return;
      try {
        const dataUrl = await HE.compressVisualFileToDataUrl(f), list = HE.loadBgAssets().slice(), newId = 'bg_' + Date.now();
        list.unshift({ id: newId, dataUrl }); HE.saveBgAssets(list);
        curCfg.bgMode = 'custom'; curCfg.bgAssetId = newId;
        persistSkinToVault(false); renderWpsToolbar(); refreshStageOnly(false);
      } catch (_) { HE.showToast('读取纸底图失败', 'err'); }
    });
    drawerEl.querySelectorAll('[data-tv-bg-ast]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const aid = b.getAttribute('data-tv-bg-ast');
      if (curCfg.bgMode === 'custom' && curCfg.bgAssetId === aid) curCfg.bgMode = 'off'; else { curCfg.bgMode = 'custom'; curCfg.bgAssetId = aid; }
      persistSkinToVault(false); renderWpsToolbar(); refreshStageOnly(false);
    }));
    drawerEl.querySelectorAll('[data-del-bg-id]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const delId = b.getAttribute('data-del-bg-id');
      HE.saveBgAssets(HE.loadBgAssets().filter(x => x.id !== delId));
      if (curCfg.bgMode === 'custom' && curCfg.bgAssetId === delId) { curCfg.bgAssetId = ''; curCfg.bgMode = 'off'; }
      persistSkinToVault(false); renderWpsToolbar(); refreshStageOnly(false);
    }));

    drawerEl.querySelector('#he-tv-cycle-bgrep')?.addEventListener('click', e => {
      e.stopPropagation(); const order = ['repeat', 'cover', 'top'];
      curCfg.bgRepeat = order[(order.indexOf(curCfg.bgRepeat || 'repeat') + 1) % order.length];
      persistSkinToVault(false); renderWpsToolbar(); refreshStageOnly(false);
    });
    drawerEl.querySelector('#he-tv-add-font')?.addEventListener('click', e => { e.stopPropagation(); HE.openCustomFontManagerModal(newId => { if (newId) curCfg.font = newId; persistSkinToVault(false); renderWpsToolbar(); refreshStageOnly(false); }); });
    drawerEl.querySelector('#he-tv-edit-tpl')?.addEventListener('click', e => { e.stopPropagation(); activePop = ''; HE.openCustomSkinWorkshopModal(() => { curCfg.layout = 'custom_tpl'; persistSkinToVault(false); renderWpsToolbar(); refreshStageOnly(false); }); });
    drawerEl.querySelector('#he-tv-back-raw')?.addEventListener('click', e => { e.stopPropagation(); forceSkinView = false; activePop = ''; syncTopModalTitle(); renderWpsToolbar(); refreshStageOnly(false); });
  }

  function refreshStageOnly(animateFlip) {
    HE.ensureArtisticWebFontsLoaded(curCfg.font, curCfg.titleFont, curCfg.spanRules, curCfg.layout);
    const pagedInfo = (isPagedMode && forceSkinView && pagesArr.length > 1)
      ? { paras: pagesArr[curPageIdx] || pagesArr[0], pageIdx: curPageIdx, totalPages: pagesArr.length }
      : null;
    const contBarHtml = forceSkinView
      ? ('<div style="width:100%; max-width:636px; margin:14px auto 4px; display:flex; justify-content:space-between; align-items:center; padding:8px 12px; background:var(--he-panel); border:1px solid var(--he-border); border-radius:8px;"><span class="he-hint">当前共 ' + (storyObj.content || '').length + ' 字 · 可顺着末尾继续扩写</span><button type="button" class="he-btn he-btn-primary" id="he-tv-cont-chap">' + ICONS.spark + ' <span>无缝续写下一章</span></button></div>')
      : '';
    bodyEl.innerHTML = '<div id="he-tv-img-result" style="display:none; width:100%; max-width:650px; margin:0 auto 12px;" class="he-card"></div><div id="he-tv-stage" class="' + (animateFlip ? 'he-paged-anim' : '') + '" style="width:100%; display:flex; justify-content:center;">' + HE.renderStoryStageHtml(storyObj, forceSkinView, curCfg, pagedInfo) + '</div>' + contBarHtml;
    syncPageBar();
    HE.startTheaterAnimFx(forceSkinView ? (curCfg.animFx || 'off') : 'off', getEffNow().palObj);

    bodyEl.querySelector('#he-tv-cont-chap')?.addEventListener('click', async ev => {
      ev.stopPropagation();
      if (HE.state.isSummarizing) { HE.showToast('已有任务运行中', 'err'); return; }
      const guide = await HE.openCustomInputModal('无缝续写下一章', '选填本章剧情走向叮嘱（留空则顺着上文情绪自然推进 3500+ 字新章节）：', '', true, '例：写跨年零点钟声响起后的靠近...');
      if (guide === null) return;
      const btnEl = bodyEl.querySelector('#he-tv-cont-chap');
      HE.state.isSummarizing = true; HE.updateFabBusyBadge(true, '续写新章');
      if (btnEl) btnEl.innerHTML = ICONS.spark + ' <span>续写中...</span>';

      const dWork = HE.getWorkingData(), gs = HE.state.globalSettings, cName = storyObj.charName || HE.getCtx().name2 || 'Char';
      const styleRule = (gs.enableSideStoryStyle !== false && gs.sideStoryStylePrompt?.trim()) ? ('\n【文风要求】：' + gs.sideStoryStylePrompt.trim()) : '';
      const sys = '你是长篇特刊主笔。请严格延续角色「' + cName + '」（Char）的视角，紧接【前文末尾】无缝续写 1~2 个全新饱满章节（约 3000~4500 字）！\n- 开头用 `### 新章节名` 起笔，保持 2~4 句话空一行的呼吸感短段落，穿插 1~2 句 `> 独占一行的撞色金句腰封`；严禁输出 HTML 标签。' + styleRule;
      const usr = '【角色(' + cName + ')心智档案】\n' + HE.buildDynamicControlBlock(dWork, false, false) + '\n\n【前文末尾 2200 字切片】\n' + String(storyObj.content || '').slice(-2200) + (guide.trim() ? ('\n\n【本章续写走向】：' + guide.trim()) : '');

      const res = await HE.callCleanLLM(sys, usr, len => {
        HE.updateFabBusyBadge(true, '续' + len + '字');
        if (btnEl && document.body.contains(btnEl)) btnEl.innerHTML = ICONS.spark + ' <span>+' + len + '字...</span>';
      }, true, '无缝续写新章', 8192);
      HE.state.isSummarizing = false; HE.updateFabBusyBadge(false);
      if (!res?.text) { refreshStageOnly(false); return; }

      const nextChunk = HE.stripModelReasoningBlocks(res.text).replace(/<!--\s*(?:TITLE|COORDS|TAGS|EPIGRAPH|AMBIENT)\s*[:：][\s\S]*?-->/gi, '').trim();
      storyObj.content = String(storyObj.content || '').trim() + '\n\n' + nextChunk;
      const vault = HE.loadSideStoryVault().slice(), hit = vault.find(x => x.id === storyObj.id);
      if (hit) { hit.content = storyObj.content; HE.saveSideStoryVault(vault); }
      pagesArr = buildBalancedPagesFromStory(storyObj);
      if (isPagedMode) curPageIdx = Math.max(0, pagesArr.length - 1);
      syncTopModalTitle(); refreshStageOnly(true);
      if (typeof HE.state.activeSideStoryRefreshHook === 'function') HE.state.activeSideStoryRefreshHook();
      HE.flashFabDoneCheckmark();
      HE.showToast('新章已续入！总计 ' + storyObj.content.length + ' 字', 'ok');
    });
  }

  bodyEl.onclick = e => {
    if (activePop) { activePop = ''; renderWpsToolbar(); return; }
    const red = e.target.closest('.he-redact-bar');
    if (red) { e.stopPropagation(); red.classList.toggle('is-open'); return; }
    if (isPagedMode && forceSkinView && pagesArr.length > 1 && !String(window.getSelection?.()?.toString() || '').trim()) {
      const rect = bodyEl.getBoundingClientRect(), relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (relX < 0.22 && curPageIdx > 0) { curPageIdx--; refreshStageOnly(true); bodyEl.scrollTop = 0; }
      else if (relX > 0.78 && curPageIdx < pagesArr.length - 1) { curPageIdx++; refreshStageOnly(true); bodyEl.scrollTop = 0; }
    }
  };

  if (toggleBtn) toggleBtn.onclick = e => { e.stopPropagation(); drawerOpen = !drawerOpen; activePop = ''; renderWpsToolbar(); };

  syncTopModalTitle();
  renderWpsToolbar();
  viewer.classList.add('he-open');
  refreshStageOnly(false);

  const imgBtn = document.getElementById('he-tv-save-img');
  const htmlBtn = document.getElementById('he-tv-save-html');
  const copyBtn = document.getElementById('he-tv-copy-txt');

  if (imgBtn) {
    imgBtn.onclick = async e => {
      e.stopPropagation();
      if (activePop) { activePop = ''; renderWpsToolbar(); }
      const wasPaged = isPagedMode;
      if (wasPaged) { isPagedMode = false; refreshStageOnly(false); }
      const stageNode = bodyEl.querySelector('#he-tv-stage .he-stage-wrap') || bodyEl.querySelector('#he-tv-stage .he-theater-sandbox') || bodyEl.querySelector('#he-tv-stage');
      const eff = getEffNow(), outerBg = forceSkinView ? eff.palObj.bg : '#141519';
      const fontIds = [eff.cfg.font];
      if (eff.cfg.titleFont && eff.cfg.titleFont !== 'same') fontIds.push(eff.cfg.titleFont);
      if (eff.cfg.layout === 'editorial_poster' || eff.cfg.layout === 'midnight_qa') fontIds.push('en_cinzel');
      if (eff.cfg.layout === 'guofeng_poster' || eff.cfg.layout === 'vertical_editorial') fontIds.push('zhimang');
      (eff.cfg.spanRules || []).forEach(r => { if (r?.font && r.font !== 'same') fontIds.push(r.font); });

      const origHtml = imgBtn.innerHTML;
      imgBtn.innerHTML = '<span>绘图中...</span>';
      try {
        const urls = await HE.exportElementAsPngImages(stageNode, storyObj.title || '特刊卡片', outerBg, fontIds);
        if (wasPaged) { isPagedMode = true; refreshStageOnly(false); }
        const resBox = bodyEl.querySelector('#he-tv-img-result');
        if (resBox && urls.length) {
          resBox.style.display = 'flex';
          resBox.innerHTML = '<div class="he-card-head"><span>完整超清长图已生成！（长按图片保存至手机相册）</span><button type="button" class="he-btn" id="he-tv-hide-img">' + ICONS.close + '</button></div><img src="' + urls[0] + '" alt="超清长图" style="width:100%; height:auto; border-radius:6px; border:1px solid var(--he-border);" />';
          resBox.querySelector('#he-tv-hide-img')?.addEventListener('click', ev => { ev.stopPropagation(); resBox.style.display = 'none'; });
          bodyEl.scrollTop = 0;
        }
        HE.showToast('完整超清长图已生成！长按图片可存相册', 'ok');
      } catch (err) {
        if (wasPaged) { isPagedMode = true; refreshStageOnly(false); }
        HE.downloadStandaloneHtmlCard(storyObj, forceSkinView, curCfg);
        HE.showErrorAlertModal?.('生成长图受限', '已自动为您导出独立 .html 纪念卡！', String(err?.message || err));
      } finally {
        imgBtn.innerHTML = origHtml;
      }
    };
  }
  if (htmlBtn) htmlBtn.onclick = e => { e.stopPropagation(); HE.downloadStandaloneHtmlCard(storyObj, forceSkinView, curCfg); HE.showToast('已导出独立 .html 纪念卡', 'ok'); };
  if (copyBtn) copyBtn.onclick = async e => {
    e.stopPropagation();
    const txt = forceSkinView ? HE.normalizeTextForSkinEngine(storyObj.content || '') : HE.extractPlainTextFromHtml(storyObj.content || '');
    if (await HE.copyTextSafe(txt || storyObj.content || '')) HE.showToast('已复制正文', 'ok');
  };
};

HE.closeTheaterViewerModal = function () {
  HE.stopTheaterAnimFx();
  try { document.activeElement?.blur?.(); } catch (_) {}
  document.getElementById('he-theater-viewer')?.classList.remove('he-open');
};
// === [he_theater.js 中篇结束！回复“继续”获取最后 220 行尾篇即可彻底收工] ===
  // === [he_theater.js 尾篇起点：紧接中篇末尾粘贴（带搜索番外总馆 + 完整闭合）] ===

HE.openSideStoryWbPickerModal = function (d, fromSummaryTab) {
  const books = HE.getFastWorldBookNamesList();
  if (!books.length) { HE.showToast('未检测到可用的世界书', 'err'); return; }
  const bound = HE.getCharacterBoundWorldBook(), { ICONS, escapeHtml } = HE;
  books.sort((a, b) => (a === bound ? -1 : (b === bound ? 1 : a.localeCompare(b))));
  let curBook = bound || books[0], entries = [], ddOpen = false;
  const pickedMap = new Map((d.ssPickedWbEntries || []).map(it => [it.key, it]));

  HE.openSubModal('勾选本卡世界书前史/补充人设', '<div id="he-sswb-wrap" style="display:flex; flex-direction:column; gap:8px;"></div>', false, body => {
    const wrap = body.querySelector('#he-sswb-wrap');
    let filterKw = '';
    const loadBook = async bName => { curBook = bName; ddOpen = false; renderAll(true); entries = await HE.fetchEntriesOfWorldBook(bName); renderAll(false); };
    const renderAll = loading => {
      const q = filterKw.trim().toLowerCase();
      const shown = entries.filter(e => !q || e.name.toLowerCase().includes(q) || e.content.toLowerCase().includes(q));
      const ddHtml = ddOpen ? ('<div class="he-custom-dd-list">' + books.map(b => '<button type="button" class="he-custom-dd-opt ' + (b === curBook ? 'is-on' : '') + '" data-pick-b="' + escapeHtml(b) + '"><span>' + escapeHtml(b) + (b === bound ? ' (绑定)' : '') + '</span>' + (b === curBook ? '<span>✓</span>' : '') + '</button>').join('') + '</div>') : '';
      wrap.innerHTML =
        '<div class="he-row" style="justify-content:space-between; align-items:center;">' +
          '<div class="he-custom-dd" style="flex:1; max-width:250px;"><button type="button" class="he-custom-dd-btn" id="he-sswb-dd"><span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + escapeHtml(curBook) + '</span><span style="color:var(--he-accent); font-size:11px;">' + (ddOpen ? '▲' : '▼') + '</span></button>' + ddHtml + '</div>' +
          '<div class="he-row"><button type="button" class="he-btn" id="he-sswb-cancel">' + ICONS.back + ' <span>返回</span></button><button type="button" class="he-btn he-btn-danger" id="he-sswb-clear"><span>清空</span></button><button type="button" class="he-btn he-btn-primary" id="he-sswb-done">' + ICONS.check + ' <span>保存(' + pickedMap.size + ')</span></button></div>' +
        '</div>' +
        '<input class="he-input" id="he-sswb-filter" value="' + escapeHtml(filterKw) + '" placeholder="🔍 过滤条目名称或正文关键词..." />' +
        '<div id="he-sswb-list" style="display:flex; flex-direction:column; gap:6px; max-height:50vh; overflow-y:auto; touch-action:pan-y !important;">' +
          (loading ? ('<div class="he-hint">正在读取《' + escapeHtml(curBook) + '》...</div>') : (shown.map((ent, idx) => {
            const k = curBook + '::' + ent.name;
            return '<label class="he-card" style="cursor:pointer; padding:8px 10px;"><div class="he-row"><input type="checkbox" class="he-sswb-chk" data-idx="' + idx + '" data-k="' + escapeHtml(k) + '" ' + (pickedMap.has(k) ? 'checked' : '') + ' /><b>' + escapeHtml(ent.name) + '</b>' + (ent.disabled ? '<span class="he-badge">未启用</span>' : '') + '</div><div class="he-hint">' + escapeHtml(ent.content.slice(0, 80)) + '...</div></label>';
          }).join('') || '<div class="he-hint">无匹配条目</div>')) +
        '</div>';
      wrap.querySelector('#he-sswb-dd')?.addEventListener('click', e => { e.stopPropagation(); ddOpen = !ddOpen; renderAll(false); });
      wrap.querySelectorAll('[data-pick-b]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); loadBook(b.getAttribute('data-pick-b')); }));
      wrap.querySelector('#he-sswb-filter')?.addEventListener('input', e => { filterKw = e.target.value; renderAll(false); const ni = wrap.querySelector('#he-sswb-filter'); if (ni) { ni.focus(); ni.setSelectionRange(filterKw.length, filterKw.length); } });
      wrap.querySelectorAll('.he-sswb-chk').forEach(chk => chk.addEventListener('change', () => {
        const ent = shown[parseInt(chk.getAttribute('data-idx'), 10)], k = chk.getAttribute('data-k');
        if (!ent || !k) return;
        if (chk.checked) pickedMap.set(k, { key: k, name: ent.name, content: ent.content }); else pickedMap.delete(k);
        const doneSpan = wrap.querySelector('#he-sswb-done span'); if (doneSpan) doneSpan.textContent = '保存(' + pickedMap.size + ')';
      }));
      wrap.querySelector('#he-sswb-cancel')?.addEventListener('click', () => { if (fromSummaryTab) HE.closeSubModal(); else HE.openSideStoryModal(d); });
      wrap.querySelector('#he-sswb-clear')?.addEventListener('click', () => { pickedMap.clear(); renderAll(false); });
      wrap.querySelector('#he-sswb-done')?.addEventListener('click', async () => {
        d.ssPickedWbEntries = Array.from(pickedMap.values());
        await HE.saveWorkingData();
        if (fromSummaryTab) { HE.closeSubModal(); HE.renderSingleTabLazy('npcs', true); } else HE.openSideStoryModal(d);
      });
    };
    loadBook(curBook);
  });
};

HE.pickRandomBlindSideStoryPreset = function () {
  const gs = HE.state.globalSettings, all = HE.getAllSideStoryPresets();
  const poolIds = Array.isArray(gs.ssBlindPool) && gs.ssBlindPool.length ? new Set(gs.ssBlindPool) : null;
  const candidates = poolIds ? all.filter(p => poolIds.has(p.id)) : all;
  const list = candidates.length ? candidates : all;
  return list[Math.floor(Math.random() * list.length)] || HE.BUILTIN_SIDE_STORIES[0];
};

HE.executeSideStoryGeneration = async function (d, presetObj, extraNote, attachContext, onBtnProgress, isAutoTrigger) {
  const S = HE.state, gs = S.globalSettings;
  if (S.isSummarizing) { if (!isAutoTrigger) HE.showToast('已有生成任务运行中', 'err'); return null; }
  const sysInstruction = String(presetObj?.content || '').trim();
  const rMode = presetObj?.renderMode || (presetObj?.htmlMode === false ? 'skin' : 'html');
  const isSkinMode = rMode === 'skin';
  if (!sysInstruction) return null;

  const ctx = HE.getCtx(), rt = S.remoteEditTarget;
  const profName = HE.getCurrentProfile(d)?.name;
  const curCharName = rt ? rt.charName : ((profName && profName !== '主控角色' && profName !== '当前角色') ? profName : (ctx.name2 || '角色'));
  const curUserName = ctx.name1 || window.name1 || 'User';
  const curChatId = rt ? rt.chatId : (ctx.chatId || '');
  const tplShortName = String(presetObj?.name || '特刊').replace(/^\[.*?\]\s*/, '').slice(0, 14);
  const floorDepth = Math.max(0, Math.min(200, parseInt(gs.ssContextFloors, 10) ?? 15));
  const targetWords = Math.max(500, Math.min(20000, parseInt(gs.ssTargetWords, 10) || 8000));
  const minReqTokens = Math.max(8192, Math.round(targetWords * 1.65));

  const ctxBlocks = [HE.buildArchiveDepthContextHint(d, curCharName, curUserName)];
  if (d.ssAttachCardDesc !== false) { const bio = HE.getActiveCharacterBaseBio(); if (bio) ctxBlocks.push('【对方角色(Char · ' + curCharName + ')原始设定】\n' + bio); }
  if (d.ssAttachUserPersona !== false) { const uBio = HE.getActiveUserPersonaBio(); if (uBio) ctxBlocks.push('【互动对象 · ' + uBio + '】'); }
  if (Array.isArray(d.ssPickedWbEntries) && d.ssPickedWbEntries.length) ctxBlocks.push('【精选世界书补充设定】\n' + d.ssPickedWbEntries.map(e => '• [' + e.name + ']：' + e.content).join('\n'));
  if (attachContext !== false) {
    ctxBlocks.push('【角色(' + curCharName + ')长期心智与分幕记忆档案】\n' + HE.buildFormattedPromptBlock(d, false, false));
    if (HE.isValidActiveChat() && floorDepth > 0) {
      const total = (ctx.chat || []).length;
      const slice = HE.extractChatSliceText(Math.max(0, total - floorDepth), Math.max(0, total - 1), '');
      if (slice.text) ctxBlocks.push('【最近 ' + floorDepth + ' 楼现场对话片段】\n' + slice.text);
    }
  }
  if (extraNote) ctxBlocks.push('【本次特别命题与细节叮嘱（最高优先级）】：' + extraNote);

  const lengthRule = '\n\n【目标篇幅与章节呼吸感要求】：\n- 严格站在角色「' + curCharName + '」（Char）的视角撰写（切勿将玩家「' + curUserName + '」误作第一人称“我”！）。\n- 请围绕 **' + targetWords + ' 字左右的目标体量** 充分展开细节、场景对话与潜台词张力（切忌草草收尾！），自然划分为 4~7 个饱满章节并保持 2~4 句话分段空行的呼吸感！';
  const styleAddon = (gs.enableSideStoryStyle !== false && gs.sideStoryStylePrompt?.trim()) ? ('\n\n【行文文风与去八股审美要求】：\n' + gs.sideStoryStylePrompt.trim()) : '';

  S.isSummarizing = true;
  HE.updateFabBusyBadge(true, isAutoTrigger ? '盲盒特刊' : '写长卷');

  const sys = (isSkinMode ? (HE.LITERARY_SKIN_TEXT_PROTOCOL + '\n\n【本次创作主题要求】：\n' + sysInstruction) : (HE.MODERN_UI_HTML_PROTOCOL + '\n\n【本次创作主题与现代UI载体要求】：\n' + sysInstruction)) + lengthRule + styleAddon;
  const res = await HE.callCleanLLM(sys, ctxBlocks.join('\n\n'), len => { HE.updateFabBusyBadge(true, len + '字'); if (typeof onBtnProgress === 'function') onBtnProgress(len); }, true, curCharName + '·《' + tplShortName + '》', minReqTokens);

  S.isSummarizing = false;
  HE.updateFabBusyBadge(false);
  if (!res?.text) { if (typeof S.activeSideStoryRefreshHook === 'function') S.activeSideStoryRefreshHook(); return null; }

  const stripped = HE.stripModelReasoningBlocks(res.text);
  const { title: aiTitle, body: cleanBody, meta: aiMeta } = HE.extractAiCustomTitle(stripped, extraNote ? extraNote.slice(0, 18) : tplShortName);
  const initSkinCfg = JSON.parse(JSON.stringify({
    layout: presetObj?.defLayout || gs.ssSkinLayout || 'vertical_editorial',
    palette: presetObj?.defPalette || gs.ssSkinPalette || 'warm_book',
    customPalObj: gs.ssCustomPalObj || null,
    font: gs.ssSkinFont || 'chuxia', titleFont: gs.ssTitleFont || 'same', size: gs.ssSkinSize || 'md',
    paperTex: gs.ssPaperTex || 'flat', _v192Tex: true, animFx: gs.ssAnimFx || 'off',
    showCharAttr: !!gs.ssShowCharAttr, heroMode: gs.ssHeroMode || 'off',
    heroHeight: Number(gs.ssHeroHeight) || 260, heroScale: Number(gs.ssHeroScale) || 100,
    heroPosX: Number(gs.ssHeroPosX ?? 50), heroPos: Number(gs.ssHeroPos ?? 18),
    heroFeather: Number(gs.ssHeroFeather ?? 55), heroBlur: Number(gs.ssHeroBlur ?? 0), heroAssetId: gs.ssHeroAssetId || '',
    bgMode: gs.ssBgMode || 'off', bgBlend: gs.ssBgBlend || 'multiply', bgOpacity: Number(gs.ssBgOpacity ?? 85),
    bgScale: Number(gs.ssBgScale) || 100, bgRepeat: gs.ssBgRepeat || 'repeat', bgAssetId: gs.ssBgAssetId || '',
    spanRules: []
  }));

  const savedStory = HE.addStoryToGlobalVault({
    charName: curCharName, chatId: curChatId, templateName: tplShortName,
    renderMode: isSkinMode ? 'skin' : 'html', htmlMode: !isSkinMode, skinCfg: initSkinCfg, meta: aiMeta,
    title: aiTitle, time: new Date().toLocaleString(), content: cleanBody
  });

  if (HE.isValidActiveChat()) { d.lastSideStoryFloor = Math.max(0, (ctx.chat || []).length - 1); await HE.saveWorkingData(false); }
  if (typeof S.activeSideStoryRefreshHook === 'function') S.activeSideStoryRefreshHook();
  HE.flashFabDoneCheckmark();
  HE.showToast('《' + aiTitle + '》(' + cleanBody.length + '字) 已成刊 · 点此赏阅', 'ok', () => HE.openTheaterViewerModal(savedStory), 5500);
  return savedStory;
};

HE.openSideStoryModal = function (d) {
  const S = HE.state, ctx = HE.getCtx(), rt = S.remoteEditTarget;
  const { ICONS, escapeHtml, SS_LAYOUTS, BUILTIN_SIDE_STORIES } = HE;
  const profName = HE.getCurrentProfile(d)?.name;
  const activeCharDefault = rt ? rt.charName : ((profName && profName !== '主控角色' && profName !== '当前角色') ? profName : (ctx.name2 || ''));
  const activeChatId = rt ? rt.chatId : (ctx.chatId || '');
  const vaultInit = HE.loadSideStoryVault();
  const hasCurrentCharStories = activeCharDefault && vaultInit.some(s => s.charName === activeCharDefault);

  let attachContext = true, vaultTab = 'all', charFilter = hasCurrentCharStories ? activeCharDefault : 'ALL';
  let onlyCurrentChat = false, searchKw = '', pageLimit = 15, batchMode = false, openDdKey = '', ddFilterKw = '', styleFoldOpen = false;
  const selectedBatchIds = new Set();

  const NY_QUICK_LIST = [
    { id: 'ss_ny_zine', label: '✦ 岁末错位画报' }, { id: 'ss_ny_qa', label: '✦ 微醺私密访谈Q&A' },
    { id: 'ss_ny_seasons', label: '✦ 四时竖题长笺' }, { id: 'ss_ny_ancient', label: '✦ 古风守岁帖' },
    { id: 'ss_ny_meta', label: '✦ 跨次元Meta长信' }
  ];

  function buildFullDdHtml(ddKey, curLabel, items, dataAttr, curVal, maxW, searchable) {
    const isOpen = openDdKey === ddKey;
    const q = searchable ? ddFilterKw.trim().toLowerCase() : '';
    const shown = q ? items.filter(it => it.label.toLowerCase().includes(q)) : items;
    const searchInputHtml = searchable ? ('<input class="he-input" id="he-dd-live-search" value="' + escapeHtml(ddFilterKw) + '" placeholder="🔍 输入关键词搜索..." style="height:28px !important; font-size:12px !important; margin-bottom:4px;" />') : '';
    const listHtml = isOpen ? ('<div class="he-custom-dd-list">' + searchInputHtml + (shown.map(it => '<button type="button" class="he-custom-dd-opt ' + (it.val === curVal ? 'is-on' : '') + '" ' + dataAttr + '="' + escapeHtml(it.val) + '"><span>' + escapeHtml(it.label) + '</span>' + (it.val === curVal ? '<span>✓</span>' : '') + '</button>').join('') || '<div class="he-hint">无匹配项</div>') + '</div>') : '';
    return '<div class="he-custom-dd" style="' + (maxW ? ('max-width:' + maxW + ';') : '') + '"><button type="button" class="he-custom-dd-btn" data-dd-toggle="' + ddKey + '"><span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + escapeHtml(curLabel) + '</span><span style="color:var(--he-accent); font-size:10.5px; flex-shrink:0;">' + (isOpen ? '▲' : '▼') + '</span></button>' + listHtml + '</div>';
  }

  function renderBox(body) {
    const gs = S.globalSettings;
    const prevNoteEl = body.querySelector('#he-ss-extra-note'); if (prevNoteEl) S.ssDraftExtraNote = prevNoteEl.value;
    const prevStyFold = body.querySelector('#he-ss-style-fold'); if (prevStyFold) styleFoldOpen = prevStyFold.open;

    const allPresets = HE.getAllSideStoryPresets(), allFonts = HE.getAllAvailableSkinFonts(), allPals = HE.getAllAvailablePalettes(), allStyles = HE.getAllStylePresets();
    const curPrm = allPresets.find(p => p.id === gs.activeSideStoryId) || BUILTIN_SIDE_STORIES[0];
    const promptText = curPrm.builtin ? curPrm.content : (gs.customSideStoryPrompt || curPrm.content);
    const curRenderMode = gs.customSideStoryRenderMode || curPrm.renderMode || 'skin';
    const isSkinMode = curRenderMode === 'skin';
    const wbPickedCnt = Array.isArray(d.ssPickedWbEntries) ? d.ssPickedWbEntries.length : 0;

    const curStyObj = allStyles.find(s => s.id === gs.activeStylePresetId) || allStyles[0];
    const styDdHtml = buildFullDdHtml('style_pre', curStyObj ? curStyObj.name : '选择文风预设', allStyles.map(s => ({ val: s.id, label: s.name })), 'data-pick-ss-sty', curStyObj?.id || '', '', false);

    const actsCnt = Array.isArray(d?.acts) ? d.acts.filter(a => a && a.summary).length : 0;
    const chatLen = HE.isValidActiveChat() ? (ctx.chat || []).length : 0;
    const depthBadgeTxt = (actsCnt >= 2 || chatLen >= 28) ? ('深厚羁绊档 (' + actsCnt + '幕/' + chatLen + '楼)') : ('初逢浅存档 (' + chatLen + '楼·自动写序章)');
    const nyQuickPillsHtml = NY_QUICK_LIST.map(it => '<button type="button" class="he-pill-chip ' + (curPrm.id === it.id ? 'is-on' : '') + '" data-ny-quick="' + it.id + '">' + escapeHtml(it.label) + '</button>').join('');

    const vault = HE.loadSideStoryVault();
    const starredTotal = vault.filter(s => s.starred).length, unstarredTotal = vault.length - starredTotal;
    const allCharsInVault = Array.from(new Set([activeCharDefault, ...vault.map(s => s.charName)].filter(Boolean)));
    if (charFilter !== 'ALL' && !allCharsInVault.includes(charFilter)) charFilter = 'ALL';

    const filteredList = vault.filter(st => {
      if (vaultTab === 'starred' && !st.starred) return false;
      if (charFilter !== 'ALL' && st.charName !== charFilter) return false;
      if (onlyCurrentChat && activeChatId && st.chatId !== activeChatId) return false;
      if (searchKw) { const q = searchKw.toLowerCase(); if (!(st.charName + ' ' + st.title + ' ' + st.templateName + ' ' + st.chatId).toLowerCase().includes(q)) return false; }
      return true;
    });
    const visibleSlice = filteredList.slice(0, pageLimit), hasMore = filteredList.length > pageLimit;

    const presetDdHtml = buildFullDdHtml('preset', curPrm.name, allPresets.map(p => ({ val: p.id, label: p.name })), 'data-pick-ss-prm', curPrm.id, '', true);
    const rModeItems = [{ val: 'skin', label: '海报/书页装帧 (WPS极简工具栏/正片叠底纸纹/超清导图)' }, { val: 'html', label: 'AI 自由画网页 (匿名论坛盖楼/手机终端)' }];
    const rModeDdHtml = buildFullDdHtml('rmode', (rModeItems.find(x => x.val === curRenderMode) || rModeItems[0]).label, rModeItems, 'data-pick-ss-rmode', curRenderMode, '', false);

    const curLayObj = SS_LAYOUTS.find(x => x.id === gs.ssSkinLayout) || SS_LAYOUTS[0];
    const curPalObj = allPals.find(x => x.id === gs.ssSkinPalette) || allPals[1];
    const curFntObj = allFonts.find(x => x.id === gs.ssSkinFont) || allFonts[0];
    const qTri = ddFilterKw.trim().toLowerCase();
    const searchBarTri = '<input class="he-input" id="he-dd-live-search" value="' + escapeHtml(ddFilterKw) + '" placeholder="🔍 搜索选项..." style="height:28px !important; font-size:12px !important; margin-bottom:4px;" />';
    let sharedTriListHtml = '';
    if (openDdKey === 'lay') sharedTriListHtml = '<div class="he-custom-dd-list">' + searchBarTri + SS_LAYOUTS.filter(x => !qTri || x.name.toLowerCase().includes(qTri)).map(x => '<button type="button" class="he-custom-dd-opt ' + (x.id === curLayObj.id ? 'is-on' : '') + '" data-pick-ss-lay="' + x.id + '"><span>' + escapeHtml(x.name) + '</span>' + (x.id === curLayObj.id ? '<span>✓</span>' : '') + '</button>').join('') + '</div>';
    else if (openDdKey === 'pal') sharedTriListHtml = '<div class="he-custom-dd-list">' + searchBarTri + allPals.filter(x => !qTri || x.name.toLowerCase().includes(qTri)).map(x => '<button type="button" class="he-custom-dd-opt ' + (x.id === curPalObj.id ? 'is-on' : '') + '" data-pick-ss-pal="' + escapeHtml(x.id) + '"><span>' + escapeHtml(x.name) + '</span>' + (x.id === curPalObj.id ? '<span>✓</span>' : '') + '</button>').join('') + '</div>';
    else if (openDdKey === 'fnt') sharedTriListHtml = '<div class="he-custom-dd-list">' + searchBarTri + allFonts.filter(x => !qTri || x.name.toLowerCase().includes(qTri)).map(x => '<button type="button" class="he-custom-dd-opt ' + (x.id === curFntObj.id ? 'is-on' : '') + '" data-pick-ss-fnt="' + escapeHtml(x.id) + '"><span>' + escapeHtml(x.name) + '</span>' + (x.id === curFntObj.id ? '<span>✓</span>' : '') + '</button>').join('') + '</div>';

    const triSkinBarHtml = isSkinMode ? (
      '<div class="he-custom-dd" style="position:relative !important; width:100% !important;">' +
        '<div class="he-wps-ribbon">' +
          '<button type="button" class="he-wps-slot ' + (openDdKey === 'lay' ? 'is-open' : '') + '" data-dd-toggle="lay" style="flex:1 !important; max-width:none !important;"><span class="he-wps-k">版式</span><span class="he-wps-v">' + escapeHtml(curLayObj.short) + '</span><span class="he-wps-arr">' + (openDdKey === 'lay' ? '▲' : '▼') + '</span></button>' +
          '<button type="button" class="he-wps-slot ' + (openDdKey === 'pal' ? 'is-open' : '') + '" data-dd-toggle="pal" style="flex:1 !important; max-width:none !important;"><span class="he-wps-dot" style="background:' + curPalObj.paper + ' !important;"></span><span class="he-wps-v">' + escapeHtml(curPalObj.short) + '</span><span class="he-wps-arr">' + (openDdKey === 'pal' ? '▲' : '▼') + '</span></button>' +
          '<button type="button" class="he-wps-slot ' + (openDdKey === 'fnt' ? 'is-open' : '') + '" data-dd-toggle="fnt" style="flex:1 !important; max-width:none !important;"><span class="he-wps-k">字体</span><span class="he-wps-v">' + escapeHtml(curFntObj.short) + '</span><span class="he-wps-arr">' + (openDdKey === 'fnt' ? '▲' : '▼') + '</span></button>' +
        '</div>' +
        sharedTriListHtml +
      '</div>'
    ) : '';

    const charItems = [{ val: 'ALL', label: '全部角色总馆 (' + vault.length + ')' }, ...allCharsInVault.map(cn => ({ val: cn, label: '角色：' + cn + ' (' + vault.filter(s => s.charName === cn).length + ')' }))];
    const charDdHtml = buildFullDdHtml('char', (charItems.find(x => x.val === charFilter) || charItems[0]).label, charItems, 'data-pick-vt-char', charFilter, '210px', false);

    const blindSet = new Set(Array.isArray(gs.ssBlindPool) && gs.ssBlindPool.length ? gs.ssBlindPool : allPresets.map(p => p.id));
    const blindPoolChecksHtml = allPresets.map(p => '<label class="he-mod-chk-label"><input type="checkbox" class="he-ss-pool-chk" value="' + escapeHtml(p.id) + '" ' + (blindSet.has(p.id) ? 'checked' : '') + ' /><span>' + escapeHtml(p.name.replace(/^\[.*?\]\s*/, '')) + '</span></label>').join('');

    const archiveHtml = !visibleSlice.length
      ? '<div class="he-hint">暂无特刊或番外。点上方快捷胶囊即可生成章节呼吸感长卷！</div>'
      : visibleSlice.map((st, idx) => {
        const shortBranch = st.chatId ? String(st.chatId).slice(-10) : '';
        const isChecked = selectedBatchIds.has(st.id) ? 'checked' : '';
        return '<details class="he-fold he-ss-item-fold" data-ss-id="' + escapeHtml(st.id) + '" ' + (idx === 0 && !batchMode ? 'open' : '') + '>' +
          '<summary><span style="display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap; flex:1; min-width:0;">' +
            (batchMode ? ('<input type="checkbox" class="he-ss-batch-chk" data-id="' + escapeHtml(st.id) + '" ' + isChecked + ' onclick="event.stopPropagation();" />') : '') +
            '<button type="button" class="he-star-btn ' + (st.starred ? 'is-starred' : '') + '" data-ss-star="' + escapeHtml(st.id) + '">' + (st.starred ? ICONS.starFill : ICONS.star) + '</button>' +
            '<span class="he-char-tag">' + escapeHtml(st.charName || '角色') + '</span>' +
            '<span style="word-break:break-all;">' + escapeHtml(st.title || '番外特刊') + '</span>' +
            (st.templateName ? ('<span class="he-badge">' + escapeHtml(st.templateName) + '</span>') : '') +
            '<small style="color:var(--he-muted); font-weight:normal;">' + (st.content || '').length + '字 · ' + escapeHtml(st.time || '') + (shortBranch ? (' · #' + escapeHtml(shortBranch)) : '') + '</small>' +
          '</span></summary>' +
          '<div class="he-fold-form">' +
            '<div class="he-ss-preview-wrap" id="he-ss-slot-' + escapeHtml(st.id) + '">' + (idx === 0 && !batchMode ? HE.renderStoryStageHtml(st) : '') + '</div>' +
            '<div class="he-row" style="justify-content:space-between; margin-top:4px;">' +
              '<div class="he-row"><button type="button" class="he-btn he-btn-primary" data-ss-full="' + escapeHtml(st.id) + '">' + ICONS.palette + ' <span>全屏装帧 / 续写存图</span></button><button type="button" class="he-btn" data-ss-follow="' + escapeHtml(st.id) + '">' + ICONS.spark + ' <span>追问彩蛋</span></button><button type="button" class="he-btn" data-ss-rename="' + escapeHtml(st.id) + '">' + ICONS.edit + ' <span>改名</span></button></div>' +
              '<div class="he-row"><button type="button" class="he-btn" data-ss-html="' + escapeHtml(st.id) + '">' + ICONS.download + ' <span>存HTML</span></button><button type="button" class="he-btn" data-ss-copy="' + escapeHtml(st.id) + '"><span>复制字</span></button><button type="button" class="he-btn he-btn-danger" data-ss-del="' + escapeHtml(st.id) + '">' + ICONS.trash + '</button></div>' +
            '</div>' +
          '</div></details>';
      }).join('') + (hasMore ? ('<button type="button" class="he-btn" id="he-ss-load-more" style="width:100% !important;"><span>展开更多记录（剩余 ' + (filteredList.length - pageLimit) + ' 篇）</span></button>') : '');

    body.innerHTML =
      '<div class="he-card" style="overflow:visible !important;">' +
        '<div class="he-card-head"><span>心动番外 & 岁末特刊台</span><div class="he-row"><button type="button" class="he-btn" id="he-ss-open-fonts">' + ICONS.feather + ' <span>字库</span></button><button type="button" class="he-btn" id="he-ss-open-workshop">' + ICONS.code + ' <span>工坊</span></button><button type="button" class="he-btn he-btn-primary" id="he-ss-save-prm"><span>存指令</span></button><button type="button" class="he-btn" id="he-ss-new-prm">' + ICONS.plus + ' <span>新建</span></button><button type="button" class="he-btn he-btn-danger" id="he-ss-del-prm">' + ICONS.trash + '</button></div></div>' +
        '<div style="background:var(--he-input-bg); border:1px solid var(--he-border); border-radius:7px; padding:7px 9px; display:flex; flex-direction:column; gap:5px;"><div class="he-row" style="justify-content:space-between;"><span style="font-size:11.5px; font-weight:600; color:var(--he-accent);">✦ 岁末新元 · 非数字化跨年特刊一键台</span><span class="he-badge">' + escapeHtml(depthBadgeTxt) + '</span></div><div class="he-chip-scroll">' + nyQuickPillsHtml + '</div></div>' +
        '<div><div class="he-label"><span>创作主题玩法（支持搜索）：</span></div>' + presetDdHtml + '</div>' +
        '<div style="background:var(--he-input-bg); padding:8px 10px; border-radius:6px; border:1px solid var(--he-border); display:flex; flex-direction:column; gap:7px; overflow:visible !important;">' + rModeDdHtml + triSkinBarHtml + '</div>' +
        '<div class="he-label"><span>' + (curPrm.builtin ? '当前玩法指令（内置只读，点右侧放大修改可另存）' : '当前玩法指令') + '</span><button type="button" class="he-zoom-icon-btn" id="he-ss-zoom-prm">' + ICONS.max + '</button></div>' +
        '<textarea class="he-textarea" id="he-ss-prompt-ta" ' + (curPrm.builtin ? 'readonly' : '') + ' style="min-height:62px;">' + escapeHtml(promptText) + '</textarea>' +
        '<input class="he-input" id="he-ss-extra-note" value="' + escapeHtml(S.ssDraftExtraNote) + '" placeholder="情境叮嘱（例：跨年窗外落雪与烟花 / 问答尺度大胆直球 / 三次元年底忙碌求角色安慰）" />' +
        '<div class="he-mod-checks" style="align-items:center;"><span class="he-mod-chk-label"><span>目标字数</span><input type="number" class="he-input he-inline-inp" id="he-ss-target-words" min="500" max="20000" step="500" value="' + (gs.ssTargetWords || 8000) + '" style="width:68px !important; padding:2px 5px !important; font-size:12px !important; text-align:center;" /><span>字</span></span><span class="he-mod-chk-label"><input type="checkbox" id="he-ss-attach-ctx" ' + (attachContext ? 'checked' : '') + ' /><span>带记忆与近</span><input type="number" class="he-input he-inline-inp" id="he-ss-ctx-floors" min="0" max="200" value="' + (gs.ssContextFloors ?? 15) + '" style="width:48px !important; padding:2px 5px !important; font-size:12px !important; text-align:center;" /><span>楼</span></span><label class="he-mod-chk-label"><input type="checkbox" id="he-ss-card-desc" ' + (d.ssAttachCardDesc !== false ? 'checked' : '') + ' /> 角色(Char)人设</label><label class="he-mod-chk-label"><input type="checkbox" id="he-ss-user-persona" ' + (d.ssAttachUserPersona !== false ? 'checked' : '') + ' /> 玩家(User)面具</label><button type="button" class="he-btn ' + (wbPickedCnt ? 'he-btn-primary' : '') + '" id="he-ss-pick-wb-btn">' + ICONS.book + ' <span>世界书 (' + wbPickedCnt + ')</span></button></div>' +
        '<details class="he-fold"><summary><span>' + ICONS.dice + ' 盲盒池 & 定时自动生成设置（' + (gs.ssAutoMode === 'auto' ? ('每满' + gs.ssAutoInterval + '楼自动写') : '纯手动') + '）</span></summary><div class="he-fold-form"><div class="he-mod-checks">' + blindPoolChecksHtml + '</div><div class="he-row" style="margin-top:4px;"><button type="button" class="he-pill-chip ' + (gs.ssAutoMode !== 'auto' ? 'is-on' : '') + '" data-ss-amode="off">关闭自动生成</button><button type="button" class="he-pill-chip ' + (gs.ssAutoMode === 'auto' ? 'is-on' : '') + '" data-ss-amode="auto">每满 N 楼自动抽盲盒</button><span class="he-label">N：</span><input class="he-input he-inline-inp" type="number" id="he-ss-auto-int" value="' + (gs.ssAutoInterval || 30) + '" /></div></div></details>' +
        '<details class="he-fold" id="he-ss-style-fold" ' + (styleFoldOpen ? 'open' : '') + ' style="overflow:visible !important;"><summary><span>' + ICONS.feather + ' 番外文笔调料盒预设（当前：' + escapeHtml((curStyObj?.name || '默认').replace(/^\[.*?\]\s*/, '').slice(0, 12)) + '）</span></summary><div class="he-fold-form" style="overflow:visible !important;"><div class="he-row" style="justify-content:space-between;"><label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-ss-enable-style" ' + (gs.enableSideStoryStyle !== false ? 'checked' : '') + ' /><span>启用文风要求</span></label><div class="he-row"><button type="button" class="he-btn" id="he-ss-imp-preset"><span>吸取预设词</span></button><button type="button" class="he-btn he-btn-primary" id="he-ss-save-style"><span>存文风</span></button><button type="button" class="he-btn" id="he-ss-new-style">' + ICONS.plus + ' <span>另存新预设</span></button><button type="button" class="he-btn he-btn-danger" id="he-ss-del-style">' + ICONS.trash + '</button></div></div>' + styDdHtml + '<div class="he-label"><span>文风词条内容</span><button type="button" class="he-zoom-icon-btn" id="he-ss-zoom-style">' + ICONS.max + '</button></div><textarea class="he-textarea" id="he-ss-style-ta" style="min-height:66px;">' + escapeHtml(gs.sideStoryStylePrompt || '') + '</textarea></div></details>' +
        '<div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn he-btn-danger" id="he-ss-abort-btn" style="display:' + (S.isSummarizing ? 'inline-flex' : 'none') + ';">' + ICONS.stop + ' <span>停止</span></button><button type="button" class="he-btn" id="he-ss-blind-btn">' + ICONS.dice + ' <span>随机盲盒</span></button><button type="button" class="he-btn he-btn-primary" id="he-ss-run-btn">' + ICONS.spark + ' <span>' + (S.isSummarizing ? '生成中...' : '开始生成长卷') + '</span></button></div>' +
      '</div>' +
      '<div class="he-card" style="overflow:visible !important;">' +
        '<div class="he-card-head"><div class="he-row"><button type="button" class="he-btn ' + (vaultTab === 'all' ? 'he-btn-primary' : '') + '" id="he-vt-all"><span>最近 (' + unstarredTotal + '/100)</span></button><button type="button" class="he-btn ' + (vaultTab === 'starred' ? 'he-btn-primary' : '') + '" id="he-vt-star">' + ICONS.starFill + ' <span>星标 (' + starredTotal + ')</span></button></div><button type="button" class="he-btn ' + (batchMode ? 'he-btn-primary' : '') + '" id="he-vt-batch-toggle">' + ICONS.listCheck + ' <span>' + (batchMode ? '退出批量' : '批量/导存') + '</span></button></div>' +
        '<div class="he-row" style="justify-content:space-between; align-items:center;">' + charDdHtml + '<label class="he-row" style="font-size:12px; cursor:pointer; height:32px;"><input type="checkbox" id="he-vt-only-chat" ' + (onlyCurrentChat ? 'checked' : '') + ' /><span>仅本分支</span></label><input class="he-input" id="he-vt-search" value="' + escapeHtml(searchKw) + '" placeholder="搜标题/角色..." style="flex:1; min-width:105px !important;" /></div>' +
        (batchMode ? ('<div class="he-card" style="padding:8px 10px;"><div class="he-row" style="justify-content:space-between;"><div class="he-row"><button type="button" class="he-btn" id="he-vt-sel-all"><span>全选</span></button><button type="button" class="he-btn he-btn-primary" id="he-vt-batch-star">' + ICONS.starFill + ' <span>加星标</span></button><button type="button" class="he-btn he-btn-danger" id="he-vt-batch-del">' + ICONS.trash + ' <span>删勾选(' + selectedBatchIds.size + ')</span></button></div><div class="he-row"><input type="file" id="he-vt-imp-file" accept=".json,application/json" style="display:none !important;" /><button type="button" class="he-btn" id="he-vt-exp-btn">' + ICONS.download + ' <span>导出包</span></button><button type="button" class="he-btn he-btn-primary" id="he-vt-imp-btn">' + ICONS.plus + ' <span>导入包</span></button></div></div></div>') : '') +
        '<div style="display:flex; flex-direction:column; gap:8px;">' + archiveHtml + '</div>' +
      '</div>';

    S.activeSideStoryRefreshHook = () => { if (document.body.contains(body)) renderBox(body); };

    body.querySelectorAll('[data-dd-toggle]').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation();
      const styTa = body.querySelector('#he-ss-style-ta'); if (styTa) gs.sideStoryStylePrompt = styTa.value;
      const k = btn.getAttribute('data-dd-toggle');
      openDdKey = (openDdKey === k) ? '' : k;
      ddFilterKw = '';
      renderBox(body);
    }));

    const ddLiveSearch = body.querySelector('#he-dd-live-search');
    ddLiveSearch?.addEventListener('click', e => e.stopPropagation());
    ddLiveSearch?.addEventListener('input', e => {
      ddFilterKw = e.target.value;
      renderBox(body);
      const ni = body.querySelector('#he-dd-live-search');
      if (ni) { ni.focus(); ni.setSelectionRange(ddFilterKw.length, ddFilterKw.length); }
    });

    const switchPresetById = pid => {
      openDdKey = ''; ddFilterKw = '';
      S.ssDraftExtraNote = body.querySelector('#he-ss-extra-note')?.value ?? S.ssDraftExtraNote;
      const found = HE.getAllSideStoryPresets().find(p => p.id === pid);
      if (found) {
        gs.activeSideStoryId = found.id; gs.customSideStoryPrompt = found.content; gs.customSideStoryRenderMode = found.renderMode || 'skin';
        if (found.defLayout) gs.ssSkinLayout = found.defLayout;
        if (found.defPalette) gs.ssSkinPalette = found.defPalette;
        HE.saveGlobalSettings(); renderBox(body);
      }
    };

    body.querySelectorAll('[data-ny-quick]').forEach(b => b.addEventListener('click', () => switchPresetById(b.getAttribute('data-ny-quick'))));
    body.querySelectorAll('[data-pick-ss-prm]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); switchPresetById(b.getAttribute('data-pick-ss-prm')); }));
    body.querySelectorAll('[data-pick-ss-rmode]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); openDdKey = ''; gs.customSideStoryRenderMode = b.getAttribute('data-pick-ss-rmode') || 'skin';
      if (!curPrm.builtin) { const t = gs.sideStoryPresets.find(p => p.id === curPrm.id); if (t) t.renderMode = gs.customSideStoryRenderMode; }
      HE.saveGlobalSettings(); renderBox(body);
    }));
    body.querySelectorAll('[data-pick-ss-lay]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openDdKey = ''; gs.ssSkinLayout = b.getAttribute('data-pick-ss-lay'); HE.saveGlobalSettings(); renderBox(body); }));
    body.querySelectorAll('[data-pick-ss-pal]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openDdKey = ''; gs.ssSkinPalette = b.getAttribute('data-pick-ss-pal'); HE.saveGlobalSettings(); renderBox(body); }));
    body.querySelectorAll('[data-pick-ss-fnt]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openDdKey = ''; gs.ssSkinFont = b.getAttribute('data-pick-ss-fnt'); HE.ensureCloudFontLoaded(gs.ssSkinFont); HE.saveGlobalSettings(); renderBox(body); }));
    body.querySelectorAll('[data-pick-vt-char]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openDdKey = ''; charFilter = b.getAttribute('data-pick-vt-char') || 'ALL'; pageLimit = 15; renderBox(body); }));

    body.querySelectorAll('[data-pick-ss-sty]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); openDdKey = ''; styleFoldOpen = true;
      const hit = HE.getAllStylePresets().find(s => s.id === b.getAttribute('data-pick-ss-sty'));
      if (hit) { gs.activeStylePresetId = hit.id; gs.sideStoryStylePrompt = hit.content; HE.saveGlobalSettings(); renderBox(body); HE.showToast('已切换文风：' + hit.name.replace(/^\[.*?\]\s*/, ''), 'ok'); }
    }));
    body.querySelector('#he-ss-new-style')?.addEventListener('click', async () => {
      styleFoldOpen = true;
      const curTxt = (body.querySelector('#he-ss-style-ta')?.value || '').trim();
      const nm = await HE.openCustomInputModal('另存为新文风预设', '请输入这套文风的名称：', '专属定制文风', false, '');
      if (!nm || !nm.trim()) return;
      const newId = 'sty_user_' + Date.now();
      gs.ssStylePresets = Array.isArray(gs.ssStylePresets) ? gs.ssStylePresets : [];
      gs.ssStylePresets.push({ id: newId, builtin: false, name: '自定 · ' + nm.trim(), content: curTxt });
      gs.activeStylePresetId = newId; gs.sideStoryStylePrompt = curTxt;
      HE.saveGlobalSettings(); renderBox(body); HE.showToast('已保存文风预设「' + nm.trim() + '」', 'ok');
    });
    body.querySelector('#he-ss-save-style')?.addEventListener('click', async e => {
      styleFoldOpen = true;
      const curTxt = body.querySelector('#he-ss-style-ta')?.value || '';
      gs.sideStoryStylePrompt = curTxt;
      gs.enableSideStoryStyle = !!body.querySelector('#he-ss-enable-style')?.checked;
      if (curStyObj && !curStyObj.builtin) {
        const uTarget = (gs.ssStylePresets || []).find(s => s.id === curStyObj.id);
        if (uTarget) uTarget.content = curTxt;
        HE.saveGlobalSettings(); HE.flashButtonSaved(e.currentTarget, '已更新');
      } else {
        const nm = await HE.openCustomInputModal('保存为专属文风预设', '内置文风只读，输入名称将存为新文风预设：', '定制·' + (curStyObj?.name || '文风').replace(/^\[.*?\]\s*/, '').slice(0, 10), false, '');
        if (!nm || !nm.trim()) { HE.saveGlobalSettings(); return; }
        const newId = 'sty_user_' + Date.now();
        gs.ssStylePresets.push({ id: newId, builtin: false, name: '自定 · ' + nm.trim(), content: curTxt });
        gs.activeStylePresetId = newId; HE.saveGlobalSettings(); renderBox(body); HE.showToast('已另存为新文风预设！', 'ok');
      }
    });
    body.querySelector('#he-ss-del-style')?.addEventListener('click', () => {
      styleFoldOpen = true;
      if (!curStyObj || curStyObj.builtin) { HE.showToast('内置文风基底不可删除', 'err'); return; }
      gs.ssStylePresets = (gs.ssStylePresets || []).filter(s => s.id !== curStyObj.id);
      const def0 = HE.getAllStylePresets()[0];
      gs.activeStylePresetId = def0.id; gs.sideStoryStylePrompt = def0.content;
      HE.saveGlobalSettings(); renderBox(body); HE.showToast('已删除该自定文风', 'ok');
    });

    body.querySelector('#he-ss-target-words')?.addEventListener('change', e => { const n = parseInt(e.target.value, 10); gs.ssTargetWords = isNaN(n) ? 8000 : Math.max(500, Math.min(20000, n)); e.target.value = String(gs.ssTargetWords); HE.saveGlobalSettings(); });
    body.querySelector('#he-ss-target-words')?.addEventListener('click', e => e.stopPropagation());
    body.querySelector('#he-ss-ctx-floors')?.addEventListener('change', e => { const n = parseInt(e.target.value, 10); gs.ssContextFloors = isNaN(n) ? 15 : Math.max(0, Math.min(200, n)); e.target.value = String(gs.ssContextFloors); HE.saveGlobalSettings(); });
    body.querySelector('#he-ss-ctx-floors')?.addEventListener('click', e => e.stopPropagation());

    body.querySelector('#he-ss-open-fonts')?.addEventListener('click', () => { S.ssDraftExtraNote = body.querySelector('#he-ss-extra-note')?.value ?? S.ssDraftExtraNote; HE.openCustomFontManagerModal(newId => { if (newId) { gs.ssSkinFont = newId; HE.saveGlobalSettings(); } renderBox(body); }); });
    body.querySelector('#he-ss-open-workshop')?.addEventListener('click', () => { S.ssDraftExtraNote = body.querySelector('#he-ss-extra-note')?.value ?? S.ssDraftExtraNote; HE.openCustomSkinWorkshopModal(() => renderBox(body)); });
    body.querySelector('#he-ss-extra-note')?.addEventListener('input', e => { S.ssDraftExtraNote = e.target.value; });

    body.querySelectorAll('.he-ss-item-fold').forEach(fold => fold.addEventListener('toggle', () => {
      if (!fold.open) return;
      const sid = fold.getAttribute('data-ss-id'), slot = body.querySelector('#he-ss-slot-' + CSS.escape(sid)), found = HE.loadSideStoryVault().find(x => x.id === sid);
      if (slot && !slot.innerHTML && found) slot.innerHTML = HE.renderStoryStageHtml(found);
    }));
    body.querySelectorAll('[data-ss-star]').forEach(btn => btn.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      const list = HE.loadSideStoryVault().slice(), target = list.find(x => x.id === btn.getAttribute('data-ss-star'));
      if (target) { target.starred = !target.starred; HE.saveSideStoryVault(list); renderBox(body); }
    }));
    body.querySelector('#he-vt-all')?.addEventListener('click', () => { vaultTab = 'all'; pageLimit = 15; renderBox(body); });
    body.querySelector('#he-vt-star')?.addEventListener('click', () => { vaultTab = 'starred'; pageLimit = 15; renderBox(body); });
    body.querySelector('#he-vt-only-chat')?.addEventListener('change', e => { onlyCurrentChat = !!e.target.checked; pageLimit = 15; renderBox(body); });
    body.querySelector('#he-vt-search')?.addEventListener('input', e => {
      searchKw = e.target.value || ''; pageLimit = 15; renderBox(body);
      const inp = body.querySelector('#he-vt-search'); if (inp) { inp.focus(); inp.setSelectionRange(searchKw.length, searchKw.length); }
    });
    body.querySelector('#he-ss-load-more')?.addEventListener('click', () => { pageLimit += 15; renderBox(body); });
    body.querySelector('#he-vt-batch-toggle')?.addEventListener('click', () => { batchMode = !batchMode; selectedBatchIds.clear(); renderBox(body); });
    body.querySelectorAll('.he-ss-batch-chk').forEach(chk => chk.addEventListener('change', () => {
      const id = chk.getAttribute('data-id'); if (chk.checked) selectedBatchIds.add(id); else selectedBatchIds.delete(id);
      const delSpan = body.querySelector('#he-vt-batch-del span'); if (delSpan) delSpan.textContent = '删勾选(' + selectedBatchIds.size + ')';
    }));
    body.querySelector('#he-vt-sel-all')?.addEventListener('click', () => { visibleSlice.forEach(s => selectedBatchIds.add(s.id)); renderBox(body); });
    body.querySelector('#he-vt-batch-star')?.addEventListener('click', () => {
      if (!selectedBatchIds.size) return;
      const list = HE.loadSideStoryVault().slice(); list.forEach(s => { if (selectedBatchIds.has(s.id)) s.starred = true; });
      HE.saveSideStoryVault(list); selectedBatchIds.clear(); renderBox(body);
    });
    body.querySelector('#he-vt-batch-del')?.addEventListener('click', () => {
      if (!selectedBatchIds.size) return;
      HE.openConfirmDialog('批量删除番外', '确定删除勾选的 <b>' + selectedBatchIds.size + '</b> 篇吗？', '确认删除', () => {
        HE.saveSideStoryVault(HE.loadSideStoryVault().filter(s => !selectedBatchIds.has(s.id)));
        selectedBatchIds.clear(); HE.openSideStoryModal(d);
      });
    });
    body.querySelector('#he-vt-exp-btn')?.addEventListener('click', () => {
      const exportTarget = selectedBatchIds.size ? HE.loadSideStoryVault().filter(s => selectedBatchIds.has(s.id)) : filteredList;
      if (!exportTarget.length) return;
      const blob = new Blob([JSON.stringify({ backupType: 'heart_echo_sidestories_v1', exportedAt: new Date().toLocaleString(), count: exportTarget.length, stories: exportTarget }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '心语特刊合集_' + exportTarget.length + '篇_' + Date.now() + '.json';
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 300);
    });
    const impFile = body.querySelector('#he-vt-imp-file');
    body.querySelector('#he-vt-imp-btn')?.addEventListener('click', () => impFile?.click());
    impFile?.addEventListener('change', async e => {
      const f = Array.from(e.target.files || []).shift(); if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        const arr = Array.isArray(parsed?.stories) ? parsed.stories : (Array.isArray(parsed) ? parsed : []);
        const vaultCur = HE.loadSideStoryVault().slice(), idSet = new Set(vaultCur.map(x => x.id)); let addCnt = 0;
        arr.forEach(it => { if (it && it.content && !idSet.has(it.id)) { idSet.add(it.id || ('imp_' + Date.now() + addCnt)); vaultCur.push(Object.assign({ id: 'imp_' + Date.now() + '_' + addCnt, ts: Date.now() }, it)); addCnt++; } });
        HE.saveSideStoryVault(vaultCur); renderBox(body); HE.showToast('导入 ' + addCnt + ' 篇！', 'ok');
      } catch (_) { HE.showToast('文件解析失败', 'err'); }
    });

    const syncBlindPool = () => { const picked = []; body.querySelectorAll('.he-ss-pool-chk:checked').forEach(c => picked.push(c.value)); gs.ssBlindPool = picked; HE.saveGlobalSettings(); };
    body.querySelectorAll('.he-ss-pool-chk').forEach(c => c.addEventListener('change', syncBlindPool));
    body.querySelectorAll('[data-ss-amode]').forEach(b => b.addEventListener('click', () => { gs.ssAutoMode = b.getAttribute('data-ss-amode') || 'off'; HE.saveGlobalSettings(); renderBox(body); }));
    body.querySelector('#he-ss-auto-int')?.addEventListener('change', e => { gs.ssAutoInterval = Math.max(5, parseInt(e.target.value, 10) || 30); HE.saveGlobalSettings(); });
    body.querySelector('#he-ss-abort-btn')?.addEventListener('click', () => { HE.abortCurrentLLMTask(); renderBox(body); });

    body.querySelector('#he-ss-zoom-prm')?.addEventListener('click', async () => {
      const ta = body.querySelector('#he-ss-prompt-ta'); if (!ta) return;
      S.ssDraftExtraNote = body.querySelector('#he-ss-extra-note')?.value ?? S.ssDraftExtraNote;
      const edited = await HE.openCustomInputModal('编辑指令 · ' + curPrm.name, curPrm.builtin ? '修改后将自动另存为新玩法：' : '', ta.value, true, '');
      if (edited === null) return;
      if (curPrm.builtin) {
        if (edited.trim() === curPrm.content.trim()) return;
        const newId = 'ss_user_' + Date.now();
        gs.sideStoryPresets.push({ id: newId, builtin: false, renderMode: curRenderMode, name: '定制·' + curPrm.name.replace(/^\[.*?\]\s*/, ''), content: edited });
        gs.activeSideStoryId = newId; gs.customSideStoryPrompt = edited; HE.saveGlobalSettings(); renderBox(body);
      } else {
        ta.value = edited; const target = gs.sideStoryPresets.find(p => p.id === curPrm.id);
        if (target) target.content = edited; gs.customSideStoryPrompt = edited; HE.saveGlobalSettings();
      }
    });
    body.querySelector('#he-ss-zoom-style')?.addEventListener('click', async () => {
      const ta = body.querySelector('#he-ss-style-ta'); if (!ta) return;
      const edited = await HE.openCustomInputModal('编辑文风调料盒', '', ta.value, true, '');
      if (edited !== null) { ta.value = edited; gs.sideStoryStylePrompt = edited; HE.saveGlobalSettings(); }
    });

    body.querySelector('#he-ss-attach-ctx')?.addEventListener('change', e => { attachContext = !!e.target.checked; });
    body.querySelector('#he-ss-card-desc')?.addEventListener('change', async e => { d.ssAttachCardDesc = !!e.target.checked; await HE.saveWorkingData(); });
    body.querySelector('#he-ss-user-persona')?.addEventListener('change', async e => { d.ssAttachUserPersona = !!e.target.checked; await HE.saveWorkingData(); });
    body.querySelector('#he-ss-pick-wb-btn')?.addEventListener('click', () => { S.ssDraftExtraNote = body.querySelector('#he-ss-extra-note')?.value ?? S.ssDraftExtraNote; HE.openSideStoryWbPickerModal(d, false); });
    body.querySelector('#he-ss-enable-style')?.addEventListener('change', e => { gs.enableSideStoryStyle = !!e.target.checked; HE.saveGlobalSettings(); });
    body.querySelector('#he-ss-imp-preset')?.addEventListener('click', () => { gs.sideStoryStylePrompt = body.querySelector('#he-ss-style-ta')?.value || ''; HE.openImportStPresetModal('sidestyle'); });
    body.querySelector('#he-ss-new-prm')?.addEventListener('click', async () => {
      const name = await HE.openCustomInputModal('新建番外玩法', '请输入新模板名称：', '自定义特刊玩法', false, '');
      if (!name || !name.trim()) return;
      const baseVal = body.querySelector('#he-ss-prompt-ta')?.value || '', newId = 'ss_user_' + Date.now();
      gs.sideStoryPresets.push({ id: newId, builtin: false, renderMode: curRenderMode, name: name.trim(), content: baseVal });
      gs.activeSideStoryId = newId; gs.customSideStoryPrompt = baseVal; HE.saveGlobalSettings(); renderBox(body);
    });
    body.querySelector('#he-ss-save-prm')?.addEventListener('click', async () => {
      const curVal = body.querySelector('#he-ss-prompt-ta')?.value || '';
      if (curPrm.builtin) {
        const copyName = await HE.openCustomInputModal('另存为专属玩法', '请输入新名称：', curPrm.name.replace(/^\[.*?\]\s*/, '定制·'), false, '');
        if (!copyName || !copyName.trim()) return;
        const newId = 'ss_user_' + Date.now();
        gs.sideStoryPresets.push({ id: newId, builtin: false, renderMode: curRenderMode, name: copyName.trim(), content: curVal });
        gs.activeSideStoryId = newId; gs.customSideStoryPrompt = curVal; HE.saveGlobalSettings(); renderBox(body); return;
      }
      const target = gs.sideStoryPresets.find(p => p.id === curPrm.id);
      if (target) { target.content = curVal; target.renderMode = curRenderMode; gs.customSideStoryPrompt = curVal; HE.saveGlobalSettings(); HE.showToast('已保存玩法', 'ok'); }
    });
    body.querySelector('#he-ss-del-prm')?.addEventListener('click', () => {
      if (curPrm.builtin) { HE.showToast('内置模板不可删除', 'err'); return; }
      gs.sideStoryPresets = gs.sideStoryPresets.filter(p => p.id !== curPrm.id);
      gs.activeSideStoryId = BUILTIN_SIDE_STORIES[0].id; gs.customSideStoryPrompt = BUILTIN_SIDE_STORIES[0].content; gs.customSideStoryRenderMode = 'skin';
      HE.saveGlobalSettings(); renderBox(body);
    });

    body.querySelector('#he-ss-run-btn')?.addEventListener('click', async () => {
      const wInp = body.querySelector('#he-ss-target-words'); if (wInp) gs.ssTargetWords = Math.max(500, Math.min(20000, parseInt(wInp.value, 10) || 8000));
      const flInp = body.querySelector('#he-ss-ctx-floors'); if (flInp) gs.ssContextFloors = Math.max(0, Math.min(200, parseInt(flInp.value, 10) || 15));
      gs.sideStoryStylePrompt = body.querySelector('#he-ss-style-ta')?.value ?? gs.sideStoryStylePrompt;
      HE.saveGlobalSettings();
      const runBtn = body.querySelector('#he-ss-run-btn');
      const customObj = { name: curPrm.name, renderMode: curRenderMode, defLayout: gs.ssSkinLayout, defPalette: gs.ssSkinPalette, content: (body.querySelector('#he-ss-prompt-ta')?.value || '').trim() };
      const extra = (body.querySelector('#he-ss-extra-note')?.value || '').trim(); S.ssDraftExtraNote = extra;
      if (runBtn) runBtn.innerHTML = ICONS.spark + ' <span>创作中...</span>';
      const okStory = await HE.executeSideStoryGeneration(d, customObj, extra, attachContext, len => { if (runBtn && document.body.contains(runBtn)) runBtn.innerHTML = ICONS.spark + ' <span>' + len + '字...</span>'; }, false);
      if (okStory) S.ssDraftExtraNote = '';
    });

    body.querySelector('#he-ss-blind-btn')?.addEventListener('click', async () => {
      syncBlindPool();
      const wInp = body.querySelector('#he-ss-target-words'); if (wInp) gs.ssTargetWords = Math.max(500, Math.min(20000, parseInt(wInp.value, 10) || 8000));
      const flInp = body.querySelector('#he-ss-ctx-floors'); if (flInp) gs.ssContextFloors = Math.max(0, Math.min(200, parseInt(flInp.value, 10) || 15));
      gs.sideStoryStylePrompt = body.querySelector('#he-ss-style-ta')?.value ?? gs.sideStoryStylePrompt;
      HE.saveGlobalSettings();
      const pickedPreset = HE.pickRandomBlindSideStoryPreset(), blindBtn = body.querySelector('#he-ss-blind-btn');
      const extra = (body.querySelector('#he-ss-extra-note')?.value || '').trim(); S.ssDraftExtraNote = extra;
      HE.showToast('盲盒抽中：' + pickedPreset.name.replace(/^\[.*?\]\s*/, ''), 'ok');
      if (blindBtn) blindBtn.innerHTML = ICONS.dice + ' <span>生成中...</span>';
      const okStory = await HE.executeSideStoryGeneration(d, pickedPreset, extra, attachContext, len => { if (blindBtn && document.body.contains(blindBtn)) blindBtn.innerHTML = ICONS.dice + ' <span>' + len + '字...</span>'; }, false);
      if (okStory) S.ssDraftExtraNote = '';
    });

    const findById = sid => HE.loadSideStoryVault().find(x => x.id === sid);
    body.querySelectorAll('[data-ss-full]').forEach(b => b.addEventListener('click', () => { const st = findById(b.getAttribute('data-ss-full')); if (st) HE.openTheaterViewerModal(st); }));
    body.querySelectorAll('[data-ss-rename]').forEach(b => b.addEventListener('click', async () => {
      const list = HE.loadSideStoryVault().slice(), st = list.find(x => x.id === b.getAttribute('data-ss-rename')); if (!st) return;
      const newT = await HE.openCustomInputModal('修改特刊标题', '', st.title || '', false, '');
      if (newT !== null && newT.trim()) { st.title = newT.trim(); HE.saveSideStoryVault(list); renderBox(body); }
    }));
    body.querySelectorAll('[data-ss-html]').forEach(b => b.addEventListener('click', () => { const st = findById(b.getAttribute('data-ss-html')); if (st) HE.downloadStandaloneHtmlCard(st); }));
    body.querySelectorAll('[data-ss-copy]').forEach(b => b.addEventListener('click', async () => {
      const st = findById(b.getAttribute('data-ss-copy')); if (!st) return;
      const plain = !HE.storyContainsRawHtml(st) ? HE.normalizeTextForSkinEngine(st.content) : HE.extractPlainTextFromHtml(st.content);
      if (await HE.copyTextSafe(plain || st.content || '')) HE.showToast('已复制纯文本', 'ok');
    }));
    body.querySelectorAll('[data-ss-del]').forEach(b => b.addEventListener('click', () => { HE.saveSideStoryVault(HE.loadSideStoryVault().filter(x => x.id !== b.getAttribute('data-ss-del'))); renderBox(body); }));
    body.querySelectorAll('[data-ss-follow]').forEach(b => b.addEventListener('click', async () => {
      if (S.isSummarizing) return;
      const list = HE.loadSideStoryVault().slice(), st = list.find(x => x.id === b.getAttribute('data-ss-follow')); if (!st) return;
      const ask = await HE.openCustomInputModal('追问彩蛋 · 《' + (st.title || '番外') + '》', '输入你想探查的后续或背面涂改痕迹：', '翻看纸页背面被涂掉的一行小字与角色(Char)写完后的隐秘反应', true, '');
      if (!ask || !ask.trim()) return;
      S.isSummarizing = true; HE.updateFabBusyBadge(true, '续写彩蛋'); b.innerHTML = '<span>续写中...</span>';
      const isStSkin = !HE.storyContainsRawHtml(st);
      const sys = isStSkin ? ('请严格站在角色(' + (st.charName || 'Char') + ')视角针对追问续写一段 400~800 字纯文本彩蛋补遗（可用 ~~划掉的字~~ 与 [批：心理批注]，严禁输出HTML标签）。') : ('请严格站在角色(' + (st.charName || 'Char') + ')视角针对追问设计一段内联 style HTML 彩蛋补遗卡片（400~800字，严禁 <script>）。');
      const prevPlain = isStSkin ? HE.normalizeTextForSkinEngine(st.content) : HE.extractPlainTextFromHtml(st.content);
      const res = await HE.callCleanLLM(sys, '【角色(' + (st.charName || '') + ')心智】\n' + HE.buildDynamicControlBlock(d, false, false) + '\n\n【原特刊尾部摘要】\n' + prevPlain.slice(-1600) + '\n\n【追问】\n' + ask.trim(), len => HE.updateFabBusyBadge(true, len + '字'), true, '特刊彩蛋续写');
      S.isSummarizing = false; HE.updateFabBusyBadge(false);
      if (!res?.text) { if (typeof S.activeSideStoryRefreshHook === 'function') S.activeSideStoryRefreshHook(); return; }
      const appendix = HE.stripModelReasoningBlocks(res.text).replace(/<!--\s*(?:TITLE|COORDS|TAGS|EPIGRAPH|AMBIENT)\s*[:：][\s\S]*?-->/gi, '').trim();
      st.content = isStSkin ? (st.content + '\n\n### ✦ 追问彩蛋 · ' + ask.trim().slice(0, 18) + '\n\n' + appendix) : (st.content + '\n<div style="margin-top:14px;">' + appendix + '</div>');
      HE.saveSideStoryVault(list); if (typeof S.activeSideStoryRefreshHook === 'function') S.activeSideStoryRefreshHook();
      HE.flashFabDoneCheckmark(); HE.showToast('彩蛋已追加 · 点此查看', 'ok', () => HE.openTheaterViewerModal(st), 4500);
    }));
  }

  HE.openSubModal('心动番外 & 岁末特刊总馆', '<div></div>', false, body => {
    body.addEventListener('click', e => {
      const red = e.target.closest('.he-redact-bar');
      if (red) { e.stopPropagation(); red.classList.toggle('is-open'); return; }
      if (openDdKey && !e.target.closest('.he-custom-dd')) { openDdKey = ''; ddFilterKw = ''; renderBox(body); }
    });
    renderBox(body);
  });
};

})();
