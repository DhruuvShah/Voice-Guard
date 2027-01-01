const { fixtures } = require('./fixture')
const f = fixtures()
const family = { name: 'Family', word: 'misty valley' }
const base = '/api/families'
let owner, path, member
const invite = async () => (await owner.post(path + '/invite').expect(200)).body.code
const join = (person, code) => person.post(base + '/join').send({ code })
const reveal = (person) => person.post(path + '/reveal')
beforeEach(async () => {
  owner = await f.user()
  member = await f.user('member@example.com')
  const created = await owner.post(base).send(family).expect(201)
  path = base + '/' + created.body.id
})
test('TC34 Creator is owner and member', async () => {
  const [group] = (await owner.get(base)).body
  expect(group.owner).toBe(owner.id)
  expect(group.members).toEqual([{ id: owner.id, name: f.profile.name }])
})
test('TC35 Family list and document hide the phrase', async () => {
  expect((await owner.get(base)).text).not.toContain(family.word)
  const stored = await f.db.collection('families').findOne()
  expect(stored.encrypted_word).toBeTruthy()
  expect(JSON.stringify(stored)).not.toContain(family.word)
})
test('TC36 Blank safe-word', () =>
  owner
    .post(base)
    .send({ ...family, word: '     ' })
    .expect(422))
test('TC37 Owner rotation', async () => {
  await reveal(owner).expect(200, { word: family.word })
  const update = { word: 'new phrase' }
  await owner
    .put(path + '/word')
    .send(update)
    .expect(200)
  await reveal(owner).expect(200, update)
})
test('TC38 Store only the invitation digest', async () => {
  const code = await invite()
  const stored = (await f.db.collection('families').findOne()).invite
  expect(code).toMatch(/^[0-9a-f]{12}$/)
  expect(stored.digest).toHaveLength(64)
  expect(stored.digest).not.toBe(code)
})
test('TC39 Join and reveal', async () => {
  await join(member, await invite()).expect(200)
  await reveal(member).expect(200, { word: family.word })
})
test('TC40 No invitation replay', async () => {
  const code = await invite()
  await join(member, code).expect(200)
  await join(member, code).expect(400)
})
test('TC41 Expired invitation', async () => {
  const code = await invite()
  await f.db.collection('families').updateOne({}, { $set: { 'invite.expires': new Date(0) } })
  await join(member, code).expect(400)
})
test('TC42 Replacement invalidates prior invitation', async () => {
  const old = await invite()
  await invite()
  await join(member, old).expect(400)
})
test('TC43 Outsider access', async () => {
  await member.get(base).expect(200, [])
  await reveal(member).expect(404)
})
test('TC44 Owners alone can rotate and invite', async () => {
  await join(member, await invite()).expect(200)
  await member.post(path + '/invite').expect(403)
  await member
    .put(path + '/word')
    .send({ word: 'another phrase' })
    .expect(403)
})
test('TC45 Removal revokes access', async () => {
  await join(member, await invite()).expect(200)
  await owner.delete(path + '/members/' + member.id).expect(200)
  await reveal(member).expect(404)
})
test('TC46 Owner must stay', () => owner.delete(path + '/members/' + owner.id).expect(400))
test('TC47 Duplicate member does not consume code', async () => {
  const code = await invite()
  await join(owner, code).expect(409)
  await join(member, code).expect(200)
})
test('TC58 A concurrent invitation has only one winner', async () => {
  const third = await f.user('third@example.com')
  const code = await invite()
  const results = await Promise.all([join(member, code), join(third, code)])
  expect(results.map((r) => r.status).sort()).toEqual([200, 400])
  expect((await owner.get(base)).body[0].members).toHaveLength(2)
})
