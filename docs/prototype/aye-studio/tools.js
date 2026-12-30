/* Shared offline panels. Everything lives in memory for the duration of this page. */
(() => {
  'use strict'

  const appFile = '/etc/nginx/conf.d/app.conf'
  const original = {
    [appFile]: `server {
  listen 80;
  server_name app.example.com;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_http_version 1.1;
  }
}`,
    '/etc/nginx/conf.d/static.conf': `server {
    listen 80;
    server_name static.example.com;
    root /srv/www/static;
    index index.html;
}`,
    '/etc/nginx/nginx.conf': `user www-data;
worker_processes auto;
pid /run/nginx.pid;

events {
    worker_connections 1024;
}

http {
    include /etc/nginx/mime.types;
    access_log /var/log/nginx/access.log;
    error_log /var/log/nginx/error.log;
    include /etc/nginx/conf.d/*.conf;
}`,
    '/etc/nginx/mime.types': `types {
    text/html             html htm;
    text/css              css;
    application/json      json;
    image/svg+xml         svg;
}`,
    '/srv/www/app/.env.example': 'NODE_ENV=production\nPORT=3001\nHOST=127.0.0.1',
    '/srv/www/app/package.json': '{\n  "name": "app",\n  "version": "2.1.0",\n  "private": true\n}',
  }
  const logs = [
    ['14:28:41', 'error', 'nginx', 'GET /api/health  502 Bad Gateway', 'connect() failed (111: Connection refused) while connecting to upstream, upstream: "http://127.0.0.1:3000/api/health"'],
    ['14:28:40', 'warn', 'nginx', 'upstream server temporarily disabled', 'upstream: "http://127.0.0.1:3000/"'],
    ['14:28:39', 'error', 'nginx', 'GET /  502 Bad Gateway', 'connect() failed (111: Connection refused) while connecting to upstream, upstream: "http://127.0.0.1:3000/"'],
    ['14:28:36', 'info', 'app', 'Listening on http://127.0.0.1:3001', 'Service started in 420ms · PID 4281'],
    ['14:28:35', 'info', 'systemd', 'Started app.service', 'Application server · /srv/www/app'],
    ['14:28:32', 'info', 'nginx', 'GET /assets/app.css  200 OK', 'Content-Type: text/css · 12.6 KB'],
    ['14:28:31', 'info', 'systemd', 'Stopped app.service', 'Process 3681 exited with status 0'],
    ['14:28:30', 'info', 'nginx', 'GET /api/health  200 OK', 'upstream: "http://127.0.0.1:3000/api/health" · 8ms'],
  ]
  const errLog = '/var/log/nginx/error.log'
  const accessLog = '/var/log/nginx/access.log'
  const verified = [
    ['14:29:15', 'info', 'nginx', 'GET /api/health  200 OK', 'upstream: "http://127.0.0.1:3001/api/health" · 7ms'],
    ['14:29:14', 'info', 'systemd', 'Reloaded nginx.service', 'Configuration test successful · app.conf'],
  ]
  original[errLog] = logs.filter(r => r[1] !== 'info').map(([time, level, , , msg]) => `${time} [${level}] ${msg}`).join('\n')
  original[accessLog] = logs.filter(r => r[3].includes('GET')).map(r => `${r[0]}  ${r[3]}`).join('\n')

  const hosts = new Map()
  const files = Object.keys(original)
  const dirs = new Map([['/', []]])
  for (const file of files) {
    let path = '/'
    for (const part of file.slice(1).split('/')) {
      const next = path === '/' ? '/' + part : path + '/' + part
      if (!dirs.get(path).includes(next)) dirs.get(path).push(next)
      if (next !== file && !dirs.has(next)) dirs.set(next, [])
      path = next
    }
  }
  const basename = p => p.split('/').pop()
  const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  function stateFor(host) {
    if (!hosts.has(host)) hosts.set(host, {
      files: {...original}, saved:new Set(),
      drafts: new Map(), selected: appFile, open: new Set(['/etc', '/etc/nginx', '/etc/nginx/conf.d']),
      closed: new Set(), wrap: true,
      query: '', level: 'all', expanded: -1,
      history: [], transcript: [], cwd: '~', input: '',
    })
    return hosts.get(host)
  }
  function current(state, file) {
    if (state.saved.has(file) || !state.applied) return state.files[file]
    if (file===accessLog) return verified[0][0]+'  '+verified[0][3]+'\n'+original[file]
    if (file===appFile) return proposed(state,file)
    return original[file]
  }
  function proposed(state, file) {
    return file===appFile&&!state.saved.has(file) ? original[file].replace('3000','3001') : state.files[file]
  }

  // LCS on small example files; avoid quadratic work on long pasted text.
  function diff(before, after) {
    const a = before.split('\n'), b = after.split('\n')
    const rows = []
    const t = Array.from({length:a.length+1}, () => new Uint16Array(b.length+1))
    for (let i=a.length-1; i>=0; i--) {
      for (let j=b.length-1; j>=0; j--) {
        t[i][j] = a[i] === b[j] ? 1+t[i+1][j+1] : Math.max(t[i+1][j], t[i][j+1])
      }
    }
    let i=0, j=0
    while (i<a.length || j<b.length) {
      if (i<a.length && a[i]===b[j]) rows.push({type:'same', old:i+1, next:++j, text:a[i++]})
      else if (i<a.length && (j===b.length || t[i+1][j]>=t[i][j+1])) rows.push({type:'del', old:i+1, text:a[i++]})
      else rows.push({type:'add', next:j+1, text:b[j++]})
    }
    return rows
  }

  function highlight(line) {
    return escape(line)
      .replace(/^(\s*)([\w.-]+)(?=\s)/, '$1<span class="ops-kw">$2</span>')
      .replace(/(\$[a-z_]+|https?:\/\/[^;\s]+|(?<!#)\b\d+\b)/g, '<span class="ops-value">$1</span>')
  }

  const commands = ['help', 'pwd', 'ls', 'cd /etc/nginx', 'cat '+appFile, 'tail -n 5 '+errLog,
    'systemctl status nginx', 'nginx -t', 'ss -lntp', 'curl http://127.0.0.1:3001', 'curl -I http://localhost/api/health',
    'df -h', 'free -h', 'whoami', 'hostname', 'uname -a', 'clear']
  function simulate(raw, state, host) {
    const cmd = raw.trim().replace(/\s+/g, ' ').replace(/^sudo /, '')
    const home = state.user==='root' ? '/root' : '/home/'+state.user
    const path = (p='.') => {
      const parts = []
      const absolute=(p.startsWith('/') || p.startsWith('~') ? p : state.cwd+'/'+p).replace(/^~(?=\/|$)/,home)
      for (const item of absolute.split('/')) {
        if (item === '..') parts.pop()
        else if (item && item !== '.') parts.push(item)
      }
      return '/'+parts.join('/')
    }
    if (!cmd) return ''
    if (cmd==='help') return '仅返回示例结果。可用命令\n'+commands.join('\n')
    if (cmd==='whoami') return state.user
    if (cmd==='hostname') return host
    if (cmd==='uname -a') return `Linux ${host} 6.8.0-31-generic x86_64 GNU/Linux`
    if (cmd==='pwd') return path()
    if (/^cd( |$)/.test(cmd)) {
      const target = path(cmd.slice(3) || '~')
      if (target!==home && target!=='/home' && !dirs.has(target)) return '示例中没有此目录'
      state.cwd = target===home?'~':target
      return ''
    }
    if (/^ls( |$)/.test(cmd)) {
      const target = path(cmd.split(' ').slice(1).find(v=>!v.startsWith('-')))
      if (target===home) return 'README.md'
      if (target==='/home') return state.user+'/'
      return dirs.get(target)?.map(v=>basename(v)+(dirs.has(v)?'/':'')).join('  ') || '示例中没有此目录'
    }
    if (/^(cat|tail) /.test(cmd)) {
      const file = path(cmd.split(' ').pop())
      if (file===home+'/README.md') return '示例主机 · Nginx 配置位于 '+appFile
      if (!files.includes(file)) return '示例中没有此文件'
      const n = Number(cmd.match(/-n (\d+)/)?.[1] || 10)
      return cmd.startsWith('tail ') ? current(state,file).split('\n').slice(-n).join('\n') : current(state,file)
    }
    if (cmd==='nginx -t') return 'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful'
    if (/^systemctl status nginx(\.service)?$/.test(cmd)) return '● nginx.service — A high performance web server\n  Active: active (running)  ·  PID 1924'
    if (/^ss( |$)/.test(cmd)) return 'LISTEN  0  511    0.0.0.0:80    nginx\nLISTEN  0  511  127.0.0.1:3001  node'
    if (/^curl /.test(cmd) && /127\.0\.0\.1:300[01]\b/.test(cmd)) return cmd.includes(':3001') ? 'HTTP/1.1 200 OK\n{"status":"ok"}' : 'curl: (7) Failed to connect to 127.0.0.1 port 3000'
    if (cmd==='curl -I http://localhost/api/health') return state.applied ? 'HTTP/1.1 200 OK' : 'HTTP/1.1 502 Bad Gateway'
    if (cmd==='df -h') return 'Filesystem   Size  Used  Avail  Use%  Mounted on\n/dev/vda1     80G   29G    51G   36%  /'
    if (cmd==='free -h') return '              total    used    free\nMem:          8.0Gi   3.6Gi   4.4Gi'
    return '模拟终端没有执行该命令。输入 help 查看示例。'
  }

  window.mountOpsTools = function mountOpsTools(container, options={}) {
    const {type='terminal', host='prod-web-01', theme='light', icon=()=>'', onChat, onTool} = options
    const state = stateFor((options.scope || '')+'|'+host)
    const server=window.getDemoHosts?.().find(item=>item.name===host)
    state.user=server?.user || 'ubuntu'
    if (state.applied !== !!options.applied) {
      state.applied=!!options.applied
      state.expanded=-1
    }
    const root = document.createElement('div')
    root.className = 'ops-root ops-'+type
    root.dataset.theme = theme
    container.replaceChildren(root)
    const $ = selector => root.querySelector(selector)
    const button = (action, glyph, title, text='', active=false) =>
      `<button class="ops-btn${active?' ops-active':''}" type="button" data-ops="${action}" title="${title}" aria-label="${title}">${icon(glyph,15)}${text ? '<span>'+text+'</span>' : ''}</button>`
    const chat = onChat ? button('ask','message-square','带入对话') : ''
    const hostLabel = `<span class="ops-host" title="${escape(host)}"><i class="${server?.online===false?'ops-offline':''}"></i>${escape(host)}</span>`
    let timer, action, fitTerminal
    const notify = text => {
      clearTimeout(timer)
      $('.ops-notice')?.remove()
      const el=document.createElement('div')
      el.className='ops-notice'
      el.setAttribute('role','status')
      el.textContent=text
      root.append(el)
      timer=setTimeout(()=>el.remove(),1800)
    }
    async function copy(text) {
      try {
        if (!navigator.clipboard) throw new Error()
        await navigator.clipboard.writeText(text)
        notify('已复制')
      } catch {
        const field = document.createElement('textarea')
        field.value = text
        field.style.position='absolute'
        root.append(field)
        field.select()
        const ok = document.execCommand('copy')
        field.remove()
        notify(ok?'已复制':'请选中文本后按 Ctrl+C')
      }
    }
    root.addEventListener('click', e => {
      const el=e.target.closest('[data-ops]')
      if (el) action?.(el.dataset.ops, el)
    })

    function renderTerminal() {
      if (!state.ready) {
        for (const cmd of ['systemctl status nginx','ss -lntp']) {
          state.transcript.push({cwd:state.cwd, cmd, output:simulate(cmd,state,host)})
          state.history.push(cmd)
        }
        state.ready=true
      }
      if (state.applied && !state.showVerified) {
        for (const cmd of ['sudo nginx -t','sudo systemctl reload nginx','curl -I http://localhost/api/health']) {
          state.transcript.push({cwd:state.cwd,cmd,output:cmd.includes('reload')?'':simulate(cmd,state,host),verification:true})
        }
      }
      if (!state.applied && state.showVerified) state.transcript=state.transcript.filter(r=>!r.verification)
      state.showVerified=state.applied
      const prompt = cwd => `<span class="ops-prompt">${escape(state.user)}@${escape(host)}</span><span class="ops-path">:${escape(cwd)}</span>$`
      root.innerHTML = `<div class="ops-bar"><span class="ops-shell">bash</span><span class="ops-tip">模拟终端</span><span class="ops-gap"></span>
        ${button('help','book-open','可用命令') + button('clear','brush','清空终端') + chat}</div>
        <div class="ops-console"><div class="ops-output" role="log"></div>
          <div class="ops-prompt-line"><span class="ops-cwd"></span><input class="ops-command" aria-label="模拟终端命令" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="输入 help 查看示例"></div>
        </div>`
      const input=$('.ops-command'), viewport=$('.ops-console')
      let index=state.history.length
      let pinned=true
      viewport.onscroll=()=>{pinned=viewport.scrollHeight-viewport.scrollTop-viewport.clientHeight<8}
      fitTerminal=new ResizeObserver(()=>{if(pinned) viewport.scrollTop=viewport.scrollHeight})
      fitTerminal.observe(viewport)
      input.value=state.input
      function update() {
        $('.ops-output').innerHTML=state.transcript.map(({cwd,cmd,output})=>
          `<div>${prompt(cwd)} ${escape(cmd)}</div>${output?'<div class="ops-result">'+escape(output)+'</div>':''}`).join('')
        $('.ops-cwd').innerHTML=prompt(state.cwd)
        pinned=true
        viewport.scrollTop=viewport.scrollHeight
      }
      function submit(cmd) {
        if (cmd.trim()) state.history.push(cmd)
        if (cmd.trim()==='clear') state.transcript=[]
        else state.transcript.push({cmd,cwd:state.cwd,output:simulate(cmd,state,host)})
        if (state.transcript.length>120) state.transcript.shift()
        if (state.history.length>120) state.history.shift()
        index=state.history.length
        state.input=input.value=''
        update()
        input.focus()
      }
      viewport.onclick=()=>{if (!window.getSelection()?.toString()) input.focus()}
      input.oninput=()=>{state.input=input.value}
      input.onkeydown=e=>{
        if (e.isComposing) return
        if (e.key==='Enter') submit(input.value)
        if (e.key==='ArrowUp'||e.key==='ArrowDown') {
          e.preventDefault()
          index=Math.min(state.history.length,Math.max(0,index+(e.key==='ArrowUp'?-1:1)))
          input.value=state.history[index]??state.input
          input.setSelectionRange(input.value.length,input.value.length)
        }
        if (e.key==='l'&&e.ctrlKey) {e.preventDefault(); state.transcript=[]; update()}
        if (e.key==='Tab' && input.value && !e.shiftKey) {
          const match=commands.find(c=>c!==input.value && c.startsWith(input.value))
          if (match) { e.preventDefault(); state.input=input.value=match }
        }
      }
      action=key=>{
        if (key==='help') submit('help')
        if (key==='clear') {state.transcript=[];update();input.focus()}
        if (key==='ask') {
          const last=state.transcript.at(-1)
          onChat?.(last ? `请分析 ${host} 的终端输出。\n$ ${last.cmd}\n${last.output}` : `帮我检查 ${host} 的服务运行状态。`)
        }
      }
      update()
    }

    function renderFiles() {
      const file=state.selected
      const editing=state.drafts.has(file)
      const content=state.drafts.get(file)??current(state,file)
      function tree(path,depth=0) {
        return dirs.get(path).map(item=>{
          const folder=dirs.has(item), open=state.open.has(item)
          const kind=folder?(open?'folder-open':'folder'):item.endsWith('.log')?'file-text':'file-code'
          return `<button type="button" class="ops-node${item===file?' ops-active':''}" style="--depth:${depth}" data-ops="open" data-path="${item}" title="${item}" ${folder?'aria-expanded="'+open+'"':''}>
            ${folder?icon(open?'chevron-down':'chevron-right',12):'<span></span>'}${icon(kind,15)}<span>${basename(item)}</span>
            ${state.drafts.has(item)?'<b>•</b>':!folder&&current(state,item)!==original[item]?'<b>M</b>':''}
          </button>${open?tree(item,depth+1):''}`
        }).join('')
      }
      const tool=onTool ? button('diff','file-diff','查看变更') : ''
      const actions=editing ?
        button('discard','undo-2','取消编辑')+button('save','save','模拟保存（Ctrl+S）','保存',true) :
        button('edit','pencil','编辑文件')+button('copy','copy','复制文件内容')+tool+chat
      const scroll=$('.ops-tree')?.scrollTop||0
      root.innerHTML=`<div class="ops-bar">
        ${button('tree','files','切换文件树')}<span class="ops-filepath" title="${file}"><bdi dir="ltr">${file}</bdi></span>${actions}
      </div>
      <div class="ops-workbench ${state.tree||''}">
        <div class="ops-tree"><div class="ops-tree-head">${hostLabel}${button('tree','x','收起文件树')}</div>${tree('/')}</div>
        <div class="ops-source">${editing?
          '<textarea class="ops-editor" spellcheck="false" aria-label="编辑 '+basename(file)+'" wrap="off" maxlength="16000"></textarea>' :
          '<div class="ops-code">'+content.split('\n').map((line,i)=>`<div class="ops-row"><span>${i+1}</span><code>${highlight(line)}</code></div>`).join('')+'</div>'}
          <div class="ops-status"><span>${editing?'编辑中 · 仅保存到本次预览':content!==original[file]?'已修改 · 本地预览':'只读预览'}</span><span class="ops-gap"></span><span>${content.split('\n').length} 行</span><span>UTF-8</span></div>
        </div>
      </div>`
      const treeBox=$('.ops-tree'), editor=$('.ops-editor')
      treeBox.scrollTop=scroll
      if (editor) {
        editor.value=content
        editor.oninput=()=>state.drafts.set(file,editor.value)
        editor.onkeydown=e=>{
          if ((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s') {e.preventDefault();action('save')}
          if (e.key==='Tab'&&!e.shiftKey) {e.preventDefault();editor.setRangeText('    ',editor.selectionStart,editor.selectionEnd,'end');editor.dispatchEvent(new Event('input'))}
        }
      }
      action=(key,el)=>{
        if (key==='tree') state.tree=getComputedStyle(treeBox).display==='none'?'ops-show':'ops-hide'
        if (key==='open') {
          const item=el.dataset.path
          if (dirs.has(item)) {
            if (state.open.has(item)) state.open.delete(item)
            else state.open.add(item)
          } else {
            state.selected=item
            if (root.clientWidth<580) state.tree=''
          }
        }
        if (key==='edit') state.drafts.set(file,content)
        if (key==='discard') state.drafts.delete(file)
        if (key==='save') {
          if (editor.value.split('\n').length>500) return notify('示例编辑器最多支持 500 行')
          state.files[file]=editor.value
          state.saved.add(file)
          state.drafts.delete(file)
        }
        if (key==='copy') return copy(content)
        if (key==='diff') return onTool?.('changes')
        if (key==='ask') return onChat?.(`帮我检查 ${host} 上的 ${file}，给出修改建议。`)
        renderFiles()
        if (key==='save') notify('已保存到本次预览')
        if (key==='edit') $('.ops-editor')?.focus()
      }
    }

    function renderChanges() {
      const changed=files.filter(file=>proposed(state,file)!==original[file])
      const blocks=changed.map(file=>{
        const rows=diff(original[file],proposed(state,file))
        const added=rows.filter(r=>r.type==='add').length
        const removed=rows.filter(r=>r.type==='del').length
        const open=!state.closed.has(file)
        const row=r=>{
          const symbol={add:'+',del:'−',same:' '}[r.type]
          const port=r.type==='add'?'3001':'3000'
          const code=highlight(r.text)
          const inner=r.type==='same'?code:code.replace(port,`<mark>${port}</mark>`)
          return `<div class="ops-patch ops-${r.type}">
            <span>${r.old||''}</span><span>${r.next||''}</span><b>${symbol}</b><code>${inner}</code></div>`
        }
        return `<section class="ops-block">
          <div class="ops-changehead">
            <button type="button" aria-expanded="${open}" data-ops="fold" data-path="${file}">
              ${icon(open?'chevron-down':'chevron-right',14)}${icon('file-code',15)}
              <span class="ops-filepath" title="${file}"><bdi dir="ltr">${file}</bdi></span>
              <span class="ops-green">+${added}</span><span class="ops-red">−${removed}</span>
            </button>${onTool?`<button type="button" class="ops-btn" title="在文件中打开" aria-label="在文件中打开" data-ops="file" data-path="${file}">${icon('arrow-up-right',15)}</button>`:''}
          </div>
          ${open?`<div class="ops-unified">${rows.map(row).join('')}</div>`:''}
        </section>`
      }).join('')
      root.innerHTML=`<div class="ops-bar">${hostLabel}<span class="ops-tip">${changed.length} 个文件 · ${state.applied?'已应用':'预览'}</span><span class="ops-gap"></span>
        ${button('wrap','corner-down-left','自动换行','',state.wrap)+chat}</div>
        <div class="ops-scroll ${state.wrap?'ops-wrap':''}">${blocks||'<div class="ops-empty">暂无文件变更</div>'}</div>`
      action=(key,el)=>{
        const file=el.dataset.path
        if (key==='file') { state.selected=file;state.tree='';return onTool?.('files') }
        if (key==='ask') return onChat?.(changed.length ? `复核 ${host} 上 ${changed.join('、')} 的变更，说明影响范围和验证步骤。` : `帮我检查 ${host} 的配置。`)
        if (key==='wrap') state.wrap=!state.wrap
        if (key==='fold') {
          if (state.closed.has(file)) state.closed.delete(file)
          else state.closed.add(file)
        }
        const scroll=$('.ops-scroll').scrollTop
        renderChanges()
        $('.ops-scroll').scrollTop=scroll
      }
    }

    function renderLogs() {
      const entries=state.applied ? [...verified,...logs] : logs
      root.innerHTML=`<div class="ops-bar">
        <label class="ops-search">${icon('search',14)}<input type="search" placeholder="搜索日志" aria-label="搜索日志"></label>
        <select class="ops-select" aria-label="按日志级别筛选"><option value="all">全部级别</option><option value="error">错误</option><option value="warn">警告</option><option value="info">信息</option></select>
        <span class="ops-gap"></span><span class="ops-count"></span>${chat}
        </div><div class="ops-scroll"></div>`
      const search=$('.ops-search input'), level=$('.ops-select')
      search.value=state.query
      level.value=state.level
      function filter() {
        let count=0
        $('.ops-scroll').innerHTML=entries.map((entry,index)=>{
          const [time,severity,service,text,details]=entry
          if (state.level!=='all' && severity!==state.level) return ''
          if (!entry.join(' ').toLowerCase().includes(state.query.toLowerCase().trim())) return ''
          count++
          const open=state.expanded===index
          return `<div class="ops-log">
            <button type="button" data-ops="expand" data-index="${index}" class="ops-entry" aria-expanded="${open}">
              <time>${time}</time><b class="ops-${severity}">${severity.toUpperCase()}</b>
              <span class="ops-service">${service}</span><span class="ops-summary">${escape(text)}</span>${icon(open?'chevron-down':'chevron-right',13)}
            </button>
            ${open?`<div class="ops-extra"><code>${escape(details)}</code><div>${button('copy','copy','复制日志')}${onChat?button('explain','message-square','带入对话','带入对话'):''}</div></div>`:''}</div>`
        }).join('')||'<div class="ops-empty">没有匹配的日志<button type="button" class="ops-btn" data-ops="reset">清除筛选</button></div>'
        $('.ops-count').textContent=count+' 条'
      }
      search.oninput=()=>{state.query=search.value;filter()}
      search.onkeydown=e=>{if(e.key==='Escape'&&search.value)e.stopPropagation()}
      level.onchange=()=>{state.level=level.value;filter()}
      action=(key,el)=>{
        if (key==='expand') {
          const index=Number(el.dataset.index)
          state.expanded=state.expanded===index?-1:index
          filter()
          $('button[data-index="'+index+'"]')?.focus({preventScroll:true})
        }
        if (key==='reset') {state.query=search.value='';state.level=level.value='all';filter()}
        if (key==='copy') copy(entries[state.expanded].join('  '))
        if (key==='explain') onChat?.(`请分析 ${host} 上的这条日志。\n${entries[state.expanded].join('  ')}`)
        if (key==='ask') onChat?.(`分析 ${host} 的${state.level==='all'?'':level.selectedOptions[0].textContent}日志${state.query?'，重点看「'+state.query+'」':''}，给出排查建议。`)
      }
      filter()
    }
    const render={terminal:renderTerminal,files:renderFiles,changes:renderChanges,logs:renderLogs}
    render[type]?.()
    return () => {clearTimeout(timer);fitTerminal?.disconnect();root.remove()}
  }
})()
