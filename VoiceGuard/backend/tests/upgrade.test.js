const { cleanFixture } = require('./temp')
const { join } = require('node:path')
const { mkdtempSync, readFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { execFileSync } = require('node:child_process')
const { hash } = require('@node-rs/argon2')
const request = require('supertest')
const { startMongo, connect } = require('../src/mongo')
const { application } = require('../src/app')
const { python, digest, localKey } = require('../src/storage')

test('TC59 Read-only import survives restart and preserves access', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'vg-legacy-'))
  const password = 'practice-password'
  execFileSync(python, ['-B', join(__dirname, 'legacy.py'), folder, await hash(password)])
  const fingerprint = () => digest(readFileSync(join(folder, 'voiceguard.db')))
  const before = fingerprint()
  for (let i = 0; i < 2; i++) {
    const store = await startMongo(folder)
    try {
      const user = request.agent(application(store)).set('X-VoiceGuard', '1')
      await user.post('/api/login').send({ email: 'demo@example.com', password }).expect(200)
      await user.post('/api/families/12/reveal').expect(200, { word: 'rose garden' })
      expect((await user.get('/api/analyses')).body).toHaveLength(1)
      expect((await user.get('/api/incidents')).body).toHaveLength(1)
      expect(await store.db.collection('users').countDocuments()).toBe(1)
    } finally {
      await store.close()
    }
  }
  expect(fingerprint()).toBe(before)
  cleanFixture(folder)
})

test('TC60 Explicit MongoDB URI reconnects without importing a local profile', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'vg-legacy-'))
  const local = await startMongo(folder)
  try {
    const password = localKey(folder, 'mongo-v2.key').toString('hex')
    const host = local.db.client.options.hosts[0].toString()
    const uri = 'mongodb://voiceguard:' + password + '@' + host + '/voiceguard?authSource=admin'
    const key = 'dc'.repeat(32)
    const store = await connect(folder, uri, key)
    try {
      expect(store.db.databaseName).toBe('voiceguard')
      const user = request.agent(application(store)).set('X-VoiceGuard', '1')
      await user
        .post('/api/register')
        .send({ name: 'Test', email: 'test@example.com', password: 'test-phrase' })
        .expect(201)
      expect(await local.db.collection('users').countDocuments()).toBe(1)
    } finally {
      await store.close()
    }
    await expect(connect(folder, uri, 'ab'.repeat(32))).rejects.toThrow('original FAMILY_KEY')
    await expect(connect(folder, 'invalid-uri', key)).rejects.toThrow('MONGO_URI')
  } finally {
    await local.close()
    cleanFixture(folder)
  }
})
