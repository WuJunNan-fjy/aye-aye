import { useCallback, useState } from 'react'
import { Modal } from 'antd'
import { openFocusTool } from './FocusTools'

const tools = { terminal: '终端', folder: '文件', keys: '快捷键' } as const
export type WorkspaceTool = keyof typeof tools

// Tools keep the current conversation and its unsent attachments mounted.
export function useWorkspaceTools(chat = false) {
  const [keysOpen, setKeysOpen] = useState(false)
  const open = useCallback((type: WorkspaceTool) => {
    if (type === 'keys') setKeysOpen(true)
    else openFocusTool(type === 'folder' ? 'files' : 'terminal')
  }, [])
  const mod = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'

  return { open, dialog: keysOpen && (
    <Modal centered open onCancel={() => setKeysOpen(false)} footer={null}
      width={416} className="ag-app workspace-tool" title={tools.keys}>
      <div className="key-guide">
        {[
          [mod + ' K', '切换任务主机'],
          [mod + ' Shift F', '搜索对话和主机'],
          ['/', chat ? '在输入框查看快捷指令' : '聚焦搜索框'],
          ['Enter', '发送对话或选择指令'],
          ['Shift Enter', '输入换行'],
          ['Esc', '关闭快捷指令或菜单'],
        ].map(([key, label]) => (
          <div key={key}>{label}<kbd>{key}</kbd></div>
        ))}
      </div>
    </Modal>
  ) }
}
