// Encode mono PCM at the same sample rate used by both detectors.
export function wave(samples: Float32Array) {
  const bytes = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(bytes)
  function label(offset: number, text: string) {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
  }
  label(0, 'RIFF')
  view.setUint32(4, bytes.byteLength - 8, true)
  label(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, 16000, true)
  view.setUint32(28, 32000, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  label(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((sample, i) => {
    const value = Math.min(32767, Math.max(-32768, Math.round(sample * 32768)))
    view.setInt16(44 + i * 2, value, true)
  })
  return bytes
}

// Only oversized uploads need conversion to fit a hosted function request.
export async function recording(file: File) {
  if (import.meta.env.VITE_HOSTED !== '1' || file.size <= 4_000_000) return file
  const decoder = new OfflineAudioContext(1, 1, 16000)
  const buffer = await decoder.decodeAudioData(await file.arrayBuffer()).catch(() => {
    throw Error('This browser could not convert the clip. Try a smaller recording.')
  })
  if (buffer.duration > 60) throw Error('Choose a recording of 60 seconds or less.')
  const mix = new OfflineAudioContext(1, buffer.length, 16000)
  const source = mix.createBufferSource()
  source.buffer = buffer
  source.connect(mix.destination)
  source.start()
  const mono = (await mix.startRendering()).getChannelData(0)
  return new File([wave(mono)], file.name.replace(/\.[^.]+$/, '.wav'), { type: 'audio/wav' })
}
