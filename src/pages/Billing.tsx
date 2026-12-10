import { useCustomer } from '../auth/CustomerContext'
import { useToast } from '../components/Toast'
import {
  userApi,
  type BillingConfig,
  type PoketoPayment,
} from '../auth/userApi'
import { formatUsdBalance, formatUsdExact, usdFromTokens } from '../../shared/billing'
import { formatIdr } from '../lib/currency'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import './Billing.css'

const FALLBACK_PRESETS_IDR = [10_000, 25_000, 50_000, 100_000, 250_000]
const FALLBACK_MIN_IDR = 10_000
const FALLBACK_MAX_IDR = 10_000_000
const FALLBACK_RATE = 19_000

function formatRupiah(idr: number) {
  return `Rp${Math.round(idr).toLocaleString('id-ID')}`
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Waiting for payment',
  paid: 'Paid',
  expired: 'Expired',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
}

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.slice(0, 10)
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function hoursLeft(payment: PoketoPayment) {
  const left = Date.parse(payment.expiresAt) - Date.now()
  if (!Number.isFinite(left) || left <= 0) return null
  return Math.max(1, Math.ceil(left / 3_600_000))
}

export function Billing() {
  const { user, refresh } = useCustomer()
  const { toast } = useToast()
  const [config, setConfig] = useState<BillingConfig | null>(null)
  const [amount, setAmount] = useState('10000')
  const [busy, setBusy] = useState(false)
  const [watchId, setWatchId] = useState<string | null>(null)
  const [banner, setBanner] = useState<string | null>(null)
  const [history, setHistory] = useState<PoketoPayment[]>([])
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const presets = useMemo(() => config?.presetsIdr ?? FALLBACK_PRESETS_IDR, [config])
  const minIdr = config?.minTopupIdr ?? FALLBACK_MIN_IDR
  const maxIdr = config?.maxTopupIdr ?? FALLBACK_MAX_IDR
  const idrPerUsd = config?.idrPerUsd ?? FALLBACK_RATE
  const gatewayEnabled = config?.poketo?.enabled ?? false

  const numAmount = Number(amount)
  const isAmountValid = Number.isInteger(numAmount) && numAmount >= minIdr && numAmount <= maxIdr
  const isAmountBelowMin = amount.trim() !== '' && Number.isFinite(numAmount) && numAmount < minIdr

  const creditUsd = isAmountValid ? numAmount / idrPerUsd : 0
  const promoBonusPct = config?.promoBoost?.bonusPct ?? 0
  const bonusUsd = promoBonusPct > 0 ? (creditUsd * promoBonusPct) / 100 : 0
  const totalUsd = creditUsd + bonusUsd

  const refreshHistory = useCallback(async () => {
    const data = await userApi.poketoPayments()
    setHistory(data.payments)
    return data.payments
  }, [])

  useEffect(() => {
    let cancelled = false
    userApi
      .billingConfig()
      .then((billingConfig) => {
        if (cancelled) return
        setConfig(billingConfig)
        if (billingConfig.presetsIdr?.[0]) setAmount(String(billingConfig.presetsIdr[0]))
      })
      .catch((reason) => {
        toast(reason instanceof Error ? reason.message : 'Could not load billing', 'error')
      })
    void refreshHistory().catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [refreshHistory, toast])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const paymentId = params.get('payment')
    if (!paymentId) return
    setWatchId(paymentId)
    setBanner('Payment page opened — waiting for confirmation from Poketo…')
    void refreshHistory().catch(() => undefined)
  }, [refreshHistory])

  useEffect(() => {
    if (!watchId) {
      if (pollRef.current) {
        clearInterval(pollRef.current)
        pollRef.current = null
      }
      return
    }

    let inFlight = false
    const tick = async () => {
      if (inFlight) return
      inFlight = true
      try {
        const { payment } = await userApi.poketoPayment(watchId)
        if (payment.creditedAt) {
          setBanner(`Balance credited: +${formatUsdExact(payment.creditsUsdCents / 100)}`)
          toast('Top-up credited to your wallet', 'info')
          setWatchId(null)
          void refresh()
          void refreshHistory().catch(() => undefined)
          window.history.replaceState({}, '', '/billing')
        } else if (payment.status === 'expired' || payment.status === 'cancelled') {
          setBanner(`Payment ${payment.status}. Create a new one to try again.`)
          setWatchId(null)
          void refreshHistory().catch(() => undefined)
        }
      } catch {
        // keep polling quietly
      } finally {
        inFlight = false
      }
    }

    void tick()
    pollRef.current = setInterval(() => {
      void tick()
    }, 4_000)
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [refresh, refreshHistory, toast, watchId])

  async function startPayment() {
    if (!isAmountValid || busy) return
    setBusy(true)
    try {
      const { payment } = await userApi.createPoketoTopup(numAmount)
      if (payment.paymentUrl) {
        window.location.assign(payment.paymentUrl)
        return
      }
      toast('Payment created, but no payment URL was returned', 'error')
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : 'Could not start payment', 'error')
    } finally {
      setBusy(false)
    }
  }

  const walletUsd = usdFromTokens(user.balanceTokens)

  return (
    <div className="page billing-page">
      {banner ? (
        <div className="billing-banner" role="status">
          <span className="billing-banner-dot" />
          <strong>Payment status</strong>
          <span>{banner}</span>
        </div>
      ) : null}

      <div className="billing-layout">
        <section className="card billing-main-card">
          <div className="topup-wallet-bar">
            <div className="topup-wallet-meta">
              <span className="topup-wallet-tag">
                <span className="live-pulse-dot" /> Current balance
              </span>
              <div className="topup-wallet-amount">
                <strong>{formatUsdBalance(user.balanceTokens)}</strong>
                <small className="topup-wallet-sub">≈ {formatIdr(walletUsd)}</small>
              </div>
            </div>
          </div>

          <div className="topup-card-section">
            <div className="section-block-header">
              <h2>Top-up amount (IDR)</h2>
            </div>

            <div className="amount-input-group">
              <span className="amount-currency-symbol">Rp</span>
              <input
                type="number"
                inputMode="numeric"
                min={minIdr}
                max={maxIdr}
                step={1000}
                placeholder={String(minIdr)}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={`amount-custom-input ${isAmountBelowMin ? 'is-invalid' : ''}`}
                aria-label="Top-up amount in Rupiah"
              />
              <span className="amount-currency-tag">IDR</span>
            </div>

            {isAmountBelowMin ? (
              <p className="amount-warn-hint" role="alert">
                Minimum top-up is {formatRupiah(minIdr)} (payment gateway minimum).
              </p>
            ) : null}

            <div className="amount-grid">
              {presets.map((idr) => (
                <button
                  key={idr}
                  type="button"
                  className={`amount-chip ${Number(amount) === idr ? 'is-active' : ''}`}
                  onClick={() => setAmount(String(idr))}
                >
                  {formatRupiah(idr)}
                </button>
              ))}
            </div>

            <div className="topup-credit-preview">
              <span>You will receive</span>
              <strong>{formatUsdExact(totalUsd)}</strong>
              <small>
                at fixed {formatRupiah(idrPerUsd)} / $1
                {promoBonusPct > 0
                  ? ` · includes +${promoBonusPct}% promo bonus (${formatUsdExact(bonusUsd)})`
                  : ''}
              </small>
            </div>
          </div>

          <div className="topup-card-section">
            <h2>Payment method</h2>
            <div className="method-grid">
              <button
                type="button"
                className="method-card is-selected"
                disabled={!gatewayEnabled}
                title={gatewayEnabled ? 'Pay with QRIS, e-wallet or virtual account via Poketo' : 'Payment gateway is not configured yet'}
                style={!gatewayEnabled ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
              >
                <div className="method-info">
                  <span className="rpm-method-title">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="3" width="7" height="7" rx="1" />
                      <rect x="14" y="3" width="7" height="7" rx="1" />
                      <rect x="3" y="14" width="7" height="7" rx="1" />
                      <path d="M14 14h3v3h-3zM20 14v3M17 20h4M14 20h.01" />
                    </svg>
                    QRIS · Virtual Account · E-wallet
                  </span>
                  <small>
                    {gatewayEnabled
                      ? 'Instant confirmation, Rupiah, via Poketo'
                      : 'Payment gateway is not configured yet'}
                  </small>
                </div>
              </button>
            </div>
            <p className="topup-fee-note">
              Payment provider fees are added by Poketo at checkout. Your wallet is credited in full
              after the payment is confirmed.
            </p>
          </div>

          <button
            className="btn btn-primary btn-lg pay-btn"
            type="button"
            disabled={!gatewayEnabled || !isAmountValid || busy}
            onClick={() => void startPayment()}
          >
            {busy
              ? 'Creating payment…'
              : !gatewayEnabled
                ? 'Payment gateway not configured'
                : `Pay ${isAmountValid ? formatRupiah(numAmount) : 'with Poketo'}`}
          </button>
        </section>

        <section className="card billing-history-card">
          <div className="section-block-header">
            <h2>Top-up history</h2>
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => void refreshHistory()}>
              Refresh
            </button>
          </div>
          {history.length === 0 ? (
            <p className="billing-history-empty">No top-ups yet.</p>
          ) : (
            <ul className="billing-history-list">
              {history.map((payment) => {
                const open =
                  payment.status === 'pending' && payment.paymentUrl && hoursLeft(payment) != null
                return (
                  <li key={payment.id} className="billing-history-row">
                    <div className="billing-history-main">
                      <strong>{formatRupiah(payment.amountIdr)}</strong>
                      <small>
                        {formatUsdExact(payment.creditsUsdCents / 100)} credit ·{' '}
                        {formatDate(payment.createdAt)}
                      </small>
                    </div>
                    <div className="billing-history-side">
                      <span className={`billing-status-chip status-${payment.creditedAt ? 'paid' : payment.status}`}>
                        {STATUS_LABEL[payment.creditedAt ? 'paid' : payment.status] ?? payment.status}
                      </span>
                      {open ? (
                        <a className="btn btn-secondary btn-sm" href={payment.paymentUrl!}>
                          Open
                        </a>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
