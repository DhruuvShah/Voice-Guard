const { cleanFixture } = require('./temp')
const { mkdtempSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const request = require('supertest')
const { startMongo } = require('../src/mongo')
const { application } = require('../src/app')
const { detector } = require('../src/detector')

const profile = { name: 'Mira', email: 'mira@example.com', password: 'temporary-password' }
function fixtures() {
  const folder = mkdtempSync(join(tmpdir(), 'vg-jest-'))
  const worker = detector()
  const context = { folder, profile, worker }
  const guest = () => request.agent(context.app).set('X-VoiceGuard', '1')
  beforeAll(async () => {
    context.store = await startMongo(folder)
    context.db = context.store.db
  })
  beforeEach(async () => {
    context.app = application(context.store, worker)
    await Promise.all(
      ['users', 'sessions', 'families', 'analyses', 'incidents'].map((name) =>
        context.db.collection(name).deleteMany({}),
      ),
    )
    context.guest = guest()
  })
  afterAll(async () => {
    worker.stop()
    await context.store?.close()
    cleanFixture(folder)
  })
  context.user = async (email = profile.email) => {
    const agent = guest()
    const result = await agent
      .post('/api/register')
      .send({ ...profile, email })
      .expect(201)
    agent.id = result.body.id
    agent.cookie = result.headers['set-cookie'][0].split(';')[0]
    return agent
  }
  return context
}
module.exports = { fixtures }
