const { execFileSync } = require('node:child_process')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { root, python } = require('../src/storage')
const { fixtures } = require('./fixture')
const f = fixtures()
let user
beforeEach(async () => {
  user = await f.user()
})
const upload = (source = wave(4), name = 'voice.wav') =>
  user.post('/api/analyses').attach('file', source, name)
function wave(seconds) {
  const size = 32000 * seconds
  const buffer = Buffer.alloc(44 + size)
  buffer.write('RIFF')
  buffer.writeUInt32LE(size + 36, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(16000, 24)
  buffer.writeUInt32LE(32000, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(size, 40)
  return buffer
}
// Exercise the same Python environment that serves uploaded recordings.
function evaluatePython(code) {
  return JSON.parse(execFileSync(python, ['-B', '-c', code], { encoding: 'utf8', cwd: join(root, 'backend') }))
}
const score = (logits, dhwani) =>
  evaluatePython(
    'from app.audio import classify; import json; ' +
      `print(json.dumps(vars(classify(6, ${JSON.stringify(logits)}, ${dhwani}))))`,
  )
test('TC18 Synthetic practice clip', async () => {
  const { body } = await upload(join(root, 'demo/Synthetic.wav'), 'human.wav').expect(201)
  expect(body.verdict).toBe('Likely AI-generated')
  expect(body.tropa).toBeGreaterThan(0.96)
  expect(body.confidence).toBe(body.tropa)
})
test('TC19 Human practice clip', async () => {
  const { body } = await upload(join(root, 'demo/Human.wav'), 'synthetic.wav').expect(201)
  expect(body).toMatchObject({ verdict: 'Likely human', segments: 2, method: 'tropa-v1' })
  expect(body.tropa).toBeLessThan(0.2)
  expect(body.confidence).toBeCloseTo(1 - body.tropa)
  expect(body.dhwani).toBeGreaterThan(0.8)
  expect(body.reason).toContain('Dhwani')
  expect((await user.get('/api/analyses')).body[0]).toEqual(body)
})
test('TC20 Silence', async () =>
  expect((await upload().expect(201)).body).toMatchObject({ segments: 0, confidence: null }))
test('TC21 Very short audio', async () =>
  expect((await upload(wave(1))).body.verdict).toBe('Inconclusive'))
test('TC22 Over one minute', async () =>
  expect((await upload(wave(61)).expect(400)).text).toContain('60 seconds'))
test('TC23 Invalid attachment leaves no history', async () => {
  await upload(Buffer.from('text'), 'notes.txt').expect(400)
  await user.get('/api/analyses').expect(200, [])
})
test('TC24 Corrupt audio', () => upload(Buffer.from('not WAV')).expect(400))
test('TC25 Large payload', () => upload(Buffer.alloc(50000001)).expect(400))
test('TC26 Low scores agree', () => {
  const result = score([-3], 0.05)
  expect(result.verdict).toBe('Likely human')
  expect(result.confidence).toBeCloseTo(0.9536, 3)
})
test('TC27 Contradictory segments', () =>
  expect(score([4, -4, 4], 0.9)).toMatchObject({ verdict: 'Inconclusive', confidence: null }))
test('TC28 Tropa just below AI threshold', () =>
  expect(score([1.3], 0.99)).toMatchObject({ verdict: 'Inconclusive', confidence: null }))
test('TC29 Newest scan first', async () => {
  for (const name of ['old.wav', 'new.wav']) await upload(wave(1), name).expect(201)
  expect((await user.get('/api/analyses')).body.map((row) => row.filename)).toEqual([
    'new.wav',
    'old.wav',
  ])
})
test('TC30 Scan removal updates totals', async () => {
  const { body } = await upload()
  await user.delete('/api/analyses/' + body.id).expect(200)
  expect((await user.get('/api/reports')).body.verdicts).toEqual({})
})
test('TC31 User isolation', async () => {
  const { body } = await upload()
  const other = await f.user('other@example.org')
  await other.get('/api/analyses').expect(200, [])
  await other.delete('/api/analyses/' + body.id).expect(404)
})
test('TC32 Filenames exclude paths', async () =>
  expect((await upload(wave(1), 'folder/voice.wav')).body.filename).toBe('voice.wav'))
test('TC33 Four-second codec fixtures', () => {
  const durations = evaluatePython(
    'import runpy;runpy.run_path(' + JSON.stringify(join(__dirname, 'codecs.py')) + ')',
  )
  for (const duration of durations) expect(Math.abs(4 - duration)).toBeLessThan(0.2)
  expect(durations).toHaveLength(3)
})

test('TC78 Quiet speech survives the voice activity check', async () => {
  const audio = readFileSync(join(root, 'demo/Human.wav'))
  const start = audio.indexOf('data') + 8
  const end = start + audio.readUInt32LE(start - 4)
  for (let i = start; i < end; i += 2) audio.writeInt16LE(audio.readInt16LE(i) >> 5, i)
  const { body } = await upload(audio).expect(201)
  expect(body.verdict).toBe('Likely human')
})
test('TC79 Calibrate the mean of the strongest 30 percent of logits', () => {
  const result = score([0, 3, 0, 0], 0.04)
  expect(result.tropa).toBeCloseTo(0.9703, 3)
  expect(result.verdict).toBe('Likely AI-generated')
  expect(result.reason).toContain('Dhwani')
})
test('TC80 Old and new human labels share a report total without changing stored results', async () => {
  const scans = f.db.collection('analyses')
  await scans.insertMany(['Likely real', 'Likely human'].map((verdict, i) => ({
    _id: i + 1, user_id: user.id, verdict,
  })))
  const history = await user.get('/api/analyses').expect(200)
  expect(history.body.map((row) => row.verdict)).toEqual(['Likely human', 'Likely human'])
  expect((await user.get('/api/reports')).body.verdicts).toEqual({ 'Likely human': 2 })
  expect((await scans.findOne({ _id: 1 })).verdict).toBe('Likely real')
})
test('TC81 Short clips keep their native length and the last window covers the tail', () => {
  const windows = evaluatePython([
    'from app.audio import speech_windows, RATE, TROPA_WINDOW',
    'import numpy as np, json',
    'def bounds(seconds):',
    '    clips = speech_windows(np.arange(seconds * RATE), [True] * 400, TROPA_WINDOW)',
    '    return [[int(c[0]) / RATE, len(c) / RATE] for c in clips]',
    'print(json.dumps([bounds(n) for n in (4, 9, 10)]))',
  ].join('\n'))
  expect(windows).toEqual([[[0, 4]], [[0, 6], [3, 6]], [[0, 6], [3, 6], [4, 6]]])
})
