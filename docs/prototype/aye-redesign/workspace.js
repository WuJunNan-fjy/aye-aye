/* ==========================================================================
   workspace.js —— 工作台页面逻辑（对话 / 待办托盘 / 计划轨 / bench 三页签）
   数据来自 mock.js（DB），读写统一走 api.js 桩；状态持久化在 app.js 的 AYE.state
   ========================================================================== */
(function () {
  'use strict';

  var esc = AYE.esc;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var chatScroll = $('#chatScroll');
  var tray = $('#tray');
  var trayBody = $('#trayBody');
  var planRail = $('#planRail');
  var planBody = $('#planBody');
  var termEl = $('#term');
  var ftEl = $('#ft');
  var logList = $('#logList');

  var openTools = {};          // 已展开的工具卡
  var askPick = {};            // 问询当前选中项
  var trayCollapsed = false;
  var stream = { timer: null, busy: false };
  var filesState = { path: '/', loading: false, error: null, list: null, loaded: false };
  var logState = { filter: 'all', open: {}, items: [], total: 0, loading: false };
  var termLines = DB.termLines.slice();
  var uploads = [];

  /* ---------------- 基础工具 ---------------- */
  function curSession() {
    var s = DB.getSession(AYE.state.sessionId);
    return s && s.id === AYE.state.sessionId ? s : (DB.sessionsOf(AYE.state.hostId)[0] || DB.sessions[0]);
  }
  function curHost() { return DB.getHost(curSession().hostId); }
  function nowStr() {
    var d = new Date();
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2);
  }
  function scrollBottom() { chatScroll.scrollTop = chatScroll.scrollHeight; }

  /* ---------------- 极简 Markdown（标题 / 列表 / 表格 / 行内 code / 粗体） ---------------- */
  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }
  function mdTable(rows) {
    var cells = rows.map(function (r) {
      return r.replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); });
    });
    var head = cells[0] || [];
    var body = cells.slice(1).filter(function (r) {
      return !r.every(function (c) { return /^-+$/.test(c) || c === ''; });
    });
    var h = '<thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead>';
    var b = '<tbody>' + body.map(function (r) {
      return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>';
    }).join('') + '</tbody>';
    return '<table>' + h + b + '</table>';
  }
  function md(src) {
    if (!src) return '';
    var lines = String(src).split('\n');
    var out = [];
    var i = 0;
    while (i < lines.length) {
      var l = lines[i];
      if (/^###\s+/.test(l)) { out.push('<h3>' + inline(l.replace(/^###\s+/, '')) + '</h3>'); i++; continue; }
      if (/^\|/.test(l)) {
        var rows = [];
        while (i < lines.length && /^\|/.test(lines[i])) { rows.push(lines[i]); i++; }
        out.push(mdTable(rows));
        continue;
      }
      if (/^-\s+/.test(l)) {
        var items = [];
        while (i < lines.length && /^-\s+/.test(lines[i])) { items.push('<li>' + inline(lines[i].replace(/^-\s+/, '')) + '</li>'); i++; }
        out.push('<ul>' + items.join('') + '</ul>');
        continue;
      }
      if (!l.trim()) { i++; continue; }
      out.push('<p>' + inline(l) + '</p>');
      i++;
    }
    return out.join('');
  }

  /* ---------------- 状态映射：点 + 文字 ---------------- */
  function turnState(status) {
    if (status === 'done') return st('ok', '已完成');
    if (status === 'waiting') return st('wait', '等待你确认');
    if (status === 'rejected') return st('off', '已拒绝');
    return st('live', '执行中');
  }
  function stepState(status) {
    if (status === 'ok') return st('ok', '成功');
    if (status === 'fail') return st('fail', '失败');
    if (status === 'running') return st('live', '执行中');
    return st('wait', '等待');
  }
  function opState(result) {
    if (result === 'ok') return st('ok', '成功');
    if (result === 'fail') return st('fail', '失败');
    if (result === 'rejected') return st('off', '已拒绝');
    return st('wait', '待审批');
  }
  function toolIcon(tool) {
    if (tool === 'run_command') return 'terminal-square';
    if (tool === 'read_file') return 'file-text';
    if (tool === 'write_file') return 'pencil';
    if (tool === 'list_dir') return 'folder-open';
    return 'wrench';
  }

  /* ---------------- 卡片渲染 ---------------- */
  function toolCard(step, turnId, idx) {
    var id = turnId + '-' + idx;
    var summary = (step.args && step.args.command) ? step.args.command : step.target;
    var open = !!openTools[id];
    var cls = step.status === 'fail' ? ' is-fail' : (step.status === 'waiting' ? ' is-wait' : '');
    return '' +
      '<div class="tool-card' + cls + '" data-tool="' + esc(id) + '">' +
        '<button class="tool-head" data-ws="toggle-tool" data-tool="' + esc(id) + '">' +
          icon(toolIcon(step.tool), 16) +
          '<span class="name">' + esc(step.tool) + '</span>' +
          '<span class="target">' + esc(summary) + '</span>' +
          '<span class="spacer"></span>' +
          stepState(step.status) +
          '<span class="dur">' + (step.dur ? step.dur + 'ms' : '—') + '</span>' +
          icon(open ? 'chevron-up' : 'chevron-down', 16) +
        '</button>' +
        '<div class="tool-body"' + (open ? '' : ' hidden') + '>' +
          '<div><div class="seg-title">工具</div>' +
            '<dl class="kv-grid"><dt>名称</dt><dd>' + esc(step.tool) + '</dd><dt>调用方式</dt><dd>SSH · 非交互</dd></dl></div>' +
          '<div><div class="seg-title">目标主机</div>' +
            '<dl class="kv-grid"><dt>主机</dt><dd>' + esc(curHost().name) + '</dd><dt>地址</dt><dd>' + esc(curHost().user) + '@' + esc(curHost().ip) + ':' + esc(curHost().port) + '</dd></dl></div>' +
          '<div><div class="seg-title">参数（JSON）</div><pre class="code-block">' + esc(JSON.stringify(step.args || {}, null, 2)) + '</pre></div>' +
          '<div><div class="seg-title">输出</div><pre class="code-block">' + esc(step.output || '（无输出）') + '</pre></div>' +
        '</div>' +
      '</div>';
  }

  /* 风险表盘：12 个刻度点 + 一道弧，点亮几个刻度 = 风险多高 */
  var RISK_ARC = { '高': 0.94, '中': 0.6, '低': 0.3 };
  var freshApprovals = {};     /* 刚做出决定的那几张卡：只让它们的闸门线播一次合拢动画 */
  var openApprovals = {};      /* 已决议卡片里展开了细节的 */

  function riskDial(riskLv, riskKind) {
    var on = Math.max(1, Math.round((RISK_ARC[riskLv] || 0.6) * 12));
    var ticks = '';
    for (var i = 0; i < 12; i++) {
      var ang = (i / 12) * Math.PI * 2 - Math.PI / 2;
      ticks += '<circle class="ap-tick' + (i < on ? ' is-on' : '') + '" cx="' + (26 + Math.cos(ang) * 23.4).toFixed(2) +
        '" cy="' + (26 + Math.sin(ang) * 23.4).toFixed(2) + '" r="0.95"/>';
    }
    return '<div class="ap-ring" data-risk="' + riskKind + '" style="--risk:' + (RISK_ARC[riskLv] || 0.6) + '" aria-hidden="true">' +
      '<svg viewBox="0 0 52 52">' +
        '<circle class="ap-ring-track" cx="26" cy="26" r="19"/>' +
        '<circle class="ap-ring-arc" cx="26" cy="26" r="19" pathLength="1"/>' + ticks +
      '</svg>' +
      '<span class="ap-ring-num">' + esc(riskLv || '—') + '</span>' +
    '</div>';
  }

  function fact(k, v, d) {
    return '<div class="ap-fact"><span class="k">' + esc(k) + '</span><span class="v">' + esc(v) + '</span>' +
      (d ? '<span class="d">' + esc(d) + '</span>' : '') + '</div>';
  }

  function approvalCard(a, turn, inTray) {
    var pending = a.state === 'pending';
    var h = DB.getHost(a.hostId);
    var riskLv = String(a.risk || '').charAt(0);
    var riskKind = riskLv === '高' ? 'high' : (riskLv === '低' ? 'low' : 'mid');
    var allowed = a.state === 'allowed' || a.state === 'allowed-session';
    var stateHtml = pending
      ? st('wait', '等待审批')
      : (a.state === 'rejected' ? st('off', '已拒绝 · 未执行') : st('ok', a.state === 'allowed-session' ? '已允许 · 本会话记住' : '已允许'));

    var diff = '';
    if (a.diff) {
      diff = '<div class="ap-diff">' +
        '<div class="ap-diff-file">' + esc(a.diff.file) + '</div>' +
        '<div class="ap-diff-row is-del"><span class="sign">−</span><code>' + esc(a.diff.before) + '</code></div>' +
        '<div class="ap-diff-row is-add"><span class="sign">+</span><code>' + esc(a.diff.after) + '</code></div>' +
      '</div>';
    }

    var paths = a.impact && a.impact.length ? a.impact : [a.path];
    var facts = '<div class="ap-facts">' +
      fact('目标主机', h.name, h.user + '@' + h.ip + ':' + h.port) +
      fact('影响路径', paths[0], paths.length > 1 ? '另影响 ' + paths.slice(1).join('、') : '仅此一处') +
      fact('风险等级', a.risk || '—', riskLv === '高' ? '执行后无法自动还原' : '原配置已备份，可还原') +
    '</div>' +
    '<div class="ap-reason"><span class="k">变更原因</span><span class="v">' + esc(a.reason || '—') + '</span></div>';

    /* 已决议：收成一行摘要，变更细节默认收起——历史不该占满对话 */
    if (!pending) {
      var open = !!openApprovals[a.id];
      return '<div class="approval is-resolved ' + (allowed ? 'is-allowed' : 'is-rejected') +
        (freshApprovals[a.id] ? ' is-fresh' : '') + '" data-approval="' + esc(a.id) + '">' +
        '<button class="ap-sum" data-ws="toggle-approval" data-id="' + esc(a.id) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
          icon('terminal-square', 16) +
          '<span class="nm">' + esc(a.tool) + '</span>' +
          '<span class="tx">' + esc(a.command) + '</span>' +
          '<span class="spacer"></span>' +
          stateHtml +
          icon(open ? 'chevron-up' : 'chevron-down', 16) +
        '</button>' +
        '<div class="ap-more"' + (open ? '' : ' hidden') + '>' + diff + facts + '</div>' +
      '</div>';
    }

    var head = '<div class="ap-top">' +
      riskDial(riskLv, riskKind) +
      '<div class="ap-head">' +
        '<div class="ap-title">等待审批<span class="mono">' + esc(a.tool) + '</span></div>' +
        '<div class="ap-sub">AI 要在 ' + esc(h.name) + ' 上执行一条命令，你确认后才会继续</div>' +
      '</div>' +
      '<span class="spacer"></span>' +
      '<div class="ap-mascot" data-mascot="waiting"></div>' +
      stateHtml +
    '</div>';

    var cmd = '<div class="ap-cmd"><span class="ps">$</span><code>' + esc(a.command) + '</code></div>';

    var foot = '<div class="ap-foot">' +
      '<button class="btn btn-danger btn-sm" data-ws="approve" data-id="' + esc(a.id) + '" data-decision="deny">' +
        icon('ban', 16) + '拒绝<span class="kbd">Esc</span></button>' +
      '<span class="ap-hint">拒绝后不会执行任何操作</span>' +
      '<span class="spacer"></span>' +
      '<button class="btn btn-ghost btn-sm" data-ws="approve" data-id="' + esc(a.id) + '" data-decision="session">' +
        '本会话记住<span class="kbd">⌘⏎</span></button>' +
      '<button class="btn btn-primary btn-sm" data-ws="approve" data-id="' + esc(a.id) + '" data-decision="once">' +
        icon('check', 16) + '允许一次<span class="kbd">⏎</span></button>' +
    '</div>';

    return '<div class="approval is-pending" data-approval="' + esc(a.id) + '">' + head + cmd + diff + facts + foot + '</div>';
  }

  /* 审批决定：点按钮和按快捷键走同一条路 */
  var deciding = {};
  function decide(id, dec) {
    if (deciding[id]) return;
    deciding[id] = true;
    api.approve(id, dec).then(function () {
      delete deciding[id];
      freshApprovals[id] = true;
      AYE.toast(dec === 'deny' ? '已拒绝，命令未执行' : (dec === 'session' ? '已允许，本会话不再逐条询问' : '已允许，命令已执行'),
        dec === 'deny' ? '' : 'ok');
      renderChat();
      renderTray();
      renderPlan();
      loadLogs();
      freshApprovals = {};
    });
  }

  function askCard(ask, turn) {
    var pending = ask.state === 'pending';
    var picked = askPick[turn.id];
    var head = '<div class="ask-head">' + icon('help-circle', 16) + '<span>需要你确认</span>' +
      '<span class="spacer"></span><span class="chip">回合 ' + esc(turn.startedAt || '') + '</span></div>';
    var opts = ask.options.map(function (o, i) {
      var checked = pending ? (picked === i) : (ask.chosen === i);
      return '<button class="ask-opt" role="radio" aria-checked="' + (checked ? 'true' : 'false') + '"' +
        (pending ? ' data-ws="ask-pick" data-turn="' + esc(turn.id) + '" data-opt="' + i + '"' : ' disabled') + '>' +
        icon(checked ? 'circle-dot' : 'circle', 16) + '<span>' + esc(o) + '</span></button>';
    }).join('');
    var foot = pending
      ? '<div class="ask-foot"><span class="field-hint">选择后 agent 才会继续执行</span><span class="spacer"></span>' +
        '<button class="btn btn-primary btn-sm" data-ws="ask-submit" data-turn="' + esc(turn.id) + '"' + (picked == null ? ' disabled' : '') + '>确认选择</button></div>'
      : '<div class="ask-foot">' + st('ok', '已回答') + '<span class="field-hint">' + esc(ask.options[ask.chosen] || '') + '</span></div>';
    return '<div class="ask" data-ask="' + esc(turn.id) + '">' + head +
      '<div class="ask-body"><p>' + esc(ask.question) + '</p>' + opts + '</div>' + foot + '</div>';
  }

  function turnHTML(turn, idx, arr) {
    var tools = turn.steps.filter(function (s) { return s.kind === 'tool'; });
    var asks = turn.steps.filter(function (s) { return s.kind === 'ask'; });
    var pendingApprovals = (turn.approvals || []).filter(function (a) { return a.state === 'pending'; });
    var resolved = (turn.approvals || []).filter(function (a) { return a.state !== 'pending'; });
    /* 只有最后一个回合带吉祥物：它在等你，或者刚干完活 */
    var isLast = !!arr && idx === arr.length - 1;
    var face = turn.status === 'waiting' ? 'waiting' : (turn.status === 'done' ? 'success' : (turn.status === 'rejected' ? 'paused' : 'working'));

    var html = '<div class="turn" data-turn="' + esc(turn.id) + '">' +
      '<div class="turn-head">' + (isLast ? '<span class="turn-mascot" data-mascot="' + face + '"></span>' : '') +
      '<i class="dot ' + (turn.status === 'done' ? 'is-ok' : (turn.status === 'rejected' ? 'is-off' : 'is-wait')) + '"></i>' +
      '<span>回合 ' + (idx + 1) + ' · ' + esc(turn.startedAt || '') + '</span>' + turnState(turn.status) + '</div>' +
      '<div class="msg-user">' + esc(turn.userText) + '</div>';

    tools.forEach(function (st, i) { html += toolCard(st, turn.id, i); });
    asks.forEach(function (st) { html += askCard(st, turn); });

    if (pendingApprovals.length) {
      html += '<div class="ref-row">' + icon('shield-alert', 16) +
        '<span class="tx">' + pendingApprovals.length + ' 条操作等待审批：<code>' + esc(pendingApprovals[0].command) + '</code></span>' +
        '<span class="spacer"></span>' +
        '<button class="btn btn-ghost btn-sm" data-ws="goto-tray">查看待办</button></div>';
    }
    resolved.forEach(function (a) { html += approvalCard(a, turn, false); });

    if (turn.answerMarkdown) html += '<div class="msg-agent md">' + md(turn.answerMarkdown) + '</div>';
    html += '</div>';
    return html;
  }

  function emptyState() {
    var s = curSession();
    var h = DB.getHost(s.hostId);
    return '<div class="empty is-hero" style="margin:auto">' +
      '<div class="chat-mascot" data-mascot="idle"></div>' +
      '<div class="t">这个会话还没有回合</div>' +
      '<div class="d">ORBIT 会在 ' + esc(h.name) + ' 上执行命令、读写文件，并把写操作交给你审批。</div>' +
      '<div class="sg-grid">' + DB.suggestions.map(function (sg) {
        return '<button class="sg-card" data-ws="suggest" data-text="' + esc(sg.text) + '">' +
          '<span class="top"><span class="tile">' + icon(sg.icon, 16) + '</span>' +
          '<span class="go">' + icon('arrow-up-right', 14) + '</span></span>' +
          '<span class="sg-t">' + esc(sg.t) + '</span>' +
          '<span class="sg-d">' + esc(sg.d) + '</span></button>';
      }).join('') + '</div></div>';
  }

  /* ---------------- 吉祥物：重渲染后自动挂到新的 [data-mascot] 槽位 ----------------
     引擎每帧都在增删 SVG 子节点，会不停触发观察器；所以这里做 120ms 去抖，只在真的出现新槽位时才扫。 */
  var mascotInsts = [];
  var mascotTimer = 0;
  function mountMascotsNow() {
    if (!window.AyeMascot) return;
    var nodes = document.querySelectorAll('[data-mascot]:not([data-mounted])');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      el.setAttribute('data-mounted', '');
      try {
        mascotInsts.push(window.AyeMascot.mount(el, { state: el.getAttribute('data-mascot'), size: el.offsetWidth || 48 }));
      } catch (e) { /* 吉祥物不可用时保持留空，不影响主流程 */ }
    }
    if (mascotInsts.length > 12) {
      mascotInsts.splice(0, mascotInsts.length - 12).forEach(function (m) { try { m.destroy(); } catch (e) { /* 忽略 */ } });
    }
  }
  function mountMascots() {
    if (mascotTimer) return;
    mascotTimer = setTimeout(function () { mascotTimer = 0; mountMascotsNow(); }, 120);
  }
  if (window.MutationObserver) {
    new MutationObserver(mountMascots).observe(document.body, { childList: true, subtree: true });
  }

  /* ---------------- 渲染：对话 / 待办 / 计划 ---------------- */
  function renderChat() {
    var s = curSession();
    $('#chatTitle').textContent = s.title;
    $('#chatMeta').textContent = DB.getHost(s.hostId).name + ' · ' + s.turns.length + ' 个回合 · ' + (s.mode === 'auto' ? '全自动' : '写确认');
    if (!s.turns.length) { chatScroll.innerHTML = emptyState(); return; }
    chatScroll.innerHTML = s.turns.map(turnHTML).join('');
    scrollBottom();
  }

  function pendingItems() {
    var s = curSession();
    var items = [];
    s.turns.forEach(function (t) {
      (t.approvals || []).forEach(function (a) {
        if (a.state === 'pending') items.push({ type: 'approval', turn: t, a: a });
      });
      t.steps.forEach(function (st) {
        if (st.kind === 'ask' && st.state === 'pending') items.push({ type: 'ask', turn: t, st: st });
      });
    });
    return items;
  }

  function renderTray() {
    var items = pendingItems();
    if (!items.length) { tray.hidden = true; return; }
    tray.hidden = false;
    var ap = items.filter(function (i) { return i.type === 'approval'; }).length;
    var ak = items.length - ap;
    $('#trayCount').textContent = items.length + ' 项';
    $('#trayHint').textContent = (ap ? ap + ' 条审批' : '') + (ap && ak ? ' · ' : '') + (ak ? ak + ' 个问询' : '') + ' · 点此折叠';
    trayBody.innerHTML = items.map(function (it) {
      return it.type === 'approval' ? approvalCard(it.a, it.turn, true) : askCard(it.st, it.turn);
    }).join('');
    tray.classList.toggle('is-collapsed', trayCollapsed);
  }

  function lastTurnWithPlan() {
    var s = curSession();
    for (var i = s.turns.length - 1; i >= 0; i--) {
      var t = s.turns[i];
      if (t.steps.some(function (st) { return st.kind === 'plan'; })) return t;
    }
    return null;
  }

  function renderPlan() {
    var s = curSession();
    var t = lastTurnWithPlan();
    var dotsEl = $('#planDots');
    if (!t) {
      planBody.innerHTML = '<div class="empty">' + icon('list-todo', 24) +
        '<div class="d">agent 生成计划后会出现在这里，不再塞进聊天气泡。</div></div>';
      planFoot.textContent = '暂无计划';
      if (dotsEl) dotsEl.innerHTML = '';
      return;
    }
    var plan = t.steps.filter(function (st) { return st.kind === 'plan'; })[0];
    var done = plan.items.filter(function (i) { return i.st === 'done'; }).length;
    /* 一步一个点：完成=实心，进行=强调色呼吸，未开始=淡点 */
    if (dotsEl) {
      dotsEl.innerHTML = plan.items.map(function (it) {
        return '<i class="' + (it.st === 'done' ? 'is-on' : (it.st === 'active' ? 'is-now' : '')) + '"></i>';
      }).join('');
    }
    planBody.innerHTML = '<div class="plan-step done"><span class="st">' + icon('flag', 16) + '</span>' +
      '<span class="tx">回合 ' + esc(t.startedAt || '') + ' · ' + esc(t.userText.slice(0, 18)) + '…</span></div>' +
      plan.items.map(function (it) {
        var ic = it.st === 'done' ? 'check-circle' : (it.st === 'active' ? 'loader' : 'circle');
        return '<div class="plan-step ' + it.st + '"><span class="st">' +
          icon(ic, 16, it.st === 'active' ? 'spin' : '') + '</span><span class="tx">' + esc(it.tx) + '</span></div>';
      }).join('');
    planFoot.innerHTML = '<span class="big">' + done + ' / ' + plan.items.length + '</span><span>已完成 · 共 ' + s.turns.length + ' 个回合</span>';
  }

  function renderAll() {
    renderChat();
    renderTray();
    renderPlan();
    renderTerm();
    loadLogs();
    if (filesState.loaded) loadFiles(filesState.path);
  }

  /* ---------------- bench：页签 ---------------- */
  function switchTab(name) {
    $$('[data-bench-tab]').forEach(function (b) {
      b.setAttribute('aria-selected', b.getAttribute('data-bench-tab') === name ? 'true' : 'false');
    });
    $$('[data-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== name; });
    if (name === 'files' && !filesState.loaded) loadFiles(filesState.path);
    if (name === 'logs') loadLogs();
  }

  /* ---------------- bench：终端 ---------------- */
  function renderTerm() {
    var h = curHost();
    $('#termPrompt').textContent = h.user + '@' + h.name + ':~#';
    termEl.innerHTML = termLines.map(function (l) {
      var cls = l.kind === 'cmd' ? 'cmd' : (l.kind === 'err' ? 'err' : 'out');
      var text = l.kind === 'cmd' ? '<span class="ps">' + esc(h.user + '@' + h.name + ':~#') + '</span> ' + esc(l.text) : esc(l.text);
      return '<div class="term-line ' + cls + '"><span class="ts">' + esc(l.t || '') + '</span><span>' + text + '</span></div>';
    }).join('');
    termEl.scrollTop = termEl.scrollHeight;
  }

  function renderTermQuick() {
    $('#termQuick').innerHTML = ['uptime', 'free -h', 'df -h', 'nproc', 'systemctl --failed', 'date'].map(function (c) {
      return '<button class="chip" data-ws="term-quick" data-cmd="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');
  }

  function runTerm(cmd) {
    cmd = String(cmd || '').trim();
    if (!cmd) return;
    termLines.push({ t: nowStr(), kind: 'cmd', text: cmd });
    renderTerm();
    api.runCommand(curSession().id, cmd).then(function (res) {
      if (res.code !== 0) {
        termLines.push({ t: nowStr(), kind: 'err', text: res.message || '执行失败' });
      } else if (res.data.text) {
        termLines.push({ t: nowStr(), kind: res.data.kind, text: res.data.text });
      } else {
        termLines.push({ t: nowStr(), kind: 'out', text: '（无输出，exit ' + res.data.exit + '）' });
      }
      renderTerm();
    });
  }

  /* ---------------- bench：文件 ---------------- */
  function loadFiles(path) {
    filesState.path = path;
    filesState.loading = true;
    filesState.error = null;
    filesState.loaded = true;
    renderFiles();
    api.listFiles(curSession().id, path).then(function (res) {
      filesState.loading = false;
      if (res.code !== 0) { filesState.error = res.message; filesState.list = []; }
      else filesState.list = res.data;
      renderFiles();
    });
  }

  function renderCrumbs() {
    var parts = filesState.path.split('/').filter(Boolean);
    var html = '<button data-ws="files-nav" data-path="/">/</button>';
    var acc = '';
    parts.forEach(function (p, i) {
      acc += '/' + p;
      html += '<span class="sep">/</span><button data-ws="files-nav" data-path="' + esc(acc) + '">' + esc(p) + '</button>';
    });
    $('#crumbs').innerHTML = html;
  }

  function renderFiles() {
    renderCrumbs();
    if (filesState.loading) {
      ftEl.innerHTML = '<div style="padding:12px;display:flex;flex-direction:column;gap:8px">' +
        [0, 1, 2, 3, 4, 5].map(function () { return '<div class="skeleton" style="height:28px"></div>'; }).join('') + '</div>';
      return;
    }
    if (filesState.error) {
      ftEl.innerHTML = '<div class="empty">' + icon('circle-alert', 24) +
        '<div class="t">读取目录失败</div><div class="d">' + esc(filesState.error) + '</div>' +
        '<button class="btn btn-ghost btn-sm" data-ws="files-refresh">' + icon('refresh-cw', 16) + '重试</button></div>';
      return;
    }
    var list = filesState.list || [];
    if (!list.length) {
      ftEl.innerHTML = '<div class="empty">' + icon('folder-open', 24) +
        '<div class="t">空目录</div><div class="d">可以在这里新建目录或上传文件。</div>' +
        '<button class="btn btn-ghost btn-sm" data-ws="files-mkdir">' + icon('folder-plus', 16) + '新建目录</button></div>';
      return;
    }
    var sorted = list.slice().sort(function (a, b) {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    ftEl.innerHTML = sorted.map(function (f) {
      var p = DB.joinPath(filesState.path, f.name);
      return '<div class="ft-row' + (f.type === 'dir' ? ' is-dir' : '') + '" data-ws="files-open" data-path="' + esc(p) + '" data-type="' + esc(f.type) + '" data-name="' + esc(f.name) + '">' +
        icon(f.type === 'dir' ? 'folder' : (/\.(json|conf|service)$/.test(f.name) ? 'file-code' : 'file-text'), 16) +
        '<span class="nm">' + esc(f.name) + '</span>' +
        '<span class="sz">' + esc(f.size || '—') + '</span>' +
        '<span class="pm">' + esc(f.perm || '') + '</span>' +
        '<span class="mt">' + esc(f.mtime || '') + '</span></div>';
    }).join('');
  }

  function renderUploads() {
    var box = $('#uploadQ');
    if (!uploads.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = uploads.map(function (u, i) {
      return '<div class="up-row"><div class="top">' + icon('upload', 16) +
        '<span class="nm">' + esc(u.name) + '</span>' +
        '<span class="pc">' + (u.done ? '完成' : u.p + '%') + '</span>' +
        (u.done ? '' : '<button class="icon-btn" data-ws="upload-cancel" data-i="' + i + '" title="取消">' + icon('x', 16) + '</button>') +
        '</div><div class="progress' + (u.done ? ' ok' : '') + '"><i style="width:' + u.p + '%"></i></div></div>';
    }).join('');
  }

  /* ---------------- bench：日志（作用域 = 当前会话） ---------------- */
  function loadLogs() {
    var s = curSession();
    logState.loading = true;
    api.listOps({ sessionId: s.id, result: logState.filter, pageSize: 50 }).then(function (res) {
      logState.loading = false;
      if (res.code !== 0) { logState.items = []; logState.total = 0; }
      else { logState.items = res.data.items; logState.total = res.data.total; }
      $('#logCnt').textContent = String(DB.opsOf(s.id).length);
      renderLogs();
    });
  }

  /* 日志面板顶部的点阵：一次执行一个点，新的在右。形状区分结果，不靠红绿 */
  function renderLogStrip() {
    var el = $('#logStrip');
    if (!el) return;
    var all = DB.opsOf(curSession().id);
    if (!all.length) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    var ok = 0, fail = 0, wait = 0, rej = 0;
    var cells = [];
    var pad = Math.max(0, 48 - all.length);
    for (var i = 0; i < pad; i++) cells.push('<i class="is-off"></i>');
    all.forEach(function (o) {
      if (o.result === 'ok') { ok++; cells.push('<i class="is-ok"></i>'); }
      else if (o.result === 'fail') { fail++; cells.push('<i class="is-fail"></i>'); }
      else if (o.result === 'running') { wait++; cells.push('<i class="is-wait"></i>'); }
      else { rej++; cells.push('<i class="is-off"></i>'); }
    });
    el.innerHTML = '<div class="hd"><b>' + all.length + '</b><span>次执行 · 新的在右</span><span class="spacer"></span>' +
      '<span class="dm-legend">' +
        '<span><i class="is-ok"></i>成功 ' + ok + '</span>' +
        '<span><i class="is-fail"></i>失败 ' + fail + '</span>' +
        (wait ? '<span><i class="is-wait"></i>待审批 ' + wait + '</span>' : '') +
        (rej ? '<span><i class="is-off"></i>已拒绝 ' + rej + '</span>' : '') +
      '</span></div>' +
      '<div class="dm-grid" style="--cols:24" role="img" aria-label="最近 ' + all.length + ' 次执行的结果分布">' + cells.join('') + '</div>';
  }

  function renderLogs() {
    renderLogStrip();
    if (logState.loading) {
      logList.innerHTML = '<div style="padding:12px;display:flex;flex-direction:column;gap:8px">' +
        [0, 1, 2, 3, 4].map(function () { return '<div class="skeleton" style="height:30px"></div>'; }).join('') + '</div>';
      return;
    }
    if (!logState.items.length) {
      logList.innerHTML = '<div class="empty">' + icon('scroll-text', 24) +
        '<div class="t">没有匹配的操作</div><div class="d">当前筛选条件下这个会话没有记录。</div>' +
        '<button class="btn btn-ghost btn-sm" data-ws="log-reset">显示全部</button></div>';
      return;
    }
    logList.innerHTML = logState.items.map(function (o) {
      var open = !!logState.open[o.id];
      return '<div class="log-row"><button class="log-head" data-ws="log-toggle" data-id="' + esc(o.id) + '">' +
        '<span class="ts">' + esc(o.ts) + '</span>' +
        '<span class="tl">' + esc(o.tool) + '</span>' +
        '<span class="tg">' + esc(o.target) + '</span>' +
        opState(o.result) +
        '<span class="ex">' + (o.exit == null ? '—' : 'exit ' + o.exit) + '</span></button>' +
        '<div class="log-body"' + (open ? '' : ' hidden') + '>' +
          '<dl class="kv-grid"><dt>主机</dt><dd>' + esc(DB.getHost(o.hostId).name) + '</dd>' +
          '<dt>审批</dt><dd>' + esc(o.approval) + '</dd>' +
          '<dt>会话</dt><dd>' + esc(DB.getSession(o.sessionId).title) + '</dd></dl>' +
          '<div><div class="seg-title">输出</div><pre class="code-block">' + esc(o.output) + '</pre></div>' +
        '</div></div>';
    }).join('');
  }

  /* ---------------- 模态框 ---------------- */
  var modalEl = null;
  function openModal(opt) {
    closeModal();
    var scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = '<div class="modal' + (opt.wide ? ' is-wide' : '') + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><div class="modal-title">' + icon(opt.icon || 'info', 16) + esc(opt.title) + '</div>' +
      '<span class="spacer"></span><button class="icon-btn" data-ws="modal-close" aria-label="关闭">' + icon('x', 16) + '</button></div>' +
      '<div class="modal-body">' + opt.body + '</div>' +
      (opt.foot ? '<div class="modal-foot">' + opt.foot + '</div>' : '') + '</div>';
    document.body.appendChild(scrim);
    modalEl = scrim;
    scrim.addEventListener('mousedown', function (e) { if (e.target === scrim) closeModal(); });
    if (opt.onMount) opt.onMount(scrim);
    var focusable = scrim.querySelector('input, textarea, button.btn-primary');
    if (focusable) focusable.focus();
  }
  function closeModal() {
    if (modalEl && modalEl.parentNode) modalEl.parentNode.removeChild(modalEl);
    modalEl = null;
  }

  /* ---------------- 文件：编辑器 / 新建目录 / 上传 / 删除 ---------------- */
  function openEditor(path) {
    openModal({
      title: path, icon: 'file-code', wide: true,
      body: '<div class="skeleton" style="height:280px"></div>',
      foot: '<span class="left" id="editorState">读取中…</span>' +
        '<button class="btn btn-ghost btn-sm" data-ws="modal-close">取消</button>' +
        '<button class="btn btn-primary btn-sm" data-ws="editor-save" data-path="' + esc(path) + '" disabled>保存</button>',
      onMount: function (scrim) {
        api.readFile(curSession().id, path).then(function (res) {
          var body = $('.modal-body', scrim);
          var text = res.code === 0 ? res.data : (res.message || '读取失败');
          body.innerHTML = '<textarea class="textarea mono" id="editorArea" rows="18" spellcheck="false">' + esc(text) + '</textarea>';
          $('#editorState').textContent = '已读取 · ' + text.length + ' 字符';
          var save = $('[data-ws="editor-save"]', scrim);
          save.disabled = false;
          var area = $('#editorArea', scrim);
          area.addEventListener('input', function () { $('#editorState').textContent = '已修改 · 未保存'; });
        });
      }
    });
  }

  function openMkdir() {
    openModal({
      title: '新建目录', icon: 'folder-plus',
      body: '<div class="field"><label class="field-label" for="mkdirName">目录名</label>' +
        '<input class="input mono" id="mkdirName" placeholder="例如 backup-20261208" autocomplete="off">' +
        '<div class="field-hint">将创建在 ' + esc(filesState.path) + ' 下</div>' +
        '<div class="field-err" id="mkdirErr" hidden></div></div>',
      foot: '<button class="btn btn-ghost btn-sm" data-ws="modal-close">取消</button>' +
        '<button class="btn btn-primary btn-sm" data-ws="mkdir-submit">创建</button>'
    });
  }

  function openUploadPicker() {
    var demo = ['release-notes.md', 'nginx-tuning.conf', 'backup-20261208.tar.gz'];
    openModal({
      title: '上传到 ' + filesState.path, icon: 'upload',
      body: '<div class="field-hint" style="margin-bottom:8px">演示：选择预置文件模拟 SFTP 上传（真实接入后换成系统文件选择器）。</div>' +
        '<div class="ds-col">' + demo.map(function (n, i) {
          return '<label class="ask-opt" style="cursor:pointer"><input type="checkbox" class="up-pick" value="' + esc(n) + '"' + (i === 0 ? ' checked' : '') + '>' +
            '<span>' + esc(n) + '</span></label>';
        }).join('') + '</div>',
      foot: '<button class="btn btn-ghost btn-sm" data-ws="modal-close">取消</button>' +
        '<button class="btn btn-primary btn-sm" data-ws="upload-start">开始上传</button>'
    });
  }

  function startUploads(names) {
    closeModal();
    names.forEach(function (n) {
      var item = { name: n, p: 0, done: false };
      uploads.push(item);
      api.uploadFile(curSession().id, filesState.path, n, function (p) {
        item.p = p;
        if (p >= 100) { item.done = true; AYE.toast(n + ' 上传完成', 'ok'); loadFiles(filesState.path); }
        renderUploads();
      });
    });
    renderUploads();
  }

  function confirmDelete(path, name) {
    openModal({
      title: '删除 ' + name, icon: 'trash-2',
      body: '<p>将从远端删除 <code>' + esc(path) + '</code>，该操作不可撤销。</p>' +
        '<div class="field-hint" style="margin-top:8px">真实接入后这里会走审批流（写确认模式下需要你确认）。</div>',
      foot: '<button class="btn btn-ghost btn-sm" data-ws="modal-close">取消</button>' +
        '<button class="btn btn-danger btn-sm" data-ws="delete-confirm" data-path="' + esc(path) + '">删除</button>'
    });
  }

  /* ---------------- 右键菜单 ---------------- */
  var ctxEl = null;
  function closeCtx() { if (ctxEl && ctxEl.parentNode) ctxEl.parentNode.removeChild(ctxEl); ctxEl = null; }
  function openCtx(x, y, path, type, name) {
    closeCtx();
    var el = document.createElement('div');
    el.className = 'pop';
    el.style.position = 'fixed';
    el.innerHTML =
      '<button class="pop-item" data-ws="ctx-open" data-path="' + esc(path) + '" data-type="' + esc(type) + '">' + icon('folder-open', 16) + '打开</button>' +
      '<button class="pop-item" data-ws="ctx-copy" data-path="' + esc(path) + '">' + icon('copy', 16) + '复制路径</button>' +
      '<button class="pop-item" data-ws="ctx-download" data-path="' + esc(path) + '">' + icon('download', 16) + '下载到本地</button>' +
      '<div class="pop-sep"></div>' +
      '<button class="pop-item is-danger" data-ws="ctx-delete" data-path="' + esc(path) + '" data-name="' + esc(name) + '">' + icon('trash-2', 16) + '删除</button>';
    document.body.appendChild(el);
    el.style.left = Math.min(x, window.innerWidth - el.offsetWidth - 8) + 'px';
    el.style.top = Math.min(y, window.innerHeight - el.offsetHeight - 8) + 'px';
    ctxEl = el;
  }

  /* ---------------- 发送与流式 ---------------- */
  function setBusy(b) {
    stream.busy = b;
    $('#btnSend').disabled = b;
    $('#btnStop').hidden = !b;
    $('#composerInput').disabled = b;
    var box = $('.composer-box');
    if (box) box.classList.toggle('is-busy', b);
    if (window.FX) FX.scan();
  }

  function streamAnswer(turn, el) {
    var answer = $('.msg-agent', el);
    if (!answer) { finishStream(); return; }
    answer.hidden = false;
    var src = turn.answerMarkdown || '';
    var n = 0;
    function tick() {
      n += 6;
      answer.innerHTML = md(src.slice(0, n)) + (n < src.length ? '<span class="cursor"></span>' : '');
      scrollBottom();
      if (n < src.length) { stream.timer = setTimeout(tick, 26); return; }
      finishStream();
    }
    tick();
  }

  function animateTurn(turn) {
    var el = $('[data-turn="' + turn.id + '"]', chatScroll);
    if (!el) { finishStream(); return; }
    var cards = $$('.tool-card', el);
    var answer = $('.msg-agent', el);
    cards.forEach(function (c) { c.hidden = true; });
    if (answer) answer.hidden = true;
    /* 工具卡一张张揭晓期间，先让点阵球替 AI 占位 */
    var think = document.createElement('div');
    think.className = 'thinking';
    think.innerHTML = '<span class="dm-blob" style="--dm:28px"><i></i></span><span>ORBIT 正在执行…</span>';
    el.appendChild(think);
    scrollBottom();
    var i = 0;
    function next() {
      if (i < cards.length) {
        cards[i].hidden = false;
        i++;
        scrollBottom();
        stream.timer = setTimeout(next, 380);
        return;
      }
      if (think.parentNode) think.parentNode.removeChild(think);
      streamAnswer(turn, el);
    }
    next();
  }

  function finishStream() {
    clearTimeout(stream.timer);
    setBusy(false);
    renderTray();
    renderPlan();
    if (pendingItems().length) AYE.toast('有 ' + pendingItems().length + ' 项待办等待你确认', 'danger', 3600);
  }

  function send(text) {
    text = String(text || '').trim();
    if (!text) { AYE.toast('请先输入内容', 'danger'); $('#composerInput').focus(); return; }
    if (stream.busy) return;
    var s = curSession();
    $('#composerInput').value = '';
    setBusy(true);
    api.askAgent(s.id, text).then(function (res) {
      if (res.code !== 0) { AYE.toast(res.message || '发送失败', 'danger'); setBusy(false); return; }
      AYE.renderSessions();
      renderChat();
      renderPlan();
      animateTurn(res.data);
    });
  }

  /* ---------------- 事件 ---------------- */
  function onClick(e) {
    var t = e.target.closest('[data-ws]');
    if (!t) { if (ctxEl && !e.target.closest('.pop')) closeCtx(); return; }
    var act = t.getAttribute('data-ws');

    switch (act) {
      case 'send': send($('#composerInput').value); break;
      case 'stop':
        clearTimeout(stream.timer);
        setBusy(false);
        AYE.toast('已停止生成', '');
        break;
      case 'suggest':
        $('#composerInput').value = t.getAttribute('data-text');
        send(t.getAttribute('data-text'));
        break;
      case 'attach': AYE.toast('附件上传在阶段 2 的输入区扩展里实现', ''); break;
      case 'toggle-plan':
        AYE.state.planOpen = !AYE.state.planOpen;
        AYE.save();
        planRail.hidden = !AYE.state.planOpen;
        $('#btnPlan').classList.toggle('is-on', AYE.state.planOpen);
        break;
      case 'scroll-bottom': scrollBottom(); break;
      case 'reset-session': AYE.toast('已重置演示数据', 'ok'); setTimeout(function () { location.reload(); }, 300); break;
      case 'toggle-tray':
        trayCollapsed = !trayCollapsed;
        tray.classList.toggle('is-collapsed', trayCollapsed);
        break;
      case 'goto-tray':
        trayCollapsed = false;
        tray.classList.remove('is-collapsed');
        tray.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        break;
      case 'toggle-tool':
        var id = t.getAttribute('data-tool');
        openTools[id] = !openTools[id];
        var card = $('[data-tool="' + id + '"]', chatScroll);
        if (card) {
          var body = $('.tool-body', card);
          body.hidden = !openTools[id];
          t.innerHTML = t.innerHTML.replace(/<svg[^>]*>[\s\S]*?<\/svg>\s*$/, icon(openTools[id] ? 'chevron-up' : 'chevron-down', 16));
        }
        break;
      case 'approve':
        t.disabled = true;
        decide(t.getAttribute('data-id'), t.getAttribute('data-decision'));
        break;
      case 'toggle-approval':
        var apid = t.getAttribute('data-id');
        openApprovals[apid] = !openApprovals[apid];
        renderChat();
        break;
      case 'ask-pick':
        askPick[t.getAttribute('data-turn')] = parseInt(t.getAttribute('data-opt'), 10);
        renderChat();
        renderTray();
        break;
      case 'ask-submit':
        var tid = t.getAttribute('data-turn');
        var opt = askPick[tid];
        if (opt == null) return;
        t.disabled = true;
        api.answerAsk(tid, opt).then(function (res) {
          if (res.code !== 0) { AYE.toast(res.message || '提交失败', 'danger'); return; }
          AYE.toast('已回答，agent 继续执行', 'ok');
          delete askPick[tid];
          renderChat();
          renderTray();
          renderPlan();
        });
        break;
      case 'bench-close':
        AYE.state.benchOpen = false;
        AYE.save();
        AYE.applyBench();
        break;
      case 'term-quick': runTerm(t.getAttribute('data-cmd')); break;
      case 'files-nav': loadFiles(t.getAttribute('data-path')); break;
      case 'files-refresh': loadFiles(filesState.path); break;
      case 'files-mkdir': openMkdir(); break;
      case 'files-upload': openUploadPicker(); break;
      case 'files-open':
        var p = t.getAttribute('data-path');
        if (t.getAttribute('data-type') === 'dir') loadFiles(p);
        else openEditor(p);
        break;
      case 'upload-cancel':
        uploads.splice(parseInt(t.getAttribute('data-i'), 10), 1);
        renderUploads();
        break;
      case 'upload-start':
        var names = $$('.up-pick').filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
        if (!names.length) { AYE.toast('请至少选择一个文件', 'danger'); return; }
        startUploads(names);
        break;
      case 'mkdir-submit':
        var name = $('#mkdirName').value.trim();
        var err = $('#mkdirErr');
        if (!name) { err.hidden = false; err.innerHTML = icon('circle-alert', 16) + '目录名不能为空'; $('#mkdirName').classList.add('is-error'); return; }
        if (/[\/\\\s]/.test(name)) { err.hidden = false; err.innerHTML = icon('circle-alert', 16) + '不能包含空格或路径分隔符'; $('#mkdirName').classList.add('is-error'); return; }
        t.disabled = true;
        t.textContent = '创建中…';
        api.mkdir(curSession().id, DB.joinPath(filesState.path, name)).then(function () {
          closeModal();
          AYE.toast('已创建 ' + name, 'ok');
          loadFiles(filesState.path);
        });
        break;
      case 'editor-save':
        var path = t.getAttribute('data-path');
        var content = $('#editorArea').value;
        t.disabled = true;
        t.textContent = '保存中…';
        api.saveFile(curSession().id, path, content).then(function () {
          closeModal();
          AYE.toast('已保存 ' + path, 'ok');
        });
        break;
      case 'delete-confirm':
        t.disabled = true;
        api.deleteFile(curSession().id, t.getAttribute('data-path')).then(function () {
          closeModal();
          AYE.toast('已删除', 'ok');
          loadFiles(filesState.path);
        });
        break;
      case 'modal-close': closeModal(); break;
      case 'ctx-open':
        closeCtx();
        if (t.getAttribute('data-type') === 'dir') loadFiles(t.getAttribute('data-path'));
        else openEditor(t.getAttribute('data-path'));
        break;
      case 'ctx-copy':
        closeCtx();
        AYE.toast('已复制路径：' + t.getAttribute('data-path'), 'ok');
        break;
      case 'ctx-download':
        closeCtx();
        AYE.toast('已开始下载（演示）', 'ok');
        break;
      case 'ctx-delete':
        closeCtx();
        confirmDelete(t.getAttribute('data-path'), t.getAttribute('data-name'));
        break;
      case 'log-toggle':
        var oid = t.getAttribute('data-id');
        logState.open[oid] = !logState.open[oid];
        renderLogs();
        break;
      case 'log-reset':
        logState.filter = 'all';
        $$('[data-log-filter]').forEach(function (b) {
          b.setAttribute('aria-pressed', b.getAttribute('data-log-filter') === 'all' ? 'true' : 'false');
        });
        loadLogs();
        break;
    }
  }

  function onBenchTab(e) {
    var t = e.target.closest('[data-bench-tab]');
    if (!t) return;
    switchTab(t.getAttribute('data-bench-tab'));
  }

  function onLogFilter(e) {
    var t = e.target.closest('[data-log-filter]');
    if (!t) return;
    logState.filter = t.getAttribute('data-log-filter');
    $$('[data-log-filter]').forEach(function (b) {
      b.setAttribute('aria-pressed', b === t ? 'true' : 'false');
    });
    loadLogs();
  }

  function onContextMenu(e) {
    var row = e.target.closest('.ft-row');
    if (!row) return;
    e.preventDefault();
    openCtx(e.clientX, e.clientY, row.getAttribute('data-path'), row.getAttribute('data-type'), row.getAttribute('data-name'));
  }

  /* 鼠标停在某张待审批卡上（或焦点在卡内）时，快捷键才对它生效——避免误放行 */
  var hoverApproval = null;
  function onHover(e) {
    var card = e.target.closest && e.target.closest('.approval.is-pending');
    hoverApproval = card ? card.getAttribute('data-approval') : null;
  }

  function onKeydown(e) {
    var tag = (e.target && e.target.tagName) || '';
    var inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    /* 先记下 Esc 之前有没有浮层：有的话这次 Esc 只关浮层，不能顺带拒绝一条命令 */
    var hadOverlay = !!(modalEl || ctxEl);
    if (e.key === 'Escape') { closeCtx(); closeModal(); }
    if (e.target.id === 'composerInput' && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send(e.target.value);
      return;
    }
    if (e.target.id === 'termInput' && e.key === 'Enter') {
      e.preventDefault();
      var v = e.target.value;
      e.target.value = '';
      runTerm(v);
      return;
    }
    if (e.target.id === 'mkdirName' && e.key === 'Enter') {
      e.preventDefault();
      var btn = $('[data-ws="mkdir-submit"]');
      if (btn) btn.click();
      return;
    }
    /* 审批快捷键：Enter 允许一次 · ⌘/Ctrl+Enter 本会话记住 · Esc 拒绝 */
    if (inField || hadOverlay) return;
    var pend = document.querySelector('.approval.is-pending');
    if (!pend) return;
    if (!hoverApproval && !pend.contains(document.activeElement)) return;
    var pid = pend.getAttribute('data-approval');
    if (e.key === 'Escape') { e.preventDefault(); decide(pid, 'deny'); }
    else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); decide(pid, 'session'); }
    else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); decide(pid, 'once'); }
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    renderTermQuick();
    renderAll();
    planRail.hidden = !AYE.state.planOpen;
    $('#btnPlan').classList.toggle('is-on', AYE.state.planOpen);

    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('mouseover', onHover);
    document.addEventListener('contextmenu', onContextMenu);
    $('.bench-tabs').addEventListener('click', onBenchTab);
    $('#logFilter').addEventListener('click', onLogFilter);

    /* 输入框聚焦时粒子带低幅度起伏：你在输入 */
    var box = $('.composer-box');
    if (box) {
      box.addEventListener('focusin', function () { box.classList.add('is-focus'); if (window.FX) FX.scan(); });
      box.addEventListener('focusout', function () { box.classList.remove('is-focus'); if (window.FX) FX.scan(); });
    }

    document.addEventListener('aye:session-change', function () {
      logState.open = {};
      filesState.loaded = false;
      filesState.path = '/';
      renderAll();
    });
    document.addEventListener('aye:host-change', function () {
      logState.open = {};
      filesState.loaded = false;
      filesState.path = '/';
      renderAll();
    });
    document.addEventListener('aye:new-session', function () {
      api.createSession(AYE.state.hostId).then(function (res) {
        if (res.code !== 0) { AYE.toast(res.message || '创建失败', 'danger'); return; }
        AYE.state.sessionId = res.data.id;
        AYE.save();
        AYE.renderSessions();
        AYE.renderHostbar();
        logState.open = {};
        filesState.loaded = false;
        filesState.path = '/';
        renderAll();
        AYE.toast('已创建新会话', 'ok');
      });
    });
  }

  init();
})();
