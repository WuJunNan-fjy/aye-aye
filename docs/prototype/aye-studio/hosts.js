// Host data and connection state live in this page only. No SSH or network calls.
(() => {
  'use strict'

  let nextId = 4
  const hosts = [
    {id:1,name:'prod-web-01',address:'192.0.2.10',user:'ubuntu',port:22,system:'Ubuntu 24.04',group:'生产',online:true,cpu:24,mem:56,disk:41,cores:4,ram:8,days:36,age:0},
    {id:2,name:'staging-02',address:'192.0.2.11',user:'deploy',port:22,system:'Ubuntu 22.04',group:'预发布',online:false,cpu:13,mem:38,disk:28,cores:2,ram:4,days:18,age:42},
    {id:3,name:'dev-box',address:'192.0.2.12',user:'dev',port:22,system:'Debian 12',group:'开发',online:false,cpu:8,mem:24,disk:32,cores:2,ram:4,days:12,age:180}
  ]
  const events = [
    {host:1,kind:'square-terminal',title:'检查 Nginx 服务状态',action:'logs',ago:3},
    {host:1,kind:'folder-open',title:'查看 Nginx 错误日志',action:'files',ago:8},
    {host:2,kind:'rocket',title:'部署预发布站点',action:'deploy',ago:42},
    {host:3,kind:'activity',title:'检查磁盘使用情况',action:'logs',ago:180},
    {host:1,kind:'activity',title:'巡检主机资源',action:'logs',ago:240}
  ]
  const metricKeys = ['cpu','mem','disk']
  const metricNames = ['CPU','内存','磁盘']
  const ranges = {1:'1 小时',6:'6 小时',24:'24 小时'}
  const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const hostById = id => hosts.find(h=>h.id===Number(id))
  const address = h => escape(h.user+'@'+h.address+':'+h.port)
  const ago = minutes => minutes < 1 ? '刚刚' : minutes < 60 ? minutes+' 分钟前' : Math.floor(minutes / 60)+' 小时前'
  let layout = 'grid'
  let chartId = 0

  function series(h,key,hours,count) {
    const phase = h.id * 19 + hours * 3
    const points = []
    for (let i = 0; i < count; i++) {
      const t = i + phase
      const motion = Math.sin(t * 0.38) * 0.5 + Math.sin(t * 0.74) * 0.24 + Math.cos(t * 1.84) * 0.32
      const burst = Math.pow(Math.max(0, Math.sin(t * 0.49)), 12)
      const delta = key==='cpu' ? motion*10+burst*(h.id===1?25:13) : key==='mem' ? motion*5+4*Math.sin(t/9) : motion*1.2-(count-i)/15
      points.push(Math.max(1, Math.min(99, h[key]+delta)))
    }
    points[count-1] = h[key]
    return points
  }

  function graph(h,key,hours,large=false) {
    const id = 'hm-gradient-'+(++chartId)
    const points = series(h,key,hours,large?64:32)
    const path = points.map((v,i)=>(i?'L':'M')+(i*240/(points.length-1)).toFixed(2)+' '+(large?100-v:56-v*0.82).toFixed(2)).join(' ')
    const height = large?100:60
    const grid = large ? '<path d="M0 1H240 M0 50H240 M0 99H240" stroke="var(--line)" stroke-dasharray="3 3"/>' : ''
    return `<svg class="hm-graph hm-${key}" viewBox="0 0 240 ${height}" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="currentColor" stop-opacity=".18"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/>
      </linearGradient></defs>
      ${grid}<path d="${path} L240 ${height}H0Z" fill="url(#${id})"/>
      <path d="${path}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    </svg>`
  }

  window.getDemoHosts = () => hosts.map(h=>({...h}))

  window.mountHosts = function mountHosts(container, options={}) {
    const icon = (name,size=16) => options.icon?.(name,size) || ''
    const root = document.createElement('div')
    root.className = 'hm-root'
    root.dataset.theme = options.theme || 'light'
    container.replaceChildren(root)
    let selected = hosts.find(h=>h.name===options.detail)
    let current = hosts.find(h=>h.name===options.host)?.id || 1
    let search = '', status = 'all', period = 6, menu = null
    let dialog = null, lastFocus = null
    const query = s => root.querySelector(s)
    const notify = () => options.onHostsChange?.(hosts.map(item=>item.name))
    const statusMark = h => `<span class="hm-state${h.online?' hm-online':''}"><i></i>${h.online?'已连接':'未连接'}</span>`
    const button = (action,glyph,text,id='',kind='') => `<button type="button" class="hm-button ${kind}" data-hm="${action}" data-id="${id}">${glyph?icon(glyph,15):''}${text}</button>`
    const small = (action,glyph,label,id='',size=16) => `<button type="button" class="hm-icon" data-hm="${action}" data-id="${id}" title="${label}" aria-label="${label}">${icon(glyph,size)}</button>`
    const symbols = (h,size=35) => options.hostGlyph?.(h.name,size) ?? `<span class="hm-symbol${h.online?' hm-on':''}">${icon('server',19)}</span>`
    const aligned = h => `<div class="hm-identity">${symbols(h)}<div><button type="button" data-hm="open" data-id="${h.id}" title="${escape(h.name)}">${escape(h.name)}</button><small title="${address(h)}">${address(h)}</small></div></div>`
    const selectAction = h => h.online
      ? h.id===current ? `<span class="hm-active">${icon('check',13)}当前主机</span>` : button('select','','设为当前',h.id,'hm-link')
      : button('connect','power','连接',h.id,'hm-link')
    function controls(h) {
      return `<div class="hm-actions">${h.online?small('terminal','square-terminal','终端',h.id)+small('files','folder-open','文件管理',h.id):''}
        ${small('more','ellipsis','更多操作',h.id)}
        ${menu===h.id?`<div class="hm-menu">
          ${button('chat','sparkles','AI 巡检',h.id)}
          ${button('edit','pencil','编辑主机',h.id)}
          ${h.online?button('disconnect','power','断开连接',h.id):''}
          ${button('remove','trash-2','移除主机',h.id,'hm-warn')}
        </div>`:''}</div>`
    }
    function hostItem(h) {
      const id = h.id
      const values = metricKeys.slice(0,2).map((key,i)=>`<div class="hm-stat"><small>${metricNames[i]}</small><strong>${h[key]}<span>%</span></strong></div>`).join('')
      return `<article class="hm-item${menu===id?' hm-raised':''}" data-open="${id}">
        <div class="hm-itemhead">${aligned(h)}${statusMark(h)}</div>
        <div class="hm-machine"><span>${h.system}</span><span>${escape(h.group)}</span></div>
        <div class="hm-sampling${h.online?'':' hm-old'}">
          ${values}<div class="hm-tiny" title="CPU 使用率走势">${graph(h,'cpu',1)}</div>
        </div>
        <div class="hm-foot">${selectAction(h)}
          ${!h.online?`<small>${ago(h.age)}采样</small>`:''}${controls(h)}
        </div>
      </article>`
    }
    function activity(h) {
      const items = events.filter(e=>hostById(e.host)&&(!h||e.host===h.id)).slice(0,4)
      if(!items.length)return ''
      return `<section class="hm-activity"><h3>最近活动</h3>
        <div class="hm-lines">${items.map(e=>`<button type="button" class="hm-event" data-hm="${e.action}" data-id="${e.host}">
        ${icon(e.kind,15)}<span>${e.title}</span>${h?'':`<small>${escape(hostById(e.host).name)}</small>`}<time>${ago(e.ago)}</time>${icon('chevron-right',14)}</button>`).join('')}</div></section>`
    }
    function filtered() {
      const term = search.trim().toLowerCase()
      return hosts.filter(h=>(status==='all'||h.online===(status==='online'))&&[h.name,h.user,h.address,h.group,h.system].join(' ').toLowerCase().includes(term))
    }
    function refreshItems() {
      const items = filtered()
      query('.hm-results').innerHTML = items.length
        ? `<div class="hm-collection hm-${layout}">${items.map(hostItem).join('')}</div>${!search&&status==='all'?activity():''}`
        : `<div class="hm-empty">${icon('server',27)}<h3>${hosts.length?'没有匹配的主机':'添加第一台主机'}</h3>${hosts.length?button('clear','','清除筛选条件'):button('add','plus','添加主机')}</div>`
    }
    function renderList() {
      root.innerHTML = `<div class="hm-page">
        <header class="hm-heading"><div><h2>我的主机</h2>
          <div class="hm-description">${hosts.length} 台主机<span class="hm-dot"></span>${hosts.filter(h=>h.online).length} 台已连接</div>
        </div>${button('add','plus','添加主机','','hm-primary')}</header>
        <div class="hm-controls">
          <label class="hm-search">${icon('search',15)}<input type="search" aria-label="搜索主机" placeholder="搜索主机、地址或用户名" value="${escape(search)}"></label>
          <label class="hm-filter"><select aria-label="连接状态">
            <option value="all">全部状态</option><option value="online">已连接</option><option value="offline">未连接</option>
          </select>${icon('chevron-down',14)}</label>
          <div class="hm-segment" role="group" aria-label="主机视图">${small('grid','layout-grid','卡片视图')}${small('list','list','列表视图')}</div>
        </div>
        <div class="hm-results"></div></div>`
      query('select').value = status
      root.querySelectorAll('.hm-segment button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.hm===layout)))
      refreshItems()
    }
    function renderDetails(h) {
      root.innerHTML = `<div class="hm-page hm-detail">
        ${button('back','arrow-left','我的主机','','hm-back')}
        <header class="hm-heading">
          <div class="hm-title">${symbols(h,47)}<div><h2>${escape(h.name)} ${statusMark(h)}</h2><small>${address(h)}</small></div></div>
          <div class="hm-actions">${small('edit','pencil','编辑主机',h.id)}
            ${h.online?button('disconnect','power','断开',h.id):button('connect','power','连接主机',h.id)}
            ${button('chat','sparkles','AI 巡检',h.id,'hm-primary')}</div>
        </header>
        <nav class="hm-tools" aria-label="主机操作">${button('terminal','square-terminal','终端',h.id)}${button('files','folder-open','文件管理',h.id)}
          ${button('logs','scroll-text','运行日志',h.id)}${button('deploy','rocket','我的部署',h.id)}
        </nav>
        <div class="hm-charts-heading">
          <h3>资源监控</h3><span>${h.online?'刚刚更新':ago(h.age)+'采样'}</span>
          <div class="hm-segment" role="group" aria-label="时间范围">${Object.entries(ranges).map(([v,label])=>`<button type="button" data-hm="range" data-period="${v}" aria-pressed="${period===Number(v)}">${label}</button>`).join('')}</div>
        </div>
        <div class="hm-charts">${metricKeys.map((key,i)=>`<div class="hm-chart">
          <div class="hm-metric"><span>${metricNames[i]}使用率</span><b>${h[key]}%</b></div>
          <div class="hm-plot" data-key="${key}">${graph(h,key,period,true)}<i hidden></i><output hidden></output></div>
          <div class="hm-axis"><small>−${period}h</small><small>${h.online?'现在':'上次采样'}</small></div>
        </div>`).join('')}</div>
        <section class="hm-configuration"><h3>主机信息</h3>
          <dl>${[['系统',h.system],['环境',h.group],['配置',h.cores+' 核 · '+h.ram+' GB'],['运行时间',h.days+' 天']].map(([k,v])=>`<div><dt>${k}</dt><dd>${escape(v)}</dd></div>`).join('')}</dl>
        </section>
        ${activity(h)}
      </div>`
    }
    function render() {
      menu=null
      if(selected)renderDetails(selected)
      else renderList()
    }
    function closeDialog() {
      if(!dialog)return
      dialog.close()
      dialog.remove()
      dialog=null
      lastFocus?.focus()
    }
    function showDialog(action,h) {
      const remove = action==='remove', title = remove?'移除主机':h?'编辑主机':'添加主机'
      lastFocus = document.activeElement
      dialog = document.createElement('dialog')
      dialog.className = 'hm-dialog'
      dialog.setAttribute('aria-label',title)
      const field = (key,label,value,hint,extra='') => `<label>${label}<input name="${key}" value="${escape(value)}" placeholder="${hint}" required maxlength="64" autocomplete="off" ${extra}></label>`
      dialog.innerHTML = `<form><div class="hm-modalhead"><h3>${title}</h3>${small('cancel','x','关闭')}</div>
        ${remove?`<p>从演示列表中移除「${escape(h.name)}」？</p>`:`<p>仅在当前预览中生效，不会发起真实连接。</p>
          ${field('name','主机名称',h?.name||'','例如 web-02')}
          ${field('address','主机地址',h?.address||'','192.0.2.'+(nextId+9))}
          <div class="hm-pair">${field('user','用户名',h?.user||'ubuntu','ubuntu')}${field('port','端口',h?.port||22,'22','type="number" min="1" max="65535"')}</div>
          <label>环境<select name="group">${['开发','预发布','生产'].map(g=>`<option ${g===h?.group?'selected':''}>${g}</option>`).join('')}</select></label>
          <div class="hm-error" role="alert"></div>`}
        <footer>${button('cancel','','取消')}<button class="hm-button ${remove?'hm-warn':'hm-primary'}" type="submit">${remove?'移除':h?'保存':'添加主机'}</button></footer>
      </form>`
      root.append(dialog)
      dialog.addEventListener('cancel',event=>{event.preventDefault();closeDialog()})
      dialog.addEventListener('submit',event=>{
        event.preventDefault()
        if(remove) {
          hosts.splice(hosts.indexOf(h),1)
          if(current===h.id)current = hosts.find(o=>o.online)?.id
          selected=null
        } else {
          const entry = Object.fromEntries(Array.from(new FormData(event.target),([k,v])=>[k,v.trim()]))
          if(Object.values(entry).some(v=>!v)||/\s/.test(entry.address+entry.user)){
            query('.hm-error').textContent='请填写完整信息，地址和用户名中不能有空格。'
            return
          }
          if(hosts.some(o=>o!==h&&o.name===entry.name)){
            query('.hm-error').textContent='这个主机名称已被使用。'
            return
          }
          if(h)Object.assign(h,entry)
          else {
            hosts.unshift({...entry,id:nextId++,online:false,age:0,cpu:9,mem:27,disk:16,system:'Ubuntu 24.04',cores:2,ram:4,days:1})
            search='';status='all'
          }
        }
        closeDialog();render()
        notify()
        options.onDetail?.(selected?.name || '')
        if(h&&current===h.id)options.onHost?.(h.name)
      })
      dialog.showModal()
      dialog.querySelector('input')?.focus()
    }
    function shutMenu() {
      if(menu===null)return
      menu=null
      query('.hm-menu')?.remove()
      query('.hm-raised')?.classList.remove('hm-raised')
    }
    function onClick(event) {
      const control = event.target.closest('[data-hm]')
      const card = event.target.closest('[data-open]')
      const action = control?.dataset.hm || (card?'open':'')
      const h = hostById(control?.dataset.id || card?.dataset.open)
      const activeMenu = menu
      shutMenu()
      switch(action) {
        case 'cancel':closeDialog();return
        case 'more':
          if(activeMenu!==h.id){menu=h.id;refreshItems();query('.hm-menu button')?.focus({preventScroll:true})}
          return
        case 'add':case 'edit':case 'remove':showDialog(action,h);return
        case 'open':selected=h;root.scrollTop=0;options.onDetail?.(h.name);break
        case 'back':selected=null;root.scrollTop=0;options.onDetail?.('');break
        case 'clear':search='';status='all';break
        case 'list':case 'grid':layout=action;break
        case 'range':period=Number(control.dataset.period);break
        case 'connect':case 'disconnect':case 'select':
          if(action!=='select'){
            h.online=action==='connect'
            h.age=0
            events.unshift({host:h.id,title:h.online?'建立主机连接':'断开主机连接',kind:'power',action:'logs',ago:0})
          }
          if(h.online)current=h.id
          render()
          if(action!=='select')notify()
          if(h.online)options.onHost?.(h.name)
          return
        case 'chat':options.onChat?.('请巡检 '+h.name+' 的 CPU、内存、磁盘和主要服务，列出需要关注的问题。',h.name);return
        case 'deploy':options.onDeploy?.(h.name);return
        case 'terminal':case 'files':case 'logs':
          if(!h.online&&action!=='logs'){h.online=true;current=h.id;render();notify()}
          options.onTool?.(action,h.name)
          return
        default:return
      }
      render()
    }
    const listeners = new AbortController()
    const bind = (target,event,fn)=>target.addEventListener(event,fn,{signal:listeners.signal})
    bind(root,'click',onClick)
    bind(root,'input',e=>{
      if(e.target.matches('.hm-search input')){search=e.target.value;menu=null;refreshItems()}
    })
    bind(root,'change',e=>{
      if(e.target.matches('.hm-filter select')){status=e.target.value;menu=null;refreshItems()}
    })
    bind(root,'pointermove',e=>{
      const plot=e.target.closest('.hm-plot')
      if(!plot)return
      const ratio=Math.min(1,Math.max(0,(e.clientX-plot.getBoundingClientRect().left)/plot.clientWidth))
      const n=Math.round(63*ratio), values=series(selected,plot.dataset.key,period,64)
      const output=plot.querySelector('output'), cursor=plot.querySelector('i')
      cursor.hidden=output.hidden=false
      cursor.style.left=n*100/63+'%'
      output.style.left=Math.max(45,Math.min(plot.clientWidth-45,n/63*plot.clientWidth))+'px'
      const mins=Math.round((63-n)/63*period*60)+selected.age
      const time=new Date(Date.now()-mins*60000).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})
      output.textContent=time+' · '+Math.round(values[n])+'%'
    })
    bind(root,'pointerout',e=>{
      const plot=e.target.closest('.hm-plot')
      if(plot&&!plot.contains(e.relatedTarget))plot.querySelectorAll('output,i').forEach(el=>el.hidden=true)
    })
    bind(document,'pointerdown',e=>{if(!root.contains(e.target))shutMenu()})
    bind(root,'keydown',e=>{
      if(e.key==='Escape'&&menu!==null){e.stopPropagation();const id=menu;shutMenu();query('[data-hm="more"][data-id="'+id+'"]')?.focus()}
    })
    render()
    return ()=>{listeners.abort();closeDialog();root.remove()}
  }
})()
