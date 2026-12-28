import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Modal } from 'antd'
import { Pause, Play } from 'lucide-react'
import { useAppearance } from '@/store/useAppearance'
import { AyeIcon } from '@/components/AyeIcon'
import { openHostConnections } from '@/lib/hostConnections'
import { selectCurrentHost, selectSessionId, useHostStore } from '@/store/useHostStore'
import ServerFileTree from '@/components/files/ServerFileTree'
import UploadManager from '@/components/files/UploadManager'
import SshTerminalPanel from '@/components/terminal/SshTerminalPanel'

const tools = { terminal: '终端', folder: '文件', keys: '快捷键' } as const
export type WorkspaceTool = keyof typeof tools

function SceneMotion() {
  const { reduced, motionEnabled, scenePaused, toggle } = useAppearance()
  const locked = reduced || !motionEnabled
  const label = reduced
    ? '系统已开启减少动态效果'
    : !motionEnabled
      ? '界面动效已在设置中关闭'
      : scenePaused
        ? '播放首页动效'
        : '暂停首页动效'
  return (
    <button
      className="home-motion"
      type="button"
      disabled={locked}
      title={label}
      aria-label={label}
      onClick={() => toggle('scenePaused')}
    >
      {locked || scenePaused ? <Play /> : <Pause />}
    </button>
  )
}

// Tools keep the current conversation and its unsent attachments mounted.
export function useWorkspaceTools(chat = false) {
  const host = useHostStore(selectCurrentHost)
  const session = useHostStore(selectSessionId)
  const [tool, setTool] = useState<{ type: WorkspaceTool; session: string | null }>()
  const keysButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (tool?.type !== 'keys') return
    // Ant moves focus into the dialog after its opening animation.
    const onEscape = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        (event.target === keysButton.current || event.target === document.body)
      ) {
        setTool(undefined)
      }
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [tool])
  const close = () => setTool(undefined)
  const open = useCallback((type: WorkspaceTool) => {
    if (type !== 'keys' && !session) {
      openHostConnections(host?.id)
      return
    }
    setTool({ type, session })
  }, [session, host?.id])
  const shortcut = /Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'

  return { host, session, keysButton, open, dialog: tool && (
        <Modal
          centered
          open
          onCancel={close}
          footer={null}
          width={tool.type === 'keys' ? 416 : 890}
          className="ag-app workspace-tool"
          keyboard={tool.type === 'keys'}
          title={
            tools[tool.type] +
            (tool.type === 'keys' || !session || tool.session !== session ? '' : ' · ' + host?.name)
          }
        >
          {tool.type === 'keys' ? (
            <div className="key-guide">
              {[
                [shortcut, '切换任务主机'],
                ['/', chat ? '在输入框查看快捷指令' : '聚焦搜索框'],
                ['Enter', '发送对话或选择指令'],
                ['Shift Enter', '输入换行'],
                ['Esc', '关闭快捷指令或菜单'],
              ].map(([key, label]) => (
                <div key={key}>
                  {label}
                  <kbd>{key}</kbd>
                </div>
              ))}
            </div>
          ) : !session || tool.session !== session ? (
            <p>主机连接已变化，请重新打开{tools[tool.type]}。</p>
          ) : tool.type === 'terminal' ? (
            <div className="ag-term ag-term-body">
              <SshTerminalPanel hideHeader />
            </div>
          ) : (
            <div className="ag-files">
              <ServerFileTree />
              <UploadManager />
            </div>
          )}
        </Modal>
      ) }
}

export function WorkspaceBar({ chat=false, home=false, scene=false }: { chat?:boolean; home?:boolean; scene?:boolean }) {
  const {host,session,keysButton,open,dialog}=useWorkspaceTools(chat)
  const Container=home?'footer':'header'
  return <Container className="workspace-bar">
    {!home&&<strong>{chat?'新对话':'工作区'}</strong>}
    {(Object.keys(tools) as WorkspaceTool[]).map(type=><Fragment key={type}>
      {type==='keys'&&home&&scene&&<SceneMotion/>}
      <button type="button" ref={type==='keys'?keysButton:undefined}
        title={type==='keys'?tools[type]:session?tools[type]+' · '+host?.name:'选择已连接主机以打开'+tools[type]}
        aria-label={tools[type]} onClick={()=>open(type)}>
        <AyeIcon name={type} size={type==='keys'?20:17}/>{type!=='keys'&&<span>{tools[type]}</span>}
      </button>
    </Fragment>)}
    {dialog}
  </Container>
}
