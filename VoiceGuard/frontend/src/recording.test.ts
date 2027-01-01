import { expect, it, vi } from 'vitest'
import { recording, wave } from './recording'

it('fits one minute of hosted speech in a mono PCM request', () => {
  const pcm = new Float32Array(60 * 16000)
  pcm.set([-1, 0, 1])
  const file = new DataView(wave(pcm))
  expect(file.byteLength).toBe(1920044)
  expect(file.getUint32(24, true)).toBe(16000)
  expect(file.getUint16(22, true)).toBe(1)
  expect(file.getUint32(40, true)).toBe(1920000)
  expect([44, 46, 48].map(i => file.getInt16(i, true))).toEqual([-32768, 0, 32767])
})

it('keeps regular uploads untouched', async () => {
  vi.stubEnv('VITE_HOSTED', '1')
  try {
    const clip = { name: 'clip.wav', size: 288078 } as File
    expect(await recording(clip)).toBe(clip)
  } finally {
    vi.unstubAllEnvs()
  }
})
