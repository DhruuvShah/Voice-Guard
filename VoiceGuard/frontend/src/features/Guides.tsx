import { Link } from 'react-router-dom'
import { useState } from 'react'
import {
  Timer,
  PhoneCall,
  ShieldCheck,
  KeyRound,
  AudioLines,
  Landmark,
  ArrowRight,
  Check,
  ExternalLink,
} from 'lucide-react'
import { Badge, Page, Panel } from '../ui'
import { hosted } from '../api'

const steps = [
  [
    'Slow down',
    'If someone asks for immediate help or secrecy, pause. Give yourself time to check their story.',
  ],
  [
    'Ask for the family safe-word',
    'Let them say the phrase first. Even a correct answer is only one clue.',
  ],
  [
    'Hang up and call back',
    'Use a number you already trust. If they don’t answer, contact someone else who knows them.',
  ],
  [
    'Keep money and codes private',
    'Never share a UPI PIN, password or one-time code with a caller.',
  ],
  [
    'Keep a record',
    'Save relevant details. Use the official reporting channel for fraud and VoiceGuard for a personal log.',
  ],
]
export function Guide() {
  const [done, set] = useState<number[]>([])
  return (
    <Page title="Suspicious call?" sub="Work through these steps at your own pace.">
      <div className="notice urgent">
        <Landmark />
        <div>
          <strong>Already sent money?</strong>
          <p>
            Contact your bank and call <a href="tel:1930">1930</a> in India immediately. File a
            complaint at{' '}
            <a href="https://cybercrime.gov.in/" target="_blank" rel="noreferrer">
              cybercrime.gov.in <ExternalLink size={13} className="inline" />
            </a>
            .
          </p>
        </div>
      </div>
      <Panel>
        <div className="section-head">
          <h3>Safety checklist</h3>
          <small>{done.length} of 5 complete</small>
        </div>
        {steps.map(([title, detail], i) => (
          <button
            key={title}
            className="step"
            aria-pressed={done.includes(i)}
            onClick={() => set(done.includes(i) ? done.filter((n) => n !== i) : [...done, i])}
          >
            <span>{done.includes(i) ? <Check size={20} /> : i + 1}</span>
            <span>
              <strong>{title}</strong>
              <span>{detail}</span>
            </span>
          </button>
        ))}
        <Link to="/awareness" className="text-link mt-5">
          Explore safety tips <ArrowRight size={16} />
        </Link>
      </Panel>
    </Page>
  )
}
const tips = [
  {
    icon: AudioLines,
    label: 'Voices can be copied',
    text: 'A short public recording can help imitate a familiar voice. Verify the story separately.',
  },
  {
    icon: Timer,
    label: 'Urgency is a warning',
    text: 'An accident or arrest can be invented to rush your decision. Take time to call someone you trust.',
  },
  {
    icon: PhoneCall,
    label: 'Caller ID can be misleading',
    text: 'Even a familiar number on the screen can be spoofed. Start a new call from your contacts.',
  },
  {
    icon: KeyRound,
    label: 'Use a private phrase',
    text: 'Pick a phrase your family can remember. Change it when someone leaves the group.',
  },
  {
    icon: Landmark,
    label: 'Check payment requests',
    text: 'A UPI PIN authorizes a payment. Never enter it to receive money.',
  },
  {
    icon: ShieldCheck,
    label: 'Treat scores as clues',
    text: 'Noise and compression affect detection. A real person can also attempt a scam.',
  },
]
export function Awareness() {
  return (
    <Page title="Voice scam awareness" wide sub="Small habits for safer conversations.">
      <div className="grid sm:grid-cols-2 gap-4">
        {tips.map(({ icon, label, text }, i) => (
          <Panel key={label}>
            <Badge icon={icon} color={['blue', 'violet', 'mint'][i % 3]} />
            <h3 className="mt-4">{label}</h3>
            <p>{text}</p>
          </Panel>
        ))}
      </div>
      <Link className="btn primary mt-6" to="/guide">
        Open safety checklist <ArrowRight />
      </Link>
    </Page>
  )
}
export function Privacy() {
  return (
    <Page title={hosted ? 'Privacy' : 'Privacy on this device'}>
      <Panel className="reading">
        <h3>{hosted ? 'How we process audio' : 'Audio stays local'}</h3>
        <p>
          {hosted
            ? 'VoiceGuard sends your recording over HTTPS to its server on Vercel. The detectors process it in memory. The app saves no audio. Only upload recordings you have permission to share.'
            : 'VoiceGuard processes your clip on this computer. It closes temporary audio after the check. The original file remains on your device.'}
        </p>
        <h3>What gets saved</h3>
        <p>
          The configured MongoDB database can be local or hosted. It stores account details,
          analysis results, file names, family memberships and incident reports. You can remove a
          result from History. Unlinked reports omit the account ID but still store the description.
        </p>
        <h3>Shared computers</h3>
        <p>
          Use fictional details for a demonstration.{' '}
          {!hosted && 'Anyone with access to the Windows profile could access the local files and family key. '}
          Sign out when you finish.
        </p>
        <h3>Limits</h3>
        <p>
          This tool cannot verify identity, intercept calls or notify authorities. Outside links
          open only when you choose them.
        </p>
      </Panel>
    </Page>
  )
}
