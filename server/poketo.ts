import { createHmac, timingSafeEqual } from 'node:crypto'
import { db, id, nowIso } from './db.js'
import { creditWalletBalance } from './wallet.js'
import { getPromoBonusPct } from './promoBonus.js'
import { tryGrantReferralReward } from './referrals.js'
import { levelSourceRef, recordLevelSpend } from './accountLevels.js'
import { siteBaseUrl } from './googleAuth.js'

const POKETO_API_BASE = 'https://poketo.id/api/v1'
export const IDR_PER_USD = 19_000
export const MIN_TOPUP_IDR = 10_000
export const MAX_TOPUP_IDR = 10_000_000
export const POKETO_TOPUP_TTL_MINUTES = 60
const POKETO_TOPUP_TTL_MS = POKETO_TOPUP_TTL_MINUTES * 60 * 1000
const MAX_PENDING_PER_USER = 3

function poketoKey() {
  return process.env.POKETO_SECRET_KEY?.trim() ?? ''
}

export function poketoConfigured() {
  return Boolean(poketoKey())
}

export function poketoWebhookConfigured() {
  return Boolean(process.env.POKETO_WEBHOOK_SECRET?.trim())
}

export function poketoEnvironment(): 'sandbox' | 'live' | null {
  const key = poketoKey()
  if (!key) return null
  return key.startsWith('sk_live_') ? 'live' : 'sandbox'
}

export function computeTopupUsdCents(amountIdr: number) {
  const idr = Math.round(Number(amountIdr))
  if (!Number.isFinite(idr) || idr <= 0) return 0
  return Math.max(0, Math.round((idr / IDR_PER_USD) * 100))
}

type PoketoPaymentRow = {
  id: string
  user_id: string
  reference_id: string
  invoice_id: string | null
  payment_url: string | null
  amount_idr: number
  amount_usd_cents: number
  bonus_usd_cents: number
  status: string
  payment_method: string | null
  raw_status: string | null
  credited_usd_cents: number | null
  paid_at: string | null
  credited_at: string | null
  last_checked_at: string | null
  created_at: string
  updated_at: string
}

function ensureSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS poketo_payments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reference_id TEXT NOT NULL UNIQUE,
      invoice_id TEXT,
      payment_url TEXT,
      amount_idr INTEGER NOT NULL,
      amount_usd_cents INTEGER NOT NULL,
      bonus_usd_cents INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      payment_method TEXT,
      raw_status TEXT,
      credited_usd_cents INTEGER,
      paid_at TEXT,
      credited_at TEXT,
      last_checked_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_poketo_payments_user
      ON poketo_payments(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_poketo_payments_status
      ON poketo_payments(status);
    CREATE TABLE IF NOT EXISTS poketo_webhook_events (
      event_id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      reference_id TEXT,
      created_at TEXT NOT NULL
    );
  `)
}

ensureSchema()

function getRowById(paymentId: string) {
  return db.prepare(`SELECT * FROM poketo_payments WHERE id = ?`).get(paymentId) as
    | PoketoPaymentRow
    | undefined
}

function getRowByReference(referenceId: string) {
  return db
    .prepare(`SELECT * FROM poketo_payments WHERE reference_id = ? OR invoice_id = ?`)
    .get(referenceId, referenceId) as PoketoPaymentRow | undefined
}

export type PublicPoketoPayment = {
  id: string
  amountIdr: number
  creditsUsdCents: number
  bonusUsdCents: number
  status: string
  paymentUrl: string | null
  paymentMethod: string | null
  createdAt: string
  expiresAt: string
  creditedAt: string | null
}

function publicPayment(row: PoketoPaymentRow): PublicPoketoPayment {
  return {
    id: row.reference_id,
    amountIdr: row.amount_idr,
    creditsUsdCents: row.credited_usd_cents ?? row.amount_usd_cents,
    bonusUsdCents: row.bonus_usd_cents,
    status: row.credited_at ? 'paid' : row.status,
    paymentUrl: row.payment_url,
    paymentMethod: row.payment_method,
    createdAt: row.created_at,
    expiresAt: new Date(Date.parse(row.created_at) + POKETO_TOPUP_TTL_MS).toISOString(),
    creditedAt: row.credited_at,
  }
}

export function expireStalePoketoPayments(now = new Date()) {
  const cutoff = new Date(now.getTime() - POKETO_TOPUP_TTL_MS).toISOString()
  return db
    .prepare(
      `UPDATE poketo_payments
       SET status = 'expired', raw_status = COALESCE(raw_status, 'expired'), updated_at = ?
       WHERE credited_at IS NULL
         AND status = 'pending'
         AND created_at <= ?`,
    )
    .run(now.toISOString(), cutoff).changes
}

type PoketoInvoice = {
  id?: string
  referenceId?: string
  status?: string
  paymentMethod?: string | null
  paymentUrl?: string
  expiresAt?: string
  paidAt?: string | null
}

async function poketoRequest(path: string, init?: RequestInit) {
  const key = poketoKey()
  if (!key) throw new Error('Poketo is not configured')
  const res = await fetch(`${POKETO_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })
  const payload = (await res.json().catch(() => ({}))) as {
    data?: PoketoInvoice
    error?: { code?: string; message?: string }
  }
  if (!res.ok || payload.error) {
    throw new Error(payload.error?.message || `Poketo request failed (${res.status})`)
  }
  return payload.data ?? {}
}

export async function createPoketoTopup(input: {
  userId: string
  amountIdr: number
}) {
  if (!poketoConfigured()) throw new Error('Payment gateway is not configured yet')

  const amountIdr = Math.round(Number(input.amountIdr))
  if (!Number.isInteger(amountIdr) || amountIdr < MIN_TOPUP_IDR) {
    throw new Error(`Minimum top-up is Rp${MIN_TOPUP_IDR.toLocaleString('id-ID')}`)
  }
  if (amountIdr > MAX_TOPUP_IDR) {
    throw new Error(`Maximum top-up is Rp${MAX_TOPUP_IDR.toLocaleString('id-ID')}`)
  }

  const user = db
    .prepare(`SELECT name, email FROM users WHERE id = ? AND status = 'active'`)
    .get(input.userId) as { name: string; email: string } | undefined
  if (!user) throw new Error('Account is not active')

  expireStalePoketoPayments()

  const pending = db
    .prepare(
      `SELECT COUNT(*) AS count FROM poketo_payments
       WHERE user_id = ? AND credited_at IS NULL AND status = 'pending'`,
    )
    .get(input.userId) as { count: number }
  if (pending.count >= MAX_PENDING_PER_USER) {
    throw new Error('You already have 3 unpaid top-ups. Finish one or wait for it to expire.')
  }

  const referenceId = id('ptop')
  const usdCents = computeTopupUsdCents(amountIdr)
  if (usdCents < 1) throw new Error('Amount is too small')

  const base = siteBaseUrl()
  const redirectUrl = base.startsWith('https://')
    ? `${base}/billing?payment=${encodeURIComponent(referenceId)}&paid=1`
    : undefined

  const invoice = await poketoRequest('/invoices', {
    method: 'POST',
    headers: { 'Idempotency-Key': referenceId },
    body: JSON.stringify({
      referenceId,
      amount: amountIdr,
      title: 'Tokenation balance top-up',
      description: `Credits $${(usdCents / 100).toFixed(2)} to your Tokenation wallet`,
      customer: { name: user.name, email: user.email },
      metadata: {
        userId: input.userId,
        usdCents: String(usdCents),
        kind: 'wallet_topup',
      },
      expiresInMinutes: POKETO_TOPUP_TTL_MINUTES,
      ...(redirectUrl ? { redirectUrl } : {}),
    }),
  })

  if (!invoice.paymentUrl) throw new Error('Poketo did not return a payment URL')

  const when = nowIso()
  db.prepare(
    `INSERT INTO poketo_payments
      (id, user_id, reference_id, invoice_id, payment_url, amount_idr, amount_usd_cents,
       bonus_usd_cents, status, raw_status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'pending', ?, ?, ?)`,
  ).run(
    referenceId,
    input.userId,
    referenceId,
    invoice.id ?? null,
    invoice.paymentUrl,
    amountIdr,
    usdCents,
    invoice.status ?? 'pending',
    when,
    when,
  )

  const row = getRowById(referenceId)
  if (!row) throw new Error('Failed to record payment')
  return {
    ...publicPayment(row),
    expiresAt: invoice.expiresAt ?? publicPayment(row).expiresAt,
  }
}

type CreditResult =
  | { credited: false; already: true }
  | {
      credited: true
      already: false
      userId: string
      baseCents: number
      bonusCents: number
      totalCents: number
    }

function creditPoketoPayment(
  row: PoketoPaymentRow,
  meta: { invoiceId?: string | null; paymentMethod?: string | null; paidAt?: string | null },
): CreditResult {
  const result = db.transaction((): CreditResult => {
    const fresh = getRowById(row.id)
    if (!fresh) throw new Error('Payment not found')
    if (fresh.credited_at) return { credited: false, already: true }

    const baseCents = fresh.amount_usd_cents
    const bonusPercent = getPromoBonusPct(fresh.user_id, 'topup')
    const bonusCents = Math.round((baseCents * bonusPercent) / 100)
    const when = nowIso()

    creditWalletBalance({
      userId: fresh.user_id,
      amountCents: baseCents,
      note: `Top-up via Poketo (Rp${fresh.amount_idr.toLocaleString('id-ID')})`,
      sourceRef: `poketo:${fresh.id}`,
      kind: 'top_up',
    })
    if (bonusCents > 0) {
      creditWalletBalance({
        userId: fresh.user_id,
        amountCents: bonusCents,
        note: `Top-up promo bonus +${bonusPercent}%`,
        kind: 'credit',
      })
    }

    db.prepare(
      `UPDATE poketo_payments
       SET status = 'paid', credited_at = ?, paid_at = COALESCE(?, ?),
           credited_usd_cents = ?, bonus_usd_cents = ?,
           invoice_id = COALESCE(?, invoice_id),
           payment_method = COALESCE(?, payment_method),
           raw_status = 'paid', updated_at = ?
       WHERE id = ? AND credited_at IS NULL`,
    ).run(
      when,
      meta.paidAt ?? null,
      when,
      baseCents + bonusCents,
      bonusCents,
      meta.invoiceId ?? null,
      meta.paymentMethod ?? null,
      when,
      fresh.id,
    )

    return {
      credited: true,
      already: false,
      userId: fresh.user_id,
      baseCents,
      bonusCents,
      totalCents: baseCents + bonusCents,
    }
  }).immediate()

  if (result.credited) {
    try {
      tryGrantReferralReward({
        userId: result.userId,
        paymentId: row.id,
        amountCents: result.baseCents,
      })
    } catch (error) {
      console.error('[referral] grant on Poketo top-up failed', error)
    }
    try {
      recordLevelSpend({
        userId: result.userId,
        amountCents: result.baseCents,
        sourceRef: levelSourceRef('tokens', row.id),
      })
    } catch (error) {
      console.error('[levels] Poketo top-up level credit failed', error)
    }
  }

  return result
}

function applyInvoice(referenceId: string, invoice: PoketoInvoice) {
  const row = getRowByReference(referenceId)
  if (!row) return null

  const status = String(invoice.status ?? '')
  const invoiceId = invoice.id ? String(invoice.id) : null
  const method = invoice.paymentMethod ? String(invoice.paymentMethod) : null

  if (status === 'paid') {
    const credited = creditPoketoPayment(row, {
      invoiceId,
      paymentMethod: method,
      paidAt: invoice.paidAt ?? null,
    })
    return { row: getRowById(row.id)!, credited }
  }

  if (row.credited_at) return { row, credited: null }

  if (status === 'expired' || status === 'cancelled' || status === 'refunded') {
    db.prepare(
      `UPDATE poketo_payments
       SET status = ?, invoice_id = COALESCE(?, invoice_id),
           payment_method = COALESCE(?, payment_method),
           raw_status = ?, updated_at = ?
       WHERE id = ? AND credited_at IS NULL`,
    ).run(status, invoiceId, method, status, nowIso(), row.id)
  } else {
    db.prepare(
      `UPDATE poketo_payments
       SET invoice_id = COALESCE(?, invoice_id),
           payment_url = COALESCE(payment_url, ?),
           raw_status = COALESCE(?, raw_status),
           updated_at = ?
       WHERE id = ?`,
    ).run(invoiceId, invoice.paymentUrl ?? null, status || null, nowIso(), row.id)
  }

  return { row: getRowById(row.id)!, credited: null }
}

/** Ask Poketo for the latest state, at most once every 10 seconds per invoice. */
export async function syncPoketoPayment(referenceId: string, userId: string) {
  const row = getRowByReference(referenceId)
  if (!row || row.user_id !== userId) return null
  if (row.credited_at) return publicPayment(row)

  const last = row.last_checked_at ? Date.parse(row.last_checked_at) : 0
  if (Number.isFinite(last) && Date.now() - last < 10_000) return publicPayment(row)

  db.prepare(`UPDATE poketo_payments SET last_checked_at = ? WHERE id = ?`).run(
    nowIso(),
    row.id,
  )

  try {
    const invoice = await poketoRequest(`/invoices/${encodeURIComponent(row.reference_id)}`)
    applyInvoice(row.reference_id, invoice)
  } catch (error) {
    console.error('[poketo] status check failed', error)
  }

  const fresh = getRowById(row.id)
  return fresh ? publicPayment(fresh) : null
}

export function listPoketoPayments(userId: string, limit = 10) {
  expireStalePoketoPayments()
  const rows = db
    .prepare(
      `SELECT * FROM poketo_payments WHERE user_id = ?
       ORDER BY datetime(created_at) DESC LIMIT ?`,
    )
    .all(userId, Math.min(50, Math.max(1, Math.round(limit)))) as PoketoPaymentRow[]
  return rows.map(publicPayment)
}

export function verifyPoketoSignature(rawBody: string, header: string | undefined) {
  const secret = process.env.POKETO_WEBHOOK_SECRET?.trim()
  if (!secret || !header || !rawBody) return false

  const parts: Record<string, string> = {}
  for (const part of header.split(',')) {
    const index = part.indexOf('=')
    if (index <= 0) continue
    parts[part.slice(0, index).trim()] = part.slice(index + 1).trim()
  }
  const t = parts.t
  const v1 = parts.v1
  if (!t || !v1) return false

  const timestamp = Number(t)
  if (!Number.isFinite(timestamp)) return false
  if (Math.abs(Date.now() / 1000 - timestamp) > 300) return false

  const expected = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex')
  const given = Buffer.from(v1, 'hex')
  const want = Buffer.from(expected, 'hex')
  if (given.length !== want.length || given.length === 0) return false
  return timingSafeEqual(given, want)
}

type PoketoEvent = {
  id?: string
  type?: string
  data?: PoketoInvoice & { referenceId?: string }
}

export function processPoketoWebhook(event: PoketoEvent) {
  const eventId = String(event.id ?? '').trim()
  const type = String(event.type ?? '').trim()
  if (!eventId || !type) throw new Error('Invalid webhook event')

  const seen = db
    .prepare(`SELECT 1 AS ok FROM poketo_webhook_events WHERE event_id = ?`)
    .get(eventId) as { ok: number } | undefined
  if (seen) return { ok: true as const, duplicate: true as const }

  const data = event.data ?? {}
  const referenceId = String(data.referenceId ?? data.id ?? '').trim()
  let result: { credited: unknown } | null = null

  if (type === 'invoice.paid' && referenceId) {
    result = applyInvoice(referenceId, { ...data, status: 'paid' })
  } else if (
    (type === 'invoice.expired' || type === 'invoice.cancelled' || type === 'invoice.refunded') &&
    referenceId
  ) {
    applyInvoice(referenceId, data)
  }

  db.prepare(
    `INSERT OR IGNORE INTO poketo_webhook_events (event_id, event_type, reference_id, created_at)
     VALUES (?, ?, ?, ?)`,
  ).run(eventId, type, referenceId || null, nowIso())

  return { ok: true as const, duplicate: false as const, credited: result?.credited ?? null }
}
