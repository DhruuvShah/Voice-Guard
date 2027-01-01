import { afterEach, expect, it, vi } from 'vitest'
import { afterWrite, cached, clearLists, readList, snapshot } from './lists'

afterEach(() => {
  clearLists()
  vi.useRealTimers()
})

it('shares in-flight requests and reuses recent lists on navigation', async () => {
  const fetchList = vi.fn(async () => [{ id: 1 }])
  const first = readList('/analyses', fetchList)
  expect(readList('/analyses', fetchList)).toBe(first)
  await first
  await readList('/analyses', fetchList)
  expect(fetchList).toHaveBeenCalledTimes(1)
})

it('shows a new result immediately and drops deleted results and stale totals', async () => {
  await readList('/analyses', async () => [{ id: 1 }])
  await readList('/reports', async () => ({}))
  afterWrite('/analyses', 'POST', { id: 2 })
  expect(cached('/analyses')).toEqual([{ id: 2 }, { id: 1 }])
  expect(cached('/reports')).toBeUndefined()
  afterWrite('/analyses/1', 'DELETE', { ok: true })
  expect(cached('/analyses')).toEqual([{ id: 2 }])
})

it('does not restore a previous account after a late response', async () => {
  const old = readList('/incidents', async () => ['old'])
  afterWrite('/logout', 'POST', {})
  afterWrite('/login', 'POST', {})
  await old
  expect(cached('/incidents')).toBeUndefined()
  expect(await readList('/incidents', async () => ['new'])).toEqual(['new'])
})

it('can show a just-completed upload while the full history loads', async () => {
  afterWrite('/analyses', 'POST', { id: 8 })
  expect(snapshot('/analyses')).toEqual([{ id: 8 }])
  expect(cached('/analyses')).toBeUndefined()
  await readList('/analyses', async () => [{ id: 8 }, { id: 7 }])
  expect(snapshot('/analyses')).toHaveLength(2)
  clearLists()
  expect(snapshot('/analyses')).toBeUndefined()
})

it('refreshes family membership after a change and never caches a revealed word', async () => {
  await readList('/families', async () => [])
  afterWrite('/families/2/reveal', 'POST', { word: 'private' })
  expect(cached('/families')).toEqual([])
  afterWrite('/families/join', 'POST', { id: 2 })
  expect(cached('/families')).toBeUndefined()
})

it('retries after a failed request and refreshes expired data', async () => {
  vi.useFakeTimers()
  const fetchList = vi.fn().mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce([1]).mockResolvedValueOnce([2])
  await expect(readList('/incidents', fetchList)).rejects.toThrow('offline')
  expect(await readList('/incidents', fetchList)).toEqual([1])
  vi.advanceTimersByTime(16_000)
  expect(await readList('/incidents', fetchList)).toEqual([2])
})
