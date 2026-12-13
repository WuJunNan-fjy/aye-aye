import { Outlet, useMatch } from 'react-router-dom'

/**
 * 观测中心骨架：仅内容容器。
 * 日志 / 追踪 / 备份 的二级导航已并入应用侧栏（观测区主体），
 * 子页不再自带页头与 Tab。
 */
export default function ObservLayout() {
  const traces = useMatch('/observability/traces')
  return (
    <div className="obs-body">
      <header className="obs-page-heading">
        <h1>{traces ? 'Agent 追踪' : '操作日志'}</h1>
        <p>{traces ? '按会话查看请求、工具调用和耗时。' : '查看工具调用、审批结果和执行输出。'}</p>
      </header>
      <Outlet />
    </div>
  )
}
