import { useEffect, useRef, useState, type ReactElement } from 'react'
import { useLocation, useMatch, useNavigate } from 'react-router-dom'
import { App, Popover } from 'antd'
import { Check, SlidersHorizontal } from 'lucide-react'
import { HostGlyph } from '@/components/HostGlyph'
import { hostStatusLabels, openHostConnections } from '@/lib/hostConnections'
import { useHostStore } from '@/store/useHostStore'
import { retargetText } from '@/store/composerDrafts'

/** 仅选择任务目标。SSH 凭据、信任确认、断开等操作留在连接窗口中。 */
export function HostPicker({ children, placement, onSelected }: {
  children: ReactElement
  placement: 'topLeft' | 'bottomLeft'
  onSelected?: () => void
}) {
  const { key } = useLocation()
  const navigate = useNavigate()
  const chat = useMatch('/chat/:sessionId')
  const fresh = useMatch('/chat')
  const { message } = App.useApp()
  const { hosts, currentHostId, serverStates, selectHost } = useHostStore()
  const [open, setOpen] = useState(false)
  useEffect(() => { setOpen(false) }, [key])
  const list = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLElement | null>(null)

  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  function select(id: number, name: string) {
    close()
    onSelected?.()
    if (id === currentHostId) return
    if (fresh) retargetText(currentHostId, id)
    selectHost(id)
    if (chat) {
      navigate('/chat?new=1')
      void message.info('已为 ' + name + ' 新建对话，原任务主机保持不变')
    }
  }

  return <Popover trigger="click" placement={placement} arrow={false} align={{ offset: [0, placement === 'topLeft' ? -6 : 6] }} open={open}
    overlayClassName="focus-host-pop" destroyOnHidden
    onOpenChange={next => {
      if (next) trigger.current = document.activeElement as HTMLElement | null
      setOpen(next)
    }}
    afterOpenChange={visible => {
      if (visible) (list.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
        ?? list.current?.querySelector('button'))?.focus()
    }}
    content={<div className="focus-picker" ref={list} onKeyDown={e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
      if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return
      e.preventDefault()
      const buttons = Array.from(e.currentTarget.querySelectorAll('button'))
      const i = buttons.indexOf(e.target as HTMLButtonElement)
      buttons[(i + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus()
    }}>
      <div className="focus-picker-title">选择任务主机</div>
      <div className="focus-picker-list">
        {hosts.map(host => {
          const id = host.id
          if (id == null) return null
          const status = serverStates[id]?.status ?? 'disconnected'
          return <button key={id} type="button" aria-pressed={id === currentHostId} onClick={() => select(id, host.name)}>
            <HostGlyph hostId={id} />
            <span className="focus-machine-label">
              <b>{host.name}</b>
              <small><span>{host.address}</span><i data-status={status} />{hostStatusLabels[status]}</small>
            </span>
            {id === currentHostId && <Check size={16} />}
          </button>
        })}
        {!hosts.length && <button type="button" onClick={() => { close(); onSelected?.(); openHostConnections() }}>
          添加或连接主机
        </button>}
      </div>
      <button type="button" className="focus-manage-hosts" onClick={() => { close(); onSelected?.(); navigate('/hosts') }}>
        <SlidersHorizontal size={16} />管理主机
      </button>
    </div>}>
    {children}
  </Popover>
}
