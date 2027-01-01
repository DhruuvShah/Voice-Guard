import { useState, useEffect } from 'react'
import { UsersRound, Eye, EyeOff, UserPlus, Trash2, Plus } from 'lucide-react'
import { api, useAction, useData, type Family, type User, when } from '../api'
import { Badge, Field, Loading, Notice, Page, Panel, Primary } from '../ui'
import { Segments } from '../glass/Glass'

function Manage({ group, user, reload }: { group: Family; user: User; reload: () => void }) {
  const admin = group.owner === user.id
  const path = '/families/' + group.id
  const [word, setWord] = useState(''),
    [code, setCode] = useState(''),
    [status, setStatus] = useState('')
  const { busy, error, run } = useAction()
  useEffect(() => {
    const conceal = () => setWord('')
    const timer = setTimeout(conceal, 15000)
    window.addEventListener('blur', conceal)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('blur', conceal)
    }
  }, [word])
  return (
    <Panel>
      <div className="flex gap-3 items-center mb-6">
        <Badge icon={UsersRound} color="violet" />
        <div className="min-w-0">
          <h2 className="break-words">{group.name}</h2>
          <small>
            {admin ? 'Owner' : 'Member'} · Updated {when(group.changed)}
          </small>
        </div>
      </div>
      <div className="secret">
        <div className="min-w-0">
          <small>Current safe-word</small>
          <h3 className="break-all">{word || '••••••••••'}</h3>
        </div>
        <button
          className="icon-btn"
          aria-label={word ? 'Hide safe-word' : 'Reveal safe-word'}
          disabled={busy}
          onClick={() =>
            word
              ? setWord('')
              : void run(async () =>
                  setWord((await api<{ word: string }>(path + '/reveal', 'POST')).word),
                )
          }
        >
          {word ? <EyeOff /> : <Eye />}
        </button>
      </div>
      {admin && (
        <details>
          <summary>Change safe-word</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget
              setStatus('')
              void run(async () => {
                await api(path + '/word', 'PUT', Object.fromEntries(new FormData(form)))
                form.reset()
                setWord('')
                setStatus('Safe-word changed.')
                reload()
              })
            }}
          >
            <Field
              label="New safe-word"
              name="word"
              type="password"
              autoComplete="off"
              required
              minLength={4}
              maxLength={50}
            />
            <Primary busy={busy}>Save safe-word</Primary>
          </form>
        </details>
      )}
      <h3 className="mt-6">Family members</h3>
      {group.members.map((member) => (
        <div className="row" key={member.id}>
          <span className="grow break-all">
            {member.name}
            {member.id === user.id ? ' (you)' : ''}
          </span>
          {member.id === group.owner ? (
            <small>Owner</small>
          ) : (
            (admin || user.id === member.id) && (
              <button
                className="icon-btn"
                aria-label={admin ? 'Remove ' + member.name : 'Leave family'}
                onClick={() => {
                  if (
                    confirm(
                      admin
                        ? 'Remove this member? Change the safe-word afterwards.'
                        : 'Leave this family?',
                    )
                  )
                    void run(async () => {
                      await api(path + '/members/' + member.id, 'DELETE')
                      setCode('')
                      setStatus('Member removed. Change the safe-word now.')
                      reload()
                    })
                }}
              >
                <Trash2 />
              </button>
            )
          )}
        </div>
      ))}
      {admin && (
        <button
          className="btn ghost mt-4"
          disabled={busy}
          onClick={() =>
            void run(async () =>
              setCode((await api<{ code: string }>(path + '/invite', 'POST')).code),
            )
          }
        >
          <UserPlus /> {code ? 'Replace invitation' : 'Invite a member'}
        </button>
      )}
      {code && (
        <div className="invite">
          <strong>{code}</strong>
          <p>Send this code privately. Your relative can enter it under Family → Join within 15 minutes. It works once.</p>
        </div>
      )}
      <Notice error={error} />
      <p role="status">{status}</p>
    </Panel>
  )
}

export function Families({ user }: { user: User }) {
  const { data, error, load } = useData<Family[]>('/families')
  const [mode, select] = useState('Create'),
    [open, toggle] = useState(false)
  const action = useAction()
  const create = mode === 'Create'
  return (
    <Page
      title="Family safe-word"
      sub="Create a family and invite relatives to share a private phrase. If a call sounds suspicious, ask for the phrase, then call back on a saved number."
    >
      <Notice error={error} />
      {!data && !error && <Loading />}
      {data?.map((group) => (
        <Manage key={group.id} group={group} user={user} reload={load} />
      ))}
      {data && !!data.length && (
        <button className="btn ghost" onClick={() => toggle(!open)}>
          <Plus /> {open ? 'Close' : 'Create or join another family'}
        </button>
      )}
      {data && (!data.length || open) && (
        <Panel>
          <Segments
            label="Family action"
            items={['Create', 'Join']}
            value={mode}
            onChange={(v) => {
              select(v)
              action.setError('')
            }}
          />
          <form
            key={mode}
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget
              void action.run(async () => {
                await api(
                  '/families' + (create ? '' : '/join'),
                  'POST',
                  Object.fromEntries(new FormData(form)),
                )
                form.reset()
                toggle(false)
                load()
              })
            }}
          >
            {create ? (
              <>
                <Field
                  label="Family name"
                  name="name"
                  placeholder="e.g. Shah family"
                  required
                  maxLength={50}
                />
                <Field
                  label="Safe-word"
                  type="password"
                  autoComplete="off"
                  name="word"
                  placeholder="A memorable private phrase"
                  minLength={4}
                  maxLength={50}
                  required
                />
              </>
            ) : (
              <Field
                name="code"
                label="Invitation code"
                placeholder="12 characters"
                required
                pattern="[a-fA-F0-9]{12}"
              />
            )}
            <Notice error={action.error} />
            <Primary busy={action.busy}>{create ? 'Create family' : 'Join family'}</Primary>
          </form>
        </Panel>
      )}
    </Page>
  )
}
