import { Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom'
import AppLayout from '@/components/layout/AppLayout'
import ObservLayout from '@/components/layout/ObservLayout'
import ConversationPage from '@/pages/ConversationPage'
import FocusRecords from '@/pages/FocusRecords'
import HostsPage from '@/pages/hosts/HostsPage'
import HostDetailPage from '@/pages/hosts/HostDetailPage'
import SettingsPage from '@/pages/SettingsPage'
import LogsPage from '@/pages/LogsPage'
import TracePage from '@/pages/TracePage'
import DeploymentsPage from '@/pages/deployments/DeploymentsPage'

/**
 * 信息架构：
 *   - /chat/:sessionId?   对话（默认首页）
 *   - /hosts/:hostId?     主机列表与主机详情
 *   - /deployments/:siteId? 站点列表与部署详情
 *   - /observability/*    回看：操作日志 / Agent 追踪
 *   - /settings/:section? 设置居中弹框：通用 / 模型 / 关于
 * 旧路径 /servers /logs /traces /settings/hosts 全部重定向到新位置。
 */
function HostsRoute() {
  const { hostId } = useParams<{ hostId?: string }>()
  return hostId ? <HostDetailPage /> : <HostsPage />
}

const records = (
  <Route path="observability" element={<ObservLayout />}>
    <Route index element={<Navigate to="logs" replace />} />
    <Route path="logs" element={<LogsPage />} />
    <Route path="traces" element={<TracePage />} />
  </Route>
)

export default function App() {
  // 设置和运行记录在原工作区上方打开，保留草稿、终端和筛选条件。
  const location = useLocation()
  const background = /^\/(settings|observability)\//.test(location.pathname) ? location.state?.background : null
  return <>
    <Routes location={background ?? location}>
      <Route path="/" element={<AppLayout />}>
        <Route index element={<Navigate to="/chat" replace />} />
        <Route path="chat/:sessionId?" element={<ConversationPage />} />
        <Route path="records" element={<FocusRecords />} />
        <Route path="hosts/:hostId?" element={<HostsRoute />} />
        <Route path="deployments/:siteId?" element={<DeploymentsPage />} />
        <Route path="deployments/session/:sessionId" element={<DeploymentsPage />} />

        {records}

        {/* 设置为居中弹框，分类仅由参数驱动（非法值在壳内回落到通用） */}
        <Route path="settings/:section?" element={<SettingsPage />} />

        {/* 旧路径兼容重定向 */}
        <Route path="servers" element={<Navigate to="/hosts" replace />} />
        <Route path="logs" element={<Navigate to="/observability/logs" replace />} />
        <Route path="traces" element={<Navigate to="/observability/traces" replace />} />

        <Route path="*" element={<Navigate to="/chat" replace />} />
      </Route>
    </Routes>
    {background && <Routes>
      {records}
      <Route path="/settings/:section?" element={<SettingsPage />} />
    </Routes>}
  </>
}
