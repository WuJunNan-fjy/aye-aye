import React, { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { App as AntApp } from 'antd'
import { AntdThemeBridge } from 'preview-theme'
import DeploymentsPage from '@/pages/deployments/DeploymentsPage'
import { studio, currentHostId, hosts, runs } from './offline'
import '@/styles/theme.css'
import '@/styles/tokens.css'
import '@/styles/primitives.css'
import '@/styles/layout.css'
import '@/styles/global.css'
import '@/styles/shell.css'
import '@/styles/ayeg.css'
import '@/styles/workspace.css'
import './preview.css'

studio.updateTheme = (name: string) => {
  const dark = name !== 'light'
  document.documentElement.className = dark ? 'dark' : 'light'
  document.body.toggleAttribute('data-ds-dark-theme', dark)
}
studio.updateTheme(studio.theme)

function OfflineLinks() {
  const { modal } = AntApp.useApp()
  useEffect(() => {
    window.electronAPI = {
      selectWorkspace: () => new Promise(resolve => {
        let folder = 'demo-app'
        modal.confirm({
          title: '模拟选择文件夹',
          content: <>
            <p>输入示例目录名即可预览，不会读取本地文件。</p>
            <input className="wp-input" aria-label="目录名" defaultValue={folder} maxLength={60}
              onChange={e => { folder = e.target.value.trim() }} />
          </>,
          okText: '选择目录', cancelText: '取消',
          onOk: () => resolve('D:/projects/' + (folder || 'demo-app')),
          onCancel: () => resolve(null),
        })
      }),
    }
    const intercept = (event: MouseEvent) => {
      const link = (event.target as Element).closest('a')
      if (!link) return
      if (link.target === '_blank') {
        event.preventDefault()
        event.stopPropagation()
        modal.info({
          title: '站点访问地址',
          content: <><p>{link.href}</p><p>原型仅展示地址，不访问外部网站。</p></>,
          okText: '知道了',
        })
      } else if (event.type === 'auxclick' || event.ctrlKey || event.metaKey || event.shiftKey) {
        event.preventDefault()
      }
    }
    const forward = (e: KeyboardEvent) => {
      if (e.altKey && /^[123]$/.test(e.key)) {
        e.preventDefault()
        parent.document.dispatchEvent(new KeyboardEvent('keydown', {bubbles:true,altKey:true,key:e.key}))
        return
      }
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return
      e.preventDefault()
      parent.document.dispatchEvent(new KeyboardEvent('keydown', {
        bubbles: true, key: 'k', ctrlKey: e.ctrlKey, metaKey: e.metaKey,
      }))
    }
    document.addEventListener('keydown', forward)
    document.addEventListener('click', intercept, true)
    document.addEventListener('auxclick', intercept, true)
    return () => {
      document.removeEventListener('keydown', forward)
      document.removeEventListener('click', intercept, true)
      document.removeEventListener('auxclick', intercept, true)
    }
  }, [modal])
  return null
}

function ReturnToStudio() {
  const navigate = useNavigate()
  const { pathname, search, state } = useLocation()
  useEffect(() => {
    const [, area, id] = pathname.split('/')
    const tab = new URLSearchParams(search).get('tab')
    const hostId = area === 'hosts' ? Number(id) : state?.diagnosis?.hostId ?? state?.targetHostId ?? currentHostId()
    const host = hosts.find(h => h.id === hostId)?.name
    // The shell can open an overlay without replacing this view.
    if (state?.deployWorkspace) navigate('/deployments', { replace: true })
    else navigate(-1)
    if (area === 'hosts') {
      if (tab === 'terminal' || tab === 'files') studio.onTool?.(tab, host)
      else studio.onHosts?.(host)
    } else if (area === 'observability') {
      studio.onRecords?.()
    } else if (area === 'chat') {
      const project = state?.deployWorkspace
      const run = runs.find(r => r.sessionId === id)
      const directory = state?.deployDirectory ? '，部署目录为 ' + state.deployDirectory : ''
      const draft = state?.diagnosis?.draft || (project
        ? '请帮我部署「' + project.title + '」' + directory + '。先确认项目类型、目标主机和部署步骤。'
        : run ? '继续查看「' + run.project + '」部署 #' + run.id + ' 的运行情况。' : '')
      studio.onChat?.(draft, host, state?.diagnosis?.origin)
    }
  }, [pathname, search, state, navigate])
  return null
}

const filter = hosts.find(h => h.name === studio.filterHost)
const initial = studio.returnTo || (studio.newDeployment ? '/deployments?new=1' : filter ? '/deployments?host=' + filter.id : '/deployments')
createRoot(document.getElementById('root')!).render(
  <MemoryRouter initialEntries={[initial]}>
    <AntdThemeBridge>
      <AntApp component={false}>
        <OfflineLinks />
        <Routes>
          <Route path="/deployments/:siteId?" element={<DeploymentsPage />} />
          <Route path="*" element={<ReturnToStudio />} />
        </Routes>
      </AntApp>
    </AntdThemeBridge>
  </MemoryRouter>,
)
