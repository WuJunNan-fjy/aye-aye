/* ==========================================================================
   mobile.js —— 手机形态页面逻辑（对话 / 终端 / 文件 / 日志 / 主机）
   数据来自 mock.js（DB），读写统一走 api.js 桩；状态持久化在 app.js 的 AYE.state
   esc / toast / 主题切换全部复用 app.js，这里不重复实现
   ========================================================================== */
(function () {
  'use strict';

  var esc = AYE.esc;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var DEMO_UPLOADS = ['release-notes.md', 'nginx-tuning.conf', 'backup-20261208.tar.gz'];
  var QUICK_CMDS = ['uptime', 'free -h', 'df -h', 'nproc'];

  var state = {
    tab: 'chat',
    sending: false,
    sheet: null,
    openTools: {},          // 已展开的工具卡
    askPick: {},            // 问询当前选中项
    openApprovals: {},      // 已决议审批卡里展开了细节的
    termLines: DB.termLines.slice(),
    files: { path: '/', loading: false, error: null, list: null, loaded: false },
    logs: { filter: 'all', open: {}, items: [], total: 0, loading: false },
    uploads: [],
    hostBusy: {},           // hostId -> 'connect' | 'disconnect'
    hostErr: {}             // hostId -> 最近一次连接错误
  };
  var filesToken = 0;
  var logsToken = 0;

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
  function scrollBottom(el) { if (el) el.scrollTop = el.scrollHeight; }
  function dotClass(h) {
    return h.state === 'connected' ? 'is-live' : (h.state === 'error' ? 'is-fail' : 'is-off');
  }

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
  function hostState(h) {
    if (h.state === 'connected') return st('live', '已连接 · ' + esc(h.latencyMs) + 'ms');
    if (h.state === 'error') return st('fail', '连接异常');
    return st('off', '未连接');
  }
  function toolIcon(tool) {
    if (tool === 'run_command') return 'terminal-square';
    if (tool === 'read_file') return 'file-text';
    if (tool === 'write_file') return 'pencil';
    if (tool === 'list_dir') return 'folder-open';
    return 'wrench';
  }

  /* ---------------- 顶栏 / 会话条 ---------------- */
  function renderTop() {
    var h = curHost();
    $('#mHostName').textContent = h.name;
    $('#mHostDot').className = 'dot ' + dotClass(h);
  }
  function renderSessBar() {
    var s = curSession();
    $('#mSessTitle').textContent = s.title;
    $('#mSessMeta').textContent = DB.getHost(s.hostId).name + ' · ' + s.turns.length + ' 个回合 · ' + (s.mode === 'auto' ? '全自动' : '写确认');
  }

  /* ---------------- 对话：卡片渲染 ---------------- */
  function pendingApprovals() {
    var items = [];
    curSession().turns.forEach(function (t) {
      (t.approvals || []).forEach(function (a) { if (a.state === 'pending') items.push(a); });
    });
    return items;
  }

  function renderPendingBar() {
    var list = pendingApprovals();
    var bar = $('#mPendingBar');
    if (!list.length) { bar.hidden = true; bar.innerHTML = ''; return; }
    bar.hidden = false;
    bar.innerHTML = icon('shield-alert', 16) +
      '<span class="tx">' + list.length + ' 条操作等待审批：<code>' + esc(list[0].command) + '</code></span>' +
      icon('chevron-right', 16);
  }

  function toolCard(step, turnId, idx) {
    var id = turnId + '-' + idx;
    var summary = (step.args && step.args.command) ? step.args.command : step.target;
    var open = !!state.openTools[id];
    var h = curHost();
    var cls = step.status === 'fail' ? ' is-fail' : (step.status === 'waiting' ? ' is-wait' : '');
    return '' +
      '<div class="tool-card' + cls + '" data-tool="' + esc(id) + '">' +
        '<button class="tool-head" data-m="toggle-tool" data-tool="' + esc(id) + '">' +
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
            '<dl class="kv-grid"><dt>主机</dt><dd>' + esc(h.name) + '</dd><dt>地址</dt><dd>' + esc(h.user) + '@' + esc(h.ip) + ':' + esc(h.port) + '</dd></dl></div>' +
          '<div><div class="seg-title">参数（JSON）</div><pre class="code-block">' + esc(JSON.stringify(step.args || {}, null, 2)) + '</pre></div>' +
          '<div><div class="seg-title">输出</div><pre class="code-block">' + esc(step.output || '（无输出）') + '</pre></div>' +
        '</div>' +
      '</div>';
  }

  /* 风险表盘：12 个刻度点 + 一道弧，点亮几个刻度 = 风险多高（与桌面端同一套结构） */
  var RISK_ARC = { '高': 0.94, '中': 0.6, '低': 0.3 };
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

  function approvalCard(a) {
    var pending = a.state === 'pending';
    var host = DB.getHost(a.hostId);
    var riskLv = String(a.risk || '').charAt(0);
    var riskKind = riskLv === '高' ? 'high' : (riskLv === '低' ? 'low' : 'mid');
    var allowed = a.state === 'allowed' || a.state === 'allowed-session';
    var stateHtml = pending
      ? st('wait', '等待审批')
      : (a.state === 'rejected' ? st('off', '已拒绝 · 未执行') : st('ok', a.state === 'allowed-session' ? '已允许 · 本会话记住' : '已允许'));

    var diff = a.diff
      ? '<div class="ap-diff">' +
          '<div class="ap-diff-file">' + esc(a.diff.file) + '</div>' +
          '<div class="ap-diff-row is-del"><span class="sign">−</span><code>' + esc(a.diff.before) + '</code></div>' +
          '<div class="ap-diff-row is-add"><span class="sign">+</span><code>' + esc(a.diff.after) + '</code></div>' +
        '</div>'
      : '';

    var facts = '<div class="ap-facts">' +
      '<div class="ap-fact"><span class="k">目标主机</span><span class="v">' + esc(host.name) + '</span>' +
        '<span class="d">' + esc(host.user + '@' + host.ip + ':' + host.port) + '</span></div>' +
      '<div class="ap-fact"><span class="k">影响路径</span><span class="v">' + esc(a.path) + '</span></div>' +
      '<div class="ap-fact"><span class="k">风险等级</span><span class="v">' + esc(a.risk) + '</span></div>' +
    '</div>' +
    '<div class="ap-reason"><span class="k">变更原因</span><span class="v">' + esc(a.reason || '—') + '</span></div>';

    if (!pending) {
      var open = !!state.openApprovals[a.id];
      return '<div class="approval is-resolved ' + (allowed ? 'is-allowed' : 'is-rejected') + '" data-approval="' + esc(a.id) + '">' +
        '<button class="ap-sum" data-m="toggle-approval" data-id="' + esc(a.id) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
          icon('terminal-square', 16) +
          '<span class="nm">' + esc(a.tool) + '</span>' +
          '<span class="tx">' + esc(a.command) + '</span>' +
          '<span class="spacer"></span>' + stateHtml +
          icon(open ? 'chevron-up' : 'chevron-down', 16) +
        '</button>' +
        '<div class="ap-more"' + (open ? '' : ' hidden') + '>' + diff + facts + '</div>' +
      '</div>';
    }

    var head = '<div class="ap-top">' +
      riskDial(riskLv, riskKind) +
      '<div class="ap-head">' +
        '<div class="ap-title">等待审批<span class="mono">' + esc(a.tool) + '</span></div>' +
        '<div class="ap-sub">AI 要在 ' + esc(host.name) + ' 上执行一条命令，你确认后才会继续</div>' +
      '</div>' +
      '<span class="spacer"></span>' +
      '<div class="ap-mascot" data-mascot="waiting"></div>' +
    '</div>';

    var cmd = '<div class="ap-cmd"><span class="ps">$</span><code>' + esc(a.command) + '</code></div>';

    var foot = '<div class="ap-foot">' +
      '<button class="btn btn-danger btn-sm" data-m="approve" data-id="' + esc(a.id) + '" data-decision="deny">' + icon('ban', 16) + '拒绝</button>' +
      '<span class="spacer"></span>' +
      '<button class="btn btn-ghost btn-sm" data-m="approve" data-id="' + esc(a.id) + '" data-decision="session">本会话记住</button>' +
      '<button class="btn btn-primary btn-sm" data-m="approve" data-id="' + esc(a.id) + '" data-decision="once">' + icon('check', 16) + '允许一次</button>' +
    '</div>';

    return '<div class="approval is-pending" data-approval="' + esc(a.id) + '">' + head + cmd + diff + facts + foot + '</div>';
  }

  function askCard(ask, turn) {
    var pending = ask.state === 'pending';
    var picked = state.askPick[turn.id];
    var head = '<div class="ask-head">' + icon('help-circle', 16) + '<span>需要你确认</span>' +
      '<span class="spacer"></span><span class="chip">回合 ' + esc(turn.startedAt || '') + '</span></div>';
    var opts = ask.options.map(function (o, i) {
      var checked = pending ? (picked === i) : (ask.chosen === i);
      return '<button class="ask-opt" role="radio" aria-checked="' + (checked ? 'true' : 'false') + '"' +
        (pending ? ' data-m="ask-pick" data-turn="' + esc(turn.id) + '" data-opt="' + i + '"' : ' disabled') + '>' +
        icon(checked ? 'circle-dot' : 'circle', 16) + '<span>' + esc(o) + '</span></button>';
    }).join('');
    var foot = pending
      ? '<div class="ask-foot"><span class="field-hint">选择后 agent 才会继续执行</span><span class="spacer"></span>' +
        '<button class="btn btn-primary btn-sm" data-m="ask-submit" data-turn="' + esc(turn.id) + '"' + (picked == null ? ' disabled' : '') + '>确认选择</button></div>'
      : '<div class="ask-foot">' + st('ok', '已回答') + '<span class="field-hint">' + esc(ask.options[ask.chosen] || '') + '</span></div>';
    return '<div class="ask" data-ask="' + esc(turn.id) + '">' + head +
      '<div class="ask-body"><p>' + esc(ask.question) + '</p>' + opts + '</div>' + foot + '</div>';
  }

  function turnHTML(turn, idx) {
    var html = '<div class="turn" data-turn="' + esc(turn.id) + '">' +
      '<div class="turn-head"><i class="dot ' + (turn.status === 'done' ? 'is-ok' : (turn.status === 'rejected' ? 'is-off' : 'is-wait')) + '"></i>' +
      '<span>回合 ' + (idx + 1) + ' · ' + esc(turn.startedAt || '') + '</span>' + turnState(turn.status) + '</div>' +
      '<div class="msg-user">' + esc(turn.userText) + '</div>';

    turn.steps.filter(function (s) { return s.kind === 'tool'; }).forEach(function (s, i) { html += toolCard(s, turn.id, i); });
    turn.steps.filter(function (s) { return s.kind === 'ask'; }).forEach(function (s) { html += askCard(s, turn); });
    (turn.approvals || []).forEach(function (a) { html += approvalCard(a); });

    if (turn.answerMarkdown) html += '<div class="msg-agent md">' + md(turn.answerMarkdown) + '</div>';
    html += '</div>';
    return html;
  }

  function emptyChat() {
    var s = curSession();
    return '<div class="empty is-hero" style="margin:auto">' +
      '<div class="chat-mascot" data-mascot="idle"></div>' +
      '<div class="t">这个会话还没有回合</div>' +
      '<div class="d">ORBIT 会在 ' + esc(DB.getHost(s.hostId).name) + ' 上执行命令、读写文件，并把写操作交给你审批。</div>' +
      '<div class="sg-grid">' + DB.suggestions.map(function (sg) {
        return '<button class="sg-card" data-m="suggest" data-text="' + esc(sg.text) + '">' +
          '<span class="top"><span class="tile">' + icon(sg.icon, 16) + '</span>' +
          '<span class="go">' + icon('arrow-up-right', 14) + '</span></span>' +
          '<span class="sg-t">' + esc(sg.t) + '</span>' +
          '<span class="sg-d">' + esc(sg.d) + '</span></button>';
      }).join('') + '</div></div>';
  }

  function renderChat(toBottom) {
    var s = curSession();
    renderPendingBar();
    var box = $('#mChat');
    if (!s.turns.length) { box.innerHTML = emptyChat(); return; }
    box.innerHTML = s.turns.map(turnHTML).join('');
    if (toBottom !== false) scrollBottom(box);
  }

  function gotoApproval() {
    var card = $('#mChat .approval:not(.is-resolved)');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function setSending(b) {
    state.sending = b;
    $('#mAsk').disabled = b;
    $('#mSend').disabled = b;
    $('#mSend').innerHTML = b ? icon('loader', 16, 'spin') + '发送中…' : icon('send', 16) + '发送';
  }

  function send(text) {
    text = String(text || '').trim();
    if (!text) { AYE.toast('请先输入内容', 'danger'); $('#mAsk').focus(); return; }
    if (state.sending) return;
    setSending(true);
    api.askAgent(curSession().id, text).then(function (res) {
      setSending(false);
      if (res.code !== 0) { AYE.toast(res.message || '发送失败', 'danger'); return; }
      $('#mAsk').value = '';
      renderSessBar();
      renderChat();
      var n = pendingApprovals().length;
      if (n) AYE.toast('有 ' + n + ' 条操作等待你审批', 'danger', 3600);
    });
  }

  /* ---------------- 终端 ---------------- */
  function renderTermQuick() {
    $('#mTermQuick').innerHTML = QUICK_CMDS.map(function (c) {
      return '<button class="chip" data-m="term-quick" data-cmd="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');
  }

  function renderTerm() {
    var h = curHost();
    var ps = h.user + '@' + h.name + ':~#';
    $('#mPrompt').textContent = ps;
    var box = $('#mTerm');
    box.innerHTML = state.termLines.map(function (l) {
      var cls = l.kind === 'cmd' ? 'cmd' : (l.kind === 'err' ? 'err' : 'out');
      var text = l.kind === 'cmd' ? '<span class="ps">' + esc(ps) + '</span> ' + esc(l.text) : esc(l.text);
      return '<div class="term-line ' + cls + '"><span class="ts">' + esc(l.t || '') + '</span><span>' + text + '</span></div>';
    }).join('');
    scrollBottom(box);
  }

  function pushTerm(kind, text) {
    state.termLines.push({ t: nowStr(), kind: kind, text: text });
  }

  function runCmd(cmd) {
    cmd = String(cmd || '').trim();
    if (!cmd) return;
    pushTerm('cmd', cmd);
    renderTerm();
    api.runCommand(curSession().id, cmd).then(function (res) {
      if (res.code !== 0) {
        pushTerm('err', res.message || '执行失败');
      } else if (res.data.text) {
        pushTerm(res.data.kind, res.data.text);
      } else {
        pushTerm('out', '（无输出，exit ' + res.data.exit + '）');
      }
      renderTerm();
    });
  }

  function connLine() {
    var h = curHost();
    if (h.state === 'connected') {
      return { t: nowStr(), kind: 'out', text: '已连接 ' + h.name + ' (' + h.user + '@' + h.ip + ':' + h.port + ') · ' + h.os + ' · 延迟 ' + h.latencyMs + 'ms' };
    }
    if (h.state === 'error') {
      return { t: nowStr(), kind: 'err', text: '连接 ' + h.name + ' 失败：' + (h.error || '认证失败') };
    }
    return { t: nowStr(), kind: 'out', text: '未连接 ' + h.name + '，请先在「主机」页连接后再执行命令' };
  }

  /* ---------------- 文件 ---------------- */
  function loadFiles(path) {
    var f = state.files;
    f.path = path;
    f.loading = true;
    f.error = null;
    f.loaded = true;
    f.list = null;
    renderFiles();
    var token = ++filesToken;
    api.listFiles(curSession().id, path).then(function (res) {
      if (token !== filesToken) return;
      f.loading = false;
      if (res.code !== 0) { f.error = res.message || '读取目录失败'; f.list = []; }
      else f.list = res.data;
      renderFiles();
    });
  }

  function renderCrumbs() {
    var parts = state.files.path.split('/').filter(Boolean);
    var html = '<button data-m="files-nav" data-path="/">/</button>';
    var acc = '';
    parts.forEach(function (p) {
      acc += '/' + p;
      html += '<span class="sep">/</span><button data-m="files-nav" data-path="' + esc(acc) + '">' + esc(p) + '</button>';
    });
    $('#mCrumbs').innerHTML = html;
    $('#mUp').hidden = state.files.path === '/';
  }

  function renderFiles() {
    renderCrumbs();
    var f = state.files;
    var box = $('#mFiles');
    if (f.loading) {
      box.innerHTML = '<div class="m-pad">' + [0, 1, 2, 3, 4, 5].map(function () {
        return '<div class="skeleton m-sk"></div>';
      }).join('') + '</div>';
      return;
    }
    if (f.error) {
      box.innerHTML = '<div class="empty">' + icon('circle-alert', 24) +
        '<div class="t">读取目录失败</div><div class="d">' + esc(f.error) + '</div>' +
        '<button class="btn btn-ghost btn-sm" data-m="files-refresh">' + icon('refresh-cw', 16) + '重试</button></div>';
      return;
    }
    var list = f.list || [];
    if (!list.length) {
      box.innerHTML = '<div class="empty">' + icon('folder-open', 24) +
        '<div class="t">空目录</div><div class="d">' + esc(f.path) + ' 下没有任何文件。</div></div>';
      return;
    }
    var sorted = list.slice().sort(function (a, b) {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    box.innerHTML = sorted.map(function (item) {
      var p = DB.joinPath(f.path, item.name);
      var isDir = item.type === 'dir';
      return '<button class="ft-row" data-m="files-open" data-path="' + esc(p) + '" data-type="' + esc(item.type) + '" data-name="' + esc(item.name) + '">' +
        icon(isDir ? 'folder' : (/\.(json|conf|service)$/.test(item.name) ? 'file-code' : 'file-text'), 16) +
        '<span class="nm">' + esc(item.name) + '</span>' +
        '<span class="sz">' + esc(item.size || '—') + '</span></button>';
    }).join('');
  }

  /* ---------------- 底部面板（文件预览 / 上传） ---------------- */
  function openSheet(kind, html, label) {
    state.sheet = kind;
    var sh = $('#mSheet');
    sh.innerHTML = '<div class="m-grab"></div>' + html;
    sh.setAttribute('aria-label', label || '面板');
    sh.hidden = false;
    $('#mBackdrop').hidden = false;
  }
  function closeSheet() {
    state.sheet = null;
    $('#mSheet').hidden = true;
    $('#mSheet').innerHTML = '';
    $('#mBackdrop').hidden = true;
  }

  function openPreview(path) {
    openSheet('preview',
      '<div class="m-sh-head">' + icon('file-text', 16) + '<span class="m-sh-title">' + esc(path) + '</span>' +
        '<span class="spacer"></span><button class="icon-btn" data-m="sheet-close" aria-label="关闭">' + icon('x', 16) + '</button></div>' +
      '<div class="m-sh-body" id="mShBody"><div class="skeleton m-sk"></div><div class="skeleton m-sk"></div><div class="skeleton m-sk"></div></div>' +
      '<div class="m-sh-foot"><span class="field-hint" id="mShHint">读取中…</span><span class="spacer"></span>' +
        '<button class="btn btn-ghost btn-sm" data-m="sheet-close">关闭</button></div>',
      '文件预览');
    api.readFile(curSession().id, path).then(function (res) {
      if (state.sheet !== 'preview') return;
      var body = $('#mShBody');
      if (!body) return;
      var text = res.code === 0 ? res.data : (res.message || '读取失败');
      body.innerHTML = '<pre class="code-block">' + esc(text) + '</pre>';
      $('#mShHint').textContent = '只读预览 · ' + text.length + ' 字符';
    });
  }

  function openUploadPicker() {
    openSheet('upload',
      '<div class="m-sh-head">' + icon('upload', 16) + '<span class="m-sh-title">上传到 ' + esc(state.files.path) + '</span>' +
        '<span class="spacer"></span><button class="icon-btn" data-m="sheet-close" aria-label="关闭">' + icon('x', 16) + '</button></div>' +
      '<div class="m-sh-body"><div class="field-hint">演示：选择预置文件模拟 SFTP 上传（真实接入后换成系统文件选择器）。</div>' +
        DEMO_UPLOADS.map(function (n, i) {
          return '<label class="ask-opt" style="cursor:pointer"><input type="checkbox" value="' + esc(n) + '"' + (i === 0 ? ' checked' : '') + '>' +
            '<span>' + esc(n) + '</span></label>';
        }).join('') + '</div>' +
      '<div class="m-sh-foot"><span class="spacer"></span><button class="btn btn-ghost btn-sm" data-m="sheet-close">取消</button>' +
        '<button class="btn btn-primary btn-sm" data-m="upload-start">' + icon('upload', 16) + '开始上传</button></div>',
      '上传文件');
  }

  function renderUploadSheet() {
    if (state.sheet !== 'upload') return;
    var left = state.uploads.filter(function (u) { return !u.done; }).length;
    var html = '<div class="m-sh-head">' + icon('upload', 16) + '<span class="m-sh-title">上传到 ' + esc(state.files.path) + '</span>' +
      '<span class="spacer"></span><button class="icon-btn" data-m="sheet-close" aria-label="关闭">' + icon('x', 16) + '</button></div>' +
      '<div class="m-sh-body">' + state.uploads.map(function (u) {
        return '<div class="up-row"><div class="top">' + icon('upload', 16) +
          '<span class="nm">' + esc(u.name) + '</span>' +
          '<span class="pc">' + (u.done ? '完成' : u.p + '%') + '</span></div>' +
          '<div class="progress"><i style="width:' + u.p + '%"></i></div></div>';
      }).join('') + '</div>' +
      '<div class="m-sh-foot"><span class="field-hint">' + (left ? '上传中，剩余 ' + left + ' 个' : '全部上传完成') + '</span><span class="spacer"></span>' +
        '<button class="btn btn-ghost btn-sm" data-m="sheet-close">关闭</button></div>';
    var sh = $('#mSheet');
    sh.innerHTML = '<div class="m-grab"></div>' + html;
  }

  function startUploads(names) {
    var dir = state.files.path;
    var sid = curSession().id;
    state.uploads = names.map(function (n) { return { name: n, p: 0, done: false }; });
    renderUploadSheet();
    var left = names.length;
    names.forEach(function (n, i) {
      api.uploadFile(sid, dir, n, function (p) {
        var u = state.uploads[i];
        if (!u) return;
        u.p = p;
        if (p >= 100) {
          u.done = true;
          left--;
          AYE.toast(n + ' 上传完成', 'ok');
          if (left === 0) loadFiles(state.files.path);
        }
        renderUploadSheet();
      });
    });
  }

  /* ---------------- 日志（作用域 = 当前会话） ---------------- */
  function syncLogSeg() {
    $$('[data-m="log-filter"]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-filter') === state.logs.filter ? 'true' : 'false');
    });
  }

  function loadLogs() {
    var l = state.logs;
    l.loading = true;
    renderLogs();
    var token = ++logsToken;
    api.listOps({ sessionId: curSession().id, result: l.filter, pageSize: 50 }).then(function (res) {
      if (token !== logsToken) return;
      l.loading = false;
      if (res.code !== 0) { l.items = []; l.total = 0; }
      else { l.items = res.data.items; l.total = res.data.total; }
      renderLogs();
    });
  }

  function renderLogs() {
    var l = state.logs;
    var box = $('#mLogs');
    if (l.loading) {
      $('#mLogCnt').textContent = '';
      box.innerHTML = '<div class="m-pad">' + [0, 1, 2, 3, 4].map(function () {
        return '<div class="skeleton m-sk"></div>';
      }).join('') + '</div>';
      return;
    }
    $('#mLogCnt').textContent = '共 ' + l.total + ' 条';
    if (!l.items.length) {
      box.innerHTML = '<div class="empty">' + icon('scroll-text', 24) +
        '<div class="t">没有匹配的操作</div><div class="d">当前筛选条件下这个会话没有记录。</div>' +
        '<button class="btn btn-ghost btn-sm" data-m="log-reset">显示全部</button></div>';
      return;
    }
    box.innerHTML = l.items.map(function (o) {
      var open = !!l.open[o.id];
      return '<div class="log-row"><button class="log-head" data-m="log-toggle" data-id="' + esc(o.id) + '">' +
        '<span class="ts">' + esc(o.ts) + '</span>' +
        '<span class="m-log-main"><span class="tl">' + esc(o.tool) + '</span><span class="tg">' + esc(o.target) + '</span></span>' +
        opState(o.result) + '</button>' +
        '<div class="log-body"' + (open ? '' : ' hidden') + '>' +
          '<dl class="kv-grid"><dt>主机</dt><dd>' + esc(DB.getHost(o.hostId).name) + '</dd>' +
          '<dt>审批</dt><dd>' + esc(o.approval) + '</dd>' +
          '<dt>退出码</dt><dd>' + (o.exit == null ? '—' : 'exit ' + o.exit) + '</dd>' +
          '<dt>会话</dt><dd>' + esc(DB.getSession(o.sessionId).title) + '</dd></dl>' +
          '<div><div class="seg-title">输出</div><pre class="code-block">' + esc(o.output) + '</pre></div>' +
        '</div></div>';
    }).join('');
  }

  /* ---------------- 主机 ---------------- */
  function renderHosts() {
    var html = DB.hosts.map(function (h) {
      var cur = h.id === AYE.state.hostId;
      var connected = h.state === 'connected';
      var busy = state.hostBusy[h.id];
      var err = state.hostErr[h.id] || h.error;
      return '<div class="m-card' + (cur ? ' is-current' : '') + '" data-host="' + esc(h.id) + '">' +
        '<div class="m-h-row"><i class="dot ' + dotClass(h) + '"></i>' +
          '<span class="m-h-name">' + esc(h.name) + '</span>' +
          (cur ? '<span class="chip">当前</span>' : '') +
          '<span class="spacer"></span>' + hostState(h) + '</div>' +
        '<div class="m-h-addr">' + esc(h.user) + '@' + esc(h.ip) + ':' + esc(h.port) + '</div>' +
        '<dl class="kv-grid">' +
          '<dt>系统</dt><dd>' + esc(h.os) + '</dd>' +
          '<dt>规格</dt><dd>' + esc(h.cores) + 'C · ' + esc(h.mem) + '</dd>' +
          '<dt>负载</dt><dd>' + h.load.join(' / ') + '</dd>' +
          '<dt>磁盘</dt><dd>' + esc(h.disk.dev) + ' · ' + esc(h.disk.used) + '</dd>' +
          '<dt>认证</dt><dd>' + (h.auth === 'key' ? '密钥' : '密码') + '</dd>' +
        '</dl>' +
        (err ? '<div class="field-err">' + icon('circle-alert', 16) + '<span>' + esc(err) + '</span></div>' : '') +
        '<div class="m-h-act">' +
          '<button class="btn btn-ghost btn-sm" data-m="host-switch" data-host="' + esc(h.id) + '"' + (cur ? ' disabled' : '') + '>' +
            (cur ? '当前主机' : '切换') + '</button>' +
          '<span class="spacer"></span>' +
          '<button class="btn btn-sm ' + (connected ? 'btn-danger' : 'btn-primary') + '" data-m="host-conn" data-host="' + esc(h.id) + '"' + (busy ? ' disabled' : '') + '>' +
            (busy ? icon('loader', 16, 'spin') + (busy === 'connect' ? '连接中…' : '断开中…')
                  : (connected ? icon('power', 16) + '断开' : icon('plug', 16) + '连接')) + '</button>' +
        '</div>' +
      '</div>';
    }).join('');
    html += '<a class="btn btn-ghost btn-block" href="hosts.html">' + icon('server', 16) + '管理主机</a>';
    $('#mHosts').innerHTML = html;
  }

  function switchHost(hid) {
    if (hid === AYE.state.hostId) return;
    AYE.state.hostId = hid;
    var s = DB.sessionsOf(hid)[0];
    if (s) AYE.state.sessionId = s.id;
    AYE.save();
    resetForContext();
    AYE.toast('已切换到 ' + DB.getHost(hid).name, 'ok');
  }

  function toggleConn(hid) {
    var h = DB.getHost(hid);
    var connected = h.state === 'connected';
    state.hostBusy[hid] = connected ? 'disconnect' : 'connect';
    delete state.hostErr[hid];
    renderHosts();
    var p = connected ? api.disconnectHost(hid) : api.connectHost(hid);
    p.then(function (res) {
      delete state.hostBusy[hid];
      if (res.code !== 0) {
        state.hostErr[hid] = res.message || '连接失败';
        AYE.toast(res.message || '连接失败', 'danger', 4200);
      } else {
        AYE.toast(connected ? '已断开 ' + h.name : '已连接 ' + h.name, connected ? '' : 'ok');
        if (hid === AYE.state.hostId) {
          pushTerm('out', connected
            ? '已断开 ' + h.name + '，后续命令需要重新连接'
            : '已连接 ' + h.name + ' · 延迟 ' + h.latencyMs + 'ms');
        }
      }
      renderHosts();
      renderTop();
      renderTerm();
    });
  }

  /* ---------------- 页签与整体刷新 ---------------- */
  function switchTab(name) {
    state.tab = name;
    $$('[data-m-tab]').forEach(function (b) {
      b.setAttribute('aria-selected', b.getAttribute('data-m-tab') === name ? 'true' : 'false');
    });
    $$('[data-view]').forEach(function (v) { v.hidden = v.getAttribute('data-view') !== name; });
    if (name === 'files' && !state.files.loaded) loadFiles(state.files.path);
    if (name === 'logs') loadLogs();
    if (name === 'chat') scrollBottom($('#mChat'));
    if (name === 'term') scrollBottom($('#mTerm'));
  }

  function resetForContext() {
    state.openTools = {};
    state.askPick = {};
    state.openApprovals = {};
    state.logs.open = {};
    state.logs.filter = 'all';
    state.files = { path: '/', loading: false, error: null, list: null, loaded: false };
    state.uploads = [];
    state.termLines = [connLine()];
    syncLogSeg();
    renderTop();
    renderSessBar();
    renderChat();
    renderTerm();
    renderHosts();
    loadLogs();
    if (state.tab === 'files') loadFiles('/');
  }

  function newSession() {
    api.createSession(AYE.state.hostId).then(function (res) {
      if (res.code !== 0) { AYE.toast(res.message || '创建失败', 'danger'); return; }
      AYE.state.sessionId = res.data.id;
      AYE.save();
      resetForContext();
      AYE.toast('已创建新会话', 'ok');
    });
  }

  /* ---------------- 事件 ---------------- */
  function onClick(e) {
    var t = e.target.closest('[data-m]');
    if (!t) return;
    var act = t.getAttribute('data-m');

    switch (act) {
      case 'tab': switchTab(t.getAttribute('data-m-tab')); break;
      case 'send': send($('#mAsk').value); break;
      case 'suggest': send(t.getAttribute('data-text')); break;
      case 'new-session': newSession(); break;
      case 'goto-approval': gotoApproval(); break;

      case 'toggle-tool':
        var tid = t.getAttribute('data-tool');
        state.openTools[tid] = !state.openTools[tid];
        var card = $('[data-tool="' + tid + '"]', $('#mChat'));
        if (card) {
          var body = $('.tool-body', card);
          body.hidden = !state.openTools[tid];
          t.innerHTML = t.innerHTML.replace(/<svg[^>]*>[\s\S]*?<\/svg>\s*$/, icon(state.openTools[tid] ? 'chevron-up' : 'chevron-down', 16));
        }
        break;

      case 'approve':
        var aid = t.getAttribute('data-id');
        var dec = t.getAttribute('data-decision');
        var foot = t.closest('.ap-foot');
        if (foot) $$('button', foot).forEach(function (b) { b.disabled = true; });
        api.approve(aid, dec).then(function (res) {
          if (res.code !== 0) { AYE.toast(res.message || '审批失败', 'danger'); renderChat(false); return; }
          AYE.toast(dec === 'deny' ? '已拒绝，命令未执行' : (dec === 'session' ? '已允许，本会话不再询问同类操作' : '已允许，命令已执行'), dec === 'deny' ? '' : 'ok');
          renderSessBar();
          renderChat(false);
          loadLogs();
        });
        break;

      case 'ask-pick':
        state.askPick[t.getAttribute('data-turn')] = parseInt(t.getAttribute('data-opt'), 10);
        renderChat(false);
        break;
      case 'toggle-approval':
        var apid = t.getAttribute('data-id');
        state.openApprovals[apid] = !state.openApprovals[apid];
        renderChat(false);
        break;
      case 'ask-submit':
        var turnId = t.getAttribute('data-turn');
        var opt = state.askPick[turnId];
        if (opt == null) return;
        t.disabled = true;
        api.answerAsk(turnId, opt).then(function (res) {
          if (res.code !== 0) { AYE.toast(res.message || '提交失败', 'danger'); renderChat(false); return; }
          AYE.toast('已回答，agent 继续执行', 'ok');
          delete state.askPick[turnId];
          renderChat(false);
        });
        break;

      case 'term-quick': runCmd(t.getAttribute('data-cmd')); break;
      case 'term-run':
        var cmd = $('#mCmd').value;
        $('#mCmd').value = '';
        runCmd(cmd);
        break;

      case 'files-nav': loadFiles(t.getAttribute('data-path')); break;
      case 'files-up':
        var parts = state.files.path.split('/').filter(Boolean);
        parts.pop();
        loadFiles('/' + parts.join('/'));
        break;
      case 'files-refresh': loadFiles(state.files.path); break;
      case 'files-upload': openUploadPicker(); break;
      case 'files-open':
        var p = t.getAttribute('data-path');
        if (t.getAttribute('data-type') === 'dir') loadFiles(p);
        else openPreview(p);
        break;
      case 'sheet-close': closeSheet(); break;
      case 'upload-start':
        var names = $$('#mSheet input[type="checkbox"]').filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
        if (!names.length) { AYE.toast('请至少选择一个文件', 'danger'); return; }
        startUploads(names);
        break;

      case 'log-filter':
        state.logs.filter = t.getAttribute('data-filter');
        state.logs.open = {};
        syncLogSeg();
        loadLogs();
        break;
      case 'log-toggle':
        var oid = t.getAttribute('data-id');
        state.logs.open[oid] = !state.logs.open[oid];
        renderLogs();
        break;
      case 'log-reset':
        state.logs.filter = 'all';
        syncLogSeg();
        loadLogs();
        break;

      case 'host-switch': switchHost(t.getAttribute('data-host')); break;
      case 'host-conn': toggleConn(t.getAttribute('data-host')); break;
    }
  }

  function onKeydown(e) {
    if (e.key === 'Escape') { if (state.sheet) closeSheet(); return; }
    if (e.target.id === 'mAsk' && e.key === 'Enter') {
      e.preventDefault();
      send(e.target.value);
    }
    if (e.target.id === 'mCmd' && e.key === 'Enter') {
      e.preventDefault();
      var v = e.target.value;
      e.target.value = '';
      runCmd(v);
    }
  }

  /* ---------------- 吉祥物：重渲染后自动挂到新的 [data-mascot] 槽位（120ms 去抖） ---------------- */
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
      } catch (e) { /* 吉祥物不可用时保持留空 */ }
    }
    if (mascotInsts.length > 8) {
      mascotInsts.splice(0, mascotInsts.length - 8).forEach(function (m) { try { m.destroy(); } catch (e) { /* 忽略 */ } });
    }
  }
  function mountMascots() {
    if (mascotTimer) return;
    mascotTimer = setTimeout(function () { mascotTimer = 0; mountMascotsNow(); }, 120);
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    renderTermQuick();
    renderTop();
    renderSessBar();
    renderChat();
    renderTerm();
    renderHosts();
    loadLogs();

    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeydown);
    $('#mBackdrop').addEventListener('click', closeSheet);
    $('#mPendingBar').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); gotoApproval(); }
    });

    if (window.MutationObserver) {
      new MutationObserver(mountMascots).observe(document.body, { childList: true, subtree: true });
    }
  }

  init();
})();
