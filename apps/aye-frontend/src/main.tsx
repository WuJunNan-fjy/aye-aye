import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import { App as AntApp, ConfigProvider, theme } from 'antd'
import App from './App'
import './styles/theme.css'
import './styles/tokens.css'
import './styles/primitives.css'
import './styles/layout.css'
import './styles/global.css'
import './styles/models.css'
import './styles/modelselect.css'
import './styles/message.css'
import './styles/inputbar.css'
import './styles/conversation.css'
import './styles/general.css'
import './styles/toolcard.css'
import './styles/fx-icons.css'
import './styles/servers.css'
import './styles/logs.css'
import './styles/sessions.css'
import './styles/shell.css'
import './styles/orbit-workspace.css'
// 新外壳（对话 / 主机）样式：必须排在最后，让 .ag-app 作用域内的覆盖生效。
import './styles/ayeg.css'
import './styles/workspace.css'
import './styles/personal-home.css'
import './styles/focus.css'
import './styles/focus-chat.css'
import './styles/focus-motion.css'
import { applyTheme, getStoredTheme } from './lib/theme'
import { ensureBackend, watchBackendRestart } from './api/request'

// 应用启动时应用已保存的外观偏好（浅/深/跟随系统）。
applyTheme(getStoredTheme())

// 桌面模式下先解析后端随机端口与令牌，再渲染应用，避免首批请求打向默认 8080。
void ensureBackend()
// 监听崩溃自动重启后的 ready，刷新端口/令牌（仅桌面壳生效，浏览器模式为空操作）。
watchBackendRestart()

function readComponentTheme() {
  const styles = getComputedStyle(document.body)
  const token = (name: string) => styles.getPropertyValue(name).trim()
  return {
    algorithm: document.body.hasAttribute('data-ds-dark-theme') ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: token('--accent'),
      colorPrimaryHover: token('--accent-hover'),
      colorError: token('--error'),
      colorSuccess: token('--success'),
      colorWarning: token('--warning'),
      colorText: token('--text-primary'),
      colorTextSecondary: token('--text-secondary'),
      colorTextPlaceholder: token('--text-muted'),
      colorBorder: token('--border'),
      colorBorderSecondary: token('--border-subtle'),
      colorBgContainer: token('--surface'),
      colorBgElevated: token('--surface'),
      colorBgLayout: token('--app-background'),
      colorFillSecondary: token('--hover'),
      boxShadowSecondary: token('--dialog-shadow'),
      borderRadius: parseInt(token('--radius'), 10),
      borderRadiusLG: parseInt(token('--radius-lg'), 10),
      controlHeight: parseInt(token('--control-height'), 10),
      fontSize: parseInt(token('--text-base'), 10),
      fontFamily: token('--font-ui'),
    },
    components: {
      Button: { primaryColor: token('--on-accent') },
      Input: { activeBorderColor: token('--focus'), hoverBorderColor: token('--control-hover-border'), activeShadow: 'none' },
      InputNumber: { activeBorderColor: token('--focus'), hoverBorderColor: token('--control-hover-border'), activeShadow: 'none' },
      Select: { activeBorderColor: token('--focus'), hoverBorderColor: token('--control-hover-border'), activeOutlineColor: 'transparent' },
      DatePicker: { activeBorderColor: token('--focus'), hoverBorderColor: token('--control-hover-border'), activeShadow: 'none' },
    },
  }
}

function AntdThemeBridge({ children }: { children: React.ReactNode }) {
  const [componentTheme, setComponentTheme] = useState(readComponentTheme)
  useEffect(() => {
    const observer = new MutationObserver(() => setComponentTheme(readComponentTheme()))
    observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] })
    return () => observer.disconnect()
  }, [])
  return <ConfigProvider theme={componentTheme}>{children}</ConfigProvider>
}

// 生产桌面壳通过 file:// 加载 index.html。BrowserRouter 的 history.pushState('/chat')
// 在 file:// 下会被解析成磁盘根 file:///C:/chat，路由失配导致页面空白（导航看似点不动）。
// 因此 file: 协议用 HashRouter（路由进 #hash，刷新/深链安全）；http(s)（dev server/浏览器）
// 仍用 BrowserRouter 保持现有 URL 形态。
const HistoryRouter =
  typeof window !== 'undefined' && window.location.protocol === 'file:' ? HashRouter : BrowserRouter

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <HistoryRouter>
      <AntdThemeBridge>
        <AntApp component={false}><App /></AntApp>
      </AntdThemeBridge>
    </HistoryRouter>
  </React.StrictMode>,
)
