// Local UI study. No requests, shell access or server credentials.
(() => {
'use strict';

const $=s=>document.querySelector(s)
const esc=s=>String(s??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[v])
const ic=(name,size=16)=>`<svg aria-hidden="true" class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${studioIcons[name]||studioIcons.box}</svg>`
const mark=(sz=24)=>`<svg width="${sz}" height="${sz}" viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="15" cy="16" r="11" stroke="currentColor" stroke-width="4.4"/><path d="M26.3 4.8v22.4" stroke="currentColor" stroke-linecap="round" stroke-width="4.4"/><circle cx="15" cy="16" r="4.45" fill="var(--jade)"/></svg>`
const btn=(act,icon,label,cls='',size=16)=>`<button type="button" class="btn ${cls}" data-do="${act}" title="${esc(label)}" aria-label="${esc(label)}">${icon?ic(icon,size):''}${cls.split(' ').includes('solo')?'':`<span>${esc(label)}</span>`}</button>`
const ib=(act,icon,label,cls='',size=16)=>btn(act,icon,label,'solo '+cls,size)
const modes=[['a','专注对话','message-square'],['b','并排协作','columns-2'],['c','运维总览','layout-grid']]
const hosts=['prod-web-01','staging-02','dev-box']
const models=['DeepSeek V4 Pro','GPT-5.4','Claude Sonnet 4.6']
const perms=['写操作确认','只读','全部确认']
const tools={changes:['file-diff','变更'],files:['folder-open','文件'],terminal:['square-terminal','终端'],logs:['scroll-text','日志']}
const examples=[
  ['排查 Nginx 502 错误',0,'刚刚','网站一直报 502，帮我找到原因并修好。',''],
  ['清理 Docker 磁盘空间',0,'18 分钟前','磁盘快满了，帮我看看哪些内容可以清理。','镜像缓存占用了 6.2 GB，其中 3.8 GB 未被容器引用。建议先核对保留版本，再清理旧镜像。数据卷和运行中的容器无需处理。'],
  ['配置 HTTPS 证书',0,'昨天','检查网站的证书和续签计划。','证书还在有效期内，自动续签任务每天执行两次。下一次续签检查安排在明天凌晨。'],
  ['部署工作室官网',1,'昨天','发布工作室官网，部署完成后帮我验证。','最近一次部署已通过验证。静态资源与首页都返回 HTTP 200，可以在「我的部署」查看各阶段记录。'],
  ['检查 API 响应延迟',1,'周一','测试环境里接口有点慢，能看下吗？','最近 15 分钟请求耗时的 P95 为 210 ms，主要耗时集中在数据库查询。建议从慢查询日志开始排查。'],
  ['备份 PostgreSQL',2,'周日','查一下最新一次备份。','最新快照创建于今天 03:00，大小 426 MB，保留周期为 7 天。'],
  ['初始化开发环境',2,'上周','确认项目能否在这台机器上构建。','Node.js 22、Git 与项目依赖均已就绪，当前用户可访问工作目录。']
]
let serial=1
const hostInfo=h=>window.getDemoHosts().find(x=>x.name===(h??s.host))
const seededHosts=hosts.slice()
const seedTasks=()=>examples.map(([title,h,time,q,answer],id)=>({title,host:hostInfo(seededHosts[h])?.name||hosts[0],time,q,answer,id,flow:id===0?'pending':'done',draft:'',extra:[],files:[]}))
const makeMode=m=>({mode:m,theme:m==='b'?'dark':'light',page:m==='c'?'home':'chat',id:0,host:hosts[0],tasks:seedTasks(),tool:m==='b'?'changes':'',bottom:m==='b',expanded:false,side:matchMedia('(max-width:700px)').matches,model:models[0],perm:perms[0],collapsed:[],homeDraft:'',homeFiles:[],filter:'all',tab:'all',motion:true,scene:true,sideWidth:0,paneWidth:0,bottomHeight:0,hostDetail:'',deleted:[]})
const modesState=Object.fromEntries(modes.map(([m])=>[m,makeMode(m)]))
let s=modesState[location.hash.slice(1).toLowerCase()]||modesState.a
let toastId,clean=[],open=''
const navs=[['home','layout-dashboard','总览'],['chat','message-square','对话'],['hosts','server','我的主机'],['deploy','layers','我的部署'],['records','history','运行记录']]
let previousHosts=window.getDemoHosts()
function syncHosts(names){
  const live=window.getDemoHosts()
  const renamed=new Map(previousHosts.map(h=>[h.name,live.find(x=>x.id===h.id)?.name]))
  const fallback=live.find(h=>h.online)?.name||names[0]||'未选择'
  const nextName=h=>renamed.get(h)??(names.includes(h)?h:fallback)
  for(const state of Object.values(modesState)){
    state.host=nextName(state.host)
    for(const t of [...state.tasks,...state.deleted])t.host=nextName(t.host)
    state.collapsed=state.collapsed.map(h=>renamed.get(h)).filter(Boolean)
    state.hostDetail=renamed.get(state.hostDetail)||''
    state.filterHost=renamed.get(state.filterHost)||''
  }
  previousHosts=live
  hosts.splice(0,hosts.length,...names)
  if(!live.length)hosts.push('未选择')
  if(s.page==='hosts'&&s.mode==='a'&&$('.tree')){
    const y=$('.tree').scrollTop
    $('.tree').outerHTML=tree()
    $('.tree').scrollTop=y
    $('.hostpin').innerHTML=hostPin()
  }
}
const hostDot=()=>'<i class="dot '+(hostInfo()?.online?'':'off')+'"></i>'
const task=()=>s.tasks.find(t=>t.id===s.id)||s.tasks[0]
const draft=()=>s.page==='home'?s.homeDraft:task().draft
const fileList=()=>s.page==='home'?s.homeFiles:task().files
const setDraft=v=>{ if(s.page==='home')s.homeDraft=v;else task().draft=v }
const status=t=>({pending:'待确认',declined:'已拒绝',running:'执行中',stopped:'已停止',new:'草稿'})[t.flow]||'已完成'
const on=(x,y)=>x===y?' active':''
const getTitle=()=>s.page==='chat'?task().title:navs.find(n=>n[0]===s.page)?.[2]
function toast(message){
  const el=$('#notice')
  el.textContent=message;el.classList.add('visible')
  clearTimeout(toastId)
  toastId=setTimeout(()=>el.classList.remove('visible'),2350)
}
// Use an immutable host ID for the node colour. Connection state is shown separately.
function hostGlyph(name,size=18,tile=true){
  const id=hostInfo(name)?.id
  const tone=id?['mint','blue','violet','sand'][(id-1)%4]:'neutral'
  return `<span aria-hidden="true" class="node-glyph ${tone}${tile?' tile':''}" style="--node-size:${size}px">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">
      <path fill="currentColor" fill-opacity=".12" d="M3 7.4 12 2.5l9 4.9v9.2L12 21.5l-9-4.9z"/>
      <path stroke="none" fill="currentColor" fill-opacity=".22" d="M12 12.3 21 7.4v9.2L12 21.5z"/>
      <path d="m3 7.4 9 4.9 9-4.9m-9 4.9v9.2M6.5 13l2.3 1.25"/>
    </svg></span>`
}
function hostPin(){
  return `${hostGlyph(s.host,34)}<span><b>${esc(s.host)}</b><small>${hostDot()} ${hostInfo()?.online?'已连接':'未连接'}</small></span>${ic('chevrons-up-down',14)}`
}
function focusHeader(){
  const chat=s.page==='chat'
  const title=esc(getTitle())
  return `<header class="focus-header${s.side?' folded':''}">
    <div class="focus-brand">
      <button class="brand" data-do="page-chat" aria-label="回到对话">${mark(25)}<b>aye-aye</b></button>
      <button class="variant" data-do="variants" title="切换离线原型" aria-label="切换离线原型，当前方案 A">方案 A ${ic('chevron-down',12)}</button>
      ${ib('sidebar','panel-left',s.side?'展开侧栏':'收起侧栏','',17)}
    </div>
    <div class="focus-line">
      ${chat?`<button data-do="host" class="crumb" title="切换主机 · ${esc(s.host)}">${hostGlyph(s.host,17,false)}<span>${esc(s.host)}</span></button>
        <span class="slash">/</span>
        <button class="pagetitle" data-do="tasks" title="${title}"><span>${title}</span>${ic('chevron-down',13)}</button>`
        :btn('page-chat','arrow-left','返回对话','return-chat')}
      <span class="flex"></span>
      ${btn('tool-terminal','square-terminal','终端','tool-action'+(chat&&s.bottom?' active':''),16)}
      ${btn('tool-files','folder-open','文件','tool-action'+(chat&&s.tool==='files'?' active':''),16)}
      ${chat?ib('panel','panel-right',s.tool?'收起工具区':'展开工具区',s.tool?'active':'',17):''}
      <span class="sep"></span>${ib('options','ellipsis','更多操作','',18)}
    </div>
  </header>`
}
function topbar(){
  if(s.mode==='a')return focusHeader()
  return `<header class="top">
    <div class="brandgroup">${s.mode==='a'?ib('sidebar','panel-left',s.side?'展开侧栏':'收起侧栏','',17):''}
    <button class="brand" data-do="${s.mode==='c'?'page-home':'page-chat'}">${mark(25)}<b>aye-aye</b></button>
    <button class="demo" data-do="about" title="关于本地原型">离线原型</button></div>
    <div class="switcher" role="group" aria-label="切换原型">${modes.map(([key,label],i)=>`<button title="Alt + ${i+1}" data-do="mode-${key}" aria-pressed="${key===s.mode}"><b>${key.toUpperCase()}</b>${label}</button>`).join('')}</div>
    <div class="topactions">${ib('reset','rotate-ccw','重置本方案')}${ib('keys','keyboard','快捷键')}${ib('theme',s.theme==='dark'?'sun':'moon',s.theme==='dark'?'切换到浅色':'切换到深色')}<i></i>${ib('settings','settings','偏好设置', '',17)}</div>
  </header>`
}
function tree(){
  return `<div class="tree">${hosts.map((h,i)=>{
    const entries=s.tasks.filter(t=>t.host===h)
    if(!entries.length)return ''
    const hidden=s.collapsed.includes(h)
    return `<section><button class="hostfolder" data-do="fold-${i}" aria-expanded="${!hidden}">${hostGlyph(h,17,false)}<span>${esc(h)}</span>${ic(hidden?'chevron-right':'chevron-down',13)}</button>${hidden?'':entries.map(t=>`<button class="taskline${s.page==='chat'?on(t.id,s.id):''}" data-do="task-${t.id}" title="${esc(t.title)}"><span>${esc(t.title)}</span>${t.flow==='pending'?'<i class="dot wait"></i>':t.flow==='running'?ic('loader-circle',13):`<time>${t.time.replace(' 分钟前','m')}</time>`}</button>`).join('')}</section>`
  }).join('')}</div>`
}
function navigation(){
  if(s.mode==='c')return `<nav class="nav-c">${navs.map(([p,i,n])=>btn('page-'+p,i,n,on(p,s.page))).join('')}<span class="flex"></span><button data-do="search" class="finder">${ic('search',15)}搜索任务和主机 <kbd>Ctrl K</kbd></button>${btn('new','plus','新对话','primary')}</nav>`
  if(s.mode==='b')return `<nav class="rail">
    ${ib('new','square-pen','新对话','',19)}
    ${ib('search','search','搜索任务和主机','',19)}
    <hr>${navs.slice(1).map(([p,i,n])=>ib('page-'+p,i,n,on(p,s.page),19)).join('')}
    <hr>${['files','terminal','logs'].map(k=>ib('tool-'+k,tools[k][0],tools[k][1],s.page==='chat'&&((k==='terminal'&&s.bottom)||s.tool===k)?'chosen':'',19)).join('')}
    <span class="flex"></span>${ib('host','server-cog','切换主机','',18)}${ib('settings','settings','偏好设置','',18)}
  </nav>`
  if(s.side)return `<nav class="rail">${ib('new','square-pen','新对话','',18)}${ib('search','search','搜索','',18)}<hr>${navs.slice(1).map(([p,i,n])=>ib('page-'+p,p==='hosts'?'box':i,n,on(p,s.page),18)).join('')}<span class="flex"></span><button data-do="host" title="切换主机" aria-label="切换主机">${hostGlyph(s.host,31)}</button>${ib('settings','settings','偏好设置')}</nav>`
  return `<aside class="sidebar">
    <div class="side-nav">
      ${btn('new','square-pen','新对话','newtask',17)}
      <button class="btn" data-do="search">${ic('search',17)}搜索<kbd>Ctrl K</kbd></button>
      ${navs.slice(2).map(([p,i,n])=>btn('page-'+p,p==='hosts'?'box':i,n,on(p,s.page),17)).join('')}
    </div>
    <div class="treehead">最近对话<span class="flex"></span>${ib('collapse-groups','list-tree','展开或收起主机分组','',15)}</div>
    ${tree()}
    <div class="sidefoot"><button class="hostpin" data-do="host" title="切换主机">${hostPin()}</button>${ib('settings','settings','偏好设置','',17)}</div>
    <div class="sizing left-size" data-size="left"></div>
  </aside>`
}
function hostbutton(){return `<button class="btn hostpick" data-do="host">${hostDot()}<span>${esc(s.host)}</span>${ic('chevron-down',13)}</button>`}
function bar(){
  const t=task(),m=s.mode
  if(m==='a')return ''
  return `<div class="chatbar">
    ${m==='b'?ib('tasks','history','全部会话')+`<span class="sep"></span>`:''}
    ${m==='c'?ib('page-home','arrow-left','返回总览'):''}
    ${m!=='b'?`<button data-do="host" class="crumb">${ic('server',15)} ${esc(s.host)}</button><span class="slash">/</span>`:''}
    <button class="pagetitle" data-do="tasks">${esc(t.title)}${ic('chevron-down',13)}</button>
    <span class="flex"></span>
    ${m==='b'?ib('new','square-pen','新对话'):ib('tool-terminal','square-terminal','终端',s.bottom?'chosen':'',17)+ib('tool-files','folder-open','文件',on(s.tool,'files'),17)}
    ${ib('options','ellipsis','会话操作','',18)}
    <span class="sep"></span>${ib('panel',s.tool?'panel-right-close':'panel-right',s.tool?'收起工具区':'展开工具区','',17)}
  </div>`
}


const tasksQuick=[['activity','巡检主机','检查主机的 CPU、内存、磁盘与服务运行情况。'],['text-search','排查日志','分析最近一小时的 Nginx 错误日志，找出 502 的原因。'],['hard-drive','分析磁盘','找出磁盘占用较高的目录，先不要删除文件。'],['rocket','部署项目','']]
function quick(){
  return `<div class="suggest">${tasksQuick.map(([i,l],k)=>btn('quick-'+k,i,l,'',15)).join('')}</div>`
}
function composer(welcome=false){
  const b=s.mode==='b',running=s.page==='chat'&&task().flow==='running'
  return `<div class="compose-wrap">
    ${s.page==='chat'&&task().origin?btn('origin','layers','返回部署记录','origin',14):''}
    <div class="composer">
    ${fileList().length?`<div class="attachments">${fileList().map((v,i)=>`<button class="btn" data-do="drop-${i}">${ic('paperclip',13)}<span>${esc(v)}</span>${ic('x',13)}</button>`).join('')}</div>`:''}
    <textarea id="draft" aria-label="对话输入框" rows="${welcome?2:1}" placeholder="${welcome?'描述你的任务，或粘贴一段日志…':'补充要求，或输入 / 查看快捷指令…'}">${esc(draft())}</textarea>
    <div class="compose-actions">
      ${ib('attach','plus','添加附件和工具','attach',18)}
      ${b?'':hostbutton()}
      <button class="btn perm" data-do="permission" title="权限模式">${ic(s.perm==='只读'?'lock-keyhole':'shield-check',15)}<span>${s.perm}</span>${ic('chevron-down',12)}</button>
      <span class="flex"></span>
      <button class="btn model" data-do="model" title="选择模型"><span>${esc(s.model)}</span>${ic('chevron-down',13)}</button>
      ${running?ib('stop','square','停止任务','send stop',13):`<button data-do="send" class="btn solo send" aria-label="发送" title="发送 (Enter)" ${draft().trim()||fileList().length?'':'disabled'}>${ic('arrow-up',19)}</button>`}
    </div></div>
    ${b?`<div class="under-bar">${hostbutton()}<span class="flex"></span><span>Enter 发送</span></div>`:''}
  </div>`
}
const inspections=[
  ['检查 Nginx 状态','systemctl status nginx','active (running)'],
  ['读取错误日志','tail -n 50 /var/log/nginx/error.log','connect() failed (111: Connection refused) · upstream 127.0.0.1:3000'],
  ['核对监听端口','ss -lntp','LISTEN   0   511   127.0.0.1:3001   node']
]
function inspect(t){
  return `<div class="steps"><button class="progressline" data-do="steps">${ic('list-checks',16)}<span>已完成 3 项检查</span><em>·</em> 12 秒 ${ic(t.steps?'chevron-up':'chevron-right',14)}</button>
    ${t.steps?`<div class="checks">${inspections.map(([label,cmd,result],i)=>`<div><button data-do="inspect-${i}">${ic('check',13)}${label}<code>${esc(cmd)}</code>${ic('chevron-right',13)}</button>${t.inspect===i?`<pre>${esc(result)}</pre>`:''}</div>`).join('')}</div>`:''}</div>`
}
function proposal(t){
  const b=s.mode==='b',stage=t.replying?t.prior:t.flow
  const accepted=stage==='done',pending=stage==='pending',running=stage==='running'
  return `<div class="proposal">
    <button class="diffbar" data-do="${b?'show-changes':'diff'}">
    ${ic('file-code',16)}<strong>app.conf</strong>${b?'':'<span class="dir">/etc/nginx/conf.d</span>'}
    <span class="flex"></span><span class="plus">+1</span><span class="minus">−1</span>${ic(b?'arrow-up-right':t.diffHidden?'chevron-right':'chevron-down',14)}</button>
    ${!b&&!t.diffHidden?`<div class="codepatch"><div class="rm"><span>6</span><b>−</b><code>proxy_pass http://127.0.0.1:<mark>3000</mark>;</code></div><div class="add"><span>6</span><b>+</b><code>proxy_pass http://127.0.0.1:<mark>3001</mark>;</code></div></div>`:''}
    <div class="approve ${accepted?'approved':''}">
      <div class="approve-copy">${ic(pending?'shield-alert':accepted?'circle-check':running?'loader-circle':'circle-alert',17)}<strong>${pending?'允许修改并重载 Nginx 吗？':accepted?'修改已验证，服务恢复正常':running?'正在检查配置并重载…':stage==='stopped'?'已停止模拟':'已拒绝，未更改配置'}</strong></div>
      ${pending?`<p>目标 <b>${esc(t.host)}</b>，先检查配置，验证通过后再重载。</p>
        <div class="decision">${btn('show-changes','git-compare','查看变更','textonly',14)}<span class="flex"></span>${btn('reject','','拒绝','border')}${s.perm==='只读'?btn('permission','lock-keyhole','当前只读','border'):btn('approve','check','允许本次','primary',15)}</div>`:
        `<div class="decision">${accepted?'<code>HTTP 200 OK</code>':''}<span class="flex"></span>${running?btn('stop','','停止','border'):btn('again','rotate-ccw','重新体验审批','textonly',14)}</div>`}
    </div>
  </div>`
}
function response(t){
  const initial=t.id===0||t.nginx
  return `<div class="userline"><div>${esc(t.q)}</div></div>
  <article class="reply">
    <div class="agentlabel">${mark(21)}<strong>aye</strong>${initial&&t.flow==='pending'?'<span class="pending"><i class="dot wait"></i>等待确认</span>':''}</div>
    ${initial?`${inspect(t)}<p>找到了，<strong>Nginx 转发到了旧端口。</strong> 应用现在监听 <code>3001</code>，但上游配置仍指向 <code>3000</code>，因此请求返回 502。</p>${proposal(t)}`:`<p>${esc(t.answer||'正在分析示例任务…')}</p>${t.flow==='done'?`<div class="mini-actions">${ib('copy','copy','复制回答','',14)}${btn('tool-logs','scroll-text','查看日志','textonly',14)}${t.title.includes('部署')?btn('page-deploy','layers','我的部署','textonly',14):''}</div>`:''}`}
  </article>${t.extra.map(item=>`<div class="userline"><div>${esc(item.q)}</div></div><article class="reply"><div class="agentlabel">${mark(21)}<strong>aye</strong></div><p>${esc(item.answer)}</p></article>`).join('')}`
}
function chatBody(){
  const t=task(),fresh=t.flow==='new'
  return `<div class="thread${fresh?' fresh':''}">${bar()}<div class="feed"><div class="column">
    ${fresh?`<div class="welcome">${mark(42)}<h1>今天想折腾点什么？</h1>${composer(true)}${quick()}</div>`:response(t)}
    </div></div>${fresh?'':`<div class="composer-dock"><div class="column">${composer()}</div></div>`}
    </div>`
}
function toolTabs(bottom=false){
  const k=bottom?'terminal':s.tool
  return `<section class="tool-surface ${bottom?'low':'right-pane'}">
    <div class="tooltabs">${(bottom?['terminal']:['changes','files','logs']).map(a=>btn('show-'+a,tools[a][0],tools[a][1],on(a,k),15)).join('')}
    <span class="flex"></span>${bottom?`<span class="connected">${hostDot()}${esc(s.host)}</span>`:''}
    ${ib(bottom?'fullterm':'fulltool',s.expanded===(bottom?'terminal':'tool')?'minimize-2':'maximize-2','切换面板大小','',14)}
    ${ib(bottom?'closeterm':'closetool','x','关闭面板','',15)}</div>
    <div class="toolmount" id="${bottom?'terminal':'tool'}"></div></section>`
}
function chatLayout(){
  const b=s.mode==='b', showRight=!!s.tool||b&&s.bottom
  const bottom=s.bottom?`<div class="sizing horizontal" data-size="bottom"></div>${toolTabs(true)}`:''
  return `<div class="desk ${b?'idesplit':''} ${s.expanded?'full-'+s.expanded:''}">
    <div class="workspace ${showRight?'split':''}">${chatBody()}
    ${showRight?`<div class="sizing vertical" data-size="pane"></div><div class="tools-stack">${s.tool?toolTabs():''}${b?bottom:''}</div>`:''}</div>
    ${b?'':bottom}
    </div>`
}
function spark(v){
  const a=[16,19,20,9,13,21,14,9,7,16,11,8,15,20,15,18,16,7,9,12,11,8,5,12,8,16,13,7,15,14]
  const points=a.map((_,i)=>`${i*4},${a[(i+v*7)%a.length]}`).join(' ')
  return `<svg width="116" height="27" viewBox="0 0 116 27" preserveAspectRatio="none"><polygon points="0,27 ${points} 116,27" fill="currentColor" opacity=".07"/><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`
}
function dashboard(){
  const n=s.tasks.filter(t=>t.flow==='pending').length,pending=s.tab==='pending'
  return `<div class="dashboard"><div class="overview">
    <div class="coastal">${s.scene?'<canvas id="sea" aria-hidden="true"></canvas>':''}
    <div class="coast-copy"><div class="overline"><i class="dot"></i> ${hosts.length} 台主机 · ${n} 项待确认</div>
    <h1>今天想折腾点什么？</h1>${composer(true)}</div>${ib('scene',s.scene?'image-off':'image',s.scene?'隐藏海景':'显示海景','scenebtn',15)}</div>
    ${quick()}
    <div class="overview-grid">
    <section class="taskdata"><header><h2>最近任务</h2><button class="${pending?'active':''}" data-do="pending">待确认 ${n}</button><span class="flex"></span>${btn('tasks','arrow-up-right','查看全部','textonly',14)}</header>
    <div class="rows">${s.tasks.filter(t=>!pending||t.flow==='pending').slice(0,6).map(t=>`<button data-do="task-${t.id}" class="datarow"><i class="squareico t${t.id%4}">${ic(['text-search','hard-drive','shield-check','rocket','activity','database','server'][t.id]||'message-square',17)}</i><span><strong>${esc(t.title)}</strong><small>${esc(t.host)}</small></span><span class="flex"></span><em class="pill ${t.flow}">${status(t)}</em><time>${t.time}</time>${ic('chevron-right',13)}</button>`).join('')||'<p class="empty">没有等待确认的任务</p>'}</div></section>
    <section class="hostdata"><header><h2>主机状态</h2><span class="flex"></span>${btn('page-hosts','arrow-up-right','管理主机','textonly',14)}</header><div class="rows">
      ${hosts.slice(0,3).map((h,i)=>`<button data-do="detail-${i}" class="hostdata-row"><div><strong><i class="dot ${hostInfo(h)?.online?'':'off'}"></i>${esc(h)}</strong><small>${hostInfo(h)?.online?`CPU ${hostInfo(h).cpu}%　内存 ${hostInfo(h).mem}%`:`未连接　·　${hostInfo(h)?.age??0} 分钟前采样`}</small></div>${spark(i)}</button>`).join('')}
    </div>${btn('page-deploy','layers','我的部署','deploygo',17)}</section>
    </div></div></div>`
}


function records(){
  return `<div class="records"><div><header><h1>运行记录</h1>${btn('tool-logs','scroll-text','主机日志','border')}</header>
  <div class="recordtabs">${btn('filter-all','history','全部任务',on(s.filter,'all'))}${btn('filter-pending','shield-alert','待确认',on(s.filter,'pending'))}${btn('filter-done','circle-check','已完成',on(s.filter,'done'))}</div>
  <div class="recordrows"><div class="rhead"><span>任务</span><span>目标主机</span><span>状态</span><span>时间</span></div>${s.tasks.filter(t=>s.filter==='all'||s.filter===t.flow).map(t=>`<button class="rhead" data-do="task-${t.id}"><b>${esc(t.title)}</b><code>${esc(t.host)}</code><span><em class="pill ${t.flow}">${status(t)}</em></span><time>${t.time}</time></button>`).join('')||'<p class="empty">暂无符合条件的任务</p>'}</div></div></div>`
}
function render(keep=false){
  const saved=keep?$('.feed')?.scrollTop:undefined
  close()
  clean.forEach(cb=>cb?.());clean=[]
  const m=s.mode,b=m==='b'
  document.documentElement.classList.toggle('dark',s.theme==='dark')
  document.body.dataset.mode=m
  document.body.dataset.page=s.page
  document.body.toggleAttribute('data-static',!s.motion)
  document.title=`aye-aye · ${modes.find(a=>a[0]===m)[1]} · ${getTitle()}`
  const el=$('#app')
  el.style.cssText=`${s.sideWidth?'--side-width:'+s.sideWidth+'px;':''}${s.paneWidth?'--pane-width:'+s.paneWidth+'%;':''}${s.bottomHeight?'--low-height:'+s.bottomHeight+'px;':''}`
  el.innerHTML=`${topbar()}<div class="shell">${navigation()}<main id="view">
    ${s.page==='chat'?chatLayout():s.page==='home'?dashboard():s.page==='records'?records():'<div id="module"></div>'}
  </main></div>${b?`<footer class="statusbar">${hostbutton()}<span class="sep"></span>${ic('activity',13)} CPU ${hostInfo()?.cpu??'—'}% <span>内存 ${hostInfo()?.mem??'—'}%</span><span class="flex"></span>${btn('keys','keyboard','快捷键')}${ic('shield-check',13)} 离线模拟</footer>`:''}`
  const shared={theme:s.theme,scope:s.mode,applied:s.tasks.some(t=>(t.id===0||t.nginx)&&t.host===s.host&&(t.replying?t.prior:t.flow)==="done"),hosts:window.getDemoHosts(),filterHost:s.filterHost,onDetail:name=>s.hostDetail=name,onHostsChange:syncHosts,returnTo:s.returnTo,newDeployment:s.deployNew,host:s.host,hostName:s.host,icon:ic,onChat:(draft,h,origin)=>newTask(draft,h||s.host,origin),onTool:showTool,onDeploy:h=>{s.filterHost=h;page('deploy')},onHosts:h=>{s.hostDetail=h||'';page('hosts')},onRecords:()=>page('records'),onHost:h=>{if(h&&!hosts.includes(h))hosts.push(h);s.host=h;render()}}
  if(s.page==='deploy'){
    clean.push(window.mountDeploy($('#module'),shared))
    s.deployNew=false;s.returnTo=''
  }
  if(s.page==='hosts')clean.push(window.mountHosts($('#module'),{...shared,hostGlyph:m==='a'?hostGlyph:null,detail:s.hostDetail||undefined}))
  if($('#sea'))clean.push(mountCoast($('#sea')))
  if($('#tool'))clean.push(window.mountOpsTools($('#tool'),{...shared,type:s.tool}))
  if($('#terminal'))clean.push(window.mountOpsTools($('#terminal'),{...shared,type:'terminal'}))
  if($('.feed'))$('.feed').scrollTop=saved??(task().extra.length?$('.feed').scrollHeight:0)
  if($('#draft')) resizeInput()
}
function page(p){s.page=p;s.expanded=false;if(p==='chat'&&s.mode==='b'&&innerWidth<=835){s.tool='';s.bottom=false}if(p!=='hosts')s.hostDetail='';if(p==='chat')s.host=task().host;render()}
function mode(m){s=modesState[m];if(location.hash!=='#'+m) location.hash=m;render()}
function selectTask(id){
  const t=s.tasks.find(t=>t.id===id)
  if(!t)return
  s.id=id;s.host=t.host;s.page='chat';s.expanded=false
  if(innerWidth<=835&&s.mode==='b'){s.tool='';s.bottom=false}
  render()
}
function newTask(draft='',h=s.host,origin=''){
  if(h&&!hosts.includes(h))hosts.push(h)
  let t=s.tasks.find(x=>x.flow==='new'&&!x.draft&&!x.files.length)
  if(!t){t={id:100+serial++,title:'新对话',time:'刚刚',flow:'new',extra:[],files:[]};s.tasks.unshift(t)}
  t.host=h;t.draft=draft||'';t.origin=origin;s.collapsed=s.collapsed.filter(k=>k!==h)
  selectTask(t.id)
  $('#draft')?.focus()
}
function showTool(k,h){
  if(!tools[k])return
  if(h&&typeof h==='string'&&h!==s.host){s.host=h;if(!hosts.includes(h))hosts.push(h)}
  if(s.page!=='chat'){
    const target=s.tasks.find(t=>t.host===s.host)
    if(target)s.id=target.id;else newTask()
    s.page='chat'
  }
  s.expanded=false
  if(k==='terminal')s.bottom=true;else s.tool=k
  render(true)
  if(task().flow==='pending'&&$('.feed')&&$('.decision'))$('.decision').scrollIntoView({block:'nearest'})
}
function close(){
  $('#layers').replaceChildren();open=''
}
const choice=(a,i,l,sub='',selected=false)=>`<button class="choice${selected?' selected':''}" data-do="${a}">${i==='server'&&s.mode==='a'?hostGlyph(l,34):i?ic(i,16):''}<span class="choice-text">${esc(l)}${sub?`<small>${esc(sub)}</small>`:''}</span>${selected?ic('check',15):''}</button>`
function menu(kind,target){
  if(open===kind){close();return}
  close();open=kind
  let html='',title=''
  if(kind==='model'){title='模型选择';html=models.map((m,i)=>choice('modelset-'+i,'box',m,'',s.model===m)).join('')}
  if(kind==='permission'){title='执行权限';html=perms.map((p,i)=>choice('perm-'+i,i===1?'lock-keyhole':'shield-check',p,['执行写操作前询问','仅查看信息','每个操作都需要确认'][i],s.perm===p)).join('')}
  if(kind==='host'){
    title='选择任务主机'
    html=hosts.map((h,i)=>{
      const info=hostInfo(h)
      if(!info)return ''
      if(s.mode!=='a')return choice('hostset-'+i,'server',h,info.address+' · '+(info.online?'已连接':'未连接'),s.host===h)
      return `<button class="choice machine${h===s.host?' selected':''}" data-do="hostset-${i}" aria-pressed="${h===s.host}">
        ${hostGlyph(h,34)}
        <span class="choice-text"><b>${esc(h)}</b><small>${esc(info.address)}<i class="dot${info.online?'':' off'}"></i>${info.online?'已连接':'未连接'}</small></span>
        ${h===s.host?ic('check',16):''}
      </button>`
    }).join('')+'<hr>'+choice('page-hosts',s.mode==='a'?'sliders-horizontal':'server-cog','管理主机')
  }
  if(kind==='variants'){
    title='离线原型'
    html=modes.map(([m,name,glyph])=>choice('mode-'+m,glyph,m.toUpperCase()+'　'+name,'',m===s.mode)).join('')+'<hr>'+choice('about','circle-help','关于原型')
  }
  if(kind==='attach')html=choice('upload','paperclip','添加本地附件','仅预览文件名')+choice('show-files','files','主机文件')+choice('show-terminal','square-terminal','打开终端')+choice('page-deploy','rocket','部署项目')
  if(kind==='options')html=choice('rename','pencil-line','重命名对话')+choice('copy','copy','复制回答')+choice('page-records','history','运行记录')+choice('archive','archive','归档对话')
  if(kind==='options'&&s.mode==='a'){
    html=(s.page==='chat'?html+'<hr>':'')+
      choice('theme',s.theme==='dark'?'sun':'moon',s.theme==='dark'?'切换到浅色':'切换到深色')+
      choice('keys','keyboard','快捷键')+
      (s.side?choice('variants','layout-template','切换方案'):'')+
      choice('reset','rotate-ccw','重置本方案')
  }
  if(kind==='quick')html=tasksQuick.map(([i,l],k)=>choice('quick-'+k,i,l)).join('')
  $('#layers').innerHTML=`<div class="pop pop-${kind}">${title?`<small>${title}</small>`:''}${html}</div>`
  const pop=$('.pop'),r=target.getBoundingClientRect(),p=pop.getBoundingClientRect()
  pop.style.left=Math.max(8,Math.min(innerWidth-p.width-10,r.left+(r.left>innerWidth*.64?r.width-p.width:0)))+'px'
  pop.style.top=Math.max(8,r.bottom+8+p.height<innerHeight?r.bottom+6:r.top-p.height-6)+'px'
}
const shortcuts=[['切换三套原型','Alt 1 / 2 / 3'],['搜索会话和主机','Ctrl K'],['新对话','Ctrl Shift O'],['打开或收起终端','Ctrl `'],['查看快捷任务','/'],['发送消息','Enter'],['输入换行','Shift Enter'],['关闭浮层','Esc']]
function popup(kind){
  close();open=kind
  let title='',content=''
  if(kind==='keys'){title='快捷键';content=shortcuts.map(([l,k])=>`<div class="shortcut">${l}<kbd>${k}</kbd></div>`).join('')}
  if(kind==='search'||kind==='tasks'){
    title=kind==='search'?'搜索':'切换对话'
    content=`<label class="findin">${ic('search',17)}<input id="query" autocomplete="off" placeholder="${kind==='search'?'搜索任务、主机或操作':'输入对话标题'}"></label><div class="results"></div>`
  }
  if(kind==='settings'){
    title='偏好设置'
    content=`<h4>界面外观</h4><div class="themes">${['light','dark'].map((x,i)=>`<button data-do="settheme-${x}" class="${s.theme===x?'selected':''}"><div class="swatch ${x}"><i></i><b></b></div>${i?'深色':'浅色'}${s.theme===x?ic('check',15):''}</button>`).join('')}</div>
      <div class="shortcut">界面动效<button data-do="motion" role="switch" aria-label="界面动效" aria-checked="${s.motion}"></button></div>
      <div class="shortcut">模型<select data-setting="model">${models.map(m=>`<option ${m===s.model?'selected':''}>${m}</option>`).join('')}</select></div>
      <div class="shortcut">执行权限<select data-setting="perm">${perms.map(m=>`<option ${m===s.perm?'selected':''}>${m}</option>`).join('')}</select></div>
      <div class="shortcut">已归档的对话 <button data-do="deleted" class="btn border">${s.deleted.length} 条 ${ic('chevron-right',13)}</button></div>
      <div class="dialogfoot">${btn('about','circle-help','关于原型','textonly')}${btn('close','','完成','primary')}</div>`
  }
  if(kind==='deleted'){
    title='已归档的对话'
    content=s.deleted.length?s.deleted.map(t=>choice('restore-'+t.id,'archive-restore',t.title,'恢复到最近对话')).join(''):'<p class="empty">还没有归档的对话</p>'
  }
  if(kind==='reset'){
    title='重置当前方案？';content='<p>本方案的对话、输入草稿和布局将恢复到初始状态。其他方案以及共用的站点、主机和文件示例会保留。</p><div class="dialogfoot">'+btn('close','','取消','border')+btn('confirmreset','','重置','primary')+'</div>'
  }
  if(kind==='rename'){
    title='重命名对话';content=`<input id="rename" maxlength="60" value="${esc(task().title)}"><div class="dialogfoot">${btn('close','','取消','border')}${btn('saverename','','保存','primary')}</div>`
  }
  if(kind==='about'){
    title='aye-aye · 离线原型'
    content=`<p>这里的主机、模型、文件和执行结果均为示例。交互只在本页面内模拟，不会登录服务器或实际运行命令。刷新可重置演示。</p>
    ${modes.map(([m,l,i],k)=>choice('mode-'+m,i,m.toUpperCase()+'　'+l,['在对话里审查配置和确认操作','同时查看文件、差异和终端','从主机和待办任务开始'][k],m===s.mode)).join('')}<div class="dialogfoot">${btn('keys','keyboard','快捷键','textonly')}${btn('close','','继续体验','primary')}</div>`
  }
  $('#layers').innerHTML=`<div class="backdrop"><section class="sheet" role="dialog" aria-modal="true" aria-label="${title}"><header><h3>${title}</h3>${ib('close','x','关闭')}</header>${content}</section></div>`
  if($('#query')){searchFor('');$('#query').focus()}
  if($('#rename'))$('#rename').select()
}
function searchFor(text){
  const q=text.trim().toLowerCase()
  const out=[...s.tasks.map(t=>['task-'+t.id,'message-square',t.title,t.host+' · '+status(t)])]
  if(open==='search')out.push(...hosts.map((h,i)=>['detail-'+i,'server',h,'我的主机']),...navs.slice(2).map(([p,i,n])=>['page-'+p,i,n]),...Object.entries(tools).map(([a,[i,n]])=>['show-'+a,i,n]))
  $('.results').innerHTML=out.filter(v=>v.slice(2).join(' ').toLowerCase().includes(q)).map(v=>choice(...v)).join('')||'<p class="empty">没有匹配项</p>'
}


function resizeInput(){
  const el=$('#draft')
  if(!el)return
  el.style.height='auto'
  el.style.height=Math.min(130,Math.max(el.rows*23,el.scrollHeight))+'px'
  const send=$('[data-do="send"]')
  if(send)send.disabled=!el.value.trim()&&!fileList().length
}
function flow(t,action){
  const state=s,token=++serial
  t.prior=t.flow;t.replying=action==='ask'&&(t.id===0||t.nginx)
  t.token=token;t.flow='running';render(true)
  if(action!=='approve')$('.feed').scrollTop=$('.feed').scrollHeight
  setTimeout(()=>{
    if(token!==t.token)return
    t.flow=t.replying?t.prior:'done'
    t.replying=false
    if(t.id!==0&&!t.nginx)t.answer=t.next
    else if(action!=='approve')t.extra.at(-1).answer=t.next
    if(state===s&&s.page==='chat'&&s.id===t.id){
      render(true)
      if(action==='approve')toast('模拟验证通过 · HTTP 200')
      else $('.feed').scrollTop=$('.feed').scrollHeight
    }
  },1450)
}
function send(){
  const prompt=draft().trim(),files=[...fileList()]
  if(!prompt&&!files.length)return
  const q=(prompt||'请检查附件')+(files.length?'\n附件 · '+files.join('、'):'')
  if(s.page==='home'){s.homeDraft='';s.homeFiles=[];newTask()}
  let t=task()
  if(t.flow==='running')return
  t.draft='';t.files=[]
  if(t.flow==='new'&&/502|nginx/i.test(q)&&!t.origin){
    t.nginx=true;t.q=q;t.title=q.slice(0,24);t.flow='pending'
    return selectTask(t.id)
  }
  const answer=t.origin?'示例部署在启动验证阶段超时。先核对服务端口与探活路径，再对照启动日志确认应用是否就绪。本次排查未做任何变更。':files.length?'已附上文件名。这是离线演示，未读取附件内容。可以试试“排查 Nginx 502”。':
    /备份/.test(q)?'演示主机已保留最近 7 天的备份。最新一次备份完成于凌晨 03:00。':
    /部署|发布/.test(q)?'当前是离线预览，未发起真实部署。打开「我的部署」可以查看示例站点、构建流程和验证结果。':
    /磁盘|空间/.test(q)?'示例主机磁盘使用率 41%，最大的目录是 /var/lib/docker。发现约 3.8 GB 可回收缓存，尚未删除文件。':
    /错误|502|nginx|日志|代理|端口/i.test(q)?((t.id===0||t.nginx)&&t.flow==='done'?'模拟验证结果为 HTTP 200，Nginx 正在使用端口 3001。':'日志样例显示旧的上游端口 3000 拒绝连接。应用正在监听 3001，可以打开文件面板核对 app.conf。'):
    `已完成 ${t.host} 的示例巡检。CPU 使用率 ${hostInfo(t.host)?.cpu??'—'}%，内存使用率 ${hostInfo(t.host)?.mem??'—'}%，磁盘使用率 ${hostInfo(t.host)?.disk??'—'}%。可在右侧打开日志继续排查。`
  t.next=answer
  if(t.flow==='new'){t.title=q.slice(0,24);t.q=q;t.answer=''}
  else if(t.id===0||t.nginx){t.extra.push({q,answer:'正在分析示例任务…'})}
  else {t.extra.push({q,answer});t.next=t.answer}
  flow(t,'ask')
}
function run(a,el){
  const [k,v]=a.split('-'),t=task()
  if(k!=='sidebar'&&['task','new','page'].includes(k)&&innerWidth<=700)s.side=true
  if(['host','model','permission','options','attach','quick','variants'].includes(a)){
    if(a==='variants'&&open==='options')el=$('[data-do="options"]')
    return menu(a,el)
  }
  close()
  if(['about','keys','search','tasks','settings','rename','deleted','reset'].includes(a))return popup(a)
  switch(k){
    case 'mode':return mode(v)
    case 'page':s.filterHost='';s.hostDetail='';return page(v)
    case 'origin':s.returnTo=t.origin;return page('deploy')
    case 'new':return newTask()
    case 'task':return selectTask(+v)
    case 'detail':s.hostDetail=hosts[+v];return page('hosts')
    case 'hostset':{
      const h=hosts[+v]
      if(s.page==='chat'&&t.flow!=='new'&&t.host!==h){newTask('',h);return toast('已为 '+h+' 新建对话，原任务主机保持不变')}
      if(s.page==='chat')t.host=h
      s.host=h;break
    }
    case 'perm':s.perm=perms[+v];break
    case 'modelset':s.model=models[+v];break
    case 'sidebar':s.side=!s.side;break
    case 'fold':{
      const name=hosts[+v]
      s.collapsed=s.collapsed.includes(name)?s.collapsed.filter(x=>x!==name):[...s.collapsed,name];break
    }
    case 'collapse':s.collapsed=s.collapsed.length?[]:[...hosts];break
    case 'theme':s.theme=s.theme==='dark'?'light':'dark'
      if(s.page==='deploy'&&clean[0]?.setTheme){
        document.documentElement.classList.toggle('dark',s.theme==='dark')
        clean[0].setTheme(s.theme)
        el.outerHTML=ib('theme',s.theme==='dark'?'sun':'moon',s.theme==='dark'?'切换到浅色':'切换到深色')
        return
      }
      break
    case 'settheme':s.theme=v;render(true);return popup('settings')
    case 'motion':s.motion=!s.motion;render(true);return popup('settings')
    case 'scene':s.scene=!s.scene;break
    case 'pending':s.tab=s.tab==='pending'?'all':'pending';break
    case 'filter':s.filter=v;break
    case 'steps':t.steps=!t.steps;break
    case 'inspect':t.inspect=t.inspect===+v?null:+v;break
    case 'diff':t.diffHidden=!t.diffHidden;break
    case 'tool':
      if(s.page==='chat'){
        if(v==='terminal'&&s.bottom){s.bottom=false;s.expanded=false;break}
        if(s.tool===v){s.tool='';s.expanded=false;break}
      }
      return showTool(v)
    case 'show':return showTool(v)
    case 'panel':s.expanded=false;s.tool=s.tool?'':'changes';break
    case 'closetool':s.tool='';s.expanded=false;break
    case 'closeterm':s.bottom=false;s.expanded=false;break
    case 'fulltool':s.expanded=s.expanded?'':'tool';break
    case 'fullterm':s.expanded=s.expanded?'':'terminal';break
    case 'approve':if(t.replying){toast('请先等待本轮回复完成');return}
      if(s.perm!=='只读'&&t.flow==='pending')flow(t,'approve')
      return
    case 'reject':if(t.replying)return toast('请先等待本轮回复完成');t.flow='declined';toast('已拒绝，未修改文件');break
    case 'again':t.flow='pending';break
    case 'stop':t.token=++serial;t.flow=t.replying?t.prior:'stopped';t.replying=false;if(t.id!==0&&!t.nginx&&!t.answer)t.answer='任务已停止。';if(t.extra.at(-1)?.answer==='正在分析示例任务…')t.extra.at(-1).answer='已停止。';break
    case 'send':return send()
    case 'quick':
      if(+v===3){s.filterHost='';s.deployNew=true;return page('deploy')}
      setDraft(tasksQuick[+v][2]);render(true);$('#draft')?.focus();return
    case 'upload':return $('#pick').click()
    case 'drop':fileList().splice(+v,1);break

    case 'archive':{
      s.tasks=s.tasks.filter(x=>x!==t);s.deleted.push(t);toast('已归档，可在偏好设置中恢复')
      return s.tasks.length?selectTask(s.tasks[0].id):newTask()
    }
    case 'restore':s.tasks.unshift(s.deleted.find(x=>x.id===+v));s.deleted=s.deleted.filter(x=>x.id!==+v);return selectTask(+v)
    case 'copy':navigator.clipboard?.writeText(t.answer||'Nginx 仍指向 3000，应用已迁移至 3001。').then(()=>toast('已复制回答'),()=>toast('浏览器未授予剪贴板权限'));return
    case 'confirmreset':modesState[s.mode]=makeMode(s.mode);return mode(s.mode)
    default:return
  }
  render(true)
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-do]')
  if(el){
    if(el.dataset.do==='saverename'){
      const name=$('#rename').value.trim()
      if(!name)return toast('请输入对话名称')
      task().title=name;render(true);return
    }
    run(el.dataset.do,el)
  }else if(e.target.matches('.backdrop')||($('.pop')&&!e.target.closest('.pop')))close()
})
document.addEventListener('input',e=>{
  if(e.target.id==='draft'){
    setDraft(e.target.value);resizeInput()
    if(e.target.value==='/')menu('quick',e.target)
    else if(open==='quick')close()
  }
  if(e.target.id==='query')searchFor(e.target.value)
})
document.addEventListener('change',e=>{
  if(e.target.dataset.setting){s[e.target.dataset.setting]=e.target.value;render(true);popup('settings')}
  if(e.target.id==='pick'){
    fileList().push(...[...e.target.files].slice(0,5).map(f=>f.name))
    e.target.value='';render(true);toast('仅显示文件名，未读取或上传文件')
  }
})
document.addEventListener('keydown',e=>{
  if(e.isComposing)return
  if(e.altKey&&['1','2','3'].includes(e.key)){e.preventDefault();return mode('abc'[+e.key-1])}
  if(e.key==='Escape'){
    if(open)return close()
    if(s.expanded){s.expanded=false;render(true)}
    return
  }
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();popup('search');return}
  if((e.metaKey||e.ctrlKey)&&e.shiftKey&&e.key.toLowerCase()==='o'){e.preventDefault();newTask();return}
  if((e.metaKey||e.ctrlKey)&&e.key==='`'){e.preventDefault();run('tool-terminal');return}
  if(open&&['ArrowDown','ArrowUp'].includes(e.key)&&($('.results')||$('.pop'))){
    const list=[...document.querySelectorAll('#layers .choice')]
    if(list.length){e.preventDefault();const i=list.indexOf(document.activeElement);list[(i+(e.key==='ArrowDown'?1:i===-1?0:-1)+list.length)%list.length].focus()}
  }
  if(e.key==='Enter'&&!e.shiftKey){
    if(e.target.id==='query')$('.results .choice')?.click()
    if(e.target.id==='rename')$('[data-do="saverename"]').click()
    if(e.target.id==='draft'){e.preventDefault();if(open==='quick')$('.pop .choice')?.click();else send()}
  }
})
window.addEventListener('hashchange',()=>{const next=location.hash.slice(1);if(modesState[next]&&s.mode!==next)mode(next)})
window.addEventListener('resize',()=>{if($('.pop'))close()})
document.addEventListener('pointerdown',e=>{
  const kind=e.target.dataset.size
  if(!kind)return
  e.preventDefault()
  const desk=$('.workspace')?.getBoundingClientRect()
  const bounds=(x,min,max)=>Math.max(min,Math.min(max,x))
  const el=$('#app')
  document.body.classList.add('drag')
  e.target.setPointerCapture(e.pointerId)
  e.target.onpointermove=ev=>{
    if(kind==='left'){
      s.sideWidth=bounds(ev.clientX,200,330)
      el.style.setProperty('--side-width',s.sideWidth+'px')
    }else if(kind==='pane'){
      s.paneWidth=bounds((desk.right-ev.clientX)/desk.width*100,29,68);el.style.setProperty('--pane-width',s.paneWidth+'%')
    }else if(kind==='bottom'){
      s.bottomHeight=bounds($('.desk').getBoundingClientRect().bottom-ev.clientY,142,$('.desk').clientHeight*.58)
      el.style.setProperty('--low-height',s.bottomHeight+'px')
    }
  }
  e.target.onlostpointercapture=()=>{e.target.onpointermove=null;document.body.classList.remove('drag')}
})
render()

})();
