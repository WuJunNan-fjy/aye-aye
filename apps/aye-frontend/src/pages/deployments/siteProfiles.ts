import type { SiteProfile } from './siteModel'

// 名称、访问链接和用户选择的本地截图只保存在当前客户端。不会请求站点或外部截图服务。
async function profiles<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('aye.siteProfiles', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('sites', { keyPath: 'id' })
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('sites', mode)
      const request = action(tx.objectStore('sites'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export const loadProfiles = () => profiles<SiteProfile[]>('readonly', store => store.getAll())
export const saveProfile = (value: SiteProfile) => profiles('readwrite', store => store.put(value))
export const removeProfile = (id: string) => profiles('readwrite', store => store.delete(id))
