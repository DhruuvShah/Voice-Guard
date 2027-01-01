import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  AudioLines,
  ChartNoAxesColumn,
  Flag,
  History,
  PhoneCall,
  UsersRound,
} from 'lucide-react'
import './tour.css'

const steps = [
  {
    id: 'analyze',
    icon: AudioLines,
    title: 'Check a recording',
    text: 'Choose a voice note or try a sample. Select Run analysis to see what the two detectors found.',
  },
  {
    id: 'family',
    icon: UsersRound,
    title: 'Agree on a safe-word',
    text: 'Create a family or join with an invitation. Choose a private phrase you can ask for during an unexpected call.',
  },
  {
    id: 'report',
    icon: Flag,
    title: 'Keep a record',
    text: 'Save the date, call type and any amount requested. Open Reports to review your saved entries.',
  },
  {
    id: 'guide',
    icon: PhoneCall,
    title: 'Handle a suspicious call',
    text: 'Open the five-step checklist. Pause, hang up and call back on a number you trust.',
  },
  {
    id: 'history',
    icon: History,
    title: 'Review your scans',
    text: 'Search previous checks, compare the two model scores or remove a result from your history.',
  },
  {
    id: 'reports',
    icon: ChartNoAxesColumn,
    title: 'See your reports',
    text: 'Review totals, print a summary or download a CSV. Use the question mark next to your profile to replay this tour.',
  },
]

const preference = (id: number) => 'voiceguard.tour.' + id
export function tourEnabled(id: number) {
  try {
    return localStorage.getItem(preference(id)) !== 'off'
  } catch {
    return true
  }
}

export function Tour({ user, close }: { user: number; close: () => void }) {
  const [index, setIndex] = useState(0)
  const [auto, setAuto] = useState(() => tourEnabled(user))
  const dialog = useRef<HTMLDialogElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const step = steps[index]
  const last = index === steps.length - 1
  const back = () => setIndex((i) => Math.max(0, i - 1))
  const next = () => (last ? close() : setIndex(index + 1))

  useLayoutEffect(() => {
    const modal = dialog.current!
    const trigger = document.activeElement as HTMLElement | null
    const saved = window.scrollY
    modal.showModal()
    const previous = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => {
      modal.close()
      document.documentElement.style.overflow = previous
      window.scrollTo(0, saved)
      trigger?.focus({ preventScroll: true })
    }
  }, [])

  useLayoutEffect(() => {
    const target = document.querySelector<HTMLElement>('[data-tour="' + step.id + '"]')
    if (!target) return
    const box = card.current!,
      spot = ring.current!
    const nav = document.querySelector('nav')!
    const place = () => {
      const bar = nav.getBoundingClientRect()
      const fixed = getComputedStyle(nav).position === 'fixed'
      const bottom = fixed && !nav.contains(target) ? bar.top - 6 : window.innerHeight
      const margin = 14
      box.style.maxHeight = ''
      const needed = box.offsetHeight + margin + 22
      const before = target.getBoundingClientRect()
      if (!fixed || !nav.contains(target)) {
        const below = bottom - before.bottom,
          above = before.top
        if (
          before.top < margin ||
          before.bottom > bottom - margin ||
          Math.max(above, below) < needed
        ) {
          const preferred = Math.max(margin, (bottom - before.height - needed) / 2)
          window.scrollBy(0, before.top - preferred)
        }
      }
      const rect = target.getBoundingClientRect()
      const above = rect.top > bottom - rect.bottom && bottom - rect.bottom < needed
      const space = (above ? rect.top : bottom - rect.bottom) - margin - 22
      const center = rect.left + rect.width / 2
      const left = Math.max(
        margin,
        Math.min(center - box.offsetWidth / 2, innerWidth - box.offsetWidth - margin),
      )
      box.style.maxHeight = Math.max(96, space) + 'px'
      box.style.left = left + 'px'
      box.style.top = (above ? rect.top - box.offsetHeight - 22 : rect.bottom + 22) + 'px'
      const pointer = dialog.current!.querySelector<HTMLElement>('.tour-pointer')!
      pointer.style.left = center - 7 + 'px'
      pointer.style.top = (above ? rect.top - 29 : rect.bottom + 15) + 'px'
      Object.assign(spot.style, {
        left: rect.x - 5 + 'px',
        top: rect.y - 5 + 'px',
        width: rect.width + 10 + 'px',
        height: rect.height + 10 + 'px',
        borderRadius:
          Math.min(rect.height / 2 + 5, parseFloat(getComputedStyle(target).borderRadius) + 5) +
          'px',
      })
    }
    place()
    box.scrollTop = 0
    box.querySelector<HTMLButtonElement>('.tour-next')?.focus({ preventScroll: true })
    const observer = new ResizeObserver(place)
    observer.observe(target)
    observer.observe(nav)
    window.addEventListener('resize', place)
    // Realign once the dashboard entrance motion and font loading settle.
    const timer = window.setTimeout(place, 300)
    return () => {
      observer.disconnect()
      clearTimeout(timer)
      window.removeEventListener('resize', place)
    }
  }, [step])

  return (
    <dialog
      ref={dialog}
      className="tour"
      aria-labelledby="tour-title"
      aria-describedby="tour-detail"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          back()
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          next()
        }
      }}
    >
      <div className="tour-ring" ref={ring} aria-hidden="true" />
      <span className="tour-pointer" aria-hidden="true" />
      <div className="tour-card" ref={card}>
        <div className="tour-head">
          <span className="tour-symbol">
            <step.icon size={20} />
          </span>
          <span>
            Step {index + 1} of {steps.length}
          </span>
          <button className="tour-skip" onClick={close}>
            Skip tour
          </button>
        </div>
        <div aria-live="polite" aria-atomic="true">
          <h2 id="tour-title">{step.title}</h2>
          <p id="tour-detail">{step.text}</p>
        </div>
        <label className="tour-option">
          <input
            type="checkbox"
            checked={auto}
            onChange={(event) => {
              const checked = event.target.checked
              setAuto(checked)
              try {
                localStorage.setItem(preference(user), checked ? 'on' : 'off')
              } catch {
                /* Session only in restricted browsers. */
              }
            }}
          />
          Show when I enter VoiceGuard
        </label>
        <div className="tour-buttons">
          <div className="tour-progress" aria-hidden="true">
            {steps.map((item, i) => (
              <span key={item.id} data-current={i === index} />
            ))}
          </div>
          {index > 0 && (
            <button className="btn ghost" onClick={back}>
              Back
            </button>
          )}
          <button className="btn primary tour-next" onClick={next}>
            {last ? 'Finish' : 'Next'} <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </dialog>
  )
}
