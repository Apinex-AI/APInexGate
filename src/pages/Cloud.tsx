import { useCallback, useEffect, useState } from 'react'
import { useToast } from '../components/Toast'
import './Cloud.css'

interface CloudInstance {
  id: string
  user_id: string
  plan: string
  status: string
  telegram_bot_token: string
  telegram_user_id: string
  container_name: string
  created_at: string
  updated_at: string
  deleted_at: string | null
  last_error: string | null
}

interface CloudBilling {
  instance_id: string
  price_idr: number
  current_period_start: string
  current_period_end: string
  last_charge_at: string | null
  suspended: number
}

interface CloudEvent {
  event_type: string
  details: string
  created_at: string
}

async function cloudRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    cache: 'no-store',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  const data = await res.json().catch(() => ({})) as T & { error?: string }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

export function Cloud() {
  const { toast } = useToast()
  const [instances, setInstances] = useState<CloudInstance[]>([])
  const [loading, setLoading] = useState(true)
  const [billing, setBilling] = useState<CloudBilling | null>(null)
  const [events, setEvents] = useState<CloudEvent[]>([])
  const [logs, setLogs] = useState('')
  const [showDeploy, setShowDeploy] = useState(false)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    const data = await cloudRequest<{ instances: CloudInstance[] }>('/api/user/cloud/instances')
    setInstances(data.instances)
  }, [])

  useEffect(() => {
    refresh().catch(() => toast('Failed to load cloud instances', 'error')).finally(() => setLoading(false))
  }, [refresh, toast])

  async function loadDetail(id: string) {
    try {
      const data = await cloudRequest<{ instance: CloudInstance; billing: CloudBilling; events: CloudEvent[] }>(`/api/user/cloud/instances/${id}`)
      setBilling(data.billing)
      setEvents(data.events)
    } catch (e: any) {
      toast(e.message, 'error')
    }
  }

  async function loadLogs(id: string) {
    try {
      const data = await cloudRequest<{ logs: string }>(`/api/user/cloud/instances/${id}/logs?tail=200`)
      setLogs(data.logs || 'No logs yet')
    } catch (e: any) {
      setLogs(`Failed to load logs: ${e.message}`)
    }
  }

  async function instanceAction(id: string, action: string) {
    setBusy(true)
    try {
      await cloudRequest(`/api/user/cloud/instances/${id}/${action}`, { method: 'POST' })
      toast(`Instance ${action} successful`, 'success')
      await loadDetail(id)
      await refresh()
    } catch (e: any) {
      toast(e.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function deleteInstance(id: string) {
    if (!confirm('Delete this instance? This cannot be undone.')) return
    setBusy(true)
    try {
      await cloudRequest(`/api/user/cloud/instances/${id}`, { method: 'DELETE' })
      toast('Instance deleted', 'success')
      await refresh()
    } catch (e: any) {
      toast(e.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <div className="page cloud-page"><p>Loading...</p></div>

  const activeInstance = instances[0]

  return (
    <div className="page cloud-page">
      <div className="page-header">
        <div>
          <h1>Cloud</h1>
          <p>Deploy and manage your personal Hermes AI agent.</p>
        </div>
      </div>

      {!activeInstance && !showDeploy && (
        <div className="cloud-empty">
          <div className="cloud-empty-icon">&#9729;</div>
          <h2>No agent deployed yet</h2>
          <p>Deploy your own Hermes AI agent that runs 24/7 on our infrastructure. Connect it to Telegram and chat with your personal AI anytime.</p>
          <ul className="cloud-features">
            <li>Personal Hermes Agent instance</li>
            <li>24/7 uptime on cloud infrastructure</li>
            <li>Telegram integration — chat with your agent anywhere</li>
            <li>AI API credits from your Tokenation wallet</li>
            <li>Rp29,000/bulan — cancel anytime</li>
          </ul>
          <button className="btn btn-primary" onClick={() => setShowDeploy(true)}>Deploy Agent</button>
        </div>
      )}

      {showDeploy && <DeployForm onDeployed={() => { setShowDeploy(false); refresh() }} toast={toast} />}

      {activeInstance && !showDeploy && (
        <div className="cloud-dashboard">
          <div className="cloud-instance-card">
            <div className="cloud-instance-header">
              <div>
                <h3>Your Agent</h3>
                <span className={`cloud-status cloud-status-${activeInstance.status}`}>{activeInstance.status}</span>
              </div>
              <div className="cloud-instance-actions">
                {activeInstance.status === 'stopped' && (
                  <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => instanceAction(activeInstance.id, 'start')}>Start</button>
                )}
                {activeInstance.status === 'running' && (
                  <>
                    <button className="btn btn-sm" disabled={busy} onClick={() => instanceAction(activeInstance.id, 'stop')}>Stop</button>
                    <button className="btn btn-sm" disabled={busy} onClick={() => instanceAction(activeInstance.id, 'restart')}>Restart</button>
                  </>
                )}
                <button className="btn btn-sm" onClick={() => { loadDetail(activeInstance.id); loadLogs(activeInstance.id) }}>View Logs</button>
                <button className="btn btn-sm btn-danger" disabled={busy} onClick={() => deleteInstance(activeInstance.id)}>Delete</button>
              </div>
            </div>

            <div className="cloud-instance-details">
              <div className="cloud-detail-row">
                <span className="cloud-detail-label">Plan</span>
                <span className="cloud-detail-value">{activeInstance.plan} — Rp29,000/bulan</span>
              </div>
              <div className="cloud-detail-row">
                <span className="cloud-detail-label">Created</span>
                <span className="cloud-detail-value">{new Date(activeInstance.created_at).toLocaleDateString('id-ID', { dateStyle: 'medium' })}</span>
              </div>
              {billing && (
                <>
                  <div className="cloud-detail-row">
                    <span className="cloud-detail-label">Current period</span>
                    <span className="cloud-detail-value">
                      {new Date(billing.current_period_start).toLocaleDateString('id-ID')} — {new Date(billing.current_period_end).toLocaleDateString('id-ID')}
                    </span>
                  </div>
                  {billing.suspended ? (
                    <div className="cloud-detail-row cloud-warning">
                      <span className="cloud-detail-value">Suspended — insufficient balance</span>
                    </div>
                  ) : null}
                </>
              )}
              {activeInstance.last_error && (
                <div className="cloud-detail-row cloud-warning">
                  <span className="cloud-detail-label">Last error</span>
                  <span className="cloud-detail-value">{activeInstance.last_error}</span>
                </div>
              )}
            </div>
          </div>

          {logs && (
            <div className="cloud-logs">
              <h3>Agent Logs</h3>
              <pre className="cloud-logs-pre">{logs}</pre>
            </div>
          )}

          {events.length > 0 && (
            <div className="cloud-events">
              <h3>Event History</h3>
              <div className="cloud-events-list">
                {events.map((ev, i) => (
                  <div key={i} className="cloud-event-row">
                    <span className="cloud-event-type">{ev.event_type}</span>
                    <span className="cloud-event-details">{ev.details}</span>
                    <span className="cloud-event-time">{new Date(ev.created_at).toLocaleString('id-ID')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function DeployForm({ onDeployed, toast }: { onDeployed: () => void; toast: (msg: string, tone?: 'success' | 'info' | 'error') => void }) {
  const [botToken, setBotToken] = useState('')
  const [telegramUserId, setTelegramUserId] = useState('')
  const [busy, setBusy] = useState(false)

  async function deploy() {
    if (!botToken.trim()) {
      toast('Telegram bot token is required', 'error')
      return
    }
    setBusy(true)
    try {
      await cloudRequest('/api/user/cloud/instances', {
        method: 'POST',
        body: JSON.stringify({
          plan: 'starter',
          telegram_bot_token: botToken.trim(),
          telegram_user_id: telegramUserId.trim(),
        }),
      })
      toast('Agent deployed successfully!', 'success')
      onDeployed()
    } catch (e: any) {
      toast(e.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="cloud-deploy-form">
      <h2>Deploy Your Agent</h2>
      <p className="cloud-deploy-hint">
        Create a Telegram bot via <a href="https://t.me/BotFather" target="_blank" rel="noopener">@BotFather</a> and paste the token below.
      </p>

      <label className="cloud-field">
        <span>Telegram Bot Token</span>
        <input
          type="password"
          placeholder="123456:ABC-DEF..."
          value={botToken}
          onChange={(e) => setBotToken(e.target.value)}
        />
      </label>

      <label className="cloud-field">
        <span>Your Telegram User ID <small>(optional — restricts who can talk to your bot)</small></span>
        <input
          type="text"
          placeholder="123456789"
          value={telegramUserId}
          onChange={(e) => setTelegramUserId(e.target.value)}
        />
      </label>

      <div className="cloud-deploy-summary">
        <strong>Starter Plan</strong> — Rp29,000/bulan, auto-debit from your wallet
      </div>

      <div className="cloud-deploy-actions">
        <button className="btn btn-primary" disabled={busy} onClick={deploy}>
          {busy ? 'Deploying...' : 'Deploy Agent'}
        </button>
      </div>
    </div>
  )
}
