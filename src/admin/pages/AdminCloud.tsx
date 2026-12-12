import { useCallback, useEffect, useState } from 'react'
import {
  AdminPageHeader,
  EmptyState,
  StatusBadge,
  formatDateParts,
} from '../AdminShared'
import './AdminPages.css'

interface AdminCloudInstance {
  id: string
  user_id: string
  plan: string
  status: string
  telegram_bot_token: string
  container_name: string
  created_at: string
  updated_at: string
  last_error: string | null
  email: string
  user_name: string
  price_idr: number
  current_period_start: string
  current_period_end: string
  suspended: number
}

interface AdminCloudDetail {
  instance: AdminCloudInstance
  billing: any
  events: Array<{ event_type: string; details: string; created_at: string }>
  user: { id: string; email: string; name: string }
}

async function adminCloudRequest<T>(path: string, init?: RequestInit): Promise<T> {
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

export function AdminCloud() {
  const [instances, setInstances] = useState<AdminCloudInstance[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<AdminCloudDetail | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const data = await adminCloudRequest<{ instances: AdminCloudInstance[] }>('/api/admin/cloud/instances')
    setInstances(data.instances)
  }, [])

  useEffect(() => {
    refresh().catch(() => {}).finally(() => setLoading(false))
  }, [refresh])

  async function loadDetail(id: string) {
    try {
      const data = await adminCloudRequest<AdminCloudDetail>(`/api/admin/cloud/instances/${id}`)
      setSelected(data)
    } catch {}
  }

  async function adminAction(id: string, action: string) {
    setBusy(id)
    try {
      await adminCloudRequest(`/api/admin/cloud/instances/${id}/${action}`, { method: 'POST' })
      await refresh()
      if (selected?.instance.id === id) await loadDetail(id)
    } catch {} finally {
      setBusy(null)
    }
  }

  async function adminDelete(id: string) {
    if (!confirm('Delete this instance permanently?')) return
    setBusy(id)
    try {
      await adminCloudRequest(`/api/admin/cloud/instances/${id}`, { method: 'DELETE' })
      setSelected(null)
      await refresh()
    } catch {} finally {
      setBusy(null)
    }
  }

  const running = instances.filter(i => i.status === 'running').length
  const suspended = instances.filter(i => i.suspended).length
  const createdDate = (v: string) => formatDateParts(v)?.date ?? '—'

  return (
    <>
      <AdminPageHeader
        title="Cloud"
        description={`${instances.length} instances — ${running} running, ${suspended} suspended`}
      />

      {loading ? (
        <div className="admin-loading">Loading...</div>
      ) : instances.length === 0 ? (
        <EmptyState title="No cloud instances" description="No customers have deployed Hermes agents yet." />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Instance</th>
                <th>Plan</th>
                <th>Status</th>
                <th>Billing</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {instances.map((inst) => (
                <tr key={inst.id} className={inst.suspended ? 'admin-row-warning' : ''}>
                  <td>
                    <div className="admin-cell-primary">{inst.user_name || inst.email}</div>
                    <div className="admin-cell-secondary">{inst.email}</div>
                  </td>
                  <td>
                    <code style={{ fontSize: '0.8em' }}>{inst.id.slice(0, 12)}...</code>
                  </td>
                  <td>{inst.plan}</td>
                  <td>
                    <StatusBadge value={inst.status} />
                    {inst.suspended ? <StatusBadge value="suspended" /> : null}
                  </td>
                  <td>
                    <div className="admin-cell-secondary">
                      Rp{inst.price_idr?.toLocaleString('id-ID')}/mo
                    </div>
                    {inst.current_period_end && (
                      <div className="admin-cell-secondary" style={{ fontSize: '0.75em' }}>
                        until {new Date(inst.current_period_end).toLocaleDateString('id-ID')}
                      </div>
                    )}
                  </td>
                  <td>{createdDate(inst.created_at)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      <button className="admin-btn-sm" onClick={() => loadDetail(inst.id)}>Details</button>
                      {inst.status === 'running' && (
                        <button className="admin-btn-sm" disabled={busy === inst.id} onClick={() => adminAction(inst.id, 'stop')}>Stop</button>
                      )}
                      {inst.status === 'stopped' && (
                        <button className="admin-btn-sm" disabled={busy === inst.id} onClick={() => adminAction(inst.id, 'start')}>Start</button>
                      )}
                      <button className="admin-btn-sm admin-btn-danger" disabled={busy === inst.id} onClick={() => adminDelete(inst.id)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="admin-modal-backdrop" onClick={() => setSelected(null)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '640px' }}>
            <div className="admin-modal-header">
              <h2>Instance Details</h2>
              <button className="admin-modal-close" onClick={() => setSelected(null)}>&times;</button>
            </div>
            <div className="admin-modal-body">
              <div className="admin-detail-grid">
                <div><strong>Instance ID</strong><br /><code>{selected.instance.id}</code></div>
                <div><strong>User</strong><br />{selected.user?.name} ({selected.user?.email})</div>
                <div><strong>Plan</strong><br />{selected.instance.plan}</div>
                <div><strong>Status</strong><br /><StatusBadge value={selected.instance.status} /></div>
                <div><strong>Container</strong><br /><code>{selected.instance.container_name}</code></div>
                <div><strong>Created</strong><br />{new Date(selected.instance.created_at).toLocaleString('id-ID')}</div>
                {selected.instance.last_error && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <strong>Last Error</strong><br />
                    <span style={{ color: 'var(--danger, #dc2626)' }}>{selected.instance.last_error}</span>
                  </div>
                )}
                {selected.billing && (
                  <>
                    <div><strong>Price</strong><br />Rp{selected.billing.price_idr?.toLocaleString('id-ID')}/mo</div>
                    <div><strong>Period</strong><br />
                      {new Date(selected.billing.current_period_start).toLocaleDateString('id-ID')} — {new Date(selected.billing.current_period_end).toLocaleDateString('id-ID')}
                    </div>
                    {selected.billing.last_charge_at && (
                      <div><strong>Last Charge</strong><br />{new Date(selected.billing.last_charge_at).toLocaleString('id-ID')}</div>
                    )}
                  </>
                )}
              </div>

              {selected.events.length > 0 && (
                <>
                  <h3 style={{ marginTop: '1.5rem', marginBottom: '0.5rem' }}>Events</h3>
                  <div style={{ maxHeight: '200px', overflow: 'auto', fontSize: '0.85em' }}>
                    {selected.events.map((ev, i) => (
                      <div key={i} style={{ padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
                        <strong>{ev.event_type}</strong> — {ev.details || '—'}
                        <span style={{ float: 'right', color: 'var(--text-muted)', fontSize: '0.85em' }}>
                          {new Date(ev.created_at).toLocaleString('id-ID')}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
