/* ==========================================================================
   心语回响 (HeartEcho) v1.6.3 - 零卡顿极速样式表 (ST本地版 & TauriTavern)
   Author: stringkilo777 | 呼吸浮动球 + 球旁迷你中止贴 + 徽章防撑爆 + HTML剧场沙盒
   ========================================================================== */

#he-root {
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  width: 0 !important;
  height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  overflow: visible !important;
  pointer-events: none !important;
  z-index: 2000020 !important;
  --he-bg: var(--SmartThemeBlurTintColor, #181b22);
  --he-panel: var(--SmartThemeChatTintColor, #20242d);
  --he-input-bg: rgba(0, 0, 0, 0.24);
  --he-card: rgba(255, 255, 255, 0.04);
  --he-card-hover: rgba(255, 255, 255, 0.08);
  --he-text: var(--SmartThemeBodyColor, #e8e4dc);
  --he-muted: var(--SmartThemeEmColor, #9ba3b0);
  --he-accent: var(--SmartThemeQuoteColor, #c8a45f);
  --he-accent-fg: #14171d;
  --he-border: var(--SmartThemeBorderColor, rgba(255, 255, 255, 0.16));
  --he-danger: #d46a6a;
  --he-warn: #e09f3e;
  --he-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
  color-scheme: dark;
  font-family: sans-serif;
  color: var(--he-text);
}

#he-root.he-theme-qingdai {
  --he-bg: #121d1c; --he-panel: #192826; --he-input-bg: #142120;
  --he-card: rgba(46, 98, 89, 0.16); --he-card-hover: rgba(46, 98, 89, 0.26);
  --he-text: #dce6e4; --he-muted: #8ab0a9; --he-accent: #c85a5e; --he-accent-fg: #ffffff;
  --he-border: rgba(75, 139, 128, 0.34); color-scheme: dark;
}

#he-root.he-theme-nightwing {
  --he-bg: #080b12; --he-panel: #0f1624; --he-input-bg: #0b101b;
  --he-card: rgba(122, 162, 247, 0.06); --he-card-hover: rgba(122, 162, 247, 0.12);
  --he-text: #e2e8f5; --he-muted: #8ea0c4; --he-accent: #7aa2f7; --he-accent-fg: #080b12;
  --he-border: rgba(122, 162, 247, 0.28); color-scheme: dark;
}

#he-root.he-theme-nocturne {
  --he-bg: #191515; --he-panel: #221c1c; --he-input-bg: #161212;
  --he-card: rgba(207, 163, 155, 0.06); --he-card-hover: rgba(207, 163, 155, 0.12);
  --he-text: #e8dcd8; --he-muted: #b09c97; --he-accent: #cfa39b; --he-accent-fg: #191515;
  --he-border: rgba(207, 163, 155, 0.26); color-scheme: dark;
}

#he-root.he-theme-pomegranate {
  --he-bg: #181818; --he-panel: #222222; --he-input-bg: #151515;
  --he-card: rgba(255, 255, 255, 0.045); --he-card-hover: rgba(224, 90, 58, 0.12);
  --he-text: #ece8e6; --he-muted: #a89f9c; --he-accent: #e05a3a; --he-accent-fg: #ffffff;
  --he-border: rgba(224, 90, 58, 0.3); color-scheme: dark;
}

#he-root.he-theme-xuanpaper {
  --he-bg: #efeae4; --he-panel: #e4ddd4; --he-input-bg: #f9f6f2;
  --he-card: #f6f2ed; --he-card-hover: #e8dfd5;
  --he-text: #2e2927; --he-muted: #635854; --he-accent: #a64b53; --he-accent-fg: #ffffff; --he-warn: #b86b14;
  --he-border: rgba(130, 95, 90, 0.32); --he-shadow: 0 8px 26px rgba(60, 45, 40, 0.16); color-scheme: light;
}

#he-root.he-theme-peach {
  --he-bg: #fff9fa; --he-panel: #fbecef; --he-input-bg: #ffffff;
  --he-card: #ffffff; --he-card-hover: #fce2e7;
  --he-text: #382125; --he-muted: #7a5259; --he-accent: #d46b7f; --he-accent-fg: #ffffff; --he-warn: #b86b14;
  --he-border: rgba(212, 107, 127, 0.34); --he-shadow: 0 8px 26px rgba(160, 80, 95, 0.15); color-scheme: light;
}

#he-root.he-theme-sakura {
  --he-bg: #fbf3eb; --he-panel: #f0e1d1; --he-input-bg: #fffdfa;
  --he-card: #fff9f2; --he-card-hover: #eedbc9;
  --he-text: #362123; --he-muted: #6e4d50; --he-accent: #946368; --he-accent-fg: #ffffff; --he-warn: #b86b14;
  --he-border: rgba(148, 99, 104, 0.32); --he-shadow: 0 8px 26px rgba(100, 60, 65, 0.15); color-scheme: light;
}

#he-root.he-theme-celadon {
  --he-bg: #f8f4e3; --he-panel: #ece5ca; --he-input-bg: #fefdf8;
  --he-card: #fcfaf0; --he-card-hover: #e3dcc0;
  --he-text: #1c2e2b; --he-muted: #4b6662; --he-accent: #3d8c81; --he-accent-fg: #ffffff; --he-warn: #b86b14;
  --he-border: rgba(61, 140, 129, 0.32); --he-shadow: 0 8px 24px rgba(45, 95, 88, 0.15); color-scheme: light;
}

#he-root.he-theme-moon {
  --he-bg: #f6ece2; --he-panel: #e9ddd1; --he-input-bg: #fefcfa;
  --he-text: #282938; --he-muted: #5a5c75; --he-accent: #72749c; --he-accent-fg: #ffffff; --he-warn: #b86b14;
  --he-card: #fbf6f1; --he-card-hover: #e3d4c6;
  --he-border: rgba(114, 116, 156, 0.32); --he-shadow: 0 8px 24px rgba(70, 72, 105, 0.14); color-scheme: light;
}

/* 正向轻量盒模型（零反向通配回溯，切换页签0延迟） */
#he-panel,
#he-submodal-box,
.he-finish-box,
.he-theater-viewer-box,
.he-header,
.he-body,
.he-footer,
.he-card,
.he-fold,
.he-input,
.he-textarea,
.he-select,
.he-btn,
.he-gear-btn,
.he-theater-sandbox {
  box-sizing: border-box;
}

.he-theater-sandbox * {
  box-sizing: border-box;
  max-width: 100%;
}

/* ===== 轻巧胶囊提示（避让顶栏，几秒自动淡出不碍事） ===== */
#he-toast-wrap {
  position: fixed !important;
  top: 58px !important;
  left: 50% !important;
  transform: translateX(-50%) !important;
  z-index: 2000095 !important;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  pointer-events: none !important;
  width: auto;
  max-width: 86vw;
}

.he-toast {
  pointer-events: auto !important;
  width: fit-content;
  max-width: 350px;
  background: var(--he-panel) !important;
  color: var(--he-text) !important;
  border: 1px solid var(--he-accent) !important;
  border-radius: 20px !important;
  padding: 6px 14px !important;
  font-size: 12px !important;
  line-height: 1.4 !important;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.48) !important;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.he-toast-icon { color: var(--he-accent); flex-shrink: 0; display: inline-flex; }
.he-toast.he-toast-err { border-color: var(--he-danger) !important; }
.he-toast.he-toast-err .he-toast-icon { color: var(--he-danger); }

/* ===== 居中确认与报错窗 ===== */
#he-finish-alert {
  position: fixed !important;
  top: 0 !important; left: 0 !important; width: 100vw !important; height: 100vh !important; height: 100dvh !important;
  background: rgba(0, 0, 0, 0.65);
  z-index: 2000080 !important;
  display: none !important;
  align-items: center;
  justify-content: center;
  padding: 14px;
  pointer-events: auto !important;
}

#he-finish-alert.he-open { display: flex !important; }

.he-finish-box {
  width: 100%;
  max-width: 430px;
  background: var(--he-bg) !important;
  color: var(--he-text) !important;
  border: 1.5px solid var(--he-accent) !important;
  border-radius: 12px !important;
  box-shadow: var(--he-shadow);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.he-finish-box.he-is-err { border-color: var(--he-danger) !important; }

/* ===== 独立全屏沉浸剧场赏阅与长图导出窗 ===== */
#he-theater-viewer {
  position: fixed !important;
  top: 0 !important; left: 0 !important; width: 100vw !important; height: 100vh !important; height: 100dvh !important;
  background: rgba(0, 0, 0, 0.82);
  z-index: 2000065 !important;
  display: none !important;
  align-items: center;
  justify-content: center;
  padding: 8px;
  pointer-events: auto !important;
}

#he-theater-viewer.he-open { display: flex !important; }

.he-theater-viewer-box {
  width: 96vw;
  max-width: 880px;
  height: 92vh;
  height: 90dvh;
  background: var(--he-bg) !important;
  color: var(--he-text) !important;
  border: 1.5px solid var(--he-accent) !important;
  border-radius: 12px !important;
  box-shadow: var(--he-shadow);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.he-theater-viewer-body {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.he-theater-sandbox {
  width: 100%;
  max-width: 680px;
  margin: 0 auto;
  overflow-x: auto;
  line-height: 1.65;
  font-size: 13.5px;
}

/* ===== 悬浮球（回归温柔呼吸浮动 + 完成冒勾角标 + 球旁迷你中止贴片） ===== */
#he-fab {
  position: fixed !important;
  width: 44px !important;
  height: 44px !important;
  min-width: 44px !important;
  min-height: 44px !important;
  margin: 0 !important;
  padding: 0 !important;
  border-radius: 50% !important;
  background: var(--he-panel) !important;
  color: var(--he-accent) !important;
  border: 1.5px solid var(--he-accent) !important;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45) !important;
  display: flex !important;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 2000010 !important;
  pointer-events: auto !important;
  user-select: none;
  touch-action: none;
}

#he-fab.he-hidden { display: none !important; }
#he-fab.he-dock-right { right: -20px !important; left: auto !important; opacity: 0.78; border-radius: 50% 8px 8px 50% !important; }
#he-fab.he-dock-left { left: -20px !important; right: auto !important; opacity: 0.78; border-radius: 8px 50% 50% 8px !important; }

/* 呼吸浮动动画（注意：JS不再写死 transform:none !important 覆盖它） */
#he-fab.he-busy {
  opacity: 1 !important;
  animation: he-breathe-float 2s infinite ease-in-out !important;
}

@keyframes he-breathe-float {
  0%, 100% { transform: translateY(0) scale(1); box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45); }
  50% { transform: translateY(-5px) scale(1.08); box-shadow: 0 8px 22px rgba(0, 0, 0, 0.65); }
}

#he-fab-badge {
  position: absolute;
  top: -8px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--he-accent) !important;
  color: var(--he-accent-fg) !important;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 10px !important;
  white-space: nowrap;
  display: none;
  align-items: center;
  justify-content: center;
  gap: 2px;
  pointer-events: none;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
}

#he-fab.he-busy #he-fab-badge,
#he-fab.he-done #he-fab-badge {
  display: inline-flex !important;
}

/* 悬浮球旁指甲盖大小的无遮挡［中止］小贴片 */
#he-fab-stop {
  position: fixed !important;
  z-index: 2000011 !important;
  display: none !important;
  align-items: center;
  gap: 3px;
  padding: 4px 8px !important;
  border-radius: 14px !important;
  background: #2b181a !important;
  color: #ff9494 !important;
  border: 1px solid #d46a6a !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  line-height: 1.2 !important;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.5) !important;
  cursor: pointer !important;
  pointer-events: auto !important;
  user-select: none;
}

#he-fab-stop.he-show { display: inline-flex !important; }
#he-fab-stop:active { transform: scale(0.94); }

/* ===== 主面板 ===== */
#he-backdrop {
  position: fixed !important;
  top: 0 !important; left: 0 !important; width: 100vw !important; height: 100vh !important; height: 100dvh !important;
  background: rgba(0, 0, 0, 0.65);
  z-index: 2000030 !important;
  display: none !important;
  align-items: center;
  justify-content: center;
  padding: 10px;
  pointer-events: auto !important;
}

#he-backdrop.he-open { display: flex !important; }

#he-panel {
  width: 100%;
  max-width: 840px;
  height: 84vh;
  height: 82dvh;
  max-height: 88vh;
  max-height: 86dvh;
  background: var(--he-bg) !important;
  background-image: none !important;
  color: var(--he-text) !important;
  border: 1px solid var(--he-border) !important;
  border-radius: 12px !important;
  box-shadow: var(--he-shadow);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

#he-backdrop.he-fullscreen { padding: 0 !important; }
#he-panel.he-fullscreen {
  max-width: 100vw; width: 100vw;
  height: 100vh; height: 100dvh;
  max-height: 100vh; max-height: 100dvh;
  border-radius: 0 !important; border: none !important;
}

.he-header {
  flex-shrink: 0; display: flex; flex-direction: column; gap: 7px; padding: 9px 13px;
  background: var(--he-panel) !important; border-bottom: 1px solid var(--he-border) !important;
}

.he-header-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; }
.he-header-bar { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; width: 100%; }
.he-header-bar-group { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.he-title-wrap { display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 14.5px; color: var(--he-accent) !important; flex-wrap: wrap; min-width: 0; }
.he-win-btns { display: inline-flex; align-items: center; gap: 5px; flex-shrink: 0; }

.he-sub-header {
  flex-shrink: 0; display: flex; align-items: center; justify-content: space-between;
  padding: 10px 14px; background: var(--he-panel) !important; border-bottom: 1px solid var(--he-border) !important; gap: 10px; flex-wrap: wrap;
}

.he-sub-title { font-weight: 600; font-size: 14px; color: var(--he-accent) !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; min-width: 140px; }

#he-remote-banner {
  flex-shrink: 0; display: none; align-items: center; justify-content: space-between; gap: 8px;
  padding: 6px 14px; background: var(--he-panel) !important; border-bottom: 1px solid var(--he-accent) !important;
  font-size: 12px; color: var(--he-accent) !important; font-weight: 600; flex-wrap: wrap;
}

.he-tabs {
  flex-shrink: 0; min-height: 42px; display: flex; align-items: stretch;
  background: var(--he-panel) !important; border-bottom: 1px solid var(--he-border) !important;
  overflow-x: auto; scrollbar-width: none;
}
.he-tabs::-webkit-scrollbar { display: none; }

#he-root button.he-tab {
  flex: 1 0 auto !important; width: auto !important; min-width: max-content !important; min-height: 42px !important;
  padding: 9px 12px !important; font-size: 13px !important; color: var(--he-muted) !important;
  -webkit-text-fill-color: var(--he-muted) !important; background: transparent !important;
  border: none !important; border-bottom: 2.5px solid transparent !important; border-radius: 0 !important;
  box-shadow: none !important; cursor: pointer; display: inline-flex !important; align-items: center; justify-content: center; gap: 5px; white-space: nowrap !important;
}

#he-root button.he-tab.he-active {
  color: var(--he-accent) !important; -webkit-text-fill-color: var(--he-accent) !important;
  border-bottom: 2.5px solid var(--he-accent) !important; font-weight: 600 !important;
}

.he-body {
  flex: 1 1 auto; min-height: 0; overflow-y: scroll !important; overflow-x: hidden !important;
  overscroll-behavior: contain; padding: 12px 14px; display: flex; flex-direction: column; gap: 11px;
}

.he-pane { display: none; flex-direction: column; gap: 11px; }
.he-pane.he-active { display: flex; }

.he-subtabs {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
  padding: 7px 10px; background: var(--he-panel) !important; border: 1px solid var(--he-border) !important; border-radius: 8px !important;
}

.he-subtabs-left { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }

#he-root button.he-char-pill {
  width: auto !important; height: auto !important; display: inline-flex !important; align-items: center; gap: 6px;
  padding: 4px 10px !important; border-radius: 6px !important; font-size: 12px !important;
  border: 1px solid var(--he-border) !important; background: var(--he-input-bg) !important;
  color: var(--he-muted) !important; -webkit-text-fill-color: var(--he-muted) !important; box-shadow: none !important; cursor: pointer;
}

#he-root button.he-char-pill.he-active {
  border-color: var(--he-accent) !important; color: var(--he-accent) !important; -webkit-text-fill-color: var(--he-accent) !important; font-weight: 600 !important;
}

.he-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; flex-shrink: 0; }
.he-dot.on { background: var(--he-accent); }
.he-dot.off { border: 1px solid var(--he-muted); background: transparent; }

.he-card {
  background: var(--he-card) !important; border: 1px solid var(--he-border) !important;
  border-radius: 8px !important; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; width: 100%;
}

.he-card.he-act-muted { opacity: 0.68; border-style: dashed !important; }
.he-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; font-weight: 600; color: var(--he-accent) !important; flex-wrap: wrap; }
.he-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; max-width: 100%; }
.he-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
@media (max-width: 620px) { .he-grid-2 { grid-template-columns: 1fr; } }

.he-label { font-size: 12px; color: var(--he-muted) !important; margin-bottom: 3px; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.he-hint { font-size: 11.5px; color: var(--he-muted) !important; line-height: 1.45; }

#he-root button.he-zoom-icon-btn {
  background: var(--he-input-bg) !important; border: 1px solid var(--he-border) !important; color: var(--he-muted) !important;
  border-radius: 4px !important; width: 24px !important; min-width: 24px !important; height: 22px !important;
  padding: 0 !important; margin: 0 !important; box-shadow: none !important; cursor: pointer;
  display: inline-flex !important; align-items: center; justify-content: center; flex-shrink: 0;
}

#he-root input.he-input,
#he-root textarea.he-textarea,
#he-root select.he-select {
  display: block; width: 100% !important; max-width: 100% !important; min-width: 0 !important; height: auto !important;
  background-color: var(--he-input-bg) !important; background-image: none !important;
  color: var(--he-text) !important; -webkit-text-fill-color: var(--he-text) !important;
  border: 1px solid var(--he-border) !important; outline: none !important; border-radius: 6px !important;
  padding: 7px 10px !important; margin: 0 !important; font-size: 13px !important; line-height: 1.48 !important; box-shadow: none !important;
}

#he-root select.he-select { appearance: auto !important; -webkit-appearance: menulist !important; padding-right: 12px !important; }
#he-root select.he-select.he-inline-sel { display: inline-block !important; width: auto !important; max-width: 240px !important; }
#he-root input.he-input.he-inline-inp { display: inline-block !important; width: 84px !important; }
#he-root select.he-select option { background-color: var(--he-panel) !important; color: var(--he-text) !important; }
#he-root textarea.he-textarea { min-height: 72px; resize: vertical; }
#he-root input.he-input:focus, #he-root textarea.he-textarea:focus, #he-root select.he-select:focus { border-color: var(--he-accent) !important; }

#he-root button.he-btn {
  appearance: none !important; -webkit-appearance: none !important; width: auto !important; max-width: 100% !important;
  height: auto !important; min-height: 30px !important; background-color: var(--he-input-bg) !important;
  color: var(--he-text) !important; -webkit-text-fill-color: var(--he-text) !important;
  border: 1px solid var(--he-border) !important; border-radius: 6px !important; padding: 5px 10px !important; margin: 0 !important;
  font-size: 12px !important; line-height: 1.35 !important; box-shadow: none !important; cursor: pointer;
  display: inline-flex !important; align-items: center; justify-content: center; gap: 5px; white-space: normal !important;
}

#he-root button.he-btn span { color: inherit !important; -webkit-text-fill-color: inherit !important; }
#he-root button.he-btn::before, #he-root button.he-btn::after { display: none !important; content: none !important; }
#he-root button.he-btn:active { transform: scale(0.96); opacity: 0.86; }

#he-root button.he-btn-primary {
  background-color: var(--he-accent) !important; color: var(--he-accent-fg) !important;
  -webkit-text-fill-color: var(--he-accent-fg) !important; border-color: var(--he-accent) !important; font-weight: 600 !important;
}

#he-root button.he-btn-saved {
  background-color: var(--he-panel) !important; color: var(--he-accent) !important;
  -webkit-text-fill-color: var(--he-accent) !important; border-color: var(--he-accent) !important; font-weight: 600 !important;
}

#he-root button.he-btn-danger {
  color: var(--he-danger) !important; -webkit-text-fill-color: var(--he-danger) !important; border-color: rgba(212, 106, 106, 0.52) !important;
}

/* 顶栏徽章最大宽度省略保护，插几十处总结楼也绝不撑爆 */
.he-badge {
  font-size: 11px; padding: 2px 8px; border-radius: 4px !important; border: 1px solid var(--he-border) !important;
  background: var(--he-input-bg) !important; color: var(--he-muted) !important; -webkit-text-fill-color: var(--he-muted) !important;
  white-space: nowrap; max-width: 225px; overflow: hidden; text-overflow: ellipsis; display: inline-block; vertical-align: middle;
}

.he-gear-group { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; width: 100%; }
.he-gear-group-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; width: 100%; }
@media (max-width: 540px) { .he-gear-group { grid-template-columns: repeat(2, 1fr); } .he-gear-group-2 { grid-template-columns: 1fr; } }

#he-root button.he-gear-btn {
  width: 100% !important; height: auto !important; min-height: 46px !important; padding: 7px 8px !important; margin: 0 !important;
  font-size: 12.5px !important; font-weight: 600 !important; text-align: center !important; border-radius: 6px !important;
  border: 1px solid var(--he-border) !important; background-color: var(--he-input-bg) !important;
  color: var(--he-text) !important; -webkit-text-fill-color: var(--he-text) !important; box-shadow: none !important; cursor: pointer;
  line-height: 1.4 !important; white-space: normal !important; display: flex !important; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
}

#he-root button.he-gear-btn small {
  display: block; font-size: 11px !important; font-weight: normal !important; line-height: 1.3 !important;
  color: var(--he-muted) !important; -webkit-text-fill-color: var(--he-muted) !important; opacity: 0.95 !important;
}

#he-root button.he-gear-btn.he-active {
  border: 1.5px solid var(--he-accent) !important; color: var(--he-accent) !important;
  -webkit-text-fill-color: var(--he-accent) !important; background-color: var(--he-card-hover) !important;
}

#he-root button.he-gear-btn.he-active small { color: var(--he-text) !important; -webkit-text-fill-color: var(--he-text) !important; }

.he-mod-checks { display: flex; flex-wrap: wrap; gap: 7px; }
.he-mod-chk-label {
  display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: 6px !important;
  border: 1px solid var(--he-border) !important; background: var(--he-input-bg) !important; color: var(--he-text) !important; font-size: 12px; cursor: pointer;
}

.he-fold { border: 1px solid var(--he-border) !important; border-radius: 7px !important; background: var(--he-input-bg) !important; overflow: hidden; width: 100%; }
.he-fold > summary { padding: 8px 11px; font-size: 12.5px; font-weight: 600; color: var(--he-accent) !important; cursor: pointer; list-style: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; user-select: none; }
.he-fold > summary::-webkit-details-marker { display: none; }
.he-fold > summary::after { content: '展开 ▾'; font-size: 11px; color: var(--he-muted); font-weight: normal; flex-shrink: 0; }
.he-fold[open] > summary::after { content: '收起 ▴'; }
.he-fold-body { padding: 9px 11px; border-top: 1px solid var(--he-border) !important; font-size: 12.5px; line-height: 1.55; white-space: pre-wrap; word-break: break-word; color: var(--he-text) !important; max-height: 38vh; overflow-y: auto; }
.he-fold-form { padding: 9px 11px; border-top: 1px solid var(--he-border) !important; display: flex; flex-direction: column; gap: 8px; }

.he-timeline {
  display: flex; flex-direction: column; gap: 10px; position: relative;
  padding-left: 14px; border-left: 2px solid var(--he-accent); margin-left: 6px;
}

.he-timeline-node {
  position: relative; background: var(--he-card) !important; border: 1px solid var(--he-border) !important;
  border-radius: 8px !important; padding: 9px 11px; display: flex; flex-direction: column; gap: 5px;
}

.he-timeline-node::before {
  content: ''; position: absolute; left: -20px; top: 13px;
  width: 10px; height: 10px; border-radius: 50%;
  background: var(--he-accent); border: 2px solid var(--he-bg);
}

.he-todo-list { display: flex; flex-direction: column; gap: 5px; }
.he-todo-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 5px 9px; border-radius: 6px !important; background: var(--he-input-bg) !important;
  border: 1px solid var(--he-border) !important; font-size: 12.5px;
}
.he-todo-row.is-done { opacity: 0.65; }
.he-todo-row.is-done .he-todo-txt { text-decoration: line-through; color: var(--he-muted) !important; }
.he-todo-txt { flex: 1; line-height: 1.4; word-break: break-word; cursor: pointer; }

#he-root button.he-tok-pill {
  appearance: none !important; background: var(--he-input-bg) !important;
  border: 1px solid var(--he-border) !important; border-radius: 14px !important;
  padding: 3px 10px !important; font-size: 11.5px !important; color: var(--he-muted) !important;
  -webkit-text-fill-color: var(--he-muted) !important; cursor: pointer;
  display: inline-flex !important; align-items: center; gap: 5px; white-space: nowrap !important;
}
#he-root button.he-tok-pill:hover { border-color: var(--he-accent) !important; color: var(--he-accent) !important; -webkit-text-fill-color: var(--he-accent) !important; }
#he-root button.he-tok-pill.he-tok-warn { border-color: var(--he-warn) !important; color: var(--he-warn) !important; -webkit-text-fill-color: var(--he-warn) !important; font-weight: 600 !important; }

.he-ss-preview-wrap {
  max-height: 46vh;
  overflow-y: auto;
  padding: 8px;
  border-radius: 8px !important;
  background: rgba(0, 0, 0, 0.14);
  border: 1px solid var(--he-border) !important;
}

.he-footer {
  flex-shrink: 0; padding: 8px 13px; background: var(--he-panel) !important;
  border-top: 1px solid var(--he-border) !important; display: flex; align-items: center; justify-content: space-between; gap: 7px; flex-wrap: wrap;
}

.he-footer-left { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; flex: 1; min-width: 180px; }
.he-status-bar { font-size: 11.5px; color: var(--he-muted) !important; white-space: nowrap; }

#he-submodal {
  position: fixed !important; top: 0 !important; left: 0 !important; width: 100vw !important; height: 100vh !important; height: 100dvh !important;
  background: rgba(0, 0, 0, 0.68); z-index: 2000050 !important; display: none !important;
  align-items: center; justify-content: center; padding: 12px; pointer-events: auto !important;
}
#he-submodal.he-open { display: flex !important; }
.he-submodal-box {
  width: 100%; max-width: 660px; max-height: 86vh; max-height: 84dvh;
  background: var(--he-bg) !important; color: var(--he-text) !important;
  border: 1px solid var(--he-accent) !important; border-radius: 10px !important;
  box-shadow: var(--he-shadow); display: flex; flex-direction: column; overflow: hidden;
}
.he-submodal-box.he-zoom-full { max-width: 96vw; width: 96vw; height: 90vh; height: 88dvh; max-height: 92vh; }
.he-submodal-body { flex: 1; overflow-y: auto; overscroll-behavior: contain; padding: 12px 14px; display: flex; flex-direction: column; gap: 9px; }
.he-shelf-card-click { cursor: pointer; }
.he-shelf-card-click:hover { background: var(--he-card-hover) !important; }
