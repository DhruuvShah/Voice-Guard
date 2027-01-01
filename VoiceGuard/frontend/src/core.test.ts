import { expect, test } from 'vitest'
import { lensMap } from './glass/optics'
import { validate } from './features/Analysis'
import { exportRows } from './features/Reports'
import { pct, rupees } from './api'

test('A curved lens has equal and opposite horizontal edge displacement', () => {
  const map = lensMap(100, 50, 25, 12),
    left = map[(25 * 100 + 3) * 4],
    right = map[(25 * 100 + 96) * 4]
  expect(left).toBeGreaterThan(210)
  expect(left + right).toBe(255)
})
test('The lens centre and outer corners stay neutral', () => {
  const map = lensMap(81, 41, 21, 10)
  for (const k of [0, (20 * 81 + 40) * 4]) {
    expect(Math.abs(map[k] - 127.5)).toBeLessThan(1)
    expect(map[k + 3]).toBe(255)
  }
})
test('All four formats are accepted up to the file size limit', () => {
  for (const ext of ['MP3', 'wav', 'm4a', 'ogg'])
    expect(validate({ name: 'clip.' + ext, size: 50000000 })).toBe('')
})
test('Empty and oversized files fail before upload', () => {
  for (const size of [0, 50000001]) expect(validate({ name: 'ok.wav', size })).toBeTruthy()
})
test('A misleading double extension is rejected', () =>
  expect(validate({ name: 'clip.mp3.pdf', size: 10 })).toBeTruthy())
test('Rupee amounts retain paise', () => expect(rupees(123456)).toContain('1,234.56'))
test('Model scores are rounded as percentages', () => expect(pct(0.892)).toBe('89.2%'))
test('Summary CSV includes only aggregate measurements', () => {
  const csv = exportRows({
    verdicts: { Inconclusive: 2 },
    groups: 1,
    cases: { Other: 1 },
    average_paise: 10000,
    device: { incidents: 2 },
  })
  expect(csv).toContain('Mean requested INR,100')
  expect(csv).toContain('Database,incidents,2')
  expect(csv).not.toMatch(/email|description|word|filename/)
})
