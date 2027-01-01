import { Link } from 'react-router-dom'
import {
  AudioLines,
  ArrowRight,
  ArrowUpRight,
  UsersRound,
  Flag,
  BookOpen,
  PhoneCall,
  ChevronRight,
  History,
} from 'lucide-react'
import { type User, type Scan, type Incident, type Family, useData, when } from '../api'
import { VoiceArt } from '../glass/VoiceArt'
import { Lens } from '../glass/Glass'
import { Badge, Panel, Notice } from '../ui'

const shortcuts = [
  {
    icon: UsersRound,
    color: 'violet',
    label: 'Family safe-word',
    text: 'Manage your shared phrase',
    to: '/family',
  },
  {
    icon: Flag,
    color: 'peach',
    label: 'Report an incident',
    text: 'Log a suspicious call',
    to: '/report',
  },
  {
    icon: PhoneCall,
    color: 'mint',
    label: 'Suspicious call?',
    text: 'Follow the safety checklist',
    to: '/guide',
  },
]
export function Home({ user }: { user: User }) {
  const scans = useData<Scan[]>('/analyses'),
    cases = useData<Incident[]>('/incidents'),
    groups = useData<Family[]>('/families')
  const events = [
    ...(scans.data || []).map((s) => ({
      at: s.created,
      title: s.filename,
      note: s.verdict,
      icon: AudioLines,
      to: '/history/' + s.id,
    })),
    ...(cases.data || []).map((c) => ({
      at: c.created,
      title: c.category,
      note: 'Incident recorded',
      icon: Flag,
      to: '/reports',
    })),
    ...(groups.data || []).map((g) => ({
      at: g.changed,
      title: g.name,
      note: 'Family safe-word set',
      icon: UsersRound,
      to: '/family',
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 4)
  return (
    <section className="dash">
      <div className="hero">
        <VoiceArt />
        <div className="hero-text">
          <p className="eyebrow">Welcome, {user.name.split(' ')[0]}</p>
          <h1>Check a voice</h1>
          <p>Look for signs of AI-generated speech in a voice note or recording.</p>
          <Link className="btn primary" data-tour="analyze" to="/analyze">
            <Lens>
              <span className="blue-fill" />
            </Lens>
            <span className="relative flex gap-2 items-center">
              <AudioLines /> Analyze voice <ArrowRight className="ml-2" />
            </span>
          </Link>
        </div>
      </div>
      <div className="shortcuts">
        {shortcuts.map(({ icon, color, label, text, to }) => (
          <Link className="shortcut panel" data-tour={to.slice(1)} to={to} key={to}>
            <Badge icon={icon} color={color} />
            <div>
              <h3>{label}</h3>
              <p>{text}</p>
            </div>
            <ArrowUpRight className="corner" />
          </Link>
        ))}
      </div>
      <div className="dash-bottom">
        <div>
          <div className="section-head">
            <h2>Recent activity</h2>
            <Link to="/history">
              Scan history <ChevronRight size={16} />
            </Link>
          </div>
          <Notice error={scans.error || groups.error || cases.error} />
          <Panel className="activity">
            {events.length ? (
              events.map((a, i) => (
                <Link to={a.to} key={i} className="row">
                  <a.icon />
                  <div className="grow min-w-0">
                    <h3 className="truncate">{a.title}</h3>
                    <p>{a.note}</p>
                  </div>
                  <time>{when(a.at)}</time>
                </Link>
              ))
            ) : (
              <div className="empty">
                <History size={25} />
                <div>
                  <h3>No activity yet</h3>
                  <p>Your scans, family updates and incidents will appear here.</p>
                </div>
              </div>
            )}
          </Panel>
        </div>
        <div>
          <div className="section-head">
            <h2>Safety tip</h2>
          </div>
          <Link to="/awareness" className="panel tip">
            <BookOpen />
            <h3>Call back on a saved number</h3>
            <p>A familiar voice alone can’t confirm who’s calling.</p>
            <span className="text-link">
              Explore tips <ArrowRight size={17} />
            </span>
          </Link>
        </div>
      </div>
    </section>
  )
}
