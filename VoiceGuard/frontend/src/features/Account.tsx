import { useState } from 'react'
import {
  ArrowRight,
  KeyRound,
  LockKeyhole,
  Mail,
  UserRound,
  LogOut,
  ShieldCheck,
} from 'lucide-react'
import { Field, Notice, Page, Panel, Primary } from '../ui'
import { api, hosted, useAction, type User } from '../api'
import { Segments } from '../glass/Glass'
import { VoiceArt } from '../glass/VoiceArt'
import { Link, useNavigate } from 'react-router-dom'

type Props = { onUser: (user: User | null) => void }
export function Access({ onUser }: Props) {
  const [mode, setMode] = useState('Sign in')
  const register = mode === 'Register'
  const { run, busy, error, setError } = useAction()
  return (
    <div className="access">
      <div className="intro">
        <VoiceArt />
        <h1>
          Pause. Listen. <span>Verify.</span>
        </h1>
        <p>
          Check for AI-generated voices and protect
          <br className="hidden sm:block" /> your family from impersonation scams.
        </p>
      </div>
      <Panel className="access-card">
        <h2>{register ? 'Create your account' : 'Welcome back'}</h2>
        <p>{register ? 'Get started with VoiceGuard.' : 'Sign in to your VoiceGuard account.'}</p>
        <Segments
          items={['Sign in', 'Register']}
          value={mode}
          label="Account access"
          onChange={(m) => {
            setMode(m)
            setError('')
          }}
        />
        <form
          key={mode}
          onSubmit={(event) => {
            event.preventDefault()
            const fields = Object.fromEntries(new FormData(event.currentTarget))
            void run(async () =>
              onUser(await api<User>(register ? '/register' : '/login', 'POST', fields)),
            )
          }}
        >
          {register && (
            <Field
              label="Full name"
              icon={UserRound}
              name="name"
              placeholder="Your name"
              autoComplete="name"
              required
              maxLength={80}
            />
          )}
          <Field
            label="Email address"
            icon={Mail}
            type="email"
            name="email"
            placeholder="you@example.com"
            autoComplete="email"
            required
          />
          <Field
            label="Password"
            icon={LockKeyhole}
            type="password"
            name="password"
            placeholder={register ? 'At least 8 characters' : 'Enter your password'}
            autoComplete={register ? 'new-password' : 'current-password'}
            minLength={8}
            maxLength={128}
            required
          />
          <Notice error={error} />
          <Primary busy={busy}>
            {register ? 'Create account' : 'Sign in'} <ArrowRight size={19} />
          </Primary>
        </form>
        <Link to="/privacy" className="tiny-link">
          <ShieldCheck size={16} /> {hosted ? 'Recordings are discarded after analysis' : 'Your recordings stay on this device'}
        </Link>
      </Panel>
    </div>
  )
}

export function Profile({ user, onUser }: Props & { user: User }) {
  const { run, busy, error } = useAction()
  const [status, set] = useState('')
  const navigate = useNavigate()
  return (
    <Page title="Your account" sub={user.email}>
      <Panel>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const fields = Object.fromEntries(new FormData(e.currentTarget))
            set('')
            void run(async () => {
              onUser(await api('/me', 'PATCH', fields))
              set('Profile saved.')
            })
          }}
        >
          <Field label="Full name" defaultValue={user.name} maxLength={80} required name="name" />
          <Field
            label="Phone (optional)"
            type="tel"
            placeholder="+91…"
            defaultValue={user.phone}
            name="phone"
            pattern="[+]?[0-9]{7,15}"
          />
          <Primary busy={busy}>Save profile</Primary>
        </form>
        <details>
          <summary>
            <KeyRound /> Change password
          </summary>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget
              set('')
              void run(async () => {
                await api('/me/password', 'PUT', Object.fromEntries(new FormData(form)))
                form.reset()
                set('Password updated. Other sessions were signed out.')
              })
            }}
          >
            <Field
              type="password"
              name="current"
              label="Current password"
              required
              autoComplete="current-password"
              minLength={8}
            />
            <Field
              type="password"
              name="replacement"
              label="New password"
              required
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
            />
            <Primary busy={busy}>Update password</Primary>
          </form>
        </details>
        <Notice error={error} />
        <p role="status">{status}</p>
        <button
          className="btn ghost w-full"
          onClick={() =>
            void run(async () => {
              await api('/logout', 'POST')
              onUser(null)
              navigate('/')
            })
          }
        >
          <LogOut /> Sign out
        </button>
      </Panel>
    </Page>
  )
}
