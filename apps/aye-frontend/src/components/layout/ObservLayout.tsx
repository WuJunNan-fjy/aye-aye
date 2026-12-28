import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Modal } from 'antd'
import { Route, ScrollText } from 'lucide-react'

export default function ObservLayout() {
  const navigate = useNavigate()
  const { pathname, state, search } = useLocation()
  const overlay = !!state?.background
  const logSearch = pathname.endsWith('/logs') ? search : state?.logSearch ?? ''
  const content = (
    <div className="obs-body">
      <header className="obs-page-heading">
        {!overlay && <h1>运行记录</h1>}
        <nav className="ag-tabs" aria-label="运行记录">
          <NavLink to={'logs' + logSearch} replace={overlay} state={state}
            className={({ isActive }) => isActive ? 'ag-tab is-on' : 'ag-tab'}><ScrollText />操作日志</NavLink>
          <NavLink to="traces" replace={overlay} state={{ ...state, logSearch }}
            className={({ isActive }) => isActive ? 'ag-tab is-on' : 'ag-tab'}><Route />Agent 追踪</NavLink>
        </nav>
      </header>
      <Outlet />
    </div>
  )
  return overlay ? <Modal open centered title="运行记录" className="records-modal" width="min(1180px, 96vw)"
    onCancel={() => navigate(-1)} footer={null}>{content}</Modal> : content
}
