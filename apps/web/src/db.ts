import { valid, type City } from '@metro/simulation'
export type Save = { id: string; stamp: number; city: City }
let connection: Promise<IDBDatabase> | undefined
function db() {
  return (connection ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('project-metropolis', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('cities', { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = req.onblocked = () => reject(Error('浏览器存储不可用'))
  }))
}
async function request<T>(
  action: (s: IDBObjectStore) => IDBRequest<T>,
  mode: IDBTransactionMode = 'readonly',
) {
  const tx = (await db()).transaction('cities', mode)
  const req = action(tx.objectStore('cities'))
  return new Promise<T>((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result)
    tx.onabort = tx.onerror = () => reject(Error('读写失败，请检查可用空间与权限'))
  })
}
export async function save(city: City, id = 'auto') {
  const item: Save = { id, stamp: Date.now(), city }
  await request((s) => s.put(item), 'readwrite')
}
export async function load(id = 'auto'): Promise<City | undefined> {
  const item: Save = await request((s) => s.get(id))
  if (item && !valid(item.city)) throw Error('存档版本不兼容或已损坏')
  return item?.city
}
export async function list(): Promise<Save[]> {
  const rows: Save[] = await request((s) => s.getAll())
  return rows.filter((s) => s.id !== 'auto' && valid(s.city)).sort((a, b) => b.stamp - a.stamp)
}
