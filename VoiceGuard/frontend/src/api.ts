import { useCallback, useEffect, useState } from 'react'

export const hosted = import.meta.env.VITE_HOSTED === '1'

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
      'X-VoiceGuard': '1',
      ...(!multipart && body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: multipart ? body : JSON.stringify(body),
  }).catch(() => {
    throw Error(hosted ? 'Cannot reach VoiceGuard. Check your connection and retry.' :
      'Cannot reach VoiceGuard. Check that the local server is running.')
  })
  if (!response.ok) {
    if (response.status === 401 && path != '/login' && path != '/me/password')
      window.dispatchEvent(new Event('expired'))
    const error = await response.json().catch(() => null)
    throw Error(error?.detail || 'Something went wrong. Please try again.')
  }
  return response.json()
}

export function useData<T>(path: string) {
  const [data, set] = useState<T>()
  const [error, fail] = useState('')
  const load = useCallback(() => {
    let active = true
    fail('')
    api<T>(path)
      .then((value) => {
        if (active) set(value)
      })
      .catch((e) => {
        if (active) fail(message(e))
      })
    return () => {
      active = false
    }
  }, [path])
  useEffect(load, [load])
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
