import { Plug } from 'lucide-react'
import { FocusEmpty } from '@/components/layout/FocusEmpty'
import { openHostConnections } from '@/lib/hostConnections'
import { selectCurrentHost, useHostStore } from '@/store/useHostStore'

export default function ConnectCard() {
  const host = useHostStore(selectCurrentHost)
  return (
    <FocusEmpty compact icon={<Plug />} title="需要连接主机"
      detail={host ? `${host.name} 未连接，连接后即可使用终端和文件。` : '连接一台 SSH 主机后，即可使用终端和文件。'}>
      <button type="button" onClick={() => openHostConnections(host?.id)}>
        打开主机连接
      </button>
    </FocusEmpty>
  )
}
