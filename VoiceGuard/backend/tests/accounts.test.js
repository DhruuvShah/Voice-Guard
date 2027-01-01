const request = require('supertest')
const { prepare } = require('../src/storage')
const { fixtures } = require('./fixture')
const f = fixtures()
const register = (details) => f.guest.post('/api/register').send({ ...f.profile, ...details })
const login = (details) => f.guest.post('/api/login').send({ ...f.profile, ...details })

test('TC01 Registration returns a protected session', async () => {
  const r = await register().expect(201)
  expect(r.headers['set-cookie'][0]).toMatch(/HttpOnly; SameSite=Strict/)
  expect(r.body).not.toHaveProperty('password_hash')
})
test('TC02 Correct password restores the account', async () => {
  await f.user()
  expect((await login().expect(200)).body.email).toBe(f.profile.email)
})
test('TC03 Wrong password', async () => {
  await f.user()
  await login({ password: 'wrong-password' }).expect(401)
})
test('TC04 Duplicate email ignores case', async () => {
  await f.user()
  await register({ email: f.profile.email.toUpperCase() }).expect(409)
})
test('TC05 Short passwords stay out of errors', async () => {
  expect((await register({ password: '1234567' }).expect(422)).text).not.toContain('1234567')
})
test('TC06 Invalid email', () => register({ email: 'missing-domain' }).expect(422))
test('TC07 Logout invalidates the old token', async () => {
  const user = await f.user()
  await user.post('/api/logout').expect(200)
  await f.guest.get('/api/me').set('Cookie', user.cookie).expect(401)
})
test('TC08 Profile update persists', async () => {
  const user = await f.user()
  const changes = { name: 'Aarav', phone: '+919000001111' }
  await user.patch('/api/me').send(changes).expect(200)
  expect((await user.get('/api/me')).body).toMatchObject(changes)
})
test('TC09 Invalid phone', async () => {
  const user = await f.user()
  await user.patch('/api/me').send({ name: 'Mira', phone: 'abc' }).expect(422)
})
test('TC10 Password rotation closes the other session', async () => {
  const user = await f.user()
  await login().expect(200)
  const replacement = 'updated-password'
  await user.put('/api/me/password').send({ current: f.profile.password, replacement }).expect(200)
  await f.guest.get('/api/me').expect(401)
  await login().expect(401)
  await login({ password: replacement }).expect(200)
})
test('TC11 Hash and digest storage', async () => {
  const user = await f.user()
  expect((await f.db.collection('users').findOne()).password_hash).toMatch(/^\$argon2id\$/)
  const session = await f.db.collection('sessions').findOne()
  expect(session._id).toHaveLength(64)
  expect(session._id).not.toEqual(user.cookie.split('=')[1])
})
test('TC12 Expiry applies before TTL cleanup', async () => {
  const user = await f.user()
  await f.db.collection('sessions').updateOne({}, { $set: { expires: new Date(0) } })
  await user.get('/api/me').expect(401)
})
test('TC13 Cross-origin write', () =>
  f.guest.post('/api/register').set('Origin', 'https://example.org').send(f.profile).expect(403))
test('TC14 Missing application header', () =>
  request(f.app).post('/api/register').send(f.profile).expect(403))
test('TC15 All private lists require login', async () => {
  for (const path of ['analyses', 'families', 'incidents', 'reports', 'me'])
    await f.guest.get('/api/' + path).expect(401)
})
test('TC16 Rate limit', async () => {
  for (let i = 0; i < 30; i++) await login().expect(401)
  await login().expect(429)
})
test('TC17 Repeated initialization preserves collections', async () => {
  await prepare(f.db, f.folder)
  const names = (await f.db.listCollections().toArray()).map((c) => c.name).sort()
  expect(names).toEqual(['analyses', 'families', 'incidents', 'metadata', 'sessions', 'users'])
})
