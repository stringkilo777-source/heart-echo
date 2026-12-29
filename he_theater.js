(function () {
'use strict';

// =========================================================================
// HeartEcho v1.9.0 模块 4/5：he_theater.js（上篇 · 9款三层电影景深粒子引擎 + 混排工坊）
// =========================================================================

const HE = window.HeartEchoCore = window.HeartEchoCore || {};

// =========================================================================
// 一、9 款三层电影景深 Canvas 粒子引擎（远景微尘 + 中景精细主体 + 近景柔焦光斑）
// =========================================================================

const fxState = { rafId: 0, mode: 'off', parts: [], trails: [], cv: null, ctx: null, accentHex: '#c44967', isDark: false };

HE.stopTheaterAnimFx = function () {
  if (fxState.rafId) { cancelAnimationFrame(fxState.rafId); fxState.rafId = 0; }
  fxState.mode = 'off';
  fxState.parts = [];
  fxState.trails = [];
  if (fxState.cv) {
    fxState.ctx?.clearRect(0, 0, fxState.cv.width, fxState.cv.height);
    fxState.cv.style.display = 'none';
  }
};

function makeOrganicInkPolygon(arms, baseR) {
  const pts = [];
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2;
    const jitter = 0.58 + Math.random() * 0.68;
    pts.push({ a, rRatio: jitter });
  }
  const splashes = Array.from({ length: 3 + Math.floor(Math.random() * 4) }, () => ({
    ang: Math.random() * Math.PI * 2,
    dist: 1.05 + Math.random() * 0.45,
    sz: Math.max(0.9, baseR * (0.03 + Math.random() * 0.05))
  }));
  return { pts, splashes };
}

function spawnSingleParticle(mode, w, h, randomInit, layerHint) {
  // layer: 0=远景微缩慢速, 1=中景清晰主体, 2=近景大柔焦光斑
  const layer = layerHint !== undefined ? layerHint : (Math.random() < 0.14 ? 2 : (Math.random() < 0.38 ? 0 : 1));
  const depthScale = layer === 2 ? 2.15 : (layer === 0 ? 0.56 : 1.0);
  const speedScale = layer === 2 ? 1.35 : (layer === 0 ? 0.62 : 1.0);

  if (mode === 'petals') {
    return {
      layer, x: Math.random() * w, y: randomInit ? Math.random() * h : -24,
      vx: (-0.25 + Math.random() * 0.85) * speedScale, vy: (0.58 + Math.random() * 0.78) * speedScale,
      sz: (5.2 + Math.random() * 4.2) * depthScale,
      rot: Math.random() * Math.PI * 2, vRot: (Math.random() - 0.5) * 0.028,
      flip: Math.random() * Math.PI * 2, vFlip: 0.022 + Math.random() * 0.028,
      sway: Math.random() * Math.PI * 2, alpha: layer === 2 ? 0.22 : (layer === 0 ? 0.34 : 0.66)
    };
  }
  if (mode === 'snow') {
    return {
      layer, x: Math.random() * w, y: randomInit ? Math.random() * h : -18,
      vx: (Math.random() - 0.5) * 0.38 * speedScale, vy: (0.42 + Math.random() * 0.68) * speedScale,
      sz: (2.6 + Math.random() * 3.0) * depthScale,
      rot: Math.random() * Math.PI * 2, vRot: (Math.random() - 0.5) * 0.015,
      sway: Math.random() * Math.PI * 2, isCrystal: layer === 1 && Math.random() < 0.62,
      alpha: layer === 2 ? 0.20 : (layer === 0 ? 0.38 : 0.72)
    };
  }
  if (mode === 'rain') {
    const isFar = Math.random() < 0.45;
    return {
      isFar, x: Math.random() * (w + 110) - 30, y: randomInit ? Math.random() * h : -40,
      vx: isFar ? -0.9 : -1.55, vy: isFar ? (6.8 + Math.random() * 3) : (11.5 + Math.random() * 4.5),
      len: isFar ? (12 + Math.random() * 10) : (22 + Math.random() * 18),
      alpha: isFar ? 0.14 : 0.28
    };
  }
  if (mode === 'ink') {
    // 只在纸张四周边缘/角落留白处生成宿墨渗化，绝不遮挡中央文字！
    const corner = Math.floor(Math.random() * 4);
    const cx = (corner % 2 === 0) ? (Math.random() * w * 0.22) : (w - Math.random() * w * 0.22);
    const cy = (corner < 2) ? (Math.random() * h * 0.26) : (h - Math.random() * h * 0.26);
    const maxR = 38 + Math.random() * 46;
    const shape = makeOrganicInkPolygon(18, maxR);
    return {
      x: cx, y: cy, r: randomInit ? Math.random() * maxR * 0.7 : 4, maxR,
      vr: 0.14 + Math.random() * 0.14, rot: Math.random() * Math.PI * 2,
      pts: shape.pts, splashes: shape.splashes, alpha: 0.26 + Math.random() * 0.14
    };
  }
  if (mode === 'fireflies') {
    const isDust = Math.random() < 0.52;
    return {
      isDust, x: Math.random() * w, y: randomInit ? Math.random() * h : h + 14,
      vx: (Math.random() - 0.5) * (isDust ? 0.22 : 0.52),
      vy: isDust ? (-0.15 - Math.random() * 0.25) : (-0.32 - Math.random() * 0.48),
      sz: isDust ? (0.9 + Math.random() * 1.1) : (2.2 + Math.random() * 2.2),
      phase: Math.random() * Math.PI * 2, vPhase: 0.025 + Math.random() * 0.035,
      alpha: isDust ? 0.35 : 0.82
    };
  }
  if (mode === 'butterflies') {
    const scaleB = 0.72 + Math.random() * 0.55;
    return {
      x: Math.random() * w, y: randomInit ? Math.random() * h : h + 24,
      vx: (Math.random() - 0.5) * 0.85, vy: -0.42 - Math.random() * 0.55,
      sz: 7.2 * scaleB, wingPhase: Math.random() * Math.PI * 2,
      glideTimer: Math.random() * 100, rot: (Math.random() - 0.5) * 0.45,
      alpha: 0.58 + Math.random() * 0.32
    };
  }
  if (mode === 'gold') {
    const isStar = Math.random() < 0.36;
    return {
      isStar, x: Math.random() * w, y: randomInit ? Math.random() * h : h + 16,
      vx: (Math.random() - 0.5) * 0.32, vy: -0.28 - Math.random() * 0.52,
      sz: isStar ? (3.8 + Math.random() * 3.6) : (1.2 + Math.random() * 1.8),
      phase: Math.random() * Math.PI * 2, rot: Math.random() * Math.PI,
      alpha: 0.55 + Math.random() * 0.4
    };
  }
  if (mode === 'embers') {
    const isAsh = Math.random() < 0.38;
    return {
      isAsh, x: Math.random() * w, y: randomInit ? Math.random() * h : h + 18,
      vx: 0.35 + Math.random() * 0.85, vy: -0.65 - Math.random() * 1.05,
      sz: isAsh ? (2.2 + Math.random() * 2.6) : (1.6 + Math.random() * 2.2),
      sway: Math.random() * Math.PI * 2, rot: Math.random() * Math.PI * 2,
      alpha: isAsh ? 0.36 : 0.88
    };
  }
  // bokeh 胶片浮光漏影
  return {
    x: Math.random() * w, y: Math.random() * h,
    vx: (Math.random() - 0.5) * 0.18, vy: (Math.random() - 0.5) * 0.18,
    r: 36 + Math.random() * 68, phase: Math.random() * Math.PI * 2,
    warmShift: Math.random() > 0.5, alpha: 0.11 + Math.random() * 0.09
  };
}

function drawNotchedSakuraPetal(c, sz) {
  c.beginPath();
  c.moveTo(0, sz);
  c.bezierCurveTo(-sz * 0.88, sz * 0.45, -sz * 0.92, -sz * 0.62, -sz * 0.22, -sz);
  c.lineTo(0, -sz * 0.72); // 花瓣顶端精致小缺口
  c.lineTo(sz * 0.22, -sz);
  c.bezierCurveTo(sz * 0.92, -sz * 0.62, sz * 0.88, sz * 0.45, 0, sz);
  c.closePath();
}

function drawSixPointSnowCrystal(c, r) {
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const cos = Math.cos(a), sin = Math.sin(a);
    c.moveTo(0, 0);
    c.lineTo(cos * r, sin * r);
    const bx = cos * r * 0.56, by = sin * r * 0.56;
    const b1 = a + 0.55, b2 = a - 0.55, bl = r * 0.36;
    c.moveTo(bx, by); c.lineTo(bx + Math.cos(b1) * bl, by + Math.sin(b1) * bl);
    c.moveTo(bx, by); c.lineTo(bx + Math.cos(b2) * bl, by + Math.sin(b2) * bl);
  }
  c.stroke();
}

function drawFourPointStar(c, r) {
  c.beginPath();
  c.moveTo(0, -r * 1.35);
  c.quadraticCurveTo(r * 0.14, -r * 0.14, r * 1.35, 0);
  c.quadraticCurveTo(r * 0.14, r * 0.14, 0, r * 1.35);
  c.quadraticCurveTo(-r * 0.14, r * 0.14, -r * 1.35, 0);
  c.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r * 1.35);
  c.closePath();
  c.fill();
}

HE.startTheaterAnimFx = function (effectId, palObj) {
  const cv = document.getElementById('he-tv-fx-canvas');
  if (!cv || !effectId || effectId === 'off') { HE.stopTheaterAnimFx(); return; }
  if (fxState.rafId) { cancelAnimationFrame(fxState.rafId); fxState.rafId = 0; }

  const box = cv.parentElement;
  const w = Math.max(300, box?.clientWidth || 520);
  const h = Math.max(400, (box?.clientHeight || 680) - 42);
  cv.width = w; cv.height = h;
  cv.style.display = 'block';

  fxState.cv = cv;
  fxState.ctx = cv.getContext('2d');
  fxState.mode = effectId;
  fxState.accentHex = palObj?.accent || '#c44967';
  fxState.isDark = !!palObj?.dark;
  fxState.trails = [];

  const counts = { petals: 26, snow: 32, rain: 48, ink: 5, fireflies: 30, butterflies: 9, gold: 28, embers: 28, bokeh: 7 };
  const maxCnt = counts[effectId] || 22;
  fxState.parts = Array.from({ length: maxCnt }, (_, idx) => {
    const lHint = (effectId === 'petals' || effectId === 'snow') ? (idx < 3 ? 2 : (idx < 12 ? 0 : 1)) : undefined;
    return spawnSingleParticle(effectId, w, h, true, lHint);
  });

  const tick = () => {
    if (fxState.mode === 'off' || !document.getElementById('he-theater-viewer')?.classList.contains('he-open')) {
      HE.stopTheaterAnimFx();
      return;
    }
    const c = fxState.ctx;
    c.clearRect(0, 0, w, h);

    // 绘制灵蝶留下的磷粉消散尾迹
    for (let t = fxState.trails.length - 1; t >= 0; t--) {
      const tr = fxState.trails[t];
      tr.life -= 0.022;
      tr.y += 0.15;
      if (tr.life <= 0) { fxState.trails.splice(t, 1); continue; }
      c.save();
      c.fillStyle = fxState.isDark ? `rgba(255,244,214,${tr.life * 0.55})` : HE.hexToRgbaStr(fxState.accentHex, tr.life * 0.45);
      c.beginPath(); c.arc(tr.x, tr.y, tr.r * tr.life, 0, Math.PI * 2); c.fill();
      c.restore();
    }

    for (let i = 0; i < fxState.parts.length; i++) {
      const p = fxState.parts[i];
      c.save();

      if (effectId === 'petals') {
        p.sway += 0.02; p.flip += p.vFlip; p.rot += p.vRot;
        p.x += p.vx + Math.sin(p.sway) * 0.48; p.y += p.vy;
        if (p.y > h + 30 || p.x < -40 || p.x > w + 40) fxState.parts[i] = spawnSingleParticle(effectId, w, h, false, p.layer);
        if (p.layer === 2) {
          // 近景大虚焦柔光花影
          const g = c.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.sz * 1.4);
          g.addColorStop(0, HE.hexToRgbaStr(fxState.accentHex, p.alpha * (fxState.isDark ? 0.65 : 0.48)));
          g.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.sz * 1.4, 0, Math.PI * 2); c.fill();
        } else {
          c.translate(p.x, p.y); c.rotate(p.rot);
          const flipScale = Math.max(0.22, Math.abs(Math.cos(p.flip)));
          c.scale(flipScale, 1);
          const grad = c.createLinearGradient(0, -p.sz, 0, p.sz);
          const baseA = p.alpha * (fxState.isDark ? 0.82 : 0.62);
          grad.addColorStop(0, fxState.isDark ? `rgba(255,235,240,${baseA})` : HE.hexToRgbaStr(fxState.accentHex, baseA * 0.65));
          grad.addColorStop(1, HE.hexToRgbaStr(fxState.accentHex, baseA));
          c.fillStyle = grad;
          drawNotchedSakuraPetal(c, p.sz);
          c.fill();
        }
      } else if (effectId === 'snow') {
        p.sway += 0.016; p.rot += p.vRot;
        p.x += p.vx + Math.sin(p.sway) * 0.36; p.y += p.vy;
        if (p.y > h + 24) fxState.parts[i] = spawnSingleParticle(effectId, w, h, false, p.layer);
        const snowCol = fxState.isDark ? `rgba(255,255,255,${p.alpha * 0.78})` : HE.hexToRgbaStr(fxState.accentHex, p.alpha * 0.45);
        if (p.layer === 2) {
          const g = c.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, p.sz * 1.3);
          g.addColorStop(0, snowCol); g.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.sz * 1.3, 0, Math.PI * 2); c.fill();
        } else if (p.isCrystal) {
          c.translate(p.x, p.y); c.rotate(p.rot);
          c.strokeStyle = snowCol; c.lineWidth = 0.85;
          drawSixPointSnowCrystal(c, p.sz);
        } else {
          c.fillStyle = snowCol; c.beginPath(); c.arc(p.x, p.y, p.sz * 0.55, 0, Math.PI * 2); c.fill();
        }
      } else if (effectId === 'rain') {
        p.x += p.vx; p.y += p.vy;
        if (p.y > h + 35 || p.x < -50) fxState.parts[i] = spawnSingleParticle(effectId, w, h, false);
        const g = c.createLinearGradient(p.x, p.y, p.x + p.vx * 2, p.y + p.len);
        const rCol = fxState.isDark ? `rgba(205,225,255,${p.alpha})` : HE.hexToRgbaStr(fxState.accentHex, p.alpha * 0.82);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, rCol);
        c.strokeStyle = g; c.lineWidth = p.isFar ? 0.75 : 1.15;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + p.vx * 2, p.y + p.len); c.stroke();
      } else if (effectId === 'ink') {
        // 真·生宣宿墨分形渗化（浓墨芯 + 淡墨水痕毛边 + 飞白墨星）
        p.r += p.vr;
        const prog = p.r / p.maxR;
        if (prog >= 1) { fxState.parts[i] = spawnSingleParticle(effectId, w, h, false); c.restore(); continue; }
        const fade = prog < 0.25 ? (prog / 0.25) : Math.pow(1 - (prog - 0.25) / 0.75, 1.4);
        const inkBase = fxState.isDark ? fxState.accentHex : '#221e1d';
        const curA = p.alpha * fade * (fxState.isDark ? 0.42 : 0.26);

        c.translate(p.x, p.y); c.rotate(p.rot);
        for (const scalePass of [1.0, 0.62]) {
          c.beginPath();
          const pts = p.pts;
          for (let k = 0; k <= pts.length; k++) {
            const cur = pts[k % pts.length], nxt = pts[(k + 1) % pts.length];
            const r1 = p.r * cur.rRatio * scalePass, r2 = p.r * nxt.rRatio * scalePass;
            const x1 = Math.cos(cur.a) * r1, y1 = Math.sin(cur.a) * r1;
            const x2 = Math.cos(nxt.a) * r2, y2 = Math.sin(nxt.a) * r2;
            if (k === 0) c.moveTo(x1, y1);
            else c.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
          }
          c.closePath();
          c.fillStyle = HE.hexToRgbaStr(inkBase, scalePass === 1 ? curA * 0.55 : curA);
          c.fill();
        }
        p.splashes.forEach(sp => {
          const sx = Math.cos(sp.ang) * p.r * sp.dist, sy = Math.sin(sp.ang) * p.r * sp.dist;
          c.fillStyle = HE.hexToRgbaStr(inkBase, curA * 0.75);
          c.beginPath(); c.arc(sx, sy, sp.sz, 0, Math.PI * 2); c.fill();
        });
      } else if (effectId === 'fireflies') {
        p.phase += p.vPhase;
        p.x += p.vx + Math.sin(p.phase * 0.6) * 0.35; p.y += p.vy;
        if (p.y < -20 || p.x < -20 || p.x > w + 20) fxState.parts[i] = spawnSingleParticle(effectId, w, h, false);
        const pulse = 0.22 + 0.78 * Math.pow(Math.abs(Math.sin(p.phase)), 1.6);
        const curA = p.alpha * pulse;
        if (p.isDust) {
          c.fillStyle = fxState.isDark ? `rgba(255,235,190,${curA * 0.5})` : HE.hexToRgbaStr(fxState.accentHex, curA * 0.4);
          c.beginPath(); c.arc(p.x, p.y, p.sz, 0, Math.PI * 2); c.fill();
        } else {
          const g = c.createRadialGradient(p.x, p.y, 0.4, p.x, p.y, p.sz * 4.5);
          g.addColorStop(0, `rgba(255,252,230,${curA})`);
          g.addColorStop(0.28, fxState.isDark ? `rgba(255,212,115,${curA * 0.65})` : HE.hexToRgbaStr(fxState.accentHex, curA * 0.55));
          g.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.sz * 4.5, 0, Math.PI * 2); c.fill();
        }
      } else if (effectId === 'butterflies') {
        // 燕尾凤蝶：快慢交替滑翔振翅 + 洒落微光磷粉尾迹
        p.glideTimer += 1;
        const isGliding = (p.glideTimer % 140) > 95;
        p.wingPhase += isGliding ? 0.035 : 0.16;
        p.x += p.vx + Math.sin(p.glideTimer * 0.03) * 0.55;
        p.y += p.vy * (isGliding ? 0.55 : 1.0);
        if (!isGliding && Math.random() < 0.22 && fxState.trails.length < 45) {
          fxState.trails.push({ x: p.x + (Math.random() - 0.5) * 6, y: p.y + 4, r: 1.1 + Math.random() * 1.2, life: 0.9 });
        }
        if (p.y < -30 || p.x < -35 || p.x > w + 35) fxState.parts[i] = spawnSingleParticle(effectId, w, h, false);

        const flap = 0.22 + 0.78 * Math.abs(Math.cos(p.wingPhase));
        c.translate(p.x, p.y);
        c.rotate(p.rot + Math.sin(p.glideTimer * 0.03) * 0.22);
        const wingA = p.alpha * (fxState.isDark ? 0.82 : 0.64);
        const wGrad = c.createRadialGradient(0, 0, 1, 0, 0, p.sz * 1.6);
        wGrad.addColorStop(0, fxState.isDark ? `rgba(255,248,232,${wingA})` : HE.hexToRgbaStr(fxState.accentHex, wingA));
        wGrad.addColorStop(1, HE.hexToRgbaStr(fxState.accentHex, wingA * 0.42));
        c.fillStyle = wGrad;

        for (const dir of [-1, 1]) {
          c.save(); c.scale(dir * flap, 1);
          // 上前翅（修长高挑）
          c.beginPath(); c.moveTo(0, 0);
          c.bezierCurveTo(p.sz * 0.8, -p.sz * 1.35, p.sz * 1.75, -p.sz * 0.75, p.sz * 1.25, p.sz * 0.08);
          c.quadraticCurveTo(p.sz * 0.5, p.sz * 0.15, 0, 0); c.fill();
          // 下后翅（带灵动小燕尾）
          c.beginPath(); c.moveTo(0, p.sz * 0.06);
          c.bezierCurveTo(p.sz * 1.05, p.sz * 0.2, p.sz * 0.95, p.sz * 1.05, p.sz * 0.42, p.sz * 1.28);
          c.lineTo(p.sz * 0.28, p.sz * 0.92);
          c.quadraticCurveTo(p.sz * 0.08, p.sz * 0.75, 0, p.sz * 0.35); c.fill();
          c.restore();
        }
      } else if (effectId === 'gold') {
        // 跨年鎏金星屑与十字星芒
        p.phase += 0.04; p.x += p.vx + Math.sin(p.phase * 0.5) * 0.25; p.y += p.vy;
        if (p.y < -20) fxState.parts[i] = spawnSingleParticle(effectId, w, h, false);
        const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(p.phase));
        const goldCol = fxState.isDark ? `rgba(246,214,148,${p.alpha * twinkle})` : `rgba(192,138,56,${p.alpha * twinkle * 0.82})`;
        c.translate(p.x, p.y);
        c.fillStyle = goldCol;
        if (p.isStar) { c.rotate(Math.sin(p.phase * 0.3) * 0.2); drawFourPointStar(c, p.sz * (0.7 + twinkle * 0.35)); }
        else { c.beginPath(); c.arc(0, 0, p.sz, 0, Math.PI * 2); c.fill(); }
      } else if (effectId === 'embers') {
        // 战损/虐文烬余火星与黑灰残片
        p.sway += 0.035; p.rot += 0.03;
        p.x += p.vx + Math.sin(p.sway) * 0.55; p.y += p.vy;
        if (p.y < -20 || p.x > w + 25) fxState.parts[i] = spawnSingleParticle(effectId, w, h, false);
        if (p.isAsh) {
          c.translate(p.x, p.y); c.rotate(p.rot);
          c.fillStyle = fxState.isDark ? `rgba(160,152,148,${p.alpha * 0.5})` : `rgba(68,58,54,${p.alpha * 0.45})`;
          c.beginPath(); c.moveTo(-p.sz, 0); c.lineTo(0, -p.sz * 0.6); c.lineTo(p.sz, p.sz * 0.3); c.lineTo(-p.sz * 0.3, p.sz * 0.7); c.closePath(); c.fill();
        } else {
          const g = c.createRadialGradient(p.x, p.y, 0.3, p.x, p.y, p.sz * 3.0);
          g.addColorStop(0, `rgba(255,235,180,${p.alpha})`);
          g.addColorStop(0.4, `rgba(235,92,42,${p.alpha * 0.72})`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.sz * 3.0, 0, Math.PI * 2); c.fill();
        }
      } else if (effectId === 'bokeh') {
        // 微醺胶片呼吸柔焦漏光斑
        p.phase += 0.014;
        p.x += p.vx; p.y += p.vy;
        if (p.x < -p.r) p.x = w + p.r; else if (p.x > w + p.r) p.x = -p.r;
        if (p.y < -p.r) p.y = h + p.r; else if (p.y > h + p.r) p.y = -p.r;
        const br = 0.5 + 0.5 * Math.sin(p.phase);
        const curA = p.alpha * (0.55 + br * 0.65);
        const colHex = p.warmShift ? '#e8a86b' : fxState.accentHex;
        const g = c.createRadialGradient(p.x, p.y, p.r * 0.1, p.x, p.y, p.r);
        g.addColorStop(0, HE.hexToRgbaStr(colHex, curA));
        g.addColorStop(0.65, HE.hexToRgbaStr(colHex, curA * 0.35));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    }
    fxState.rafId = requestAnimationFrame(tick);
  };
  fxState.rafId = requestAnimationFrame(tick);
};

// =========================================================================
// 二、字库扩展、自绘零残留下拉混排笔与自由工坊
// =========================================================================

HE.openCustomFontManagerModal = function (onUpdated) {
  HE.ensureMainPanelMounted();
  const alertEl = document.getElementById('he-finish-alert'), bodyEl = document.getElementById('he-finish-alert-body');
  if (!alertEl || !bodyEl) return;
  bodyEl.classList.remove('he-is-err'); bodyEl.style.maxWidth = '580px';
  const closeSelf = () => { try { document.activeElement?.blur?.(); } catch (_) {} bodyEl.style.maxWidth = ''; alertEl.classList.remove('he-open'); };
  const curList = HE.loadImportedCustomFonts(), { ICONS, escapeHtml, BUILTIN_SS_FONTS } = HE;

  bodyEl.innerHTML = `
    <div class="he-card-head" style="flex-wrap:nowrap;"><span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ICONS.feather} 云端字库扩展（内置17款 · 已自添 ${curList.length} 款）</span><button type="button" class="he-btn" id="he-cfm-x">${ICONS.close}</button></div>
    <div class="he-card" style="padding:8px 10px;">
      <div class="he-label"><span>懒人一键解析：粘贴 ZeoSeven / Google Fonts 网页上的整段 CSS 引入代码</span></div>
      <textarea class="he-textarea" id="he-cf-smart-paste" style="min-height:54px; font-family:monospace; font-size:11.5px !important;" placeholder="直接把网页复制的 @import url('https://...'); font-family: '...'; 贴进来点解析！"></textarea>
      <div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn" id="he-cf-parse-btn">${ICONS.spark} <span>自动提取填入下方</span></button></div>
      <div class="he-grid-2" style="margin-top:4px;"><input class="he-input" id="he-cf-name" placeholder="显示简称（如：江湖行书）" /><input class="he-input" id="he-cf-family" placeholder="fontFamily真名（如：Zhi Mang Xing）" /></div>
      <div class="he-row"><input class="he-input" id="he-cf-url" placeholder="CSS链接（如 https://fontsapi.zeoseven.com/.../result.css）" style="flex:1;" /><button type="button" class="he-btn he-btn-primary" id="he-cf-add-one">${ICONS.plus} <span>保存启用</span></button></div>
    </div>
    <div class="he-card" style="padding:8px 10px;"><div class="he-row" style="justify-content:space-between;"><span class="he-hint">批量导入字库 <code>.json</code> 文件</span><div class="he-row"><input type="file" id="he-cf-json-file" accept=".json,application/json" style="display:none !important;" /><button type="button" class="he-btn" id="he-cf-imp-btn">${ICONS.download} <span>选字库JSON导入</span></button>${curList.length ? `<button type="button" class="he-btn he-btn-danger" id="he-cf-clear-all">${ICONS.trash} <span>清空自添</span></button>` : ''}</div></div></div>`;

  alertEl.classList.add('he-open');
  alertEl.onclick = e => { if (e.target === alertEl) closeSelf(); };
  bodyEl.querySelector('#he-cfm-x')?.addEventListener('click', closeSelf);

  bodyEl.querySelector('#he-cf-parse-btn')?.addEventListener('click', () => {
    const raw = bodyEl.querySelector('#he-cf-smart-paste')?.value || '';
    const urlM = raw.match(/https?:\/\/[^\s'")<>]+/i), famM = raw.match(/font-family\s*:\s*['"]?([^;,'"\n}]+)['"]?/i);
    if (urlM && urlM[0]) bodyEl.querySelector('#he-cf-url').value = urlM[0];
    if (famM && famM[1]) {
      const cleanFam = famM[1].trim(); bodyEl.querySelector('#he-cf-family').value = cleanFam;
      const nameInp = bodyEl.querySelector('#he-cf-name'); if (nameInp && !nameInp.value.trim()) nameInp.value = cleanFam.slice(0, 8);
    }
    if (urlM || (famM && famM[1])) HE.showToast('已自动识别提取！点「保存启用」即可', 'ok');
    else HE.showToast('未识别到链接或 font-family', 'err');
  });

  bodyEl.querySelector('#he-cf-add-one')?.addEventListener('click', () => {
    const nm = (bodyEl.querySelector('#he-cf-name')?.value || '').trim(), fam = (bodyEl.querySelector('#he-cf-family')?.value || '').replace(/['"]/g, '').trim(), url = (bodyEl.querySelector('#he-cf-url')?.value || '').trim();
    if (!nm || !fam || !url) { HE.showToast('请填写完整的简称、fontFamily 与链接', 'err'); return; }
    const next = HE.loadImportedCustomFonts().slice(), id = 'uf_' + Date.now();
    next.push({ id, cat: 'custom', short: nm.slice(0, 8), name: '自添 · ' + nm, url, stack: `'${fam}', serif`, titleWeight: 400 });
    HE.saveImportedCustomFonts(next); HE.ensureCloudFontLoaded(id); closeSelf();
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
      const next = HE.loadImportedCustomFonts().slice(), seenFam = new Set([...BUILTIN_SS_FONTS, ...next].map(x => x.stack));
      let added = 0;
      rawArr.forEach((it, idx) => {
        const fam = String(it?.fontFamily || '').replace(/['"]/g, '').trim(), url = String(it?.url || '').trim(), nm = String(it?.displayName || it?.name || '').trim();
        if (!fam || fam === 'undefined' || !url || !nm) return;
        const st = `'${fam}', serif`; if (seenFam.has(st)) return; seenFam.add(st);
        next.push({ id: 'uf_' + Date.now() + '_' + idx, cat: 'custom', short: nm.slice(0, 7), name: '自添 · ' + nm, url, stack: st, titleWeight: 400 });
        added++;
      });
      HE.saveImportedCustomFonts(next); closeSelf();
      if (typeof onUpdated === 'function') onUpdated();
      HE.showToast(`已导入 ${added} 款有效云端字体`, 'ok');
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

  let draftTxt = String(prefillText || '').trim(), pickedFont = 'zhimang', ddOpen = false, pickedCol = 'accent', customHex = '#b84a39', scaleVal = '1.5';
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
      ? `<div class="he-custom-dd-list"><button type="button" class="he-custom-dd-opt ${pickedFont === 'same' ? 'is-on' : ''}" data-sbm-fnt="same"><span>保持段落原字体</span>${pickedFont === 'same' ? '<span>✓</span>' : ''}</button>${allFonts.map(f => `<button type="button" class="he-custom-dd-opt ${pickedFont === f.id ? 'is-on' : ''}" data-sbm-fnt="${escapeHtml(f.id)}"><span>${escapeHtml(f.name)}</span>${pickedFont === f.id ? '<span>✓</span>' : ''}</button>`).join('')}</div>` : '';

    const colPillsHtml = [{ id: 'accent', label: '强调色' }, { id: '', label: '原墨色' }, { id: 'sub', label: '浅副色' }, { id: 'custom', label: '自填#色号' }].map(c => `<button type="button" class="he-pill-chip ${pickedCol === c.id ? 'is-on' : ''}" data-sbm-col="${c.id}">${c.label}</button>`).join('');
    const rulesHtml = !rules.length ? `<div class="he-hint">涂选文字点「混排」，或在上方手输词句即可单独放大换书法或罗马体！</div>` : rules.map((r, idx) => {
      const fo = allFonts.find(x => x.id === r.font);
      return `<div class="he-row" style="justify-content:space-between; padding:5px 8px; background:var(--he-input-bg); border:1px solid var(--he-border); border-radius:6px;"><span style="font-size:12px;"><b>「${escapeHtml(r.text.slice(0, 16))}」</b> · ${escapeHtml(fo ? fo.short : '原字体')} · ${r.scale || 1}x · ${escapeHtml(r.color || '原色')}</span><button type="button" class="he-btn he-btn-danger" data-del-span="${idx}" style="height:24px !important; min-height:24px !important; padding:0 7px !important;">${ICONS.trash}</button></div>`;
    }).join('');

    bodyEl.innerHTML = `
      <div class="he-card-head" style="flex-wrap:nowrap;"><span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ICONS.feather} 局部混排笔 · 单独改词句字体与字号</span><button type="button" class="he-btn" id="he-sbm-x">${ICONS.close}</button></div>
      <div class="he-card" style="padding:9px 11px; gap:7px;">
        <input class="he-input" id="he-sbm-txt" value="${escapeHtml(draftTxt)}" placeholder="输入目标字词（例：2027 / 岁除 / 唯独你）" />
        <div class="he-custom-dd"><button type="button" class="he-custom-dd-btn" id="he-sbm-dd-toggle"><span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(curFontLabel)}</span><span style="color:var(--he-accent); font-size:11px; flex-shrink:0;">${ddOpen ? '收起 ▲' : '选字体 ▼'}</span></button>${ddItemsHtml}</div>
        <div class="he-drawer-row"><span class="he-drawer-lbl">倍率</span><div class="he-chip-scroll"><span class="he-num-chip">缩放<input type="number" step="0.1" min="0.6" max="3.5" id="he-sbm-scale" value="${escapeHtml(scaleVal)}" />x</span><button type="button" class="he-pill-chip" data-quick-sc="1.3">1.3x</button><button type="button" class="he-pill-chip" data-quick-sc="1.6">1.6x</button><button type="button" class="he-pill-chip" data-quick-sc="2.0">2.0x</button><button type="button" class="he-pill-chip" data-quick-sc="2.5">2.5x</button></div></div>
        <div class="he-drawer-row"><span class="he-drawer-lbl">颜色</span><div class="he-chip-scroll">${colPillsHtml}${pickedCol === 'custom' ? `<input class="he-input he-inline-inp" id="he-sbm-hex" value="${escapeHtml(customHex)}" style="width:82px !important; height:26px !important; padding:2px 6px !important; font-size:12px !important;" />` : ''}</div></div>
        <div class="he-row" style="justify-content:flex-end;"><button type="button" class="he-btn he-btn-primary" id="he-sbm-add">${ICONS.check} <span>应用到该词句</span></button></div>
      </div>
      <div class="he-card" style="padding:8px 10px;"><div class="he-row" style="justify-content:space-between;"><span class="he-label" style="margin:0;">本篇已生效混排 (${rules.length})</span>${rules.length ? `<button type="button" class="he-btn he-btn-danger" id="he-sbm-clear-all" style="height:24px !important; min-height:24px !important;"><span>全部清除</span></button>` : ''}</div><div style="display:flex; flex-direction:column; gap:5px; max-height:135px; overflow-y:auto; margin-top:4px;">${rulesHtml}</div></div>`;

    bodyEl.querySelector('#he-sbm-x')?.addEventListener('click', closeSelf);
    bodyEl.querySelector('#he-sbm-dd-toggle')?.addEventListener('click', e => { e.stopPropagation(); ddOpen = !ddOpen; renderBrushModal(); });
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

  bodyEl.innerHTML = `
    <div class="he-card-head" style="flex-wrap:nowrap;"><span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ICONS.code} 自由工坊 · 自定义 HTML 模板与正则联动</span><button type="button" class="he-btn" id="he-csw-x">${ICONS.close}</button></div>
    <div class="he-card" style="padding:8px 10px;"><div class="he-row" style="justify-content:space-between;"><label class="he-row" style="font-size:12px; cursor:pointer;"><input type="checkbox" id="he-csw-use-regex" ${gs.ssUseTavernRegex ? 'checked' : ''} /><span>优先交由酒馆全局正则渲染</span></label><div class="he-row"><span class="he-hint">包裹标签：</span><input class="he-input he-inline-inp" id="he-csw-reg-tag" value="${escapeHtml(gs.ssRegexWrapTag || 'theater')}" style="width:90px !important;" /></div></div></div>
    <textarea class="he-textarea" id="he-csw-tpl-ta" style="min-height:190px; font-family:monospace; font-size:12px !important;">${escapeHtml(gs.ssCustomHtmlTpl || DEFAULT_CUSTOM_SKIN_TPL)}</textarea>
    <div class="he-row" style="justify-content:space-between; margin-top:4px;"><button type="button" class="he-btn" id="he-csw-reset">${ICONS.undo} <span>恢复默认模板</span></button><div class="he-row"><button type="button" class="he-btn" id="he-csw-cancel"><span>取消</span></button><button type="button" class="he-btn he-btn-primary" id="he-csw-save">${ICONS.check} <span>保存并启用</span></button></div></div>`;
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
// === [he_theater.js 上篇到此结束！回复“继续”获取下篇即可完整闭合] ===
  // === [he_theater.js 下篇起点：紧接上篇末尾粘贴（直至文件末尾 })(); 完整闭合）] ===

// =========================================================================
// 三、全屏阅读器（四栏清晰拆分：纸纹/窗影/动效/顶饰 + 单篇装帧隔离 + 仿真翻页 + 超清导图）
// =========================================================================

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
  const size = 116, r = size / 2, c2d = cv.getContext('2d');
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
  c2d.beginPath(); c2d.arc(r + Math.cos(rad) * dist, r + Math.sin(rad) * dist, 5.5, 0, Math.PI * 2);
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
      pages.push(cur);
      cur = []; curWeight = 0;
    }
    cur.push(p);
    curWeight += w;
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

  const { ICONS, escapeHtml, SS_LAYOUTS, SS_PALETTES, SS_SIZES, SS_PAPER_TEXTURES, SS_LIGHT_FX, SS_HEADER_MOTIFS, SS_ANIM_FX } = HE;
  const hasRawHtml = HE.storyContainsRawHtml(storyObj);
  let forceSkinView = !hasRawHtml;
  let drawerOpen = false, expandPanel = '', wheelTarget = 'paper';
  let isPagedMode = false, curPageIdx = 0;
  const pagesArr = buildBalancedPagesFromStory(storyObj);
  const savedScrollMap = { lay: 0, pal: 0, tex: 0, lgt: 0, fx: 0, mtf: 0, fnt: 0, tfnt: 0, sz: 0, hero: 0, bg: 0 };

  const effInit = HE.getStoryEffectiveSkinCfg(storyObj);
  let curCfg = JSON.parse(JSON.stringify(effInit.cfg));
  const getActivePalObjNow = () => HE.getStoryEffectiveSkinCfg(storyObj, curCfg).palObj;

  function syncTopModalTitle() {
    const prefix = (curCfg.showCharAttr && storyObj.charName) ? `[${storyObj.charName}] ` : '';
    titleEl.textContent = `${prefix}${storyObj.title || '番外特刊'}`;
    if (brushTopBtn) {
      const cnt = Array.isArray(curCfg.spanRules) ? curCfg.spanRules.length : 0;
      brushTopBtn.style.display = forceSkinView ? 'inline-flex' : 'none';
      brushTopBtn.classList.toggle('he-btn-primary', cnt > 0);
      brushTopBtn.innerHTML = `${ICONS.edit} <span>混排${cnt ? '(' + cnt + ')' : ''}</span>`;
    }
    if (pageTopBtn) {
      pageTopBtn.style.display = (forceSkinView && pagesArr.length > 1) ? 'inline-flex' : 'none';
      pageTopBtn.classList.toggle('he-btn-primary', isPagedMode);
      pageTopBtn.innerHTML = `${ICONS.book} <span>${isPagedMode ? '长卷' : '翻页'}</span>`;
    }
  }

  function persistSkinToVault(alsoSetAsGlobalDefault) {
    const clonedCfg = JSON.parse(JSON.stringify(curCfg));
    const vault = HE.loadSideStoryVault().slice();
    const found = vault.find(x => x.id === storyObj.id);
    if (found) {
      found.skinCfg = clonedCfg;
      if (!hasRawHtml) found.renderMode = 'skin';
      HE.saveSideStoryVault(vault);
    }
    storyObj.skinCfg = JSON.parse(JSON.stringify(clonedCfg));

    if (alsoSetAsGlobalDefault) {
      const gs = HE.state.globalSettings;
      gs.ssSkinLayout = clonedCfg.layout; gs.ssSkinPalette = clonedCfg.palette;
      gs.ssCustomPalObj = clonedCfg.customPalObj ? JSON.parse(JSON.stringify(clonedCfg.customPalObj)) : null;
      gs.ssSkinFont = clonedCfg.font; gs.ssTitleFont = clonedCfg.titleFont || 'same'; gs.ssSkinSize = clonedCfg.size;
      gs.ssPaperTex = clonedCfg.paperTex || 'xuan'; gs.ssLightFx = clonedCfg.lightFx || 'none';
      gs.ssHeaderMotif = clonedCfg.motif || 'none'; gs.ssAnimFx = clonedCfg.animFx || 'off';
      gs.ssShowCharAttr = !!clonedCfg.showCharAttr;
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
    pageBarEl.innerHTML = `
      <button type="button" class="he-btn" id="he-pg-prev" ${curPageIdx <= 0 ? 'disabled style="opacity:0.4;"' : ''}>${ICONS.back} <span>上一页</span></button>
      <span style="font-size:12px; color:var(--he-text); font-weight:600;">第 ${curPageIdx + 1} / ${pagesArr.length} 页 <small style="color:var(--he-muted); font-weight:normal;">(轻触左右边缘可翻页)</small></span>
      <button type="button" class="he-btn he-btn-primary" id="he-pg-next" ${curPageIdx >= pagesArr.length - 1 ? 'disabled style="opacity:0.4;"' : ''}><span>下一页 →</span></button>`;
    pageBarEl.querySelector('#he-pg-prev')?.addEventListener('click', e => { e.stopPropagation(); if (curPageIdx > 0) { curPageIdx--; refreshStageOnly(true); bodyEl.scrollTop = 0; } });
    pageBarEl.querySelector('#he-pg-next')?.addEventListener('click', e => { e.stopPropagation(); if (curPageIdx < pagesArr.length - 1) { curPageIdx++; refreshStageOnly(true); bodyEl.scrollTop = 0; } });
  }

  if (pageTopBtn) {
    pageTopBtn.onclick = e => { e.stopPropagation(); isPagedMode = !isPagedMode; curPageIdx = 0; syncTopModalTitle(); refreshStageOnly(true); bodyEl.scrollTop = 0; };
  }

  function captureDrawerScrollPositions() {
    if (!drawerEl) return;
    drawerEl.querySelectorAll('.he-chip-scroll[data-scroll-key]').forEach(el => { const k = el.getAttribute('data-scroll-key'); if (k) savedScrollMap[k] = el.scrollLeft; });
  }
  function restoreDrawerScrollPositions() {
    if (!drawerEl) return;
    drawerEl.querySelectorAll('.he-chip-scroll[data-scroll-key]').forEach(el => { const k = el.getAttribute('data-scroll-key'); if (k) el.scrollLeft = savedScrollMap[k] || 0; });
  }

  function triggerOpenSpanBrush() {
    const liveSel = String(window.getSelection?.()?.toString() || '').replace(/[\r\n]+/g, ' ').trim();
    HE.openSpanBrushModal(curCfg, liveSel || cachedStageSelection, () => { persistSkinToVault(false); if (drawerOpen) renderDrawerControls(false); refreshStageOnly(false); });
  }
  if (brushTopBtn) brushTopBtn.onclick = e => { e.stopPropagation(); triggerOpenSpanBrush(); };

  function buildFontCategoryGridHtml(allFonts, curVal, attrName, includeSame) {
    const groups = [
      { key: 'song', title: '清瘦宋明 · 正文耐读' }, { key: 'calli', title: '江湖行楷 · 手写书法' },
      { key: 'en', title: '西文花体 · 画报混排' }, { key: 'other', title: '现代黑体 & 自添字库' }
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
      drawerEl.innerHTML = `<div class="he-row" style="justify-content:space-between; width:100%;"><span class="he-hint">当前正在浏览「AI 原版网页排版」</span><button type="button" class="he-btn he-btn-primary" id="he-tv-try-skin">${ICONS.palette} <span>试穿海报/书页装帧</span></button></div>`;
      drawerEl.querySelector('#he-tv-try-skin')?.addEventListener('click', e => { e.stopPropagation(); forceSkinView = true; syncTopModalTitle(); renderDrawerControls(true); refreshStageOnly(false); });
      return;
    }

    const allFonts = HE.getAllAvailableSkinFonts(), customPals = HE.loadCustomPalettes();
    const heroAssets = HE.loadHeroAssets(), bgAssets = HE.loadBgAssets();

    const layPills = SS_LAYOUTS.map(x => `<button type="button" class="he-pill-chip ${x.id === curCfg.layout ? 'is-on' : ''}" data-tv-lay="${x.id}">${escapeHtml(x.short)}</button>`).join('');
    const builtinSwatches = SS_PALETTES.map((p, idx) => `<button type="button" class="he-swatch-a ${p.id === curCfg.palette ? 'is-on' : ''}" data-tv-pal="${p.id}" title="${idx + 1}. ${escapeHtml(p.name)}" style="background:${p.paper} !important; color:${p.text} !important; -webkit-text-fill-color:${p.text} !important;">A<i style="background:${p.accent} !important;"></i></button>`).join('');
    const customSwatches = customPals.map(p => `<span class="he-asset-wrap"><button type="button" class="he-swatch-a ${p.id === curCfg.palette ? 'is-on' : ''}" data-tv-pal="${escapeHtml(p.id)}" title="${escapeHtml(p.name)}" style="background:${p.paper} !important; color:${p.text} !important; -webkit-text-fill-color:${p.text} !important;">A<i style="background:${p.accent} !important;"></i></button><button type="button" class="he-mini-del" data-del-cpal="${escapeHtml(p.id)}">×</button></span>`).join('');

    const texPills = SS_PAPER_TEXTURES.map(t => `<button type="button" class="he-pill-chip ${t.id === curCfg.paperTex ? 'is-on' : ''}" data-tv-tex="${t.id}" title="${escapeHtml(t.name)}">${escapeHtml(t.short)}</button>`).join('');
    const lightPills = SS_LIGHT_FX.map(l => `<button type="button" class="he-pill-chip ${l.id === curCfg.lightFx ? 'is-on' : ''}" data-tv-lgt="${l.id}" title="${escapeHtml(l.name)}">${escapeHtml(l.short)}</button>`).join('');
    const animPills = SS_ANIM_FX.map(a => `<button type="button" class="he-pill-chip ${a.id === curCfg.animFx ? 'is-on' : ''}" data-tv-anim="${a.id}" title="${escapeHtml(a.name)}">${escapeHtml(a.short)}</button>`).join('');
    const motifPills = SS_HEADER_MOTIFS.map(m => `<button type="button" class="he-pill-chip ${m.id === curCfg.motif ? 'is-on' : ''}" data-tv-mtf="${m.id}" title="${escapeHtml(m.name)}">${escapeHtml(m.short)}</button>`).join('');

    const fntPills = allFonts.map(f => `<button type="button" class="he-pill-chip ${f.id === curCfg.font ? 'is-on' : ''}" data-tv-fnt="${escapeHtml(f.id)}">${escapeHtml(f.short)}</button>`).join('');
    const curTitleFnt = curCfg.titleFont || 'same';
    const titleFntPills = `<button type="button" class="he-pill-chip ${curTitleFnt === 'same' ? 'is-on' : ''}" data-tv-tfnt="same">同正文</button>` + allFonts.map(f => `<button type="button" class="he-pill-chip ${f.id === curTitleFnt ? 'is-on' : ''}" data-tv-tfnt="${escapeHtml(f.id)}">${escapeHtml(f.short)}</button>`).join('');
    const szPills = SS_SIZES.map(s => `<button type="button" class="he-pill-chip ${s.id === curCfg.size ? 'is-on' : ''}" data-tv-sz="${s.id}">${escapeHtml(s.short)}</button>`).join('');

    const heroThumbs = heroAssets.map(a => `<span class="he-asset-wrap"><button type="button" class="he-asset-thumb ${curCfg.heroMode === 'custom' && curCfg.heroAssetId === a.id ? 'is-on' : ''}" data-tv-hero-ast="${escapeHtml(a.id)}"><img src="${escapeHtml(a.dataUrl)}" alt=""/></button><button type="button" class="he-mini-del" data-del-hero-id="${escapeHtml(a.id)}">×</button></span>`).join('');
    const bgThumbs = bgAssets.map(a => `<span class="he-asset-wrap"><button type="button" class="he-asset-thumb ${curCfg.bgMode === 'custom' && curCfg.bgAssetId === a.id ? 'is-on' : ''}" data-tv-bg-ast="${escapeHtml(a.id)}"><img src="${escapeHtml(a.dataUrl)}" alt=""/></button><button type="button" class="he-mini-del" data-del-bg-id="${escapeHtml(a.id)}">×</button></span>`).join('');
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
          <canvas id="he-hsl-wheel-cv" width="116" height="116" style="width:116px !important; height:116px !important; flex:0 0 116px !important; border-radius:50% !important; cursor:crosshair !important; touch-action:none !important;"></canvas>
          <div style="flex:1; min-width:0; display:flex; flex-direction:column; gap:8px;">
            <div class="he-row" style="justify-content:space-between;"><span class="he-hint">明度 (<span id="he-wh-l-lbl">${curHsl.l}</span>%)</span><input class="he-input he-inline-inp" id="he-wh-hex-inp" value="${escapeHtml(curTargetHex)}" style="width:86px !important; height:25px !important; padding:2px 6px !important; font-family:monospace; font-size:12px !important;" /></div>
            <input type="range" id="he-wh-l-range" min="4" max="98" value="${curHsl.l}" style="width:100% !important; accent-color:var(--he-accent) !important;" />
            <div class="he-hint">单篇独立调色保存，绝不连坐改变其他旧篇！</div>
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
        <button type="button" class="he-pill-chip" id="he-tv-set-global-def" title="将当前装帧设为今后新生成文章的默认装帧">设为默认</button>
      </div>
      ${wheelPanelHtml}
      <div class="he-drawer-row">
        <span class="he-drawer-lbl">纸纹</span>
        <div class="he-chip-scroll" data-scroll-key="tex">${texPills}</div>
      </div>
      <div class="he-drawer-row">
        <span class="he-drawer-lbl">窗影</span>
        <div class="he-chip-scroll" data-scroll-key="lgt">${lightPills}</div>
      </div>
      <div class="he-drawer-row">
        <span class="he-drawer-lbl">动效</span>
        <div class="he-chip-scroll" data-scroll-key="fx">${animPills}</div>
      </div>
      <div class="he-drawer-row">
        <span class="he-drawer-lbl">顶饰</span>
        <div class="he-chip-scroll" data-scroll-key="mtf">${motifPills}</div>
      </div>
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

    restoreDrawerScrollPositions();
    drawerEl.querySelectorAll('.he-chip-scroll[data-scroll-key]').forEach(sc => sc.addEventListener('scroll', () => { const k = sc.getAttribute('data-scroll-key'); if (k) savedScrollMap[k] = sc.scrollLeft; }, { passive: true }));
    drawerEl.querySelectorAll('[data-tv-exp]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const t = b.getAttribute('data-tv-exp'); expandPanel = (expandPanel === t) ? '' : t; renderDrawerControls(false); }));
    drawerEl.querySelector('#he-tv-set-global-def')?.addEventListener('click', e => { e.stopPropagation(); persistSkinToVault(true); });

    if (expandPanel === 'pal_wheel') {
      const wheelCv = drawerEl.querySelector('#he-hsl-wheel-cv'), lRange = drawerEl.querySelector('#he-wh-l-range'), lLbl = drawerEl.querySelector('#he-wh-l-lbl'), hexInp = drawerEl.querySelector('#he-wh-hex-inp');
      let liveH = curHsl.h, liveS = curHsl.s, liveL = curHsl.l;
      drawHueSatWheelOnCanvas(wheelCv, liveH, liveS, liveL);
      const applyWheelHex = newHex => {
        const basePal = getActivePalObjNow();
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
        if (/^#[0-9a-fA-F]{3,6}$/.test(v)) { const p = HE.hexToHsl(v); liveH = p.h; liveS = p.s; liveL = p.l; if (lRange) lRange.value = String(liveL); applyWheelHex(v); persistSkinToVault(false); }
      });
      drawerEl.querySelectorAll('[data-wh-target]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); wheelTarget = b.getAttribute('data-wh-target') || 'paper'; renderDrawerControls(false); }));
      drawerEl.querySelector('#he-wh-save-card')?.addEventListener('click', e => {
        e.stopPropagation(); const palNow = getActivePalObjNow(), list = HE.loadCustomPalettes().slice(), newId = 'cpal_' + Date.now();
        list.unshift(Object.assign({}, palNow, { id: newId, short: '自定' + (list.length + 1), name: `自定色卡 #${list.length + 1} (${palNow.paper})` }));
        HE.saveCustomPalettes(list); curCfg.palette = newId;
        persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false);
        HE.showToast('已存入纸墨色板！', 'ok');
      });
    }

    const bindQuickChip = (attr, field, closeExp) => {
      drawerEl.querySelectorAll(`[${attr}]`).forEach(b => b.addEventListener('click', e => {
        e.stopPropagation(); curCfg[field] = b.getAttribute(attr);
        if (field === 'motif') curCfg._userPickedMotif = true;
        if (field === 'lightFx') curCfg._userPickedLight = true;
        if (field === 'font' || (field === 'titleFont' && curCfg.titleFont !== 'same')) HE.ensureCloudFontLoaded(curCfg[field]);
        if (closeExp && expandPanel === closeExp) expandPanel = '';
        persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false);
      }));
    };
    bindQuickChip('data-tv-lay', 'layout', 'lay');
    bindQuickChip('data-tv-pal', 'palette', '');
    bindQuickChip('data-tv-tex', 'paperTex', '');
    bindQuickChip('data-tv-lgt', 'lightFx', '');
    bindQuickChip('data-tv-anim', 'animFx', '');
    bindQuickChip('data-tv-mtf', 'motif', '');
    bindQuickChip('data-tv-fnt', 'font', 'fnt');
    bindQuickChip('data-tv-tfnt', 'titleFont', 'tfnt');
    bindQuickChip('data-tv-sz', 'size', '');

    drawerEl.querySelectorAll('[data-del-cpal]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const cid = b.getAttribute('data-del-cpal');
      HE.saveCustomPalettes(HE.loadCustomPalettes().filter(x => x.id !== cid));
      if (curCfg.palette === cid) curCfg.palette = 'warm_book';
      persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false);
    }));
    drawerEl.querySelector('#he-tv-drawer-brush')?.addEventListener('click', e => { e.stopPropagation(); triggerOpenSpanBrush(); });
    drawerEl.querySelector('#he-tv-toggle-attr')?.addEventListener('click', e => { e.stopPropagation(); curCfg.showCharAttr = !curCfg.showCharAttr; persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false); });

    drawerEl.querySelectorAll('[data-tv-hmode]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); curCfg.heroMode = b.getAttribute('data-tv-hmode'); persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false); }));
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
        persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false);
      } catch (_) { HE.showToast('读取顶图失败', 'err'); }
    });
    drawerEl.querySelectorAll('[data-tv-hero-ast]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const aid = b.getAttribute('data-tv-hero-ast');
      if (curCfg.heroMode === 'custom' && curCfg.heroAssetId === aid) curCfg.heroMode = 'off'; else { curCfg.heroMode = 'custom'; curCfg.heroAssetId = aid; }
      persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false);
    }));
    drawerEl.querySelectorAll('[data-del-hero-id]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const delId = b.getAttribute('data-del-hero-id');
      HE.saveHeroAssets(HE.loadHeroAssets().filter(x => x.id !== delId));
      if (curCfg.heroMode === 'custom' && curCfg.heroAssetId === delId) { curCfg.heroAssetId = ''; curCfg.heroMode = 'off'; }
      persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false);
    }));

    drawerEl.querySelectorAll('[data-tv-bgmode]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); curCfg.bgMode = b.getAttribute('data-tv-bgmode'); persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false); }));
    const upBgInp = drawerEl.querySelector('#he-tv-up-bg');
    drawerEl.querySelector('#he-tv-btn-up-bg')?.addEventListener('click', e => { e.stopPropagation(); upBgInp?.click(); });
    upBgInp?.addEventListener('change', async e => {
      const f = Array.from(e.target.files || []).shift(); if (!f) return;
      try {
        const dataUrl = await HE.compressVisualFileToDataUrl(f), list = HE.loadBgAssets().slice(), newId = 'bg_' + Date.now();
        list.unshift({ id: newId, dataUrl }); HE.saveBgAssets(list);
        curCfg.bgMode = 'custom'; curCfg.bgAssetId = newId;
        persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false);
      } catch (_) { HE.showToast('读取透底图失败', 'err'); }
    });
    drawerEl.querySelectorAll('[data-tv-bg-ast]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const aid = b.getAttribute('data-tv-bg-ast');
      if (curCfg.bgMode === 'custom' && curCfg.bgAssetId === aid) curCfg.bgMode = 'off'; else { curCfg.bgMode = 'custom'; curCfg.bgAssetId = aid; }
      persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false);
    }));
    drawerEl.querySelectorAll('[data-del-bg-id]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); const delId = b.getAttribute('data-del-bg-id');
      HE.saveBgAssets(HE.loadBgAssets().filter(x => x.id !== delId));
      if (curCfg.bgMode === 'custom' && curCfg.bgAssetId === delId) { curCfg.bgAssetId = ''; curCfg.bgMode = 'off'; }
      persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false);
    }));

    drawerEl.querySelector('#he-tv-cycle-bgrep')?.addEventListener('click', e => {
      e.stopPropagation(); const order = ['repeat', 'cover', 'top'];
      curCfg.bgRepeat = order[(order.indexOf(curCfg.bgRepeat || 'repeat') + 1) % order.length];
      persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false);
    });
    drawerEl.querySelector('#he-tv-add-font')?.addEventListener('click', e => { e.stopPropagation(); HE.openCustomFontManagerModal(newId => { if (newId) curCfg.font = newId; persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false); }); });
    drawerEl.querySelector('#he-tv-edit-tpl')?.addEventListener('click', e => { e.stopPropagation(); HE.openCustomSkinWorkshopModal(() => { curCfg.layout = 'custom_tpl'; persistSkinToVault(false); renderDrawerControls(false); refreshStageOnly(false); }); });
    drawerEl.querySelector('#he-tv-back-raw')?.addEventListener('click', e => { e.stopPropagation(); forceSkinView = false; syncTopModalTitle(); renderDrawerControls(false); refreshStageOnly(false); });
  }

  function refreshStageOnly(animateFlip) {
    HE.ensureArtisticWebFontsLoaded(curCfg.font, curCfg.titleFont, curCfg.spanRules, curCfg.layout);
    const pagedInfo = (isPagedMode && forceSkinView && pagesArr.length > 1)
      ? { paras: pagesArr[curPageIdx] || pagesArr[0], pageIdx: curPageIdx, totalPages: pagesArr.length }
      : null;
    bodyEl.innerHTML = `<div id="he-tv-img-result" style="display:none; width:100%; max-width:650px; margin:0 auto 12px;" class="he-card"></div><div id="he-tv-stage" class="${animateFlip ? 'he-paged-anim' : ''}" style="width:100%; display:flex; justify-content:center;">${HE.renderStoryStageHtml(storyObj, forceSkinView, curCfg, pagedInfo)}</div>`;
    syncPageBar();
    HE.startTheaterAnimFx(forceSkinView ? (curCfg.animFx || 'off') : 'off', getActivePalObjNow());
  }

  bodyEl.onclick = e => {
    const red = e.target.closest('.he-redact-bar');
    if (red) { e.stopPropagation(); red.classList.toggle('is-open'); return; }
    if (isPagedMode && forceSkinView && pagesArr.length > 1 && !String(window.getSelection?.()?.toString() || '').trim()) {
      const rect = bodyEl.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (relX < 0.22 && curPageIdx > 0) { curPageIdx--; refreshStageOnly(true); bodyEl.scrollTop = 0; }
      else if (relX > 0.78 && curPageIdx < pagesArr.length - 1) { curPageIdx++; refreshStageOnly(true); bodyEl.scrollTop = 0; }
    }
  };

  if (toggleBtn) toggleBtn.onclick = e => { e.stopPropagation(); drawerOpen = !drawerOpen; renderDrawerControls(drawerOpen); };

  syncTopModalTitle();
  renderDrawerControls(true);
  viewer.classList.add('he-open');
  refreshStageOnly(false);

  const imgBtn = document.getElementById('he-tv-save-img');
  const htmlBtn = document.getElementById('he-tv-save-html');
  const copyBtn = document.getElementById('he-tv-copy-txt');

  if (imgBtn) {
    imgBtn.onclick = async e => {
      e.stopPropagation();
      const wasPaged = isPagedMode;
      if (wasPaged) { isPagedMode = false; refreshStageOnly(false); }
      const stageNode = bodyEl.querySelector('#he-tv-stage .he-stage-wrap') || bodyEl.querySelector('#he-tv-stage .he-theater-sandbox') || bodyEl.querySelector('#he-tv-stage');
      const eff = HE.getStoryEffectiveSkinCfg(storyObj, curCfg);
      const outerBg = forceSkinView ? eff.palObj.bg : '#141519';
      const fontIds = [eff.cfg.font];
      if (eff.cfg.titleFont && eff.cfg.titleFont !== 'same') fontIds.push(eff.cfg.titleFont);
      if (eff.cfg.layout === 'editorial_poster' || eff.cfg.layout === 'midnight_qa') fontIds.push('en_cinzel');
      if (eff.cfg.layout === 'guofeng_poster') fontIds.push('zhimang');
      (eff.cfg.spanRules || []).forEach(r => { if (r?.font && r.font !== 'same') fontIds.push(r.font); });

      const origHtml = imgBtn.innerHTML;
      imgBtn.innerHTML = `<span>超清绘图中...</span>`;
      try {
        const urls = await HE.exportElementAsPngImages(stageNode, storyObj.title || '特刊卡片', outerBg, fontIds);
        if (wasPaged) { isPagedMode = true; refreshStageOnly(false); }
        const resBox = bodyEl.querySelector('#he-tv-img-result');
        if (resBox && urls.length) {
          resBox.style.display = 'flex';
          resBox.innerHTML = `<div class="he-card-head"><span>完整超清长图已生成！（长按下方图片保存至手机相册）</span><button type="button" class="he-btn" id="he-tv-hide-img">${ICONS.close}</button></div><img src="${urls[0]}" alt="超清长图" style="width:100%; height:auto; border-radius:6px; border:1px solid var(--he-border);" />`;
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

// =========================================================================
// 四、零原生 <select> 自绘下拉番外与跨年总馆
// =========================================================================

HE.openSideStoryWbPickerModal = function (d, fromSummaryTab) {
  const books = HE.getFastWorldBookNamesList();
  if (!books.length) { HE.showToast('未检测到可用的世界书', 'err'); return; }
  const bound = HE.getCharacterBoundWorldBook(), { ICONS, escapeHtml } = HE;
  books.sort((a, b) => (a === bound ? -1 : (b === bound ? 1 : a.localeCompare(b))));
  let curBook = bound || books[0], entries = [], ddOpen = false;
  const pickedMap = new Map((d.ssPickedWbEntries || []).map(it => [it.key, it]));

  HE.openSubModal(`勾选本卡世界书前史/补充人设`, `<div id="he-sswb-wrap" style="display:flex; flex-direction:column; gap:8px;"></div>`, false, body => {
    const wrap = body.querySelector('#he-sswb-wrap');
    let filterKw = '';
    const loadBook = async bName => { curBook = bName; ddOpen = false; renderAll(true); entries = await HE.fetchEntriesOfWorldBook(bName); renderAll(false); };
    const renderAll = loading => {
      const q = filterKw.trim().toLowerCase();
      const shown = entries.filter(e => !q || e.name.toLowerCase().includes(q) || e.content.toLowerCase().includes(q));
      const ddHtml = ddOpen ? `<div class="he-custom-dd-list">${books.map(b => `<button type="button" class="he-custom-dd-opt ${b === curBook ? 'is-on' : ''}" data-pick-b="${escapeHtml(b)}"><span>${escapeHtml(b)}${b === bound ? ' (绑定)' : ''}</span>${b === curBook ? '<span>✓</span>' : ''}</button>`).join('')}</div>` : '';
      wrap.innerHTML = `
        <div class="he-row" style="justify-content:space-between; align-items:flex-start;">
          <div class="he-custom-dd" style="flex:1; max-width:250px;"><button type="button" class="he-custom-dd-btn" id="he-sswb-dd"><span>${escapeHtml(curBook)}</span><span style="color:var(--he-accent); font-size:11px;">${ddOpen ? '▲' : '▼'}</span></button>${ddHtml}</div>
          <div class="he-row"><button type="button" class="he-btn" id="he-sswb-cancel">${ICONS.back} <span>返回</span></button><button type="button" class="he-btn he-btn-danger" id="he-sswb-clear"><span>清空</span></button><button type="button" class="he-btn he-btn-primary" id="he-sswb-done">${ICONS.check} <span>保存(${pickedMap.size})</span></button></div>
        </div>
        <input class="he-input" id="he-sswb-filter" value="${escapeHtml(filterKw)}" placeholder="过滤条目名称..." />
        <div id="he-sswb-list" style="display:flex; flex-direction:column; gap:6px; max-height:50vh; overflow-y:auto; touch-action:pan-y !important;">
          ${loading ? `<div class="he-hint">正在读取《${escapeHtml(curBook)}》...</div>` : (shown.map((ent, idx) => {
            const k = `${curBook}::${ent.name}`;
            return `<label class="he-card" style="cursor:pointer; padding:8px 10px;"><div class="he-row"><input type="checkbox" class="he-sswb-chk" data-idx="${idx}" data-k="${escapeHtml(k)}" ${pickedMap.has(k) ? 'checked' : ''} /><b>${escapeHtml(ent.name)}</b>${ent.disabled ? '<span class="he-badge">未启用</span>' : ''}</div><div class="he-hint">${escapeHtml(ent.content.slice(0, 80))}...</div></label>`;
          }).join('') || `<div class="he-hint">无匹配条目</div>`)}
        </div>`;
      wrap.querySelector('#he-sswb-dd')?.addEventListener('click', e => { e.stopPropagation(); ddOpen = !ddOpen; renderAll(false); });
      wrap.querySelectorAll('[data-pick-b]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); loadBook(b.getAttribute('data-pick-b')); }));
      const fInp = wrap.querySelector('#he-sswb-filter');
      fInp?.addEventListener('input', e => { filterKw = e.target.value; renderAll(false); const ni = wrap.querySelector('#he-sswb-filter'); if (ni) { ni.focus(); ni.setSelectionRange(filterKw.length, filterKw.length); } });
      wrap.querySelectorAll('.he-sswb-chk').forEach(chk => chk.addEventListener('change', () => {
        const ent = shown[parseInt(chk.getAttribute('data-idx'), 10)], k = chk.getAttribute('data-k');
        if (!ent || !k) return;
        if (chk.checked) pickedMap.set(k, { key: k, name: ent.name, content: ent.content }); else pickedMap.delete(k);
        const doneSpan = wrap.querySelector('#he-sswb-done span'); if (doneSpan) doneSpan.textContent = `保存(${pickedMap.size})`;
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
  if (d.ssAttachCardDesc !== false) {
    const bio = HE.getActiveCharacterBaseBio(); if (bio) ctxBlocks.push(`【对方角色(Char · ${curCharName})原始设定】\n${bio}`);
  }
  if (d.ssAttachUserPersona !== false) {
    const uBio = HE.getActiveUserPersonaBio(); if (uBio) ctxBlocks.push(`【互动对象 · ${uBio}】`);
  }
  if (Array.isArray(d.ssPickedWbEntries) && d.ssPickedWbEntries.length) {
    ctxBlocks.push(`【精选世界书补充设定】\n` + d.ssPickedWbEntries.map(e => `• [${e.name}]：${e.content}`).join('\n'));
  }
  if (attachContext !== false) {
    ctxBlocks.push(`【角色(${curCharName})长期心智与分幕记忆档案】\n${HE.buildFormattedPromptBlock(d, false, false)}`);
    if (HE.isValidActiveChat() && floorDepth > 0) {
      const total = (ctx.chat || []).length;
      const slice = HE.extractChatSliceText(Math.max(0, total - floorDepth), Math.max(0, total - 1), '');
      if (slice.text) ctxBlocks.push(`【最近 ${floorDepth} 楼现场对话片段】\n${slice.text}`);
    }
  }
  if (extraNote) ctxBlocks.push(`【本次特别命题与细节叮嘱（最高优先级）】：${extraNote}`);

  const lengthRule = `\n\n【目标篇幅与章节呼吸感硬性要求】：\n- 请严格站在角色「${curCharName}」（Char）的视角撰写（切勿将玩家「${curUserName}」误作第一人称“我”！）。\n- 本篇目标总篇幅为 **至少 ${targetWords} 字左右** 的深度长卷！请勿匆忙收尾或缩水敷衍，务必分成多个饱满章节层层铺陈细节、对话闪回、感官温度与潜台词张力，并且保持 2~4 句话即分段空行的舒适呼吸感！`;
  const styleAddon = (gs.enableSideStoryStyle !== false && gs.sideStoryStylePrompt?.trim()) ? `\n\n【行文文风与去八股审美要求】：\n${gs.sideStoryStylePrompt.trim()}` : '';

  S.isSummarizing = true;
  HE.updateFabBusyBadge(true, isAutoTrigger ? '盲盒特刊' : '写长卷');

  const sys = (isSkinMode ? `${HE.LITERARY_SKIN_TEXT_PROTOCOL}\n\n【本次创作主题要求】：\n${sysInstruction}` : `${HE.MODERN_UI_HTML_PROTOCOL}\n\n【本次创作主题与现代UI载体要求】：\n${sysInstruction}`) + lengthRule + styleAddon;
  const res = await HE.callCleanLLM(sys, ctxBlocks.join('\n\n'), len => { HE.updateFabBusyBadge(true, `${len}字`); if (typeof onBtnProgress === 'function') onBtnProgress(len); }, true, `${curCharName}·《${tplShortName}》`, minReqTokens);

  S.isSummarizing = false;
  HE.updateFabBusyBadge(false);
  if (!res?.text) { if (typeof S.activeSideStoryRefreshHook === 'function') S.activeSideStoryRefreshHook(); return null; }

  const stripped = HE.stripModelReasoningBlocks(res.text);
  const { title: aiTitle, body: cleanBody, meta: aiMeta } = HE.extractAiCustomTitle(stripped, extraNote ? extraNote.slice(0, 18) : tplShortName);
  const initSkinCfg = JSON.parse(JSON.stringify({
    layout: presetObj?.defLayout || gs.ssSkinLayout || 'guofeng_poster',
    palette: presetObj?.defPalette || gs.ssSkinPalette || 'warm_book',
    customPalObj: gs.ssCustomPalObj || null,
    font: gs.ssSkinFont || 'chuxia', titleFont: gs.ssTitleFont || 'same', size: gs.ssSkinSize || 'md',
    paperTex: gs.ssPaperTex || 'xuan', lightFx: gs.ssLightFx || 'none', _userPickedLight: true,
    motif: gs.ssHeaderMotif || 'none', _userPickedMotif: true, animFx: gs.ssAnimFx || 'off',
    showCharAttr: !!gs.ssShowCharAttr, heroMode: gs.ssHeroMode || 'off',
    heroHeight: Number(gs.ssHeroHeight) || 260, heroScale: Number(gs.ssHeroScale) || 100,
    heroPosX: Number(gs.ssHeroPosX ?? 50), heroPos: Number(gs.ssHeroPos ?? 18),
    heroFeather: Number(gs.ssHeroFeather ?? 55), heroBlur: Number(gs.ssHeroBlur ?? 0), heroAssetId: gs.ssHeroAssetId || '',
    bgMode: gs.ssBgMode || 'off', bgOpacity: Number(gs.ssBgOpacity ?? 85),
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
  HE.showToast(`《${aiTitle}》(${cleanBody.length}字) 已成刊 · 点此赏阅`, 'ok', () => HE.openTheaterViewerModal(savedStory), 5500);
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
  let onlyCurrentChat = false, searchKw = '', pageLimit = 15, batchMode = false, openDdKey = '';
  const selectedBatchIds = new Set();

  const NY_QUICK_LIST = [
    { id: 'ss_ny_zine', label: '✦ 岁末错位画报' },
    { id: 'ss_ny_qa', label: '✦ 微醺私密访谈Q&A' },
    { id: 'ss_ny_seasons', label: '✦ 四时国风长笺' },
    { id: 'ss_ny_ancient', label: '✦ 古风守岁帖' },
    { id: 'ss_ny_meta', label: '✦ 跨次元Meta长信' }
  ];

  function buildInlineDdHtml(ddKey, curLabel, items, dataAttr, curVal, maxW) {
    const isOpen = openDdKey === ddKey;
    const listHtml = isOpen ? `<div class="he-custom-dd-list">${items.map(it => `<button type="button" class="he-custom-dd-opt ${it.val === curVal ? 'is-on' : ''}" ${dataAttr}="${escapeHtml(it.val)}"><span>${escapeHtml(it.label)}</span>${it.val === curVal ? '<span>✓</span>' : ''}</button>`).join('')}</div>` : '';
    return `<div class="he-custom-dd" style="${maxW ? `max-width:${maxW};` : ''}"><button type="button" class="he-custom-dd-btn" data-dd-toggle="${ddKey}"><span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(curLabel)}</span><span style="color:var(--he-accent); font-size:10.5px; flex-shrink:0;">${isOpen ? '▲' : '▼'}</span></button>${listHtml}</div>`;
  }

  function renderBox(body) {
    const gs = S.globalSettings;
    const prevNoteEl = body.querySelector('#he-ss-extra-note'); if (prevNoteEl) S.ssDraftExtraNote = prevNoteEl.value;

    const allPresets = HE.getAllSideStoryPresets(), allFonts = HE.getAllAvailableSkinFonts(), allPals = HE.getAllAvailablePalettes();
    const curPrm = allPresets.find(p => p.id === gs.activeSideStoryId) || BUILTIN_SIDE_STORIES[0];
    const promptText = curPrm.builtin ? curPrm.content : (gs.customSideStoryPrompt || curPrm.content);
    const curRenderMode = gs.customSideStoryRenderMode || curPrm.renderMode || 'skin';
    const isSkinMode = curRenderMode === 'skin';
    const wbPickedCnt = Array.isArray(d.ssPickedWbEntries) ? d.ssPickedWbEntries.length : 0;

    const actsCnt = Array.isArray(d?.acts) ? d.acts.filter(a => a && a.summary).length : 0;
    const chatLen = HE.isValidActiveChat() ? (ctx.chat || []).length : 0;
    const depthBadgeTxt = (actsCnt >= 2 || chatLen >= 28) ? `深厚羁绊档 (${actsCnt}幕/${chatLen}楼)` : `初逢浅存档 (${chatLen}楼·自动写序章)`;

    const nyQuickPillsHtml = NY_QUICK_LIST.map(it => `<button type="button" class="he-pill-chip ${curPrm.id === it.id ? 'is-on' : ''}" data-ny-quick="${it.id}">${escapeHtml(it.label)}</button>`).join('');

    const vault = HE.loadSideStoryVault();
    const starredTotal = vault.filter(s => s.starred).length, unstarredTotal = vault.length - starredTotal;
    const allCharsInVault = Array.from(new Set([activeCharDefault, ...vault.map(s => s.charName)].filter(Boolean)));
    if (charFilter !== 'ALL' && !allCharsInVault.includes(charFilter)) charFilter = 'ALL';

    const filteredList = vault.filter(st => {
      if (vaultTab === 'starred' && !st.starred) return false;
      if (charFilter !== 'ALL' && st.charName !== charFilter) return false;
      if (onlyCurrentChat && activeChatId && st.chatId !== activeChatId) return false;
      if (searchKw) { const q = searchKw.toLowerCase(); if (!`${st.charName || ''} ${st.title || ''} ${st.templateName || ''} ${st.chatId || ''}`.toLowerCase().includes(q)) return false; }
      return true;
    });
    const visibleSlice = filteredList.slice(0, pageLimit), hasMore = filteredList.length > pageLimit;

    const presetDdHtml = buildInlineDdHtml('preset', curPrm.name, allPresets.map(p => ({ val: p.id, label: p.name })), 'data-pick-ss-prm', curPrm.id, '');
    const rModeItems = [{ val: 'skin', label: '海报/书页装帧 (支持景深动效/窗影/翻页/超清导图)' }, { val: 'html', label: 'AI 自由画网页 (匿名论坛盖楼/手机终端)' }];
    const rModeDdHtml = buildInlineDdHtml('rmode', (rModeItems.find(x => x.val === curRenderMode) || rModeItems[0]).label, rModeItems, 'data-pick-ss-rmode', curRenderMode, '');
    const curLayObj = SS_LAYOUTS.find(x => x.id === gs.ssSkinLayout) || SS_LAYOUTS[0];
    const curPalObj = allPals.find(x => x.id === gs.ssSkinPalette) || allPals[1];
    const curFntObj = allFonts.find(x => x.id === gs.ssSkinFont) || allFonts[0];
    const layDdHtml = buildInlineDdHtml('lay', `初版: ${curLayObj.short}`, SS_LAYOUTS.map(x => ({ val: x.id, label: x.name })), 'data-pick-ss-lay', curLayObj.id, '');
    const palDdHtml = buildInlineDdHtml('pal', `初色: ${curPalObj.short}`, allPals.map(x => ({ val: x.id, label: x.name })), 'data-pick-ss-pal', curPalObj.id, '');
    const fntDdHtml = buildInlineDdHtml('fnt', `初字: ${curFntObj.short}`, allFonts.map(x => ({ val: x.id, label: x.name })), 'data-pick-ss-fnt', curFntObj.id, '');
    const charItems = [{ val: 'ALL', label: `全部角色总馆 (${vault.length})` }, ...allCharsInVault.map(cn => ({ val: cn, label: `角色：${cn} (${vault.filter(s => s.charName === cn).length})` }))];
    const charDdHtml = buildInlineDdHtml('char', (charItems.find(x => x.val === charFilter) || charItems[0]).label, charItems, 'data-pick-vt-char', charFilter, '200px');

    const blindSet = new Set(Array.isArray(gs.ssBlindPool) && gs.ssBlindPool.length ? gs.ssBlindPool : allPresets.map(p => p.id));
    const blindPoolChecksHtml = allPresets.map(p => `<label class="he-mod-chk-label"><input type="checkbox" class="he-ss-pool-chk" value="${escapeHtml(p.id)}" ${blindSet.has(p.id) ? 'checked' : ''} /><span>${escapeHtml(p.name.replace(/^\[.*?\]\s*/, ''))}</span></label>`).join('');

    const archiveHtml = !visibleSlice.length
      ? `<div class="he-hint">暂无特刊或番外。点上方快捷胶囊即可生成 8000 字章节呼吸感长卷！</div>`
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
                <span style="word-break:break-all;">${escapeHtml(st.title || '番外特刊')}</span>
                ${st.templateName ? `<span class="he-badge">${escapeHtml(st.templateName)}</span>` : ''}
                <small style="color:var(--he-muted); font-weight:normal;">${(st.content || '').length}字 · ${escapeHtml(st.time || '')}${shortBranch ? ' · #' + escapeHtml(shortBranch) : ''}</small>
              </span>
            </summary>
            <div class="he-fold-form">
              <div class="he-ss-preview-wrap" id="he-ss-slot-${escapeHtml(st.id)}">${idx === 0 && !batchMode ? HE.renderStoryStageHtml(st) : ''}</div>
              <div class="he-row" style="justify-content:space-between; margin-top:4px;">
                <div class="he-row">
                  <button type="button" class="he-btn he-btn-primary" data-ss-full="${escapeHtml(st.id)}">${ICONS.palette} <span>全屏阅读 / 动效翻页存图</span></button>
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
          <div class="he-row" style="justify-content:space-between;"><span style="font-size:11.5px; font-weight:600; color:var(--he-accent);">✦ 岁末新元 · 非数字化跨年特刊一键台</span><span class="he-badge">${escapeHtml(depthBadgeTxt)}</span></div>
          <div class="he-chip-scroll">${nyQuickPillsHtml}</div>
        </div>
        <div><div class="he-label"><span>创作主题玩法（再点一次即可收起）：</span></div>${presetDdHtml}</div>
        <div style="background:var(--he-input-bg); padding:8px 10px; border-radius:6px; border:1px solid var(--he-border); display:flex; flex-direction:column; gap:7px;">
          ${rModeDdHtml}
          ${isSkinMode ? `<div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:6px;">${layDdHtml}${palDdHtml}${fntDdHtml}</div>` : ''}
        </div>
        <div class="he-label"><span>${curPrm.builtin ? '当前玩法指令（内置只读，点右侧放大修改可另存）' : '当前玩法指令'}</span><button type="button" class="he-zoom-icon-btn" id="he-ss-zoom-prm">${ICONS.max}</button></div>
        <textarea class="he-textarea" id="he-ss-prompt-ta" ${curPrm.builtin ? 'readonly' : ''} style="min-height:62px;">${escapeHtml(promptText)}</textarea>
        <input class="he-input" id="he-ss-extra-note" value="${escapeHtml(S.ssDraftExtraNote)}" placeholder="情境叮嘱（例：跨年窗外落雪与烟花 / 问答尺度大胆直球 / 三次元年底忙碌求角色安慰）" />
        <div class="he-mod-checks" style="align-items:center;">
          <span class="he-mod-chk-label"><span>目标字数</span><input type="number" class="he-input he-inline-inp" id="he-ss-target-words" min="500" max="20000" step="500" value="${gs.ssTargetWords || 8000}" style="width:68px !important; padding:2px 5px !important; font-size:12px !important; text-align:center;" /><span>字</span></span>
          <span class="he-mod-chk-label"><input type="checkbox" id="he-ss-attach-ctx" ${attachContext ? 'checked' : ''} /><span>带记忆与近</span><input type="number" class="he-input he-inline-inp" id="he-ss-ctx-floors" min="0" max="200" value="${gs.ssContextFloors ?? 15}" style="width:48px !important; padding:2px 5px !important; font-size:12px !important; text-align:center;" /><span>楼</span></span>
          <label class="he-mod-chk-label"><input type="checkbox" id="he-ss-card-desc" ${d.ssAttachCardDesc !== false ? 'checked' : ''} /> 角色(Char)人设</label>
          <label class="he-mod-chk-label"><input type="checkbox" id="he-ss-user-persona" ${d.ssAttachUserPersona !== false ? 'checked' : ''} /> 玩家(User)面具</label>
          <button type="button" class="he-btn ${wbPickedCnt ? 'he-btn-primary' : ''}" id="he-ss-pick-wb-btn">${ICONS.book} <span>世界书 (${wbPickedCnt})</span></button>
        </div>
        <details class="he-fold">
          <summary><span>${ICONS.dice} 盲盒池 & 定时自动生成设置（${gs.ssAutoMode === 'auto' ? '每满' + gs.ssAutoInterval + '楼自动写' : '纯手动'}）</span></summary>
          <div class="he-fold-form">
            <div class="he-mod-checks">${blindPoolChecksHtml}</div>
            <div class="he-row" style="margin-top:4px;"><button type="button" class="he-pill-chip ${gs.ssAutoMode !== 'auto' ? 'is-on' : ''}" data-ss-amode="off">关闭自动生成</button><button type="button" class="he-pill-chip ${gs.ssAutoMode === 'auto' ? 'is-on' : ''}" data-ss-amode="auto">每满 N 楼自动抽盲盒</button><span class="he-label">N：</span><input class="he-input he-inline-inp" type="number" id="he-ss-auto-int" value="${gs.ssAutoInterval || 30}" /></div>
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
          <button type="button" class="he-btn he-btn-primary" id="he-ss-run-btn">${ICONS.spark} <span>${S.isSummarizing ? '生成中...' : '开始生成长卷'}</span></button>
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
        <div class="he-row" style="justify-content:space-between; align-items:flex-start;">
          ${charDdHtml}
          <label class="he-row" style="font-size:12px; cursor:pointer; height:31px;"><input type="checkbox" id="he-vt-only-chat" ${onlyCurrentChat ? 'checked' : ''} /><span>仅本分支</span></label>
          <input class="he-input" id="he-vt-search" value="${escapeHtml(searchKw)}" placeholder="搜标题/角色..." style="flex:1; min-width:105px !important;" />
        </div>
        ${batchMode ? `<div class="he-card" style="padding:8px 10px;"><div class="he-row" style="justify-content:space-between;"><div class="he-row"><button type="button" class="he-btn" id="he-vt-sel-all"><span>全选</span></button><button type="button" class="he-btn he-btn-primary" id="he-vt-batch-star">${ICONS.starFill} <span>加星标</span></button><button type="button" class="he-btn he-btn-danger" id="he-vt-batch-del">${ICONS.trash} <span>删勾选(${selectedBatchIds.size})</span></button></div><div class="he-row"><input type="file" id="he-vt-imp-file" accept=".json,application/json" style="display:none !important;" /><button type="button" class="he-btn" id="he-vt-exp-btn">${ICONS.download} <span>导出包</span></button><button type="button" class="he-btn he-btn-primary" id="he-vt-imp-btn">${ICONS.plus} <span>导入包</span></button></div></div></div>` : ''}
        <div style="display:flex; flex-direction:column; gap:8px;">${archiveHtml}</div>
      </div>`;

    S.activeSideStoryRefreshHook = () => { if (document.body.contains(body)) renderBox(body); };

    body.querySelectorAll('[data-dd-toggle]').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation(); const k = btn.getAttribute('data-dd-toggle'); openDdKey = (openDdKey === k) ? '' : k; renderBox(body);
    }));

    const switchPresetById = pid => {
      openDdKey = ''; S.ssDraftExtraNote = body.querySelector('#he-ss-extra-note')?.value ?? S.ssDraftExtraNote;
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

    body.querySelector('#he-ss-target-words')?.addEventListener('change', e => { const n = parseInt(e.target.value, 10); gs.ssTargetWords = isNaN(n) ? 8000 : Math.max(500, Math.min(20000, n)); e.target.value = String(gs.ssTargetWords); HE.saveGlobalSettings(); });
    body.querySelector('#he-ss-target-words')?.addEventListener('click', e => e.stopPropagation());
    body.querySelector('#he-ss-ctx-floors')?.addEventListener('change', e => { const n = parseInt(e.target.value, 10); gs.ssContextFloors = isNaN(n) ? 15 : Math.max(0, Math.min(200, n)); e.target.value = String(gs.ssContextFloors); HE.saveGlobalSettings(); });
    body.querySelector('#he-ss-ctx-floors')?.addEventListener('click', e => e.stopPropagation());

    body.querySelector('#he-ss-open-fonts')?.addEventListener('click', () => { S.ssDraftExtraNote = body.querySelector('#he-ss-extra-note')?.value ?? S.ssDraftExtraNote; HE.openCustomFontManagerModal(newId => { if (newId) { gs.ssSkinFont = newId; HE.saveGlobalSettings(); } renderBox(body); }); });
    body.querySelector('#he-ss-open-workshop')?.addEventListener('click', () => { S.ssDraftExtraNote = body.querySelector('#he-ss-extra-note')?.value ?? S.ssDraftExtraNote; HE.openCustomSkinWorkshopModal(() => renderBox(body)); });
    body.querySelector('#he-ss-extra-note')?.addEventListener('input', e => { S.ssDraftExtraNote = e.target.value; });

    body.querySelectorAll('.he-ss-item-fold').forEach(fold => fold.addEventListener('toggle', () => {
      if (!fold.open) return;
      const sid = fold.getAttribute('data-ss-id'), slot = body.querySelector(`#he-ss-slot-${CSS.escape(sid)}`), found = HE.loadSideStoryVault().find(x => x.id === sid);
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
      HE.openConfirmDialog('批量删除番外', `确定删除勾选的 <b>${selectedBatchIds.size}</b> 篇吗？`, '确认删除', () => {
        HE.saveSideStoryVault(HE.loadSideStoryVault().filter(s => !selectedBatchIds.has(s.id)));
        selectedBatchIds.clear(); HE.openSideStoryModal(d);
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
        const vaultCur = HE.loadSideStoryVault().slice(), idSet = new Set(vaultCur.map(x => x.id)); let addCnt = 0;
        arr.forEach(it => { if (it && it.content && !idSet.has(it.id)) { idSet.add(it.id || ('imp_' + Date.now() + addCnt)); vaultCur.push(Object.assign({ id: 'imp_' + Date.now() + '_' + addCnt, ts: Date.now() }, it)); addCnt++; } });
        HE.saveSideStoryVault(vaultCur); renderBox(body); HE.showToast(`导入 ${addCnt} 篇！`, 'ok');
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
      const edited = await HE.openCustomInputModal(`编辑指令 · ${curPrm.name}`, curPrm.builtin ? '修改后将自动另存为新玩法：' : '', ta.value, true, '');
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
    body.querySelector('#he-ss-save-style')?.addEventListener('click', e => {
      gs.sideStoryStylePrompt = body.querySelector('#he-ss-style-ta')?.value || '';
      gs.enableSideStoryStyle = !!body.querySelector('#he-ss-enable-style')?.checked;
      HE.saveGlobalSettings(); HE.flashButtonSaved(e.currentTarget, '已保存');
    });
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
      if (runBtn) runBtn.innerHTML = `${ICONS.spark} <span>创作中...</span>`;
      const okStory = await HE.executeSideStoryGeneration(d, customObj, extra, attachContext, len => { if (runBtn && document.body.contains(runBtn)) runBtn.innerHTML = `${ICONS.spark} <span>${len}字...</span>`; }, false);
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
      HE.showToast(`盲盒抽中：${pickedPreset.name.replace(/^\[.*?\]\s*/, '')}`, 'ok');
      if (blindBtn) blindBtn.innerHTML = `${ICONS.dice} <span>生成中...</span>`;
      const okStory = await HE.executeSideStoryGeneration(d, pickedPreset, extra, attachContext, len => { if (blindBtn && document.body.contains(blindBtn)) blindBtn.innerHTML = `${ICONS.dice} <span>${len}字...</span>`; }, false);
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
      const ask = await HE.openCustomInputModal(`追问彩蛋 · 《${st.title || '番外'}》`, '输入你想探查的后续或背面涂改痕迹：', '翻看纸页背面被涂掉的一行小字与角色(Char)写完后的隐秘反应', true, '');
      if (!ask || !ask.trim()) return;
      S.isSummarizing = true; HE.updateFabBusyBadge(true, '续写彩蛋'); b.innerHTML = `<span>续写中...</span>`;
      const isStSkin = !HE.storyContainsRawHtml(st);
      const sys = isStSkin ? `请严格站在角色(${st.charName || 'Char'})视角针对追问续写一段 400~800 字纯文本彩蛋补遗（可用 ~~划掉的字~~ 与 [批：心理批注]，严禁输出HTML标签）。` : `请严格站在角色(${st.charName || 'Char'})视角针对追问设计一段内联 style HTML 彩蛋补遗卡片（400~800字，严禁 <script>）。`;
      const prevPlain = isStSkin ? HE.normalizeTextForSkinEngine(st.content) : HE.extractPlainTextFromHtml(st.content);
      const res = await HE.callCleanLLM(sys, `【角色(${st.charName || ''})心智】\n${HE.buildDynamicControlBlock(d, false, false)}\n\n【原特刊尾部摘要】\n${prevPlain.slice(-1600)}\n\n【追问】\n${ask.trim()}`, len => HE.updateFabBusyBadge(true, `${len}字`), true, '特刊彩蛋续写');
      S.isSummarizing = false; HE.updateFabBusyBadge(false);
      if (!res?.text) { if (typeof S.activeSideStoryRefreshHook === 'function') S.activeSideStoryRefreshHook(); return; }
      const appendix = HE.stripModelReasoningBlocks(res.text).replace(/<!--\s*(?:TITLE|COORDS|TAGS|EPIGRAPH|AMBIENT)\s*[:：][\s\S]*?-->/gi, '').trim();
      st.content = isStSkin ? `${st.content}\n\n### ✦ 追问彩蛋 · ${ask.trim().slice(0, 18)}\n\n${appendix}` : `${st.content}\n<div style="margin-top:14px;">${appendix}</div>`;
      HE.saveSideStoryVault(list); if (typeof S.activeSideStoryRefreshHook === 'function') S.activeSideStoryRefreshHook();
      HE.flashFabDoneCheckmark(); HE.showToast(`彩蛋已追加 · 点此查看`, 'ok', () => HE.openTheaterViewerModal(st), 4500);
    }));
  }

  HE.openSubModal(`心动番外 & 岁末特刊总馆`, `<div></div>`, false, body => {
    body.addEventListener('click', e => {
      const red = e.target.closest('.he-redact-bar');
      if (red) { e.stopPropagation(); red.classList.toggle('is-open'); return; }
      if (openDdKey && !e.target.closest('.he-custom-dd')) { openDdKey = ''; renderBox(body); }
    });
    renderBox(body);
  });
};

})();
