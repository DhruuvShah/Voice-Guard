import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Link,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { motion, MotionConfig } from 'motion/react'
import {
  BookOpen,
  CircleHelp,
  ChartNoAxesColumn,
  ChevronDown,
  History,
  House,
  UsersRound,
  LockKeyhole,
  PhoneCall,
} from 'lucide-react'
import { api, prefetchReports, type User } from './api'
import { Access, Profile } from './features/Account'
import { Tour, tourEnabled } from './features/Tour'
import { Home } from './features/Home'
import { Guide, Privacy, Awareness } from './features/Guides'
import { Upload, HistoryPage, ResultPage } from './features/Analysis'
import { Families } from './features/Family'
import { Reports, ReportForm } from './features/Reports'
import { Lens } from './glass/Glass'
import { Loading } from './ui'
import { rememberSession, sessionExpected } from './session'
import mark from './mark.svg'
import '@fontsource-variable/inter'
import './styles.css'

const nav = [
  { path: '/', label: 'Home', icon: House },
  { path: '/history', label: 'History', icon: History },
  { path: '/family', label: 'Family', icon: UsersRound },
  { path: '/reports', label: 'Reports', icon: ChartNoAxesColumn },
]
function Header({ user, replay }: { user: User | null; replay: () => void }) {
  const { pathname } = useLocation()
  return (
    <header>
      <Link to="/" className="brand">
        <img src={mark} alt="" /> VoiceGuard
      </Link>
      {user ? (
        <>
          <nav aria-label="Main">
            {nav.map(({ path, label, icon: Icon }) => {
              const active = pathname === path || pathname.startsWith(path + '/')
              return (
                <Link
                  key={path}
                  to={path}
                  onPointerEnter={path === '/reports' ? prefetchReports : undefined}
                  onFocus={path === '/reports' ? prefetchReports : undefined}
                  data-tour={path === '/history' || path === '/reports' ? path.slice(1) : undefined}
                  aria-current={active ? 'page' : undefined}
                >
                  {active && (
                    <motion.span
                      className="active-nav"
                      layoutId="nav"
                      transition={{
                        type: 'spring',
                        stiffness: 400,
                        damping: 32,
                      }}
                    >
                      <Lens>
                        <span className="highlight" />
                      </Lens>
                    </motion.span>
                  )}
                  <Icon />
                  <span>{label}</span>
                </Link>
              )
            })}
          </nav>
          <div className="user-tools">
            <button
              type="button"
              className="icon-btn"
              onClick={replay}
              aria-label="Take a tour"
              title="Take a tour"
            >
              <CircleHelp />
            </button>
            <Link className="account" to="/profile" aria-label="Your account">
              <span>{user.name.slice(0, 1).toUpperCase()}</span>
              <ChevronDown size={16} />
            </Link>
          </div>
        </>
      ) : (
        <Link className="guide-link" to="/guide">
          <BookOpen size={18} /> Safety guide
        </Link>
      )}
    </header>
  )
}

function App() {
  const [user, setUser] = useState<User | null>()
  const [returning] = useState(sessionExpected)
  const [tour, setTour] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    const expired = () => setUser(null)
    window.addEventListener('expired', expired)
    return () => window.removeEventListener('expired', expired)
  }, [])
  useEffect(() => {
    if (user !== undefined) {
      rememberSession(!!user)
      return
    }
    let active = true
    api<User>('/me')
      .then((current) => {
        if (!active) return
        setUser(current)
        setTour(window.location.pathname === '/' && tourEnabled(current.id))
      })
      .catch(() => {
        if (active) setUser(null)
      })
    return () => {
      active = false
    }
  }, [user])
  useEffect(() => {
    window.scrollTo(0, 0)
    document.querySelector('main')?.focus({ preventScroll: true })
  }, [location.pathname])
  return (
    <div className={'shell ' + (user ? 'signed' : 'guest')}>
      <Header
        user={user ?? null}
        replay={() => {
          navigate('/')
          setTour(true)
        }}
      />
      {tour && user && location.pathname === '/' && (
        <Tour user={user.id} close={() => setTour(false)} />
      )}
      <main tabIndex={-1}>
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0.82, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.12 }}
        >
          <Routes>
            <Route path="/guide" element={<Guide />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/awareness" element={<Awareness />} />
            {user ? (
              <>
                <Route path="/" element={<Home user={user} />} />
                <Route path="/profile" element={<Profile user={user} onUser={setUser} />} />
                <Route path="/family" element={<Families user={user} />} />
                <Route path="/analyze" element={<Upload />} />
                <Route path="/history" element={<HistoryPage />} />
                <Route path="/history/:id" element={<ResultPage />} />
                <Route path="/report" element={<ReportForm />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </>
            ) : user === undefined && returning ? (
              <Route path="*" element={<Loading />} />
            ) : (
              <Route
                path="*"
                element={
                  <Access
                    onUser={(u) => {
                      setUser(u)
                      setTour(!!u && tourEnabled(u.id))
                      navigate('/', { replace: true })
                    }}
                  />
                }
              />
            )}
          </Routes>
        </motion.div>
      </main>
      <footer>
        <Link to="/privacy">
          <LockKeyhole size={14} /> Privacy
        </Link>
        <Link to="/guide">
          <PhoneCall size={14} /> Call guidance
        </Link>
        <Link to="/awareness">Awareness</Link>
      </footer>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </MotionConfig>,
)
