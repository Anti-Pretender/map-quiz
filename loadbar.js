/* 页面加载微进度条：固定在页面最底部，小进度条 + 右下角极简百分比。
   首屏加载完成后淡出；地图精细层按需加载时再次出现，直到几何数据完全就绪。 */
(function(){
  if (window.MQProgress) return;
  var doc = document, root = doc.documentElement;
  var startAt = Date.now(), showAfter = startAt + 110;
  var pagePct = 0.05, pageDone = false, visible = false, showTimer = 0, hideTimer = 0;
  var tasks = Object.create(null), tickRaf = 0, mapPoll = 0, mapStart = 0;
  var labelEl = null, fillEl = null, wrapEl = null;

  var css = ''
    + '#mqLoadBar{position:fixed;left:0;right:0;bottom:0;height:3px;z-index:2147483000;pointer-events:none;'
    + 'background:rgba(128,150,185,.18);opacity:0;visibility:hidden;transition:opacity .32s ease,visibility .32s ease}'
    + '#mqLoadBar.on{opacity:.96;visibility:visible}'
    + '#mqLoadBar i{display:block;height:100%;width:0%;border-radius:0 2px 2px 0;'
    + 'background:linear-gradient(90deg,var(--sk-accent,#5b8def),var(--sk-accent2,#8ab4ff));'
    + 'box-shadow:0 0 9px color-mix(in srgb,var(--sk-accent,#5b8def) 60%,transparent);'
    + 'transition:width .2s cubic-bezier(.2,.7,.2,1)}'
    + '#mqLoadTip{position:fixed;right:calc(8px + env(safe-area-inset-right,0px));'
    + 'bottom:calc(9px + env(safe-area-inset-bottom,0px));z-index:2147483000;pointer-events:none;'
    + 'display:flex;align-items:center;gap:5px;padding:2px 7px;border-radius:999px;'
    + 'font:500 9.5px/1.35 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;'
    + 'letter-spacing:.02em;font-variant-numeric:tabular-nums;white-space:nowrap;'
    + 'color:var(--sk-fg,#dbe7f5);background:color-mix(in srgb,var(--sk-bg,#0d1520) 76%,transparent);'
    + 'border:1px solid var(--sk-line,rgba(140,165,200,.26));'
    + 'box-shadow:0 3px 12px rgba(0,0,0,.12);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);'
    + 'opacity:0;visibility:hidden;transform:translateY(2px);transition:opacity .28s ease,transform .28s ease,visibility .28s ease}'
    + '#mqLoadTip.on{opacity:.86;visibility:visible;transform:none}'
    + '@media (min-width:760px){#mqLoadTip{left:calc(8px + env(safe-area-inset-left,0px));right:auto}}'
    + '#mqLoadTip b{position:relative;top:-.4px;width:4px;height:4px;border-radius:50%;flex:0 0 auto;'
    + 'background:var(--sk-accent,#5b8def);box-shadow:0 0 6px color-mix(in srgb,var(--sk-accent,#5b8def) 70%,transparent)}'
    + '#mqLoadTip span{display:inline-block}'
    + '@media (prefers-reduced-motion:reduce){#mqLoadBar i,#mqLoadTip{transition:none}}';

  function now(){ return Date.now(); }
  function injectCss(){
    if (doc.getElementById('mqLoadBarCss')) return;
    var st = doc.createElement('style'); st.id = 'mqLoadBarCss'; st.textContent = css;
    (doc.head || root).appendChild(st);
  }
  function ensureDom(){
    if (wrapEl && wrapEl.parentNode) return true;
    if (!doc.body) return false;
    if (!doc.getElementById('mqLoadBar')){
      wrapEl = doc.createElement('div'); wrapEl.id = 'mqLoadBar';
      fillEl = doc.createElement('i'); wrapEl.appendChild(fillEl);
      doc.body.appendChild(wrapEl);
      var tip = doc.createElement('div'); tip.id = 'mqLoadTip';
      labelEl = doc.createElement('span'); labelEl.id = 'mqLoadTipTxt';
      var dot = doc.createElement('b'); tip.appendChild(dot); tip.appendChild(labelEl);
      doc.body.appendChild(tip);
    } else {
      wrapEl = doc.getElementById('mqLoadBar'); fillEl = wrapEl.firstElementChild;
      labelEl = doc.getElementById('mqLoadTipTxt');
    }
    return true;
  }
  function activeTasks(){ var ks = []; for (var k in tasks) if (Object.prototype.hasOwnProperty.call(tasks, k)) ks.push(k); return ks; }
  function overall(){
    var ks = activeTasks();
    if (ks.length){
      var sum = 0, wsum = 0;
      for (var i=0;i<ks.length;i++){ var t = tasks[ks[i]], w = t.weight || 1; sum += t.pct * w; wsum += w; }
      var tp = sum / wsum;
      if (!pageDone) return { pct: pagePct * 0.76 + tp * 0.24, label: tasks[ks[0]].label || '加载中' };
      return { pct: tp, label: tasks[ks[0]].label || '加载中' };
    }
    if (!pageDone) return { pct: pagePct, label: '加载中' };
    return { pct: 1, label: '加载完成' };
  }
  function render(){
    if (!ensureDom()) return;
    var o = overall(), pct = Math.max(0, Math.min(1, o.pct));
    fillEl.style.width = (pct * 100).toFixed(1) + '%';
    labelEl.textContent = o.label + ' ' + Math.round(pct * 100) + '%';
    wrapEl.setAttribute('aria-label', o.label + ' ' + Math.round(pct * 100) + '%');
  }
  function show(){
    injectCss();
    if (!ensureDom()) { setTimeout(show, 30); return; }
    if (pageDone && !activeTasks().length) return;
    if (visible) return;
    clearTimeout(showTimer);
    if (now() < showAfter){
      showTimer = setTimeout(show, Math.max(16, showAfter - now()));
      return;
    }
    visible = true;
    wrapEl.classList.add('on');
    var tip = doc.getElementById('mqLoadTip'); if (tip) tip.classList.add('on');
  }
  function hide(){
    if (!visible) return;
    visible = false;
    if (wrapEl) wrapEl.classList.remove('on');
    var tip = doc.getElementById('mqLoadTip'); if (tip) tip.classList.remove('on');
  }
  function scheduleHide(delay){
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function(){
      if (pageDone && !activeTasks().length) { hide(); resetForNext(); }
    }, delay);
  }
  function resetForNext(){
    // 下一次精细层加载从头开始，避免进度条从 100% 倒着跳
    if (!fillEl) return;
    fillEl.style.transition = 'none'; fillEl.style.width = '0%';
    void fillEl.offsetWidth;
    fillEl.style.transition = '';
  }
  function tick(){
    tickRaf = 0;
    if (!pageDone){
      var el = (now() - startAt) / 1000;
      // 下载/解析阶段平滑逼近 46%，等 DOM 与地图构建完成后再跃升
      var creep = 0.05 + 0.41 * (1 - Math.exp(-el / 1.25));
      if (creep > pagePct) pagePct = Math.min(0.46, creep);
      render();
      tickRaf = requestAnimationFrame(tick);
    }
  }
  function mapLooksReady(){
    var hits = doc.getElementById('hits'), target = doc.getElementById('target');
    if (!hits && !target) return false;
    if (hits && hits.querySelector && hits.querySelector('path')) return true;
    if (target){
      var tx = (target.textContent || '').trim();
      if (tx && tx !== '—' && tx !== '-' && tx !== '–') return true;
    }
    return false;
  }
  function pageReady(){
    if (pageDone) return;
    pageDone = true; pagePct = 1;
    if (mapPoll) { clearInterval(mapPoll); mapPoll = 0; }
    render();
    if (activeTasks().length) return;
    scheduleHide(520);
  }
  function startMapPoll(){
    if (mapPoll || pageDone) return;
    if (!doc.getElementById('hits') && !doc.getElementById('target')) return;
    if (!mapStart) mapStart = now();
    mapPoll = setInterval(function(){
      if (mapLooksReady() || now() - mapStart > 15000){ pageReady(); return; }
      // 构建期间进度从 62% 慢慢爬到 90%
      var el = (now() - mapStart) / 1000;
      pagePct = Math.max(pagePct, 0.62 + 0.28 * (1 - Math.exp(-el / 1.6)));
      render();
    }, 90);
  }
  function onDCL(){
    pagePct = Math.max(pagePct, 0.58);
    render();
    startMapPoll();
    show();
  }
  function onLoad(){
    pagePct = Math.max(pagePct, 0.82);
    render();
    if (doc.getElementById('hits') || doc.getElementById('target')){
      startMapPoll();
    } else {
      requestAnimationFrame(function(){ requestAnimationFrame(function(){ pageReady(); }); });
    }
  }

  // 对外 API：地图精细层按需加载时用
  window.MQProgress = {
    beginTask: function(id, opts){
      opts = opts || {};
      clearTimeout(hideTimer); clearTimeout(showTimer);
      var fresh = pageDone && !activeTasks().length;
      if (fresh){ startAt = now(); showAfter = startAt + 100; hide(); resetForNext(); }
      tasks[id] = { pct: 0.03, label: opts.label || '加载中', weight: opts.weight || 1 };
      render(); show();
    },
    updateTask: function(id, pct){
      if (!tasks[id]) return;
      var p = Math.max(0, Math.min(0.97, pct || 0));
      if (p > tasks[id].pct) tasks[id].pct = p;
      render();
    },
    endTask: function(id, ok){
      if (!tasks[id]) return;
      var label = tasks[id].label || '加载中';
      delete tasks[id];
      if (ok === false){
        if (!activeTasks().length && pageDone){
          tasks['__fail__'] = { pct: 0.97, label: label + '失败', weight: 1 };
          render();
          setTimeout(function(){ delete tasks['__fail__']; render(); scheduleHide(300); }, 1400);
        }
        return;
      }
      render();
      if (pageDone && !activeTasks().length) scheduleHide(480);
    },
    pageReady: pageReady
  };

  injectCss();
  if (doc.readyState === 'loading'){
    doc.addEventListener('DOMContentLoaded', onDCL, { once: true });
  } else {
    onDCL();
  }
  window.addEventListener('load', onLoad, { once: true });
  if (doc.readyState === 'interactive' && !pageDone){ startMapPoll(); }
  show();
  tickRaf = requestAnimationFrame(tick);
})();

/* 最近一次跳过：橙色 + 缓慢呼吸发光，方便在上一个刚跳过的地方定位；
   下一题答对或再次跳过时，取消上一条的发光，恢复普通黄色已跳过标记。 */
(function(){
  if (window.__mqSkipLatestInit) return;
  window.__mqSkipLatestInit = true;
  var doc = document;
  var css = ''
    + 'html .hit.skip-latest,html[data-theme] .hit.skip-latest,html[data-skin] .hit.skip-latest{'
    + 'fill:#ffc266;stroke:#ff7a14;stroke-width:4.8px!important;opacity:1!important;'
    + 'filter:drop-shadow(0 0 4px rgba(255,122,24,.85)) drop-shadow(0 0 10px rgba(255,170,70,.55));'
    + 'animation:mqSkipPulse 2.2s ease-in-out infinite!important}'
    + 'html[data-theme="dark"] .hit.skip-latest,html[data-theme="dark"][data-skin] .hit.skip-latest{'
    + 'fill:#a8591e;stroke:#ffc46b;'
    + 'filter:drop-shadow(0 0 4px rgba(255,140,40,.85)) drop-shadow(0 0 10px rgba(255,180,80,.55));'
    + 'animation:mqSkipPulseDark 2.2s ease-in-out infinite!important}'
    + '@keyframes mqSkipPulse{'
    + '0%,100%{fill:#ffdcad;stroke:#ffa347;filter:drop-shadow(0 0 3px rgba(255,122,24,.45)) drop-shadow(0 0 7px rgba(255,160,60,.25))}'
    + '50%{fill:#ff8a1f;stroke:#ff5e00;filter:drop-shadow(0 0 8px rgba(255,122,24,1)) drop-shadow(0 0 20px rgba(255,180,80,.9))}}'
    + '@keyframes mqSkipPulseDark{'
    + '0%,100%{fill:#6e4718;stroke:#e9b96a;filter:drop-shadow(0 0 3px rgba(255,140,40,.45)) drop-shadow(0 0 7px rgba(255,180,80,.25))}'
    + '50%{fill:#c26a1f;stroke:#ffd889;filter:drop-shadow(0 0 8px rgba(255,140,40,1)) drop-shadow(0 0 20px rgba(255,180,80,.85))}}'
    + '@media (prefers-reduced-motion:reduce){html .hit.skip-latest,html[data-theme="dark"] .hit.skip-latest,html[data-skin] .hit.skip-latest{animation:none!important}}';
  function inject(){
    if (doc.getElementById('mqSkipLatestCss')) return;
    var st = doc.createElement('style'); st.id = 'mqSkipLatestCss'; st.textContent = css;
    (doc.head || doc.documentElement).appendChild(st);
  }
  inject();
  var last = null;
  function clearLatest(){
    if (!last) return;
    try { last.classList.remove('skip-latest'); } catch(e){}
    last = null;
  }
  function setLatest(el){
    if (last === el) return;
    clearLatest();
    last = el;
    try { el.classList.add('skip-latest'); } catch(e){}
  }
  function handle(muts){
    for (var i=0;i<muts.length;i++){
      var m = muts[i], el = m.target;
      if (!el || el.nodeType !== 1 || !el.classList || !el.classList.contains('hit')) continue;
      var old = (m.oldValue || '').split(/\s+/);
      var hadSkip = old.indexOf('skipped') >= 0, hasSkip = el.classList.contains('skipped');
      var hadDone = old.indexOf('done') >= 0, hasDone = el.classList.contains('done');
      if (hasSkip && !hadSkip) setLatest(el);
      else if (!hasSkip && hadSkip) { if (last === el) clearLatest(); }
      if (hasDone && !hadDone) clearLatest();
    }
  }
  function start(){
    inject();
    if (!window.MutationObserver) return;
    var mo = new MutationObserver(handle);
    mo.observe(doc.documentElement, {
      subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true
    });
  }
  if (doc.documentElement) start();
  else doc.addEventListener('DOMContentLoaded', start, { once: true });
})();

/* 全站导航口径：开始页是 index.html / start.html，菜单页是 menu.html（选择地图） */
(function(){
  if (window.__mqMenuNavFix) return;
  window.__mqMenuNavFix = true;
  var doc = document;
  function isStartHref(h){ return /(^|\/)index\.html(?:[?#].*)?$/.test(h || ''); }
  function fixHref(el){
    if (!el || !el.getAttribute) return;
    var h = el.getAttribute('href');
    if (h && isStartHref(h)) el.setAttribute('href', 'menu.html');
  }
  function fixAll(){
    try {
      var hb = doc.getElementById('homebtn');
      if (hb && hb.tagName === 'A') fixHref(hb);
      var qs = doc.querySelectorAll('.qm-home');
      for (var i = 0; i < qs.length; i++) fixHref(qs[i]);
    } catch(e){}
  }
  doc.addEventListener('click', function(e){
    var t = e.target;
    if (!t || !t.closest) return;
    var wm = t.closest('#winmenu');
    if (wm){
      if (window.MQ && window.MQ.open) return;
      e.preventDefault(); e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      location.href = 'menu.html';
      return;
    }
    var a = t.closest('a#homebtn, a.qm-home');
    if (a){
      var h = a.getAttribute('href');
      if (isStartHref(h)){
        e.preventDefault(); e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        location.href = 'menu.html';
      }
    }
  }, true);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', fixAll, { once: true });
  else fixAll();
  if (window.MutationObserver && doc.documentElement){
    try {
      new MutationObserver(fixAll).observe(doc.documentElement, {
        subtree: true, childList: true, attributes: true, attributeFilter: ['href']
      });
    } catch(e){}
  }
})();
