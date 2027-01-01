// Share short-lived list reads inside this tab. Never persist account data or cache secrets.
export type ListPath = '/analyses' | '/incidents' | '/families' | '/reports'
type Entry = { value?: unknown; expires: number; pending?: Promise<unknown> }
const lists = new Map<ListPath, Entry>()
const lifetime = 15_000
const refreshWindow = 60_000

export function clearLists() {
  lists.clear()
}

export function cached<T>(path: ListPath) {
  const entry = lists.get(path)
  if (entry && entry.expires > Date.now()) return entry.value as T | undefined
}

// Show a recent snapshot while a fresh copy is requested in the background.
export function snapshot<T>(path: ListPath) {
  const entry = lists.get(path)
  if (entry && entry.expires + refreshWindow > Date.now()) return entry.value as T | undefined
}

export function readList<T>(path: ListPath, fetchList: () => Promise<T>): Promise<T> {
  const value = cached<T>(path)
  if (value !== undefined) return Promise.resolve(value)
  const entry = lists.get(path) ?? { expires: 0 }
  if (entry.pending) return entry.pending as Promise<T>
  lists.set(path, entry)
  // An invalidation detaches this object, so an older response cannot refill the cache.
  entry.pending = fetchList().then((result) => {
    entry.value = result
    entry.expires = Date.now() + lifetime
    return result
  }).finally(() => {
    entry.pending = undefined
  })
  return entry.pending as Promise<T>
}

export function afterWrite(path: string, method: string, result: unknown) {
  if (['/logout', '/login', '/register', '/me/password', '/me'].includes(path)) {
    clearLists()
    return
  }
  if (path.endsWith('/reveal') || path.endsWith('/invite')) return
  lists.delete('/reports')
  if (path.startsWith('/families')) lists.delete('/families')
  if (path === '/incidents') lists.delete('/incidents')
  if (path.startsWith('/analyses')) {
    const scans = snapshot<{ id: number }[]>('/analyses')
    const expires = lists.get('/analyses')?.expires ?? 0
    lists.delete('/analyses')
    if (scans) {
      const value = method === 'POST'
        ? [result, ...scans]
        : scans.filter((scan) => path !== '/analyses/' + scan.id)
      lists.set('/analyses', { value, expires })
    } else if (method === 'POST') {
      // Show the just-returned result immediately, then fetch its full history.
      lists.set('/analyses', { value: [result], expires: Date.now() })
    }
  }
}
