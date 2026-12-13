/* ==========================================================================
   app.js —— 共享外壳（App Shell）挂载 + 全局状态 + 持久化 + toast + 心跳轨迹
   所有页面共用：rail / hostbar 的动态部分都在这里渲染，页面只填 <main class="main">
   状态词汇（点 + 文字）：ok 已完成 · live 进行中 · wait 需要你 · fail 失败 · off 未连接/已拒绝
   ========================================================================== */
(function () {
  'use strict';

  var LS = {
    theme: 'aye.theme', rail: 'aye.rail', benchW: 'aye.benchW', benchOpen: 'aye.benchOpen',
    host: 'aye.host', session: 'aye.session', mode: 'aye.mode', model: 'aye.model', plan: 'aye.plan'
  };

  function lsGet(k, d) {
    try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(k, v); } catch (e) { /* 隐私模式下忽略 */ }
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ---------------- 全局状态 ---------------- */
  var state = {
    theme: lsGet(LS.theme, 'dark'),
    railCollapsed: lsGet(LS.rail, '0') === '1',
    benchW: parseInt(lsGet(LS.benchW, '420'), 10) || 420,
    benchOpen: lsGet(LS.benchOpen, '1') !== '0',
    hostId: lsGet(LS.host, 'h1'),
    sessionId: lsGet(LS.session, 's1'),
    mode: lsGet(LS.mode, 'confirm'),
    model: lsGet(LS.model, 'deepseek-chat'),
    planOpen: lsGet(LS.plan, '1') !== '0'
  };

  /* 校验持久化的 id 是否仍然存在 */
  if (!DB.hosts.some(function (h) { return h.id === state.hostId; })) state.hostId = DB.hosts[0].id;
  if (!DB.sessions.some(function (s) { return s.id === state.sessionId; })) {
    var first = DB.sessionsOf(state.hostId)[0] || DB.sessions[0];
    state.sessionId = first ? first.id : '';
  }

  var AYE = {
    state: state,
    api: window.api,
    DB: window.DB,
    LS: LS,
    esc: esc,
    save: function () {
      lsSet(LS.theme, state.theme);
      lsSet(LS.rail, state.railCollapsed ? '1' : '0');
      lsSet(LS.benchW, String(state.benchW));
      lsSet(LS.benchOpen, state.benchOpen ? '1' : '0');
      lsSet(LS.host, state.hostId);
      lsSet(LS.session, state.sessionId);
      lsSet(LS.mode, state.mode);
      lsSet(LS.model, state.model);
      lsSet(LS.plan, state.planOpen ? '1' : '0');
    }
  };

  function reduceMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* ---------------- toast ---------------- */
  AYE.toast = function (msg, kind, ms) {
    var box = document.getElementById('toasts');
    if (!box) return;
    var el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = st(kind === 'ok' ? 'ok' : (kind === 'danger' ? 'fail' : 'live'), esc(msg));
    box.appendChild(el);
    setTimeout(function () {
      el.classList.add('is-out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 200);
    }, ms || 2600);
  };

  /* ---------------- 主题（必须即时生效） ---------------- */
  function applyTheme(theme, animate) {
    var root = document.documentElement;
    if (animate) {
      root.classList.add('is-theming');
      setTimeout(function () { root.classList.remove('is-theming'); }, 240);
    }
    root.setAttribute('data-theme', theme);
    var btn = document.querySelector('[data-act="toggle-theme"]');
    if (btn) {
      btn.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon', 16);
      btn.setAttribute('title', theme === 'dark' ? '切换到浅色' : '切换到深色');
    }
  }
  AYE.setTheme = function (theme) {
    state.theme = theme;
    AYE.save();
    applyTheme(theme, true);
    api.setTheme(theme);
  };

  /* ---------------- rail：导航 active + 会话列表 ---------------- */
  function markNav() {
    var page = document.body.getAttribute('data-page');
    var items = document.querySelectorAll('.nav-item');
    for (var i = 0; i < items.length; i++) {
      if (items[i].getAttribute('data-nav') === page) items[i].setAttribute('aria-current', 'page');
      else items[i].removeAttribute('aria-current');
    }
    var badge = document.querySelector('[data-slot="host-count"]');
    if (badge) badge.textContent = String(DB.hosts.length);
  }

  function hostDot(h) {
    return h.state === 'connected' ? 'is-live' : (h.state === 'error' ? 'is-fail' : 'is-off');
  }
  function hostText(h) {
    if (h.state === 'connected') return esc(h.latencyMs) + 'ms';
    return h.state === 'error' ? '异常' : '未连接';
  }
  AYE.hostDot = hostDot;

  function renderSessions() {
    var box = document.querySelector('[data-slot="sessions"]');
    if (!box) return;
    var html = '<div class="rail-sec-label"><span>会话</span><span>' + DB.sessions.length + '</span></div>';
    DB.hosts.forEach(function (h) {
      var list = DB.sessionsOf(h.id);
      if (!list.length) return;
      html += '<div class="sess-group">' +
        '<div class="sess-group-head"><i class="dot ' + hostDot(h) + '"></i>' +
        '<span>' + esc(h.name) + '</span><span class="count">' + list.length + '</span></div>';
      list.forEach(function (s) {
        html += '<a class="sess-item' + (s.id === state.sessionId ? ' is-active' : '') + '" ' +
          'href="index.html" data-session="' + esc(s.id) + '" title="' + esc(s.title) + '">' +
          '<span class="t">' + esc(s.title) + '</span><span class="time">' + esc(s.updatedAt) + '</span></a>';
      });
      html += '</div>';
    });
    box.innerHTML = html;
  }
  AYE.renderSessions = renderSessions;

  /* ---------------- hostbar ---------------- */
  function currentHost() { return DB.getHost(state.hostId); }
  function currentModel() {
    for (var i = 0; i < DB.models.length; i++) if (DB.models[i].id === state.model) return DB.models[i];
    return DB.models[0];
  }

  /* 签名时刻：主机负载的实时心跳轨迹（唯一的常驻数据动效） */
  var TRACE_N = 44;
  var TRACE_W = 132;
  var TRACE_H = 28;
  var traceBuf = [];
  var beatCount = 0;

  function sampleLoad(h) {
    if (h.state !== 'connected') return 0;
    var base = h.load[0] || 0;
    var phase = beatCount++ % 6;
    var beat = phase === 0 ? 0.16 : (phase === 1 ? 0.07 : 0);
    return Math.max(0, base + beat + (Math.random() - 0.5) * 0.03);
  }
  function seedTrace() {
    traceBuf = [];
    beatCount = 0;
    for (var i = 0; i < TRACE_N; i++) traceBuf.push(sampleLoad(currentHost()));
  }
  function traceY(v) {
    var pad = 4;
    return TRACE_H - pad - Math.min(1, v) * (TRACE_H - pad * 2);
  }
  function drawTrace() {
    var el = document.getElementById('hbTrace');
    if (!el) return;
    var h = currentHost();
    var d = '';
    for (var i = 0; i < traceBuf.length; i++) {
      var x = (i / (TRACE_N - 1)) * TRACE_W;
      d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + traceY(traceBuf[i]).toFixed(1);
    }
    var line = el.querySelector('.trace-line');
    var area = el.querySelector('.trace-area');
    var head = el.querySelector('.trace-head');
    if (line) line.setAttribute('d', d);
    if (area) area.setAttribute('d', d + 'L' + TRACE_W + ' ' + TRACE_H + 'L0 ' + TRACE_H + 'Z');
    var last = traceBuf.length ? traceBuf[traceBuf.length - 1] : 0;
    if (head) {
      head.setAttribute('cx', String(TRACE_W));
      head.setAttribute('cy', traceY(last).toFixed(1));
    }
    el.classList.toggle('is-off', h.state !== 'connected');
    var loadEl = document.getElementById('hbLoad');
    if (loadEl) loadEl.textContent = (h.state === 'connected' ? last : (h.load[0] || 0)).toFixed(2);
  }
  function tickTrace() {
    if (!document.getElementById('hbTrace')) return;
    traceBuf.push(sampleLoad(currentHost()));
    if (traceBuf.length > TRACE_N) traceBuf.shift();
    drawTrace();
  }

  function renderHostbar() {
    var bar = document.querySelector('[data-slot="hostbar"]');
    if (!bar) return;
    var h = currentHost();
    var m = currentModel();
    var hasBench = !!document.querySelector('.bench');
    var connected = h.state === 'connected';
    var disk = String(h.disk.used).replace('%', '');

    var html = '<div class="hb-left">' +
      '<button class="host-chip" data-act="host-menu" aria-haspopup="true" title="切换主机">' +
        '<i class="dot ' + hostDot(h) + '"></i>' +
        '<span class="host-name">' + esc(h.name) + '</span>' +
        '<span class="host-addr">' + esc(h.user) + '@' + esc(h.ip) + ':' + esc(h.port) + '</span>' +
        icon('chevrons-up-down', 16) +
      '</button>' +
      '<div class="hb-read">' +
        '<div class="read"><span class="read-k">负载</span><span class="read-v" id="hbLoad">' + (h.load[0] || 0).toFixed(2) + '</span></div>' +
        '<div class="trace' + (connected ? '' : ' is-off') + '" id="hbTrace" aria-hidden="true">' +
          '<svg viewBox="0 0 ' + TRACE_W + ' ' + TRACE_H + '" preserveAspectRatio="none">' +
          '<defs><linearGradient id="traceFill" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0" style="stop-color:var(--accent);stop-opacity:.30"/>' +
            '<stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/>' +
          '</linearGradient></defs>' +
          '<path class="trace-area" d=""/><path class="trace-line" d=""/>' +
          '<circle class="trace-head" r="2.5" cx="' + TRACE_W + '" cy="' + (TRACE_H - 4) + '"/></svg>' +
        '</div>' +
        '<div class="read"><span class="read-k">延迟</span><span class="read-v">' +
          (connected ? esc(h.latencyMs) + '<small>ms</small>' : '—') + '</span></div>' +
        '<div class="read"><span class="read-k">磁盘</span><span class="read-v">' + esc(disk) + '<small>%</small></span></div>' +
      '</div>' +
    '</div>' +
    '<div class="hb-right">' +
      '<div class="seg" role="group" aria-label="执行模式">' +
        DB.modes.map(function (md) {
          return '<button data-act="mode" data-mode="' + md.id + '" aria-pressed="' + (state.mode === md.id ? 'true' : 'false') + '" title="' + esc(md.desc) + '">' + esc(md.label) + '</button>';
        }).join('') +
      '</div>' +
      '<button class="select-btn" data-act="model-menu" aria-haspopup="true">' +
        '<span class="lbl">模型</span><span>' + esc(m.name) + '</span>' + icon('chevrons-up-down', 16) +
      '</button>' +
      '<button class="btn btn-ghost btn-sm" data-act="conn-toggle">' +
        (connected ? '断开' : '连接') +
      '</button>';
    if (hasBench) {
      html += '<button class="icon-btn' + (state.benchOpen ? ' is-on' : '') + '" data-act="toggle-bench" aria-label="工作台面板" title="工作台面板（终端 / 文件 / 日志）">' +
        icon('panel', 18) + '</button>';
    }
    html += '</div>';
    bar.innerHTML = html;
    drawTrace();
  }
  AYE.renderHostbar = renderHostbar;

  /* ---------------- 浮层（主机切换 / 模型选择） ---------------- */
  var openPopEl = null;
  function closePop() {
    if (openPopEl && openPopEl.parentNode) openPopEl.parentNode.removeChild(openPopEl);
    openPopEl = null;
  }
  AYE.closePop = closePop;

  function openPop(anchor, html, cls) {
    closePop();
    var el = document.createElement('div');
    el.className = 'pop ' + (cls || '');
    el.style.position = 'fixed';
    el.innerHTML = html;
    document.body.appendChild(el);
    var r = anchor.getBoundingClientRect();
    var w = el.offsetWidth;
    var left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
    el.style.left = left + 'px';
    el.style.top = (r.bottom + 6) + 'px';
    openPopEl = el;
    return el;
  }

  function hostPop(anchor) {
    var html = '<div class="pop-label">主机</div>';
    DB.hosts.forEach(function (h) {
      html += '<button class="host-row' + (h.id === state.hostId ? ' is-current' : '') + '" data-act="pick-host" data-host="' + esc(h.id) + '">' +
        '<i class="dot ' + hostDot(h) + '"></i>' +
        '<span><span class="nm">' + esc(h.name) + '</span><br><span class="ad">' + esc(h.user) + '@' + esc(h.ip) + ':' + esc(h.port) + '</span></span>' +
        '<span class="meta">' + hostText(h) + '<br>' + esc(h.auth === 'key' ? '密钥' : '密码') + '</span></button>';
    });
    html += '<div class="pop-sep"></div>' +
      '<a class="pop-item" href="hosts.html">' + icon('server', 18) + '管理主机<span class="r">→</span></a>';
    openPop(anchor, html, 'host-pop');
  }

  function modelPop(anchor) {
    var html = '<div class="pop-label">模型</div>';
    DB.models.forEach(function (m) {
      html += '<button class="pop-item" data-act="pick-model" data-model="' + esc(m.id) + '">' +
        icon(m.id === state.model ? 'check' : 'circle', 16) +
        '<span>' + esc(m.name) + '</span><span class="r">' + esc(m.provider) + ' · ' + esc(m.ctx) + '</span></button>';
    });
    html += '<div class="pop-sep"></div><a class="pop-item" href="settings.html">' + icon('settings', 18) + '模型与密钥<span class="r">→</span></a>';
    openPop(anchor, html, 'model-pop');
  }

  /* ---------------- bench 开关与拖拽宽度 ---------------- */
  function applyBench() {
    var bench = document.querySelector('.bench');
    if (!bench) return;
    bench.hidden = !state.benchOpen;
    document.documentElement.style.setProperty('--bench-w', state.benchW + 'px');
    var btn = document.querySelector('[data-act="toggle-bench"]');
    if (btn) btn.classList.toggle('is-on', state.benchOpen);
  }
  AYE.applyBench = applyBench;

  function bindResizer() {
    var rz = document.querySelector('.bench-resizer');
    if (!rz) return;
    rz.addEventListener('mousedown', function (e) {
      e.preventDefault();
      rz.classList.add('is-drag');
      function move(ev) {
        var w = window.innerWidth - ev.clientX;
        state.benchW = Math.min(620, Math.max(340, w));
        document.documentElement.style.setProperty('--bench-w', state.benchW + 'px');
      }
      function up() {
        rz.classList.remove('is-drag');
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', up);
        AYE.save();
      }
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });
  }

  /* ---------------- 全局事件委托 ---------------- */
  function onShellClick(e) {
    var t = e.target.closest('[data-act]');
    if (!t) { if (openPopEl && !e.target.closest('.pop')) closePop(); return; }
    var act = t.getAttribute('data-act');

    if (act === 'collapse-rail') {
      state.railCollapsed = !state.railCollapsed;
      document.documentElement.setAttribute('data-rail', state.railCollapsed ? 'collapsed' : 'expanded');
      t.innerHTML = icon(state.railCollapsed ? 'chevrons-right' : 'chevrons-left', 16);
      AYE.save();
    } else if (act === 'toggle-theme') {
      AYE.setTheme(state.theme === 'dark' ? 'light' : 'dark');
    } else if (act === 'new-session') {
      if (document.body.getAttribute('data-page') === 'workspace') {
        document.dispatchEvent(new CustomEvent('aye:new-session'));
      } else {
        location.href = 'index.html';
      }
    } else if (act === 'host-menu') {
      if (openPopEl) closePop(); else hostPop(t);
    } else if (act === 'model-menu') {
      if (openPopEl) closePop(); else modelPop(t);
    } else if (act === 'pick-host') {
      var hid = t.getAttribute('data-host');
      state.hostId = hid;
      var s = DB.sessionsOf(hid)[0];
      state.sessionId = s ? s.id : '';
      AYE.save();
      closePop();
      seedTrace();
      renderHostbar();
      renderSessions();
      AYE.toast('已切换到 ' + DB.getHost(hid).name, 'ok');
      document.dispatchEvent(new CustomEvent('aye:host-change', { detail: { hostId: hid } }));
    } else if (act === 'pick-model') {
      state.model = t.getAttribute('data-model');
      AYE.save();
      closePop();
      renderHostbar();
      AYE.toast('模型已切换为 ' + currentModel().name, 'ok');
    } else if (act === 'mode') {
      state.mode = t.getAttribute('data-mode');
      AYE.save();
      renderHostbar();
      AYE.toast(state.mode === 'auto' ? '全自动：写操作不再逐条审批' : '写确认：写操作需要你审批', state.mode === 'auto' ? 'danger' : '');
    } else if (act === 'conn-toggle') {
      var h = currentHost();
      t.disabled = true;
      t.textContent = h.state === 'connected' ? '断开中…' : '连接中…';
      var p = h.state === 'connected' ? api.disconnectHost(h.id) : api.connectHost(h.id);
      p.then(function (r) {
        if (r.code !== 0) AYE.toast(r.message || '连接失败', 'danger', 4200);
        else AYE.toast(h.state === 'connected' ? '已连接 ' + h.name : '已断开 ' + h.name, h.state === 'connected' ? 'ok' : '');
        renderHostbar();
        renderSessions();
        document.dispatchEvent(new CustomEvent('aye:host-change', { detail: { hostId: h.id } }));
      });
    } else if (act === 'toggle-bench') {
      state.benchOpen = !state.benchOpen;
      AYE.save();
      applyBench();
    }
  }

  function onSessionClick(e) {
    var a = e.target.closest('.sess-item');
    if (!a) return;
    var id = a.getAttribute('data-session');
    if (!id) return;
    e.preventDefault();
    state.sessionId = id;
    var s = DB.getSession(id);
    state.hostId = s.hostId;
    AYE.save();
    renderSessions();
    renderHostbar();
    if (document.body.getAttribute('data-page') === 'workspace') {
      document.dispatchEvent(new CustomEvent('aye:session-change', { detail: { sessionId: id } }));
    } else {
      location.href = 'index.html';
    }
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    applyTheme(state.theme, false);
    document.documentElement.setAttribute('data-rail', state.railCollapsed ? 'collapsed' : 'expanded');
    mountIcons(document);
    markNav();
    seedTrace();
    renderSessions();
    renderHostbar();
    applyBench();
    bindResizer();

    var collapseBtn = document.querySelector('[data-act="collapse-rail"]');
    if (collapseBtn) collapseBtn.innerHTML = icon(state.railCollapsed ? 'chevrons-right' : 'chevrons-left', 16);

    document.addEventListener('click', onShellClick);
    document.addEventListener('click', onSessionClick);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closePop();
    });
    window.addEventListener('resize', closePop);

    if (!reduceMotion()) setInterval(tickTrace, 700);
  }

  AYE.refreshShell = function () {
    markNav();
    renderSessions();
    renderHostbar();
    applyBench();
  };

  window.AYE = AYE;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
