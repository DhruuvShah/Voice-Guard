import { useCallback, useEffect, useRef, useState } from 'react'
import { afterWrite, clearLists, readList, snapshot, type ListPath } from './lists'

export const hosted = import.meta.env.VITE_HOSTED === '1'

function expire() {
  clearLists()
  window.dispatchEvent(new Event('expired'))
}

const sessions = typeof window !== 'undefined' && 'BroadcastChannel' in window
  ? new BroadcastChannel('voiceguard-session')
  : undefined
if (sessions) sessions.onmessage = expire

export type User = { id: number; name: string; email: string; phone: string }
export type Family = {
  id: number
  name: string
  owner: number
  changed: string
  members: Pick<User, 'id' | 'name'>[]
}
export type Scan = {
  id: number
  method?: 'tropa-v1'
  created: string
  filename: string
  seconds: number
  verdict: string
  reason: string
  confidence: number | null
  segments: number
  dhwani: number | null
  tropa: number | null
}
export type Incident = {
  id: number
  created: string
  date: string
  paise: number | null
  description: string
  category: string
  status: string
}
export type Summary = {
  verdicts: Record<string, number>
  cases: Record<string, number>
  groups: number
  average_paise: number | null
  device: Record<string, number>
}

export const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
export const rupees = (paise: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100)
export const pct = (n: number) =>
  n >= 0.9995 ? '>99.9%' : n < 0.0005 ? '<0.1%' : Number((n * 100).toFixed(1)) + '%'
export const message = (e: unknown) => (e instanceof Error ? e.message : 'Please try again.')

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const multipart = body instanceof FormData
  const response = await fetch('/api' + path, {
    method,
    headers: {
      ...(method !== 'GET' ? { 'X-VoiceGuard': '1' } : {}),
      ...(!multipart && body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: multipart ? body : JSON.stringify(body),
  }).catch(() => {
    throw Error(hosted ? 'Cannot reach VoiceGuard. Check your connection and retry.' :
      'Cannot reach VoiceGuard. Check that the local server is running.')
  })
  if (!response.ok) {
    // A late guest check must never sign out someone who has just logged in.
    if (response.status === 401 && path !== '/login' && path !== '/me/password' &&
        !(path === '/me' && method === 'GET'))
      expire()
    const error = await response.json().catch(() => null)
    throw Error(error?.detail || 'Something went wrong. Please try again.')
  }
  const value = await response.json()
  if (method !== 'GET') {
    afterWrite(path, method, value)
    if (['/register', '/login', '/logout'].includes(path)) sessions?.postMessage('changed')
  }
  return value
}

export function prefetchReports() {
  void readList('/reports', () => api<Summary>('/reports')).catch(() => {})
}

export function useData<T>(path: ListPath) {
  const [data, set] = useState<T | undefined>(() => snapshot<T>(path))
  const [error, fail] = useState('')
  const version = useRef(0)
  const load = useCallback(() => {
    const current = ++version.current
    fail('')
    readList(path, () => api<T>(path))
      .then((value) => {
        if (current === version.current) set(value)
      })
      .catch((e) => {
        if (current === version.current) fail(message(e))
      })
  }, [path])
  useEffect(() => {
    load()
    window.addEventListener('focus', load)
    return () => {
      version.current++
      window.removeEventListener('focus', load)
    }
  }, [load])
  return { data, error, load }
}

export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (task: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}
