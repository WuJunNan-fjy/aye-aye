/* ==========================================================================
   api.js —— API 桩（形状即未来真实接口）
   约定：每个函数都带 delay()，让 loading / skeleton 真的出现；
   每个函数都标注 // TODO: replace with <METHOD> <path>，后端接入时逐个替换实现即可。
   当前全部返回 mock.js 的数据，不连接任何真实后端 / 模型。
   ========================================================================== */
(function () {
  'use strict';

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms == null ? 320 : ms); });
  }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function ok(data) { return { code: 0, data: data }; }

  /* 终端命令的演示输出（未收录的命令返回通用回显） */
  var CMD_OUT = {
    'uptime': ' 10:31:07 up 12 days,  4:23,  1 user,  load average: 0.02, 0.01, 0.05',
    'nproc': '4',
    'free -h': '              total        used        free      shared  buff/cache   available\nMem:          3.6Gi       1.1Gi       1.4Gi        12Mi       1.1Gi       2.2Gi\nSwap:         2.0Gi          0B       2.0Gi',
    'df -h': 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/vda1        40G   12G   26G  31% /\ntmpfs           1.8G     0  1.8G   0% /dev/shm',
    'whoami': 'root',
    'pwd': '/root',
    'ls': 'aye-aye  report.csv',
    'uname -a': 'Linux prod-web-01 4.18.0-513.18.1.el8_9.x86_64 #1 SMP x86_64 GNU/Linux',
    'systemctl --failed': 'UNIT  LOAD   ACTIVE SUB    DESCRIPTION\n\n0 loaded units listed.',
    'date': 'Tue Dec  8 10:31:07 CST 2026'
  };

  var api = {
    /* ---------- 主机 ---------- */
    // TODO: replace with GET /api/hosts
    listHosts: function () {
      return delay(240).then(function () { return ok(clone(DB.hosts)); });
    },
    // TODO: replace with POST /api/hosts/:id/connect
    connectHost: function (hostId) {
      return delay(900).then(function () {
        var h = DB.getHost(hostId);
        if (h.state === 'error') {
          return { code: 4031, message: h.error || '连接失败' };
        }
        h.state = 'connected';
        h.latencyMs = 36 + Math.floor(Math.random() * 12);
        return ok(clone(h));
      });
    },
    // TODO: replace with POST /api/hosts/:id/disconnect
    disconnectHost: function (hostId) {
      return delay(320).then(function () {
        var h = DB.getHost(hostId);
        h.state = 'disconnected';
        h.latencyMs = null;
        return ok(clone(h));
      });
    },

    /* ---------- 会话 ---------- */
    // TODO: replace with GET /api/sessions?hostId=
    listSessions: function (hostId) {
      return delay(180).then(function () {
        return ok(clone(hostId ? DB.sessionsOf(hostId) : DB.sessions));
      });
    },
    // TODO: replace with GET /api/sessions/:id
    getSession: function (sessionId) {
      return delay(220).then(function () { return ok(clone(DB.getSession(sessionId))); });
    },
    // TODO: replace with POST /api/sessions
    createSession: function (hostId) {
      return delay(260).then(function () {
        var s = {
          id: 's' + (DB.sessions.length + 1) + '-' + Date.now().toString(36).slice(-3),
          hostId: hostId, title: '新会话', updatedAt: '刚刚',
          mode: 'confirm', model: 'deepseek-chat', turns: []
        };
        DB.sessions.unshift(s);
        return ok(clone(s));
      });
    },

    /* ---------- 文件（SFTP） ---------- */
    // TODO: replace with GET /api/fs/list?sessionId=&path=
    listFiles: function (sessionId, path) {
      return delay(380).then(function () {
        var list = DB.files[path];
        if (!list) return { code: 4041, message: '路径不存在：' + path };
        return ok(clone(list));
      });
    },
    // TODO: replace with GET /api/fs/read?sessionId=&path=
    readFile: function (sessionId, path) {
      return delay(300).then(function () {
        var c = DB.fileContents[path];
        if (c == null) {
          return ok('# ' + path + '\n（演示数据未内置该文件内容）\n# 真实接入后这里返回远端文件原文');
        }
        return ok(c);
      });
    },
    // TODO: replace with PUT /api/fs/write
    saveFile: function (sessionId, path, content) {
      return delay(520).then(function () {
        DB.fileContents[path] = content;
        return ok({ path: path, bytes: content.length });
      });
    },
    // TODO: replace with DELETE /api/fs/remove
    deleteFile: function (sessionId, path) {
      return delay(420).then(function () {
        var parts = path.split('/');
        var name = parts.pop();
        var dir = parts.join('/') || '/';
        var list = DB.files[dir] || [];
        DB.files[dir] = list.filter(function (f) { return f.name !== name; });
        delete DB.fileContents[path];
        return ok({ path: path });
      });
    },
    // TODO: replace with POST /api/fs/mkdir
    mkdir: function (sessionId, path) {
      return delay(360).then(function () {
        var parts = path.split('/');
        var name = parts.pop();
        var dir = parts.join('/') || '/';
        DB.files[dir] = DB.files[dir] || [];
        DB.files[dir].push({ name: name, type: 'dir', size: '—', mtime: '刚刚', perm: 'drwxr-xr-x' });
        DB.files[path] = [];
        return ok({ path: path });
      });
    },
    // TODO: replace with POST /api/fs/upload (multipart, 支持 onProgress)
    uploadFile: function (sessionId, dir, name, onProgress) {
      var p = 0;
      return new Promise(function (resolve) {
        var timer = setInterval(function () {
          p += 8 + Math.floor(Math.random() * 14);
          if (p >= 100) {
            p = 100;
            clearInterval(timer);
            DB.files[dir] = DB.files[dir] || [];
            DB.files[dir].push({ name: name, type: 'file', size: (120 + Math.floor(Math.random() * 800)) + 'K', mtime: '刚刚', perm: '-rw-r--r--' });
            if (onProgress) onProgress(100);
            resolve(ok({ dir: dir, name: name }));
            return;
          }
          if (onProgress) onProgress(p);
        }, 160);
      });
    },

    /* ---------- 终端 ---------- */
    // TODO: replace with POST /api/term/exec  { sessionId, command }
    runCommand: function (sessionId, command) {
      return delay(420).then(function () {
        var c = String(command || '').trim();
        var out = CMD_OUT[c];
        if (out == null) {
          if (c.indexOf('rm ') === 0) {
            return ok({ exit: 0, kind: 'out', text: '' });
          }
          out = 'bash: ' + c.split(' ')[0] + ': 演示环境未内置该命令输出（真实接入后返回远端 stdout）';
          return ok({ exit: 127, kind: 'err', text: out });
        }
        return ok({ exit: 0, kind: 'out', text: out });
      });
    },

    /* ---------- Agent ---------- */
    // TODO: replace with POST /api/agent/ask  { sessionId, text }  (SSE 流式)
    askAgent: function (sessionId, text) {
      return delay(700).then(function () {
        var s = DB.getSession(sessionId);
        var host = DB.getHost(s.hostId);
        var turn = {
          id: 't-' + Date.now().toString(36),
          userText: text,
          status: 'waiting',
          startedAt: '刚刚',
          steps: [
            { kind: 'plan', items: [
              { tx: '解析意图并选择工具', st: 'done' },
              { tx: '在 ' + host.name + ' 上执行只读采集', st: 'done' },
              { tx: '生成结论（写操作需你审批）', st: 'active' }
            ] },
            { kind: 'tool', tool: 'run_command', target: host.ip, status: 'ok', dur: 210,
              args: { command: 'uptime', timeout: 10 },
              output: ' 10:31:07 up 12 days,  4:23,  1 user,  load average: 0.02, 0.01, 0.05' },
            { kind: 'tool', tool: 'run_command', target: host.ip, status: 'ok', dur: 260,
              args: { command: 'df -h /', timeout: 10 },
              output: 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/vda1        40G   12G   26G  31% /' }
          ],
          approvals: [
            {
              id: 'ap-' + Date.now().toString(36), tool: 'run_command', path: '/etc/nginx/conf.d/app.conf',
              hostId: host.id, state: 'pending', risk: '中 · 会修改远端文件',
              command: "sed -i 's/proxy_read_timeout 60s;/proxy_read_timeout 90s;/' /etc/nginx/conf.d/app.conf",
              args: { command: "sed -i 's/proxy_read_timeout 60s;/proxy_read_timeout 90s;/' /etc/nginx/conf.d/app.conf", cwd: '/etc/nginx/conf.d' },
              reason: '按你的问题给出建议：把上游读超时从 60s 放宽到 90s'
            }
          ],
          answerMarkdown: [
            '### 已完成只读采集',
            '负载 0.02 / 0.01 / 0.05，根分区 31%，机器空闲。',
            '针对你的问题，我准备了一条修改命令（见上方审批卡）。**在你批准之前不会执行任何写操作。**'
          ].join('\n')
        };
        s.turns.push(turn);
        s.updatedAt = '刚刚';
        if (s.title === '新会话') s.title = text.slice(0, 22);
        return ok(clone(turn));
      });
    },
    // TODO: replace with POST /api/approvals/:id/decision  { decision: 'deny'|'once'|'session' }
    approve: function (opId, decision) {
      return delay(360).then(function () {
        var map = { deny: 'rejected', once: 'allowed', session: 'allowed-session' };
        var state = map[decision] || 'rejected';
        DB.sessions.forEach(function (s) {
          s.turns.forEach(function (t) {
            (t.approvals || []).forEach(function (a) {
              if (a.id === opId) {
                a.state = state;
                if (decision === 'deny') {
                  t.status = 'rejected';
                  t.answerMarkdown = '你拒绝了这条操作，命令没有执行。需要调整范围的话告诉我。';
                } else {
                  t.status = 'done';
                  t.answerMarkdown = '已执行完成，退出码 0。';
                  DB.ops.unshift({
                    id: 'op-' + Date.now().toString(36), ts: '刚刚', tool: a.tool, target: a.command,
                    hostId: a.hostId, result: 'ok', approval: decision === 'session' ? '本会话记住' : '已允许',
                    exit: 0, sessionId: s.id, output: 'exit 0（演示：未真实执行）'
                  });
                }
              }
            });
          });
        });
        return ok({ id: opId, state: state });
      });
    },
    // TODO: replace with POST /api/asks/:turnId/answer  { optionIndex }
    answerAsk: function (turnId, optionIndex) {
      return delay(300).then(function () {
        var found = null;
        DB.sessions.forEach(function (s) {
          s.turns.forEach(function (t) {
            if (t.id !== turnId) return;
            t.steps.forEach(function (st) {
              if (st.kind === 'ask' && st.state === 'pending') {
                st.state = 'answered';
                st.chosen = optionIndex;
                found = st;
              }
            });
          });
        });
        if (!found) return { code: 4042, message: '未找到待回答的问询' };
        return ok(clone(found));
      });
    },

    /* ---------- 观测 ---------- */
    // TODO: replace with GET /api/ops?page=&pageSize=&result=&hostId=&sessionId=
    listOps: function (opt) {
      opt = opt || {};
      return delay(340).then(function () {
        var list = DB.ops.slice();
        if (opt.sessionId) list = list.filter(function (o) { return o.sessionId === opt.sessionId; });
        if (opt.result && opt.result !== 'all') list = list.filter(function (o) { return o.result === opt.result; });
        if (opt.hostId && opt.hostId !== 'all') list = list.filter(function (o) { return o.hostId === opt.hostId; });
        var page = opt.page || 1;
        var size = opt.pageSize || 8;
        return ok({
          items: clone(list.slice((page - 1) * size, page * size)),
          total: list.length,
          page: page,
          pageSize: size
        });
      });
    },
    // TODO: replace with GET /api/traces
    listTraces: function () {
      return delay(300).then(function () { return ok(clone(DB.traces)); });
    },
    // TODO: replace with GET /api/traces/:id
    getTrace: function (id) {
      return delay(260).then(function () {
        for (var i = 0; i < DB.traces.length; i++) if (DB.traces[i].id === id) return ok(clone(DB.traces[i]));
        return { code: 4043, message: '追踪不存在：' + id };
      });
    },

    /* ---------- 部署 ---------- */
    // TODO: replace with GET /api/deployments/current
    getDeploy: function () {
      return delay(320).then(function () { return ok(clone(DB.deploy)); });
    },

    /* ---------- 设置 ---------- */
    // TODO: replace with PATCH /api/settings
    updateSettings: function (patch) {
      return delay(260).then(function () {
        Object.keys(patch || {}).forEach(function (k) { DB.settings[k] = patch[k]; });
        return ok(clone(DB.settings));
      });
    },
    // TODO: replace with PUT /api/settings/theme  { theme }
    setTheme: function (theme) {
      return delay(120).then(function () {
        DB.settings.theme = theme;
        return ok({ theme: theme });
      });
    }
  };

  window.api = api;
})();
