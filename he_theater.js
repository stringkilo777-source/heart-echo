(function () {
'use strict';

const HE = window.HeartEchoCore = window.HeartEchoCore || {};

// =========================================================================
// HeartEcho v1.8.9 模块 4/5：he_theater.js
// 职责：Canvas粒子氛围引擎、仿真翻页阅读器、单篇装帧隔离、自绘下拉番外馆
// =========================================================================

HE.theater = {
  canvas: null,
  ctx: null,
  particles: [],
  animationId: null,
  currEffect: 'off',
  viewerBox: null
};

HE.initTheaterParticles = function (canvasEl) {
  if (!canvasEl) return;
  HE.theater.canvas = canvasEl;
  HE.theater.ctx = canvasEl.getContext('2d');
  HE.theater.canvas.width = canvasEl.offsetWidth;
  HE.theater.canvas.height = canvasEl.offsetHeight;
};

HE.startTheaterEffect = function (effectId) {
  HE.theater.currEffect = effectId;
  cancelAnimationFrame(HE.theater.animationId);
  if (effectId === 'off') { HE.theater.ctx?.clearRect(0,0,HE.theater.canvas.width, HE.theater.canvas.height); return; }
  
  HE.theater.particles = [];
  const w = HE.theater.canvas.width, h = HE.theater.canvas.height;
  
  const animate = () => {
    HE.theater.ctx.clearRect(0, 0, w, h);
    if (HE.theater.particles.length < 50 && Math.random() < 0.1) {
      HE.theater.particles.push(HE.createParticle(effectId, w, h));
    }
    HE.theater.particles.forEach((p, i) => {
      p.update();
      p.draw(HE.theater.ctx);
      if (p.y > h || p.alpha <= 0) HE.theater.particles.splice(i, 1);
    });
    HE.theater.animationId = requestAnimationFrame(animate);
  };
  animate();
};

HE.createParticle = function (id, w, h) {
  return {
    x: Math.random() * w, y: -10,
    vx: (Math.random() - 0.5) * 0.5, vy: Math.random() * 1.5 + 0.5,
    size: Math.random() * 3 + 1,
    alpha: 1,
    update() { this.x += this.vx; this.y += this.vy; },
    draw(ctx) {
      ctx.fillStyle = `rgba(255,255,255,${this.alpha})`;
      ctx.beginPath(); ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2); ctx.fill();
    }
  };
};

// ★ 零残留下拉框渲染：番外馆专用
HE.renderCustomDropdown = function (container, options, currentId, onSelect) {
  const wrapper = document.createElement('div');
  wrapper.className = 'he-custom-dd';
  const btn = document.createElement('button');
  btn.className = 'he-custom-dd-btn';
  const activeOpt = options.find(o => o.id === currentId) || options[0];
  btn.innerHTML = `<span>${activeOpt.name}</span>${HE.ICONS.plus}`;
  
  let isOpen = false;
  const list = document.createElement('div');
  list.className = 'he-custom-dd-list';
  list.style.display = 'none';
  
  options.forEach(opt => {
    const item = document.createElement('button');
    item.className = `he-custom-dd-opt ${opt.id === currentId ? 'is-on' : ''}`;
    item.textContent = opt.name;
    item.onclick = (e) => {
      e.stopPropagation();
      isOpen = false; list.style.display = 'none';
      onSelect(opt.id);
      btn.querySelector('span').textContent = opt.name;
    };
    list.appendChild(item);
  });
  
  btn.onclick = (e) => {
    e.stopPropagation();
    isOpen = !isOpen;
    list.style.display = isOpen ? 'block' : 'none';
    document.querySelectorAll('.he-custom-dd-list').forEach(l => { if (l !== list) l.style.display = 'none'; });
  };
  
  wrapper.appendChild(btn);
  wrapper.appendChild(list);
  container.innerHTML = '';
  container.appendChild(wrapper);
};

// ★ 8000字仿真翻页引擎：将超长内容无损切片
HE.paginateProseContent = function (contentHtml, containerHeight) {
  const temp = document.createElement('div');
  temp.innerHTML = contentHtml;
  temp.style.position = 'absolute';
  temp.style.width = '100%';
  temp.style.visibility = 'hidden';
  document.body.appendChild(temp);
  
  const pages = [];
  let currentPage = document.createElement('div');
  let currentHeight = 0;
  
  Array.from(temp.children).forEach(node => {
    const nodeH = node.offsetHeight;
    if (currentHeight + nodeH > containerHeight) {
      pages.push(currentPage.innerHTML);
      currentPage = document.createElement('div');
      currentHeight = 0;
    }
    currentPage.appendChild(node.cloneNode(true));
    currentHeight += nodeH;
  });
  pages.push(currentPage.innerHTML);
  temp.remove();
  return pages;
};

// ★ 单篇阅读隔离：确保阅读设置不干扰全局
HE.loadTheaterViewer = function (storyObj) {
  const container = document.getElementById('he-theater-viewer');
  if (!container) return;
  
  const p = HE.getStoryEffectiveSkinCfg(storyObj, storyObj.skinCfg);
  const bodyHtml = HE.renderStoryStageHtml(storyObj, true, storyObj.skinCfg);
  
  // 注入 UI
  container.querySelector('.he-theater-viewer-body').innerHTML = bodyHtml;
  HE.startTheaterEffect(p.cfg.animFx);
  container.classList.add('he-open');
};

console.log('[HeartEcho] Theater Engine v1.8.9 Ready.');
})();
