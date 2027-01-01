import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AudioLines,
  ArrowRight,
  Trash2,
  CloudUpload,
  LockKeyhole,
  X,
  CircleHelp,
  Search,
  ChevronRight,
  TriangleAlert,
  History,
  Play,
  Pause,
} from 'lucide-react'
import { Lens } from '../glass/Glass'
import { api, hosted, type Scan, useAction, useData, pct, when } from '../api'
import { recording } from '../recording'
import { Notice, Page, Panel, Primary, Loading, Badge } from '../ui'

export function validate(file: { name: string; size: number }) {
  if (!/\.(wav|m4a|ogg|mp3)$/i.test(file.name)) return 'Choose an MP3, WAV, M4A or OGG file.'
  if (file.size > 50_000_000) return 'Choose a file up to 50 MB.'
  if (!file.size) return 'The file is empty.'
  return ''
}

function Preview({ file }: { file: File }) {
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [length, setLength] = useState(0)
  const [bars, setBars] = useState<number[]>([])
  const [unsupported, setUnsupported] = useState(false)
  const audio = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    const player = audio.current!,
      url = URL.createObjectURL(file)
    player.src = url
    const context = new AudioContext({ sampleRate: 16000 })
    let active = true
    // Limit client-side decoding to clips that fit the preview duration.
    player.onloadedmetadata = () => {
      if (!active || !Number.isFinite(player.duration) || player.duration > 61) return
      void file
        .arrayBuffer()
        .then((data) => context.decodeAudioData(data))
        .then((buffer) => {
          if (!active) return
          const samples = buffer.getChannelData(0)
          const step = Math.max(1, Math.floor(samples.length / 80))
          const values = Array.from({ length: 80 }, (_, i) => {
            let max = 0
            for (let j = i * step; j < (i + 1) * step; j += 4)
              max = Math.max(max, Math.abs(samples[j] || 0))
            return max
          })
          const peak = Math.max(0.01, ...values)
          setBars(values.map((value) => Math.max(5, (100 * value) / peak)))
        })
        .catch(() => {})
    }
    return () => {
      active = false
      player.onloadedmetadata = null
      player.pause()
      URL.revokeObjectURL(url)
      void context.close()
    }
  }, [file])
  return (
    <div className="preview">
      <audio
        ref={audio}
        onError={() => setUnsupported(true)}
        onLoadedMetadata={(e) => setLength(e.currentTarget.duration)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
      />
      {unsupported ? (
        <small>Preview unavailable in this browser. You can still run the check.</small>
      ) : (
        <>
          <button
            className="play"
            type="button"
            aria-label={playing ? 'Pause' : 'Play'}
            onClick={() =>
              playing
                ? audio.current?.pause()
                : void audio.current?.play().catch(() => setUnsupported(true))
            }
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <div className="wave">
            {bars.map((v, i) => (
              <span
                key={i}
                style={{
                  height: v + '%',
                  background: i / 80 < time / length ? '#2253ef' : undefined,
                }}
              />
            ))}
            <span
              className="scrub-lens"
              style={{ left: (length ? (time / length) * 100 : 0) + '%' }}
            >
              <Lens round>
                <span className="highlight" />
              </Lens>
            </span>
            <input
              type="range"
              aria-label="Playback position"
              value={time}
              min={0}
              max={length || 1}
              step={0.01}
              onChange={(e) => {
                if (audio.current) audio.current.currentTime = Number(e.target.value)
              }}
            />
          </div>
          <small>
            {Math.floor(time)} / {Math.round(length)}s
          </small>
        </>
      )}
    </div>
  )
}

export function Upload() {
  const [file, setFile] = useState<File>()
  const [drag, setDrag] = useState(false)
  const { busy, error, run, setError } = useAction()
  const navigate = useNavigate()
  const choose = (next?: File) => {
    if (!next || busy) return
    const problem = validate(next)
    setError(problem)
    setFile(problem ? undefined : next)
  }
  const sample = async (kind: string) => {
    try {
      const r = await fetch('/demo/' + kind + '.wav')
      if (!r.ok) throw Error()
      choose(new File([await r.blob()], kind + '.wav', { type: 'audio/wav' }))
    } catch {
      setError('Sample unavailable.')
    }
  }
  return (
    <Page
      title="Analyze voice"
      sub="Choose a clear recording of one speaker. Aim for at least six seconds of speech."
    >
      <Panel>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!file || busy) return
            void run(async () => {
              const form = new FormData()
              form.append('file', await recording(file))
              const scan = await api<Scan>('/analyses', 'POST', form)
              navigate('/history/' + scan.id)
            })
          }}
        >
          {busy ? (
            <div role="status" className="processing">
              <AudioLines />
              <h2>Checking the recording…</h2>
              <p>Checking speech with Tropa and Dhwani{hosted ? ' on the server' : ' on this device'}.</p>
            </div>
          ) : file ? (
            <div className="recording">
              <div className="flex gap-3 items-center">
                <Badge icon={AudioLines} />
                <h3 className="truncate grow">{file.name}</h3>
                <button
                  aria-label="Remove file"
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    setFile(undefined)
                    setError('')
                  }}
                >
                  <X />
                </button>
              </div>
              <Preview file={file} key={file.name} />
            </div>
          ) : (
            <>
              <label
                className={'drop ' + (drag ? 'drag' : '')}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDrag(true)
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDrag(false)
                  choose(e.dataTransfer.files[0])
                }}
              >
                <CloudUpload size={36} />
                <strong>Drop a recording here</strong>
                <span>
                  or <b>browse files</b> on this device
                </span>
                <small>MP3, WAV, M4A or OGG · Up to 50 MB and 60 seconds</small>
                <input
                  type="file"
                  aria-label="Choose recording"
                  accept=".wav,.mp3,.ogg,.m4a"
                  className="sr-only"
                  onChange={(e) => {
                    choose(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              <div className="samples">
                <span>Try a sample</span>
                {['Human', 'Synthetic'].map((k) => (
                  <button
                    className="text-link"
                    key={k}
                    type="button"
                    onClick={() => void sample(k)}
                  >
                    {k} voice
                  </button>
                ))}
              </div>
            </>
          )}
          <Notice error={error} />
          <Primary busy={busy} disabled={!file}>
            <AudioLines /> Run analysis
          </Primary>
          <small className="flex gap-2">
            <LockKeyhole size={16} /> {hosted
              ? 'Your clip is sent to VoiceGuard for analysis and discarded. Only results and file details are saved.'
              : 'Audio is processed locally and discarded. Only results and file details are saved.'}
          </small>
        </form>
      </Panel>
    </Page>
  )
}

export function ResultPage() {
  const { id } = useParams()
  const { data, error } = useData<Scan[]>('/analyses')
  const result = data?.find((s) => String(s.id) === id)
  if (!result)
    return (
      <Page title="Analysis result">
        {error || data ? <Notice error={error || 'Result unavailable.'} /> : <Loading />}
      </Page>
    )
  const { confidence, verdict, reason, filename, seconds, segments, dhwani, tropa } = result
  const current = result.method === 'tropa-v1'
  return (
    <Page title="Analysis result">
      <Panel className="result">
        <div
          className="meter"
          style={{
            background:
              confidence == null
                ? '#dbe6ff'
                : 'conic-gradient(#375bf3 ' + confidence * 100 + '%,#e0e9f9 0)',
          }}
        >
          <div>
            {confidence == null ? (
              <CircleHelp size={60} />
            ) : (
              <>
                <strong>{pct(confidence)}</strong>
                <small>{current ? 'Tropa score' : 'Model score'}</small>
              </>
            )}
          </div>
        </div>
        <h2>{verdict}</h2>
        <p>{reason}</p>
        {!current && (
          <p>
            This saved result used the earlier detector.{' '}
            <Link to="/analyze" className="text-link">Upload again</Link> for a new check.
          </p>
        )}
        <small className="block break-all">
          {filename} · {seconds.toFixed(1)} s
        </small>
        {tropa != null && (
          <details>
            <summary>How was this calculated?</summary>
            <p>{current ? 'Synthetic speech scores' : 'Average AI scores from the earlier check'}</p>
            <div className="scores">
              <b>Tropa {pct(tropa)}</b>
              {dhwani != null && <b>Dhwani {pct(dhwani)}</b>}
            </div>
            {current ? (
              <p>
                Tropa checked {segments} {segments === 1 ? 'window' : 'windows'} of up to six
                seconds. It uses the strongest synthetic signals to score the recording.{' '}
                {verdict === 'Likely human' && 'The ring shows 100% minus Tropa’s AI score. '}
                {dhwani != null && 'Dhwani gives a separate comparison on shorter windows. '}
                Noise and unfamiliar voices can affect both models.
              </p>
            ) : (
              <p>The earlier check required strong agreement across both models and speech segments.</p>
            )}
          </details>
        )}
        <div className="notice">
          <TriangleAlert />A recording cannot prove identity. Call back on a saved number before
          acting on a request.
        </div>
        <div className="actions">
          <Link to="/analyze" className="btn primary">
            Analyze another
          </Link>
          <Link to="/history" className="btn ghost">
            <History /> History
          </Link>
        </div>
        <Link className="text-link" to="/report">
          Report an incident <ArrowRight size={16} />
        </Link>
      </Panel>
    </Page>
  )
}

export function HistoryPage() {
  const { data, error, load } = useData<Scan[]>('/analyses')
  const [search, set] = useState(''),
    [filter, select] = useState('')
  const action = useAction()
  const visible = data?.filter(
    (s) =>
      (!filter || s.verdict === filter) && s.filename.toLowerCase().includes(search.toLowerCase()),
  )
  return (
    <Page title="Scan history" wide sub="Only you can access these results.">
      <Panel>
        <div className="filters">
          <div className="input-wrap">
            <Search size={18} />
            <input
              value={search}
              onChange={(e) => set(e.target.value)}
              aria-label="Search scans"
              placeholder="Search by filename"
            />
          </div>
          <select
            aria-label="Filter results"
            value={filter}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">All results</option>
            {['Likely AI-generated', 'Likely human', 'Inconclusive'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        <Notice error={error || action.error} />
        {visible?.map((s) => (
          <div className="row" key={s.id}>
            <Link className="flex gap-3 grow items-center min-w-0" to={'/history/' + s.id}>
              <Badge icon={AudioLines} />
              <div className="grow min-w-0">
                <h3 className="truncate">{s.filename}</h3>
                <p>
                  {s.verdict} {s.confidence !== null ? '· ' + pct(s.confidence) : ''}
                </p>
                <time>{when(s.created)}</time>
              </div>
              <ChevronRight />
            </Link>
            <button
              disabled={action.busy}
              className="icon-btn"
              aria-label={'Delete ' + s.filename}
              onClick={() => {
                if (confirm('Delete this saved result?'))
                  void action.run(async () => {
                    await api('/analyses/' + s.id, 'DELETE')
                    load()
                  })
              }}
            >
              <Trash2 />
            </button>
          </div>
        ))}
        {visible && !visible.length && (
          <div className="empty">
            {data?.length ? 'No matching results.' : 'No recordings analyzed yet.'}
          </div>
        )}
        <Link className="btn primary mt-5" to="/analyze">
          <AudioLines /> Analyze voice
        </Link>
      </Panel>
    </Page>
  )
}
