import assert from 'node:assert/strict'
import test from 'node:test'
import { createHmac } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dbPath = join(
  tmpdir(),
  `gateway-poketo-test-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`,
)
mkdirSync(tmpdir(), { recursive: true })
process.env.DB_PATH = dbPath
process.env.POKETO_WEBHOOK_SECRET = 'whsec_test_secret'

const { db, nowIso } = await import('../server/db.ts')
const {
  computeTopupUsdCents,
  processPoketoWebhook,
  verifyPoketoSignature,
} = await import('../server/poketo.ts')

function seedUser(userId: string) {
  db.prepare(
    `INSERT INTO users (id,name,email,plan,status,balance_cents,balance_tokens,requests,created_at)
     VALUES (?,?,?,'free','active',0,0,0,?)`,
  ).run(userId, 'Poketo Tester', `${userId}@example.invalid`, nowIso())
}

function seedPending(userId: string, referenceId: string, amountIdr: number, cents: number) {
  const when = nowIso()
  db.prepare(
    `INSERT INTO poketo_payments
      (id, user_id, reference_id, invoice_id, payment_url, amount_idr, amount_usd_cents,
       bonus_usd_cents, status, raw_status, created_at, updated_at)
     VALUES (?, ?, ?, 'INV-PKT-TEST', 'https://poketo.id/pay/test', ?, ?, 0, 'pending', 'pending', ?, ?)`,
  ).run(referenceId, userId, referenceId, amountIdr, cents, when, when)
}

function balanceOf(userId: string) {
  return (
    db.prepare('SELECT balance_tokens FROM users WHERE id = ?').get(userId) as {
      balance_tokens: number
    }
  ).balance_tokens
}

test('IDR amount converts to USD cents at the fixed rate', () => {
  assert.equal(computeTopupUsdCents(19_000), 100)
  assert.equal(computeTopupUsdCents(10_000), 53)
  assert.equal(computeTopupUsdCents(250_000), 1316)
  assert.equal(computeTopupUsdCents(0), 0)
})

test('webhook signature accepts fresh HMAC and rejects tampering', () => {
  const body = JSON.stringify({ id: 'evt_1', type: 'invoice.paid' })
  const t = Math.floor(Date.now() / 1000)
  const v1 = createHmac('sha256', 'whsec_test_secret').update(`${t}.${body}`).digest('hex')

  assert.equal(verifyPoketoSignature(body, `t=${t},v1=${v1}`), true)
  assert.equal(verifyPoketoSignature(`${body} `, `t=${t},v1=${v1}`), false)
  assert.equal(verifyPoketoSignature(body, `t=${t},v1=${'0'.repeat(64)}`), false)

  const old = t - 3600
  const oldSig = createHmac('sha256', 'whsec_test_secret').update(`${old}.${body}`).digest('hex')
  assert.equal(verifyPoketoSignature(body, `t=${old},v1=${oldSig}`), false)
})

test('invoice.paid credits the wallet exactly once', () => {
  const userId = 'u_poketo'
  seedUser(userId)
  seedPending(userId, 'ptop_test_1', 19_000, 100)

  const first = processPoketoWebhook({
    id: 'evt_paid_1',
    type: 'invoice.paid',
    data: { referenceId: 'ptop_test_1', status: 'paid', paymentMethod: 'QRIS' },
  })
  assert.equal(first.duplicate, false)
  assert.equal(balanceOf(userId), 1_000_000)

  const row = db
    .prepare('SELECT type FROM balance_transactions WHERE user_id = ?')
    .get(userId) as { type: string }
  assert.equal(row.type, 'top_up')

  const replay = processPoketoWebhook({
    id: 'evt_paid_1',
    type: 'invoice.paid',
    data: { referenceId: 'ptop_test_1', status: 'paid' },
  })
  assert.equal(replay.duplicate, true)

  const secondEvent = processPoketoWebhook({
    id: 'evt_paid_2',
    type: 'invoice.paid',
    data: { referenceId: 'ptop_test_1', status: 'paid' },
  })
  assert.equal(secondEvent.duplicate, false)
  assert.equal(balanceOf(userId), 1_000_000, 'second event must not double-credit')
})

test('invoice.expired marks a pending payment without crediting', () => {
  const userId = 'u_poketo_expired'
  seedUser(userId)
  seedPending(userId, 'ptop_test_2', 50_000, 264)

  processPoketoWebhook({
    id: 'evt_exp_1',
    type: 'invoice.expired',
    data: { referenceId: 'ptop_test_2', status: 'expired' },
  })

  const row = db
    .prepare('SELECT status, credited_at FROM poketo_payments WHERE reference_id = ?')
    .get('ptop_test_2') as { status: string; credited_at: string | null }
  assert.equal(row.status, 'expired')
  assert.equal(row.credited_at, null)
  assert.equal(balanceOf(userId), 0)
})
