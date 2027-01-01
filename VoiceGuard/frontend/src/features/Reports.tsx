import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Printer, Flag, Download, ChartNoAxesColumn } from 'lucide-react'
import { api, rupees, useData, useAction, type Incident, type Summary } from '../api'
import { Field, Notice, Page, Panel, Primary, Badge, Loading } from '../ui'
import { Lens } from '../glass/Glass'

export function ReportForm() {
  const { busy, error, run } = useAction()
  const [receipt, save] = useState<{ id: number; anonymous: boolean }>()
  const today = new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10)
  if (receipt)
    return (
      <Page title="Incident recorded">
        <Panel className="result">
          <Badge icon={Check} color="mint" />
          <h2>Record #{receipt.id}</h2>
          <p>
            {receipt.anonymous
              ? 'Saved without your account ID. It won’t appear in your personal history.'
              : 'You can review this incident in Reports.'}
          </p>
          <p>This entry does not file an official complaint.</p>
          <div className="actions">
            <Link to="/guide" className="btn primary">
              Safety guide
            </Link>
            <Link to="/reports" className="btn ghost">
              Reports
            </Link>
          </div>
        </Panel>
      </Page>
    )
  return (
    <Page
      title="Report an incident"
      sub="Record a suspicious call. For financial fraud in India, call 1930 immediately."
    >
      <Panel>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const fields = Object.fromEntries(new FormData(e.currentTarget))
            void run(async () =>
              save(
                await api('/incidents', 'POST', {
                  ...fields,
                  anonymous: !!fields.anonymous,
                  amount: fields.amount || null,
                }),
              ),
            )
          }}
        >
          <Field
            type="date"
            required
            name="incident_date"
            max={today}
            defaultValue={today}
            label="Date of call"
          />
          <label className="field-label">
            Call type
            <select name="category">
              {['Family emergency', 'Bank or UPI', 'Impersonation', 'Other'].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="field-label">
            Description
            <textarea
              name="description"
              minLength={5}
              maxLength={1200}
              placeholder="What did the caller ask for? Leave out names, account details and codes."
              rows={4}
              required
            />
          </label>
          <Field
            label="Amount requested in ₹ (optional)"
            type="number"
            min="0"
            max="9999999999.99"
            step=".01"
            placeholder="0.00"
            name="amount"
          />
          <label className="toggle">
            <input type="checkbox" name="anonymous" className="sr-only" />
            <span className="track">
              <span className="knob">
                <Lens>
                  <span className="highlight" />
                </Lens>
              </span>
            </span>
            Save without linking my account
          </label>
          <small>
            Unlinked incidents count towards the database total only. This is not a police report.
          </small>
          <Notice error={error} />
          <Primary busy={busy}>Save incident</Primary>
        </form>
      </Panel>
    </Page>
  )
}

export function exportRows(data: Summary) {
  return [
    ['Report', 'Metric', 'Value'],
    ...Object.entries(data.verdicts).map(([k, v]) => ['Your analyses', k, v]),
    ...Object.entries(data.cases).map(([k, v]) => ['Your incidents', k, v]),
    [
      'Your incidents',
      'Mean requested INR',
      data.average_paise == null ? '' : data.average_paise / 100,
    ],
    ['Your activity', 'Family memberships', data.groups],
    ...Object.entries(data.device).map(([k, v]) => ['Database', k, v]),
  ]
    .map((row) => row.join(','))
    .join('\r\n')
}
function download(data: Summary) {
  const url = URL.createObjectURL(new Blob([exportRows(data)], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'VoiceGuard-summary.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function Breakdown({ title, values }: { title: string; values: Record<string, number> }) {
  const total = Object.values(values).reduce((a, b) => a + b, 0)
  return (
    <Panel>
      <h3>{title}</h3>
      <strong className="big">{total}</strong>
      {Object.entries(values)
        .sort((a, b) => b[1] - a[1])
        .map(([key, value]) => (
          <div className="metric" key={key}>
            <div className="flex justify-between">
              <span>{key}</span>
              <b>{value}</b>
            </div>
            <div>
              <i style={{ width: (value / total) * 100 + '%' }} />
            </div>
          </div>
        ))}
      {!total && <p>No records yet.</p>}
    </Panel>
  )
}
export function Reports() {
  const { data, error } = useData<Summary>('/reports'),
    incidents = useData<Incident[]>('/incidents')
  return (
    <Page title="Reports" wide sub="Personal summaries and totals for this database.">
      <Notice error={error || incidents.error} />
      {data ? (
        <>
          <div className="actions my-5">
            <Link to="/report" className="btn primary">
              <Flag /> Report incident
            </Link>
            <button className="btn ghost" onClick={() => download(data)}>
              <Download /> CSV
            </button>
            <button className="btn ghost" onClick={() => window.print()}>
              <Printer /> Print
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 mb-4">
            <Breakdown title="Your analyses" values={data.verdicts} />
            <Breakdown title="Your incidents" values={data.cases} />
          </div>
          <Panel>
            <h3 className="flex items-center gap-2">
              <ChartNoAxesColumn /> Activity
            </h3>
            <p>Family memberships · {data.groups}</p>
            <p>
              Average requested amount ·{' '}
              {data.average_paise === null ? 'No amounts recorded' : rupees(data.average_paise)}
            </p>
            <h3 className="mt-5">Database totals</h3>
            <div className="totals">
              {Object.entries(data.device).map(([label, value]) => (
                <div key={label}>
                  <b>{value}</b>
                  <p>{label.replace('_', ' ')}</p>
                </div>
              ))}
            </div>
            <small>Active users have at least one unexpired session.</small>
          </Panel>
          <Panel>
            <h2>Your incident log</h2>
            {incidents.data?.length ? (
              incidents.data.map((i) => (
                <details key={i.id}>
                  <summary>
                    #{i.id} · {i.category} · {i.date}
                  </summary>
                  <p className="break-words">{i.description}</p>
                  <small>
                    {i.status}
                    {i.paise !== null ? ' · ' + rupees(i.paise) : ''}
                  </small>
                </details>
              ))
            ) : (
              <p>No linked incidents yet.</p>
            )}
          </Panel>
        </>
      ) : (
        !error && <Loading />
      )}
    </Page>
  )
}
