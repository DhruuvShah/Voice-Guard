const { fixtures } = require('./fixture')
const f = fixtures()
let user
const base = '/api/incidents'
const report = (changes) =>
  user.post(base).send({
    description: 'Practice message',
    category: 'Other',
    incident_date: '2025-01-01',
    ...changes,
  })
const totals = async (person = user) => (await person.get('/api/reports').expect(200)).body
beforeEach(async () => {
  user = await f.user()
})
test('TC48 Currency is stored in paise', async () => {
  await report({ amount: '340.65' }).expect(201)
  expect((await f.db.collection('incidents').findOne()).paise).toBe(34065)
})
test('TC49 Unspecified amount', async () => {
  await report({ amount: null }).expect(201)
  expect((await totals()).average_paise).toBeNull()
})
test('TC50 Negative amount', () => report({ amount: -1 }).expect(422))
test('TC51 Excess precision', () => report({ amount: 12.345 }).expect(422))
test('TC52 Future date', () => report({ incident_date: '2999-01-01' }).expect(400))
test('TC53 Empty details', () => report({ description: '  ' }).expect(422))
test('TC54 Unlinked report', async () => {
  await report({ anonymous: true }).expect(201)
  expect((await f.db.collection('incidents').findOne()).user_id).toBeNull()
  await user.get(base).expect(200, [])
})
test('TC55 Reports remain private', async () => {
  await report({ amount: 200 }).expect(201)
  const other = await f.user('other@example.com')
  await other.get(base).expect(200, [])
  expect((await totals(other)).average_paise).toBeNull()
})
test('TC56 Mean excludes missing amounts', async () => {
  for (const amount of [120, null, 320]) await report({ amount }).expect(201)
  expect((await totals()).average_paise).toBe(22000)
})
test('TC57 Active sessions and family totals', async () => {
  const other = await f.user('other@example.com')
  await user.post('/api/families').send({ name: 'Team', word: 'sunny hills' }).expect(201)
  expect(await totals()).toMatchObject({ groups: 1, device: { active_users: 2, families: 1 } })
  expect((await totals(other)).groups).toBe(0)
})
