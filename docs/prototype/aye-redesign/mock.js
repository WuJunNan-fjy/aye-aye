/* ==========================================================================
   mock.js —— 单一数据源（跨页一致）
   结构遵循 design-contract.md §8；数据为演示用假数据，不含任何真实凭据
   ========================================================================== */
(function () {
  'use strict';

  var DB = {
    /* ---------------- 主机 ---------------- */
    hosts: [
      {
        id: 'h1', name: 'prod-web-01', ip: '81.70.233.174', port: 22, user: 'root',
        auth: 'password', state: 'connected', latencyMs: 38,
        os: 'CentOS 8.5', cores: 4, mem: '3.6G', uptime: '12 天 4 小时',
        load: [0.00, 0.01, 0.05], disk: { dev: '/dev/vda1', size: '40G', used: '31%' },
        note: '演示主机 · 密码认证'
      },
      {
        id: 'h2', name: 'win-build-02', ip: '10.16.4.27', port: 22, user: 'Administrator',
        auth: 'password', state: 'disconnected', latencyMs: null,
        os: 'Windows Server 2022', cores: 8, mem: '16G', uptime: '3 天 9 小时',
        load: [0.42, 0.38, 0.31], disk: { dev: 'C:', size: '120G', used: '78%' },
        note: 'OpenSSH sshd · SFTP 上传曾返回 500'
      },
      {
        id: 'h3', name: 'db-replica-01', ip: '10.16.8.11', port: 2222, user: 'ops',
        auth: 'key', state: 'error', latencyMs: null,
        os: 'Ubuntu 22.04', cores: 2, mem: '4G', uptime: '—',
        load: [0, 0, 0], disk: { dev: '/dev/sda1', size: '80G', used: '44%' },
        error: '私钥认证失败：未找到可用身份文件（ed25519）',
        note: '私钥主机 · 当前无法从界面连接'
      },
      {
        id: 'h4', name: 'edge-hk-01', ip: '203.198.42.9', port: 22, user: 'root',
        auth: 'key', state: 'disconnected', latencyMs: null,
        os: 'Debian 12', cores: 2, mem: '2G', uptime: '—',
        load: [0, 0, 0], disk: { dev: '/dev/vda1', size: '20G', used: '52%' },
        note: '边缘节点 · 证书 12 天后到期'
      }
    ],

    /* ---------------- 执行模式 / 模型 ---------------- */
    modes: [
      { id: 'confirm', label: '写确认', desc: '写操作先审批，读操作直接执行' },
      { id: 'auto', label: '全自动', desc: '全部自动执行，仅记录审计' }
    ],
    models: [
      { id: 'deepseek-chat', name: 'DeepSeek-V3', provider: 'DeepSeek', ctx: '64K' },
      { id: 'deepseek-reasoner', name: 'DeepSeek-R1', provider: 'DeepSeek', ctx: '64K' },
      { id: 'qwen-max', name: 'Qwen-Max', provider: '通义千问', ctx: '128K' }
    ],

    /* ---------------- 会话与回合 ---------------- */
    sessions: [
      {
        id: 's1', hostId: 'h1', title: '巡检 prod-web-01 并清理 /tmp 旧备份',
        updatedAt: '10:24', mode: 'confirm', model: 'deepseek-chat',
        turns: [
          {
            id: 't1', userText: '帮我巡检一下这台机器：负载、内存、磁盘，以及有没有异常服务。',
            status: 'done', startedAt: '10:21',
            steps: [
              { kind: 'plan', items: [
                { tx: '采集负载与运行时间', st: 'done' },
                { tx: '采集内存与磁盘占用', st: 'done' },
                { tx: '检查失败的 systemd 单元', st: 'done' },
                { tx: '汇总成巡检报告', st: 'done' }
              ] },
              { kind: 'tool', tool: 'run_command', target: '81.70.233.174', status: 'ok', dur: 180,
                args: { command: 'uptime', timeout: 10 },
                output: ' 10:21:04 up 12 days,  4:13,  1 user,  load average: 0.00, 0.01, 0.05' },
              { kind: 'tool', tool: 'run_command', target: '81.70.233.174', status: 'ok', dur: 210,
                args: { command: 'free -h', timeout: 10 },
                output: '              total        used        free      shared  buff/cache   available\nMem:          3.6Gi       1.1Gi       1.4Gi        12Mi       1.1Gi       2.2Gi\nSwap:         2.0Gi          0B       2.0Gi' },
              { kind: 'tool', tool: 'run_command', target: '81.70.233.174', status: 'ok', dur: 260,
                args: { command: 'df -h /', timeout: 10 },
                output: 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/vda1        40G   12G   26G  31% /' },
              { kind: 'tool', tool: 'run_command', target: '81.70.233.174', status: 'ok', dur: 320,
                args: { command: 'systemctl --failed --no-pager', timeout: 15 },
                output: 'UNIT  LOAD   ACTIVE SUB    DESCRIPTION\n\n0 loaded units listed.' }
            ],
            approvals: [],
            answerMarkdown: [
              '### 巡检报告 · prod-web-01',
              '整体健康，没有发现异常服务。',
              '| 项目 | 实测 | 结论 |',
              '| --- | --- | --- |',
              '| 负载 | 0.00 / 0.01 / 0.05 | 空闲，4 核无压力 |',
              '| 内存 | 1.1G / 3.6G | 可用 2.2G，正常 |',
              '| 磁盘 / | 12G / 40G（31%） | 余量充足 |',
              '| 失败服务 | 0 个 | 无异常单元 |',
              '- 运行时间 12 天 4 小时，期间没有重启记录。',
              '- 建议：把 `systemctl --failed` 加入每日巡检脚本，异常时告警。'
            ].join('\n')
          },
          {
            id: 't2', userText: '把 /var/log/nginx/error.log 最近 50 行拉出来看看。',
            status: 'done', startedAt: '10:23',
            steps: [
              { kind: 'tool', tool: 'read_file', target: '/var/log/nginx/error.log', status: 'ok', dur: 140,
                args: { path: '/var/log/nginx/error.log', lines: 50, encoding: 'utf-8' },
                output: '2026/12/08 09:12:33 [error] 2147#2147: *1187 upstream timed out (110: Connection timed out) while reading response header from upstream, client: 114.247.50.12, server: example.com, request: "GET /api/report HTTP/1.1", upstream: "http://127.0.0.1:8080/api/report"\n2026/12/08 09:12:41 [warn] 2147#2147: *1190 upstream server temporarily disabled while connecting to upstream\n2026/12/08 09:40:02 [error] 2147#2147: *1203 open() "/usr/share/nginx/html/favicon.ico" failed (2: No such file or directory)' }
            ],
            approvals: [],
            answerMarkdown: [
              '### 最近 50 行里的三类记录',
              '- **上游超时**：09:12 出现 `upstream timed out`，来自 `/api/report`，后端是 `127.0.0.1:8080`。',
              '- **上游被临时摘除**：紧接着 nginx 把该上游标记为 temporarily disabled，属于超时后的保护行为。',
              '- **静态文件缺失**：`favicon.ico` 404，不影响业务。',
              '结论：09:12 那一分钟 `/api/report` 慢查询拖垮了上游，其余时间正常。'
            ].join('\n')
          },
          {
            id: 't3', userText: '顺手把 /tmp 下的旧备份清一下，保留最近 7 天。',
            status: 'waiting', startedAt: '10:24',
            steps: [
              { kind: 'plan', items: [
                { tx: '扫描 /tmp 下的备份目录', st: 'done' },
                { tx: '确认清理范围（等待你的选择）', st: 'active' },
                { tx: '执行清理并校验结果', st: 'todo' }
              ] },
              { kind: 'tool', tool: 'list_dir', target: '/tmp', status: 'ok', dur: 160,
                args: { path: '/tmp', depth: 1 },
                output: 'drwxr-xr-x  4 root root 4.0K Nov 21 10:02 backup-20261121\ndrwxr-xr-x  4 root root 4.0K Nov 02 10:01 backup-20261102\ndrwxr-xr-x  4 root root 4.0K Oct 21 09:58 backup-20261021\ndrwxr-xr-x  2 root root 4.0K Dec 07 18:20 systemd-private-8f2a\n-rw-r--r--  1 root root 1.2K Dec 08 09:12 report.csv' },
              { kind: 'ask', status: 'waiting',
                question: '发现 3 个备份目录，其中 2 个超过 30 天。清理范围怎么定？',
                options: [
                  '只清理 7 天前的 2 个目录（backup-20261102、backup-20261021）',
                  '3 个备份目录全部清理',
                  '先给我完整清单和体积再决定'
                ],
                state: 'pending' }
            ],
            approvals: [
              {
                id: 'ap-1', tool: 'run_command', path: '/tmp', hostId: 'h1', state: 'pending',
                risk: '高 · 不可撤销',
                command: 'rm -rf /tmp/backup-20261102 /tmp/backup-20261021',
                args: { command: 'rm -rf /tmp/backup-20261102 /tmp/backup-20261021', cwd: '/tmp', timeout: 30 },
                reason: '按「保留最近 7 天」清理 /tmp 下的旧备份目录'
              }
            ],
            answerMarkdown: ''
          }
        ]
      },
      {
        id: 's2', hostId: 'h1', title: 'nginx upstream 超时排查与超时参数调整',
        updatedAt: '09:47', mode: 'confirm', model: 'deepseek-reasoner',
        turns: [
          {
            id: 't21', userText: '09:12 那次 upstream timed out，帮我定位是后端慢还是 nginx 超时太短。',
            status: 'done', startedAt: '09:41',
            steps: [
              { kind: 'plan', items: [
                { tx: '读取 nginx 超时相关配置', st: 'done' },
                { tx: '对比后端响应耗时', st: 'done' },
                { tx: '给出调整建议', st: 'done' }
              ] },
              { kind: 'tool', tool: 'read_file', target: '/etc/nginx/conf.d/app.conf', status: 'ok', dur: 120,
                args: { path: '/etc/nginx/conf.d/app.conf' },
                output: 'upstream app {\n    server 127.0.0.1:8080;\n    keepalive 32;\n}\nserver {\n    location /api/ {\n        proxy_pass http://app;\n        proxy_read_timeout 60s;\n        proxy_connect_timeout 5s;\n    }\n}' },
              { kind: 'tool', tool: 'run_command', target: '81.70.233.174', status: 'ok', dur: 480,
                args: { command: 'awk \'$7>3 {print $7}\' /var/log/nginx/access.log | sort -n | tail -5' },
                output: '3.412\n4.087\n5.902\n11.336\n62.418' }
            ],
            approvals: [],
            answerMarkdown: [
              '### 结论：后端慢，不是 nginx 太苛刻',
              '- `proxy_read_timeout` 是 60s，而最慢的一条请求耗时 62.418s，正好被掐断。',
              '- 真正的问题是后端 `/api/report` 有长尾：5 条慢请求里 3 条超过 4s。',
              '- 建议先在后端给报表接口加缓存或分页，`proxy_read_timeout` 只作为兜底调到 90s。'
            ].join('\n')
          },
          {
            id: 't22', userText: '那就把 proxy_read_timeout 调到 90s，改完顺手 reload 一下。',
            status: 'waiting', startedAt: '09:46',
            steps: [
              { kind: 'plan', items: [
                { tx: '读取当前超时配置', st: 'done' },
                { tx: '改写 proxy_read_timeout（等待审批）', st: 'active' },
                { tx: '校验配置并重载 nginx', st: 'todo' }
              ] },
              { kind: 'tool', tool: 'read_file', target: '/etc/nginx/conf.d/app.conf', status: 'ok', dur: 110,
                args: { path: '/etc/nginx/conf.d/app.conf' },
                output: 'server {\n    location /api/ {\n        proxy_pass http://app;\n        proxy_read_timeout 60s;\n        proxy_connect_timeout 5s;\n    }\n}' }
            ],
            approvals: [
              { id: 'ap-2', tool: 'run_command', path: '/etc/nginx/conf.d/app.conf', hostId: 'h1', state: 'pending',
                risk: '中 · 可回滚',
                command: "sed -i 's/proxy_read_timeout 60s;/proxy_read_timeout 90s;/' /etc/nginx/conf.d/app.conf && nginx -t && systemctl reload nginx",
                args: { command: "sed -i 's/proxy_read_timeout 60s;/proxy_read_timeout 90s;/' /etc/nginx/conf.d/app.conf && nginx -t && systemctl reload nginx", cwd: '/etc/nginx/conf.d', timeout: 30 },
                reason: '把 upstream 读超时从 60s 放宽到 90s，兜住 /api/report 的长尾请求',
                diff: { file: '/etc/nginx/conf.d/app.conf', before: 'proxy_read_timeout 60s;', after: 'proxy_read_timeout 90s;' },
                impact: ['/etc/nginx/conf.d/app.conf', 'nginx 服务（reload）'] }
            ],
            answerMarkdown: ''
          }
        ]
      },
      {
        id: 's3', hostId: 'h1', title: '给 aye-aye 加 systemd 守护与开机自启',
        updatedAt: '昨天', mode: 'confirm', model: 'deepseek-chat',
        turns: [
          {
            id: 't31', userText: '把 /root/aye-aye 做成 systemd 服务，开机自启，崩溃自动重启。',
            status: 'done', startedAt: '昨天 18:02',
            steps: [
              { kind: 'tool', tool: 'write_file', target: '/etc/systemd/system/aye-aye.service', status: 'ok', dur: 220,
                args: { path: '/etc/systemd/system/aye-aye.service', mode: '0644' },
                output: '[Unit]\nDescription=aye-aye agent\nAfter=network.target\n\n[Service]\nType=simple\nWorkingDirectory=/root/aye-aye\nExecStart=/usr/bin/node dist/main.js\nRestart=on-failure\nRestartSec=5\n\n[Install]\nWantedBy=multi-user.target' },
              { kind: 'tool', tool: 'run_command', target: '81.70.233.174', status: 'ok', dur: 640,
                args: { command: 'systemctl daemon-reload && systemctl enable --now aye-aye' },
                output: 'Created symlink /etc/systemd/system/multi-user.target.wants/aye-aye.service → /etc/systemd/system/aye-aye.service.' }
            ],
            approvals: [
              { id: 'ap-31', tool: 'write_file', path: '/etc/systemd/system/aye-aye.service', hostId: 'h1', state: 'allowed',
                risk: '中 · 覆盖系统文件', command: 'write /etc/systemd/system/aye-aye.service',
                args: { path: '/etc/systemd/system/aye-aye.service' }, reason: '创建 systemd 单元文件' }
            ],
            answerMarkdown: '服务已启用并启动，`systemctl status aye-aye` 显示 active (running)，重启策略为 on-failure。'
          }
        ]
      },
      {
        id: 's4', hostId: 'h2', title: 'win-build-02 磁盘 78% 告警排查',
        updatedAt: '昨天', mode: 'confirm', model: 'deepseek-chat',
        turns: [
          {
            id: 't41', userText: 'C 盘用到 78% 了，帮我找找是谁占的。',
            status: 'rejected', startedAt: '昨天 11:20',
            steps: [
              { kind: 'tool', tool: 'run_command', target: '10.16.4.27', status: 'ok', dur: 900,
                args: { command: 'powershell -Command "Get-ChildItem C:\\ -Directory | ForEach-Object { ... }"' },
                output: 'Name              SizeGB\n----              ------\nBuildCache          41.2\nUsers               28.7\nProgram Files       19.4\nWindows             14.1' }
            ],
            approvals: [
              { id: 'ap-41', tool: 'run_command', path: 'C:\\BuildCache', hostId: 'h2', state: 'rejected',
                risk: '高 · 不可撤销', command: 'Remove-Item C:\\BuildCache\\* -Recurse -Force',
                args: { command: 'Remove-Item C:\\BuildCache\\* -Recurse -Force' }, reason: '清理构建缓存释放 41.2G' }
            ],
            answerMarkdown: '你拒绝了清理操作，已停止。占用大头是 `C:\\BuildCache`（41.2G），需要清理时我可以按目录逐个确认。'
          }
        ]
      },
      {
        id: 's5', hostId: 'h3', title: 'db-replica-01 主从延迟检查',
        updatedAt: '周一', mode: 'confirm', model: 'deepseek-chat',
        turns: [
          {
            id: 't51', userText: '连上 db-replica-01 看看主从延迟。',
            status: 'done', startedAt: '周一 15:08',
            steps: [
              { kind: 'tool', tool: 'run_command', target: '10.16.8.11', status: 'fail', dur: 1200,
                args: { command: 'mysql -e "SHOW SLAVE STATUS\\G"' },
                output: 'ERROR 1045 (28000): Access denied for user \'ops\'@\'localhost\' (using password: NO)' }
            ],
            approvals: [],
            answerMarkdown: '连接失败：主机 `db-replica-01` 的私钥认证未通过，命令没有执行。请先在「主机」页补齐身份文件后重试。'
          }
        ]
      },
      {
        id: 's6', hostId: 'h4', title: 'edge-hk-01 证书 12 天后到期',
        updatedAt: '周一', mode: 'auto', model: 'deepseek-chat',
        turns: [
          {
            id: 't61', userText: 'edge-hk-01 的证书快到期了，续期一下。',
            status: 'done', startedAt: '周一 09:30',
            steps: [
              { kind: 'tool', tool: 'run_command', target: '203.198.42.9', status: 'ok', dur: 2100,
                args: { command: 'certbot renew --nginx --quiet' },
                output: 'Congratulations! All simulated renewals succeeded:\n  /etc/letsencrypt/live/edge.example.com/fullchain.pem (expires 2027-03-08)' }
            ],
            approvals: [],
            answerMarkdown: '证书已续期，新有效期到 2027-03-08，nginx 已自动重载。'
          }
        ]
      }
    ],

    /* ---------------- 远程文件树 ---------------- */
    files: {
      '/': [
        { name: 'bin', type: 'dir', size: '—', mtime: '11-02 09:12', perm: 'drwxr-xr-x' },
        { name: 'etc', type: 'dir', size: '—', mtime: '12-08 09:40', perm: 'drwxr-xr-x' },
        { name: 'home', type: 'dir', size: '—', mtime: '10-19 14:03', perm: 'drwxr-xr-x' },
        { name: 'opt', type: 'dir', size: '—', mtime: '09-28 20:41', perm: 'drwxr-xr-x' },
        { name: 'root', type: 'dir', size: '—', mtime: '12-08 10:02', perm: 'drwx------' },
        { name: 'tmp', type: 'dir', size: '—', mtime: '12-08 09:12', perm: 'drwxrwxrwt' },
        { name: 'usr', type: 'dir', size: '—', mtime: '11-02 09:12', perm: 'drwxr-xr-x' },
        { name: 'var', type: 'dir', size: '—', mtime: '12-08 09:12', perm: 'drwxr-xr-x' }
      ],
      '/root': [
        { name: 'aye-aye', type: 'dir', size: '—', mtime: '12-07 22:10', perm: 'drwxr-xr-x' },
        { name: '.ssh', type: 'dir', size: '—', mtime: '11-30 16:22', perm: 'drwx------' },
        { name: '.bash_history', type: 'file', size: '18K', mtime: '12-08 10:21', perm: '-rw-------' },
        { name: '.bashrc', type: 'file', size: '3.2K', mtime: '09-28 20:41', perm: '-rw-r--r--' },
        { name: 'report.csv', type: 'file', size: '1.2K', mtime: '12-08 09:12', perm: '-rw-r--r--' }
      ],
      '/root/aye-aye': [
        { name: 'dist', type: 'dir', size: '—', mtime: '12-07 22:10', perm: 'drwxr-xr-x' },
        { name: 'logs', type: 'dir', size: '—', mtime: '12-08 10:21', perm: 'drwxr-xr-x' },
        { name: 'node_modules', type: 'dir', size: '—', mtime: '12-07 21:58', perm: 'drwxr-xr-x' },
        { name: 'package.json', type: 'file', size: '1.1K', mtime: '12-07 21:40', perm: '-rw-r--r--' },
        { name: 'config.json', type: 'file', size: '640B', mtime: '12-08 09:02', perm: '-rw-r--r--' },
        { name: 'README.md', type: 'file', size: '4.8K', mtime: '12-01 11:20', perm: '-rw-r--r--' }
      ],
      '/var/log': [
        { name: 'nginx', type: 'dir', size: '—', mtime: '12-08 09:40', perm: 'drwxr-xr-x' },
        { name: 'messages', type: 'file', size: '2.4M', mtime: '12-08 10:20', perm: '-rw-------' },
        { name: 'secure', type: 'file', size: '812K', mtime: '12-08 10:19', perm: '-rw-------' },
        { name: 'cron', type: 'file', size: '64K', mtime: '12-08 10:00', perm: '-rw-------' }
      ],
      '/var/log/nginx': [
        { name: 'access.log', type: 'file', size: '18M', mtime: '12-08 10:21', perm: '-rw-r--r--' },
        { name: 'error.log', type: 'file', size: '412K', mtime: '12-08 09:40', perm: '-rw-r--r--' }
      ],
      '/etc/nginx': [
        { name: 'conf.d', type: 'dir', size: '—', mtime: '12-01 09:00', perm: 'drwxr-xr-x' },
        { name: 'nginx.conf', type: 'file', size: '2.9K', mtime: '11-20 17:45', perm: '-rw-r--r--' },
        { name: 'mime.types', type: 'file', size: '5.1K', mtime: '09-28 20:41', perm: '-rw-r--r--' }
      ],
      '/etc/nginx/conf.d': [
        { name: 'app.conf', type: 'file', size: '1.4K', mtime: '12-01 09:00', perm: '-rw-r--r--' }
      ],
      '/tmp': [
        { name: 'backup-20261021', type: 'dir', size: '—', mtime: '10-21 09:58', perm: 'drwxr-xr-x' },
        { name: 'backup-20261102', type: 'dir', size: '—', mtime: '11-02 10:01', perm: 'drwxr-xr-x' },
        { name: 'backup-20261121', type: 'dir', size: '—', mtime: '11-21 10:02', perm: 'drwxr-xr-x' },
        { name: 'systemd-private-8f2a', type: 'dir', size: '—', mtime: '12-07 18:20', perm: 'drwx------' },
        { name: 'report.csv', type: 'file', size: '1.2K', mtime: '12-08 09:12', perm: '-rw-r--r--' }
      ]
    },

    fileContents: {
      '/root/aye-aye/config.json': '{\n  "host": "prod-web-01",\n  "port": 22,\n  "user": "root",\n  "mode": "confirm",\n  "model": "deepseek-chat",\n  "keepAliveMs": 15000,\n  "logLevel": "info"\n}',
      '/var/log/nginx/error.log': '2026/12/08 09:12:33 [error] 2147#2147: *1187 upstream timed out (110: Connection timed out) while reading response header from upstream, client: 114.247.50.12, server: example.com, request: "GET /api/report HTTP/1.1", upstream: "http://127.0.0.1:8080/api/report"\n2026/12/08 09:12:41 [warn] 2147#2147: *1190 upstream server temporarily disabled while connecting to upstream\n2026/12/08 09:40:02 [error] 2147#2147: *1203 open() "/usr/share/nginx/html/favicon.ico" failed (2: No such file or directory)',
      '/etc/nginx/conf.d/app.conf': 'upstream app {\n    server 127.0.0.1:8080;\n    keepalive 32;\n}\n\nserver {\n    listen 80;\n    server_name example.com;\n\n    location /api/ {\n        proxy_pass http://app;\n        proxy_read_timeout 60s;\n        proxy_connect_timeout 5s;\n    }\n}',
      '/root/aye-aye/package.json': '{\n  "name": "aye-aye",\n  "version": "0.4.2",\n  "private": true,\n  "scripts": {\n    "build": "tsc -p tsconfig.json",\n    "start": "node dist/main.js"\n  }\n}',
      '/root/report.csv': 'date,requests,p95_ms,errors\n2026-12-05,18420,412,3\n2026-12-06,19105,388,1\n2026-12-07,17990,455,2\n2026-12-08,12033,1240,17'
    },

    /* ---------------- 终端初始缓冲 ---------------- */
    termLines: [
      { t: '10:20:58', kind: 'out', text: '已连接 prod-web-01 (root@81.70.233.174:22) · CentOS 8.5 · 延迟 38ms' },
      { t: '10:21:04', kind: 'cmd', text: 'uptime' },
      { t: '10:21:04', kind: 'out', text: ' 10:21:04 up 12 days,  4:13,  1 user,  load average: 0.00, 0.01, 0.05' },
      { t: '10:21:19', kind: 'cmd', text: 'nproc && free -h | head -2' },
      { t: '10:21:19', kind: 'out', text: '4\n              total        used        free      shared  buff/cache   available\nMem:          3.6Gi       1.1Gi       1.4Gi        12Mi       1.1Gi       2.2Gi' }
    ],

    /* ---------------- 操作日志（bench「日志」页签 + 观测页共用） ---------------- */
    ops: [
      { id: 'op-101', ts: '10:24:12', tool: 'list_dir', target: '/tmp', hostId: 'h1', result: 'ok', approval: '—', exit: 0, sessionId: 's1',
        output: 'drwxr-xr-x 4 root root 4.0K Nov 21 10:02 backup-20261121\ndrwxr-xr-x 4 root root 4.0K Nov 02 10:01 backup-20261102\ndrwxr-xr-x 4 root root 4.0K Oct 21 09:58 backup-20261021' },
      { id: 'op-102', ts: '10:24:05', tool: 'run_command', target: 'rm -rf /tmp/backup-2026*', hostId: 'h1', result: 'running', approval: '待审批', exit: null, sessionId: 's1',
        output: '等待用户审批：rm -rf /tmp/backup-20261102 /tmp/backup-20261021' },
      { id: 'op-103', ts: '10:23:41', tool: 'read_file', target: '/var/log/nginx/error.log', hostId: 'h1', result: 'ok', approval: '—', exit: 0, sessionId: 's1',
        output: '读取 50 行，命中 3 条 error/warn 记录' },
      { id: 'op-104', ts: '10:21:38', tool: 'run_command', target: 'systemctl --failed', hostId: 'h1', result: 'ok', approval: '—', exit: 0, sessionId: 's1',
        output: '0 loaded units listed.' },
      { id: 'op-105', ts: '10:21:22', tool: 'run_command', target: 'df -h /', hostId: 'h1', result: 'ok', approval: '—', exit: 0, sessionId: 's1',
        output: '/dev/vda1  40G  12G  26G  31% /' },
      { id: 'op-106', ts: '10:21:09', tool: 'run_command', target: 'free -h', hostId: 'h1', result: 'ok', approval: '—', exit: 0, sessionId: 's1',
        output: 'Mem: 3.6Gi total / 1.1Gi used / 2.2Gi available' },
      { id: 'op-107', ts: '10:21:04', tool: 'run_command', target: 'uptime', hostId: 'h1', result: 'ok', approval: '—', exit: 0, sessionId: 's1',
        output: 'up 12 days, 4:13, load average: 0.00, 0.01, 0.05' },
      { id: 'op-108', ts: '09:47:30', tool: 'run_command', target: 'awk 慢请求统计', hostId: 'h1', result: 'ok', approval: '—', exit: 0, sessionId: 's2',
        output: '3.412 / 4.087 / 5.902 / 11.336 / 62.418' },
      { id: 'op-109', ts: '09:44:02', tool: 'read_file', target: '/etc/nginx/conf.d/app.conf', hostId: 'h1', result: 'ok', approval: '—', exit: 0, sessionId: 's2',
        output: 'proxy_read_timeout 60s; proxy_connect_timeout 5s;' },
      { id: 'op-110', ts: '昨天 18:03', tool: 'run_command', target: 'systemctl enable --now aye-aye', hostId: 'h1', result: 'ok', approval: '已允许', exit: 0, sessionId: 's3',
        output: 'Created symlink .../aye-aye.service' },
      { id: 'op-111', ts: '昨天 18:02', tool: 'write_file', target: '/etc/systemd/system/aye-aye.service', hostId: 'h1', result: 'ok', approval: '已允许', exit: 0, sessionId: 's3',
        output: '写入 412 字节，权限 0644' },
      { id: 'op-112', ts: '昨天 11:22', tool: 'run_command', target: 'Remove-Item C:\\BuildCache\\*', hostId: 'h2', result: 'rejected', approval: '已拒绝', exit: null, sessionId: 's4',
        output: '用户拒绝，未执行任何删除操作' },
      { id: 'op-113', ts: '昨天 11:20', tool: 'run_command', target: 'Get-ChildItem C:\\ 目录体积', hostId: 'h2', result: 'ok', approval: '—', exit: 0, sessionId: 's4',
        output: 'BuildCache 41.2G / Users 28.7G / Program Files 19.4G' },
      { id: 'op-114', ts: '周一 15:08', tool: 'run_command', target: 'mysql -e "SHOW SLAVE STATUS"', hostId: 'h3', result: 'fail', approval: '—', exit: 1, sessionId: 's5',
        output: 'ERROR 1045 (28000): Access denied for user \'ops\'@\'localhost\'' },
      { id: 'op-115', ts: '周一 09:30', tool: 'run_command', target: 'certbot renew --nginx', hostId: 'h4', result: 'ok', approval: '全自动', exit: 0, sessionId: 's6',
        output: 'All simulated renewals succeeded (expires 2027-03-08)' }
    ],

    /* ---------------- Agent 追踪（观测页 · 阶段 2） ---------------- */
    traces: [
      { id: 'tr-1', sessionId: 's1', model: 'deepseek-chat', mode: 'confirm', state: 'waiting', turns: 3, steps: 9, tools: 6, durationMs: 41200, tokensIn: 18420, tokensOut: 2390 },
      { id: 'tr-2', sessionId: 's2', model: 'deepseek-reasoner', mode: 'confirm', state: 'done', turns: 1, steps: 4, tools: 2, durationMs: 28400, tokensIn: 12080, tokensOut: 1820 },
      { id: 'tr-3', sessionId: 's3', model: 'deepseek-chat', mode: 'confirm', state: 'done', turns: 1, steps: 3, tools: 2, durationMs: 15900, tokensIn: 6420, tokensOut: 960 },
      { id: 'tr-4', sessionId: 's4', model: 'deepseek-chat', mode: 'confirm', state: 'rejected', turns: 1, steps: 2, tools: 1, durationMs: 11200, tokensIn: 5310, tokensOut: 740 },
      { id: 'tr-5', sessionId: 's5', model: 'deepseek-chat', mode: 'confirm', state: 'fail', turns: 1, steps: 2, tools: 1, durationMs: 9800, tokensIn: 4110, tokensOut: 520 },
      { id: 'tr-6', sessionId: 's6', model: 'deepseek-chat', mode: 'auto', state: 'done', turns: 1, steps: 2, tools: 1, durationMs: 18600, tokensIn: 3890, tokensOut: 610 }
    ],

    /* ---------------- 部署流水线（部署页 · 阶段 2） ---------------- */
    deploy: {
      id: 'dp-1', name: 'aye-aye v0.4.2 → prod-web-01', hostId: 'h1', branch: 'main', commit: 'a41c9e2',
      stages: [
        { id: 'preflight', name: '预检', state: 'done', dur: '4s', detail: '磁盘余量 26G · Node 20.11 · 端口 8080 空闲' },
        { id: 'fetch', name: '拉取', state: 'done', dur: '7s', detail: 'git fetch origin main → a41c9e2' },
        { id: 'build', name: '构建', state: 'done', dur: '38s', detail: 'tsc -p tsconfig.json · 0 error' },
        { id: 'test', name: '测试', state: 'done', dur: '22s', detail: '318 passed / 0 failed' },
        { id: 'release', name: '发布', state: 'active', dur: '进行中', detail: '上传 dist/ → /root/aye-aye/dist（62%）' },
        { id: 'service', name: '重启服务', state: 'todo', dur: '—', detail: 'systemctl restart aye-aye' },
        { id: 'verify', name: '验收', state: 'todo', dur: '—', detail: '健康检查 /healthz · 冒烟 3 项' }
      ]
    },

    /* ---------------- 设置 ---------------- */
    settings: {
      theme: 'dark',
      language: 'zh-CN',
      defaultMode: 'confirm',
      searchProvider: 'none',
      providers: [
        { id: 'deepseek', name: 'DeepSeek', model: 'deepseek-chat', hasKey: true },
        { id: 'qwen', name: '通义千问', model: 'qwen-max', hasKey: false },
        { id: 'openai', name: 'OpenAI', model: 'gpt-4o', hasKey: false }
      ]
    },

    /* ---------------- 工作台空态建议 ---------------- */
    suggestions: [
      { t: '巡检这台机器', d: '负载、内存、磁盘、异常服务，一次看完', icon: 'gauge',
        text: '帮我巡检一下这台机器：负载、内存、磁盘，以及有没有异常服务。' },
      { t: '拉一段错误日志', d: '最近 50 行 nginx error.log', icon: 'scroll-text',
        text: '把 /var/log/nginx/error.log 最近 50 行拉出来，看看有没有异常。' },
      { t: '加 systemd 守护', d: '让 aye-aye 开机自启、崩溃自动重启', icon: 'package',
        text: '给 /root/aye-aye 加 systemd 守护并开机自启。' },
      { t: '找出占用大头', d: 'C 盘最大的 5 个目录', icon: 'hard-drive',
        text: '找出 C 盘占用最大的 5 个目录。' }
    ]
  };

  /* ---- 便捷读取（页面统一从这里取，避免散落硬编码） ---- */
  DB.getHost = function (id) {
    for (var i = 0; i < DB.hosts.length; i++) if (DB.hosts[i].id === id) return DB.hosts[i];
    return DB.hosts[0];
  };
  DB.getSession = function (id) {
    for (var i = 0; i < DB.sessions.length; i++) if (DB.sessions[i].id === id) return DB.sessions[i];
    return DB.sessions[0];
  };
  DB.sessionsOf = function (hostId) {
    return DB.sessions.filter(function (s) { return s.hostId === hostId; });
  };
  DB.opsOf = function (sessionId) {
    return DB.ops.filter(function (o) { return o.sessionId === sessionId; });
  };
  DB.joinPath = function (dir, name) {
    return (dir === '/' ? '' : dir) + '/' + name;
  };

  window.DB = DB;
})();
