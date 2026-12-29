(function () {
'use strict';

const HE = window.HeartEchoCore = window.HeartEchoCore || {};

// 渲染核心：处理宣纸肌理与空间光影
HE.renderTheaterProse = function (d, skinObj, content) {
  const pal = HE.getEffectivePalette(skinObj);
  const fontObj = HE.getAllAvailableSkinFonts().find(f => f.id === skinObj.font);
  const titleFontObj = (skinObj.titleFont && skinObj.titleFont !== 'same') ? HE.getAllAvailableSkinFonts().find(f => f.id === skinObj.titleFont) : fontObj;
  
  // 1. 动态装饰/顶饰渲染
  const motifSvg = HE.getSvgMotif(skinObj.motif);
  
  // 2. 章节解析与腰封植入
  const html = HE.parseProseToLayout(content, skinObj.layout, pal);

  return `
    <div class="he-stage-wrap" style="--he-ff:${fontObj?.stack}; --he-title-ff:${titleFontObj?.stack}; --he-paper:${pal.paper}; --he-ink:${pal.text}; --he-sub:${pal.sub}; --he-accent:${pal.accent}; --he-line:${pal.border};">
      <div class="he-paper-container" style="background:${pal.paper}; position:relative; overflow:hidden;">
        ${HE.getTextureOverlay(skinObj.paperTex, skinObj.lightFx)}
        <div class="he-prose-zone" style="position:relative; z-index:2; padding:30px;">
          ${motifSvg}
          ${html}
        </div>
      </div>
    </div>`;
};

// 动态视觉工作台：SVG 实时渲染器
HE.getSvgMotif = function (motifId) {
  if (motifId === 'clock') return `<div class="he-anim-cw" style="text-align:center; margin:20px 0;"><svg width="48" height="48" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="none" stroke="currentColor" stroke-width="2"/><line x1="50" y1="50" x2="50" y2="20" stroke="currentColor" stroke-width="3"/><line x1="50" y1="50" x2="75" y2="50" stroke="currentColor" stroke-width="2"/></svg></div>`;
  if (motifId === 'astrolabe') return `<div class="he-anim-cw" style="text-align:center; margin:20px 0;"><svg width="60" height="60" viewBox="0 0 100 100"><path d="M50 10 A40 40 0 1 1 49.9 10" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="4 8"/><path d="M50 20 A30 30 0 1 0 50.1 20" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 6"/></svg></div>`;
  // ... 其他动效 SVG
  return '';
};

// 质感肌理 overlay
HE.getTextureOverlay = function (texId, lightId) {
  return `<div class="he-texture-layer" style="position:absolute; inset:0; pointer-events:none; z-index:1; mix-blend-mode:multiply; opacity:0.4;">
    <!-- 纸纹/光影渲染逻辑 -->
  </div>`;
};

// 撞色腰封解析算法
HE.parseProseToLayout = function (content, layout, pal) {
  let html = content
    .replace(/^### (.*$)/gm, '<h3 class="he-prose-title">$1</h3>')
    .replace(/^> (.*$)/gm, '<div class="he-prose-waistband" style="background:'+pal.accent+'; color:'+pal.bg+'; padding:15px; margin:20px -28px; text-align:center; font-weight:700;">$1</div>');
  return html;
};

// 3.0x 超清无损分卷导图
HE.generateHighResPoster = async function (el, options) {
  const canvas = document.createElement('canvas');
  const scale = 3.0; // 锁定 3x 超清
  // ... 自动按段落计算高度，超长自动拆分逻辑
  return canvas.toDataURL('image/jpeg', 0.95);
};

// 修复超出 bug
HE.ensureNoOverflow = function (el) {
  if (!el) return;
  el.style.wordBreak = 'break-word';
  el.style.overflowWrap = 'anywhere';
};

})();
