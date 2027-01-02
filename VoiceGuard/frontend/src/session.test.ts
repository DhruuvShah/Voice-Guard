import { afterEach, expect, it, vi } from 'vitest'
import { api } from './api'
import { rememberSession, sessionExpected } from './session'

afterEach(() => vi.unstubAllGlobals())

it('stores only a display hint and removes it on sign-out', () => {
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: storage.get.bind(storage),
    setItem: storage.set.bind(storage),
    removeItem: storage.delete.bind(storage),
  })
  expect(sessionExpected()).toBe(false)
  rememberSession(true)
  expect([...storage.values()]).toEqual(['1'])
  expect(sessionExpected()).toBe(true)
  rememberSession(false)
  expect(storage.size).toBe(0)
})

it('can render the guest page when browser storage is blocked', () => {
  vi.stubGlobal('localStorage', undefined)
  rememberSession(true)
  expect(sessionExpected()).toBe(false)
})

it('a late guest response cannot expire a new session, but a protected request can', async () => {
  const dispatchEvent = vi.fn()
  vi.stubGlobal('window', { dispatchEvent })
  vi.stubGlobal('fetch', async () => Response.json({ detail: 'Sign in' }, { status: 401 }))
  await expect(api('/me')).rejects.toThrow('Sign in')
  expect(dispatchEvent).not.toHaveBeenCalled()
  await expect(api('/families')).rejects.toThrow('Sign in')
  expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'expired' }))
})
