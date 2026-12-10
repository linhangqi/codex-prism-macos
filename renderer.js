function installPrism(rigModule) {
  const key = '__localCodexPrism';
  const configKey = 'local-codex-prism.settings.v2';
  window[key]?.dispose();
  const enabledLabel = '黑曜棱镜';
  const petsLabel = '像素伙伴';
  const visible = element => element?.checkVisibility({ visibilityProperty: true, opacityProperty: true });

  function readConfig() {
    try {
      const data = JSON.parse(localStorage.getItem(configKey) || '{}');
      return { enabled: data?.enabled !== false, pets: data?.pets !== false };
    } catch {
      return { enabled: true, pets: true };
    }
  }

  let config = readConfig();
  let anchor, preferredAnchor, bounds, utilityRail, rig, hop, parked, queued = 0;
  let pointer, rimFrame = 0;
  const maxRimRadius = 220;
  const rimReach = 120;
  const style = document.createElement('style');
  style.textContent = `
    #local-codex-prism {
      position: fixed; z-index: 20; pointer-events: none; isolation: isolate;
      --prism-x: 50%;
      --prism-y: 50%;
      --prism-radius: 220px;
      --prism-strength: 0;
      --prism-blue: light-dark(#4389fa, #77afff);
      --prism-violet: light-dark(#8e63f0, #aa8bff);
      --prism-pink: light-dark(#e85494, #ff79b0);
      --prism-gold: light-dark(#ed9d57, #ffb671);
    }
    #local-codex-prism[hidden] { display: none; }
    #local-codex-prism::before {
      content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1.5px;
      background: radial-gradient(circle var(--prism-radius) at var(--prism-x) var(--prism-y),
        var(--prism-blue) 12%, #5288fb 34%, var(--prism-violet) 57%, var(--prism-pink) 82%,
        var(--prism-gold) 94%, transparent 100%);
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      -webkit-mask-composite: xor;
      opacity: var(--prism-strength);
      transition: opacity 120ms ease-out;
    }
    #local-codex-prism::after {
      content: ""; position: absolute; z-index: -1; inset: auto 0 -27px; height: 38px;
      background:
        radial-gradient(ellipse 184px 27px at var(--prism-x) 43%, #88adfc38, #b3a3ff18 52%, transparent 100%),
        radial-gradient(ellipse 125px 24px at calc(var(--prism-x) + 87px) 63%, #edb5e51a, transparent 100%);
      filter: blur(11px);
      opacity: var(--prism-strength);
      transition: opacity 120ms ease-out;
    }
    [data-composer-utility-rail][data-local-prism-utility] {
      background: linear-gradient(to bottom, light-dark(#f6f7fc99, #ffffff0a), transparent);
    }
    #local-codex-prism > .ag-cs-dual-stage {
      position: absolute; right: 0; bottom: calc(100% - 14px); height: 84px;
      pointer-events: none; user-select: none; overflow: visible;
    }
    #local-codex-prism .ag-v2-mascot-actor {
      position: absolute; left: 0; bottom: 0; width: 96px; height: 84px;
      pointer-events: auto; cursor: grab; touch-action: none;
      transition: transform .22s cubic-bezier(.22,1,.36,1);
    }
    #local-codex-prism .ag-v2-mascot-actor:is(:active,[data-direct="1"]) {
      cursor: grabbing; transition: none;
    }
    #local-codex-prism .ag-v2-mascot-canvas {
      display: block; width: 96px; height: 84px; image-rendering: pixelated; pointer-events: none;
    }
    #local-codex-prism-settings [role="switch"] {
      position: relative; width: 36px; height: 21px; border: none; border-radius: 999px;
      cursor: pointer; color: white; background: var(--color-token-text-tertiary, #8e9097);
    }
    #local-codex-prism-settings [role="switch"][aria-checked="true"] {
      background: var(--color-token-accent, #087bfd);
    }
    #local-codex-prism-settings [role="switch"]::after {
      content: ""; position: absolute; top: 3px; inset-inline-start: 3px;
      width: 15px; height: 15px; border-radius: 50%; background: white;
    }
    #local-codex-prism-settings [role="switch"][aria-checked="true"]::after {
      inset-inline-start: 18px;
    }
    #local-codex-prism-settings [role="switch"]:disabled { opacity: .45; cursor: default; }
    @media (prefers-reduced-motion: reduce) {
      #local-codex-prism { --prism-x: 50% !important; --prism-y: 50% !important; }
      #local-codex-prism .ag-v2-mascot-actor { transition: none; }
    }
  `;
  document.head.append(style);

  const overlay = document.createElement('div');
  overlay.id = 'local-codex-prism';
  overlay.hidden = true;
  const stage = document.createElement('div');
  stage.className = 'ag-cs-dual-stage';
  overlay.append(stage);
  document.body.append(overlay);

  const settings = document.createElement('div');
  settings.id = 'local-codex-prism-settings';
  const controls = [
    ['enabled', enabledLabel, '光带和柔光跟随输入框附近的鼠标。'],
    ['pets', petsLabel, '螃蟹和紫猫可点击、拖拽，也会跟随主聊天和侧边聊天。'],
  ].map(([id, label, description]) => {
    const row = document.createElement('div');
    const copy = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'font-medium text-default';
    title.textContent = label;
    const note = document.createElement('div');
    note.className = 'text-xs text-secondary mt-1';
    note.textContent = description;
    copy.append(title, note);
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-label', label);
    toggle.addEventListener('click', () => setConfig({ ...config, [id]: !config[id] }));
    row.append(copy, toggle);
    settings.append(row);
    return { id, row, toggle };
  });

  function setConfig(next, persist = true) {
    if (persist) localStorage.setItem(configKey, JSON.stringify(next));
    config = next;
    refreshSwitches();
    schedule();
  }

  function refreshSwitches() {
    for (const { id, toggle } of controls) {
      toggle.setAttribute('aria-checked', String(config[id]));
      toggle.disabled = id === 'pets' && !config.enabled;
    }
  }

  function syncSettings() {
    const appearance = document.querySelector('[data-settings-panel=true] #appearance-theme');
    if (!visible(appearance)) {
      settings.remove();
      return;
    }
    if (!settings.isConnected || settings.parentElement !== appearance.parentElement) {
      for (const { row } of controls) {
        row.className = appearance.className + ' flex items-center justify-between gap-3';
      }
      appearance.before(settings);
      refreshSwitches();
    }
  }

  function stopHop() {
    hop?.cancel();
    hop = null;
  }

  function clearRig() {
    stopHop();
    rig?.dispose();
    rig = null;
    parked = false;
  }

  const resize = new ResizeObserver(schedule);
  const mutations = new MutationObserver(schedule);
  const anchorSelector = '[data-composer-body], .composer-surface-chrome';

  function setUtilityRail(next) {
    if (next === utilityRail) return;
    utilityRail?.removeAttribute('data-local-prism-utility');
    next?.setAttribute('data-local-prism-utility', '');
    utilityRail = next;
  }

  function isLiveComposer(element) {
    const editor = element?.querySelector('[contenteditable="true"][role="textbox"]');
    return visible(element) && visible(editor) && !element.closest('[inert], [aria-hidden="true"]') &&
      editor.getBoundingClientRect().width > 0;
  }

  function followComposer(event) {
    if (!(event.target instanceof Element)) return;
    let target = event.target.closest(anchorSelector);
    if (!target && event.type === 'pointerdown') {
      const thread = event.target.closest('[data-app-shell-focus-area="main"] [role="region"]');
      target = thread?.querySelector(anchorSelector);
    }
    if (!target || target === preferredAnchor) return;
    preferredAnchor = target;
    schedule();
  }

  function jumpFrom(start) {
    stopHop();
    const end = stage.getBoundingClientRect();
    const x = start.right - end.right;
    const y = start.top - end.top;
    if (Math.hypot(x, y) < 8) return;
    const lift = Math.min(66, Math.max(29, Math.abs(x) * .15));
    const jump = stage.animate([
      { transform: `translate3d(${x}px, ${y}px, 0)` },
      { transform: `translate3d(${x * .56}px, ${y * .56 - lift}px, 0)`, offset: .46 },
      { transform: 'translate3d(0, 0, 0)' },
    ], { duration: 340, easing: 'cubic-bezier(.3,.02,.28,1)' });
    hop = jump;
    jump.onfinish = () => {
      if (hop !== jump) return;
      hop = null;
      rig?.notify('roof-land');
    };
  }

  function update() {
    queued = 0;
    syncSettings();
    const composers = Array.from(document.querySelectorAll(anchorSelector)).filter(isLiveComposer);
    const focused = document.activeElement?.closest(anchorSelector);
    const next = composers.includes(preferredAnchor) ? preferredAnchor : composers.includes(focused) ? focused
      : composers.find(element => element.closest('[data-app-shell-focus-area="main"]')) || composers[0];
    const start = next && anchor && next !== anchor && rig && !overlay.hidden &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches ? stage.getBoundingClientRect() : null;
    if (next !== anchor) {
      resize.disconnect();
      anchor = next;
      if (anchor) resize.observe(anchor);
    }
    bounds = anchor?.getBoundingClientRect();
    overlay.hidden = !config.enabled || settings.isConnected || !bounds || bounds.bottom <= 0 || bounds.top >= innerHeight
      || Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));
    const below = !overlay.hidden && anchor.closest('form[data-composer-placement="home"]')
      ?.querySelector('[data-composer-utility-rail]');
    setUtilityRail(below && below.getBoundingClientRect().bottom > bounds.bottom + 12 ? below : null);
    if (!config.enabled || !config.pets) clearRig();
    if (overlay.hidden) {
      stopHop();
      drawRim();
      if (rig && !parked) { rig.park(); parked = true; }
      return;
    }

    overlay.style.left = `${bounds.left}px`;
    overlay.style.top = `${bounds.top}px`;
    overlay.style.width = `${bounds.width}px`;
    overlay.style.height = `${bounds.height}px`;
    // A shared width keeps the pets in place relative to the right edge during a pane jump.
    stage.style.width = `${Math.min(...composers.map(element => element.getBoundingClientRect().width))}px`;
    if (start) jumpFrom(start);
    const radius = getComputedStyle(anchor).borderRadius;
    overlay.style.borderRadius = radius === '0px' ? '18px' : radius;
    overlay.style.setProperty('--prism-radius', `${Math.min(maxRimRadius, Math.max(104, bounds.width * .36))}px`);
    drawRim();
    if (config.pets && !rig) rig = rigModule.mountDualMascotStage(stage, {
      mascot: 'dual', camp: 'gemini',
      // The macOS host can briefly report a focused renderer as hidden.
      isDocumentHidden: () => document.hidden && !document.hasFocus(),
    });
    if (parked) { parked = false; rig?.resume(); }
  }

  function drawRim() {
    const style = overlay.style;
    let strength = 0;
    if (pointer && bounds && !overlay.hidden) {
      const x = pointer.clientX - bounds.left;
      const y = pointer.clientY - bounds.top;
      const gap = Math.hypot(Math.max(0, -x, x - bounds.width), Math.max(0, -y, y - bounds.height));
      strength = Math.max(0, 1 - gap / rimReach);
      if (strength > 0) {
        style.setProperty('--prism-x', `${x.toFixed(1)}px`);
        style.setProperty('--prism-y', `${y.toFixed(1)}px`);
      }
    }
    style.setProperty('--prism-strength', strength.toFixed(3));
  }

  function followPointer(event) {
    if (event.pointerType === 'touch') return;
    pointer = { clientX: event.clientX, clientY: event.clientY };
    if (!overlay.hidden && !rimFrame) rimFrame = requestAnimationFrame(() => {
      rimFrame = 0;
      drawRim();
    });
  }

  function clearPointer() {
    pointer = null;
    drawRim();
  }

  function schedule(records) {
    if (Array.isArray(records) && records.length && records.every(record =>
      overlay.contains(record.target) || settings.contains(record.target))) return;
    if (!queued) queued = requestAnimationFrame(update);
  }
  function syncStorage(event) {
    if (event.key === configKey || event.key === null) setConfig(readConfig(), false);
  }
  function noteInput(event) {
    if (!overlay.hidden && anchor?.contains(event.target)) rig?.notify('activity');
  }
  function noteSubmit(event) {
    if (!overlay.hidden && event.target === anchor?.closest('form')) rig?.notify('send');
  }
  mutations.observe(document.body, {
    subtree: true, childList: true, attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'inert', 'aria-modal', 'data-state'],
  });
  const handlers = new AbortController();
  const { signal } = handlers;
  window.addEventListener('resize', schedule, { signal });
  window.addEventListener('scroll', schedule, { signal, capture: true });
  window.addEventListener('storage', syncStorage, { signal });
  window.addEventListener('pointermove', followPointer, { signal, capture: true, passive: true });
  window.addEventListener('blur', clearPointer, { signal });
  document.documentElement.addEventListener('pointerleave', clearPointer, { signal });
  document.addEventListener('pointerdown', followComposer, { signal, capture: true, passive: true });
  document.addEventListener('focusin', followComposer, { signal, capture: true });
  document.addEventListener('input', noteInput, { signal, capture: true });
  document.addEventListener('submit', noteSubmit, { signal, capture: true });
  window[key] = {
    version: 7, overlay, setConfig,
    status() { return { ...config, visible: !overlay.hidden, settings: settings.isConnected, stage: rig?.getLayoutSnapshot() }; },
    dispose() {
      handlers.abort();
      mutations.disconnect();
      resize.disconnect();
      cancelAnimationFrame(queued);
      cancelAnimationFrame(rimFrame);
      clearRig();
      setUtilityRail(null);
      overlay.remove();
      settings.remove();
      style.remove();
      delete window[key];
    },
  };
  update();
  return window[key].status();
}
