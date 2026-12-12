import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { motion, useInView, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { PROVIDER_ORDER } from '../../shared/providers'
import { officialPriceForModel } from '../../shared/officialPrices'

import { ProviderIcon } from '../components/ProviderIcon'
import { userApi } from '../auth/userApi'
import { captureReferralFromUrl } from '../auth/referral'
import { useSiteLinks } from '../lib/siteLinks'
import { apiOrigin } from '../lib/brand'
import { formatIdr } from '../lib/currency'
import { formatTokenCount, formatUsdExact } from '../../shared/billing'
import { BrandName } from '../components/BrandName'
import './Landing.css'

type PublicModel = {
  id: string
  provider: string
  name: string
  contextWindow: string
  weight: number
  dollarsPer1M: number
  inputDollarsPer1M?: number
  outputDollarsPer1M?: number
}

type PublicLevel = { level: number; topupUsd: number; weight: number }

type PublicOffers = {
  freeDailyTokens: number
  idrPerUsd: number
  minTopupIdr: number
  referral: {
    enabled: boolean
    referrerRewardUsd: number
    refereeRewardUsd: number
    minPurchaseUsd: number
  }
}

type PromoEvent = {
  phase: string
  endsAt?: string | null
  models?: Array<{ id: string; name: string; discountPct: number }>
}

type PublicPlan = {
  key: string
  label: string
  days: number
  kind: string
  tokenLimit: number | null
  priceCents: number
  isFeatured?: boolean
}

const LANDING_PROVIDERS = PROVIDER_ORDER.filter((name) => name !== 'Free')

const FALLBACK_PAID_MODELS: PublicModel[] = [
  { id: 'claude-opus-5.5', provider: 'Claude', name: 'Claude Opus 5.5', contextWindow: '200K', weight: 1, dollarsPer1M: 0.25 },
  { id: 'gpt-6-luna', provider: 'GPT', name: 'GPT-6 Luna', contextWindow: '128K', weight: 1, dollarsPer1M: 0.25 },
  { id: 'deepseek-v4-pro', provider: 'DeepSeek', name: 'DeepSeek V4 Pro', contextWindow: '64K', weight: 1, dollarsPer1M: 0.25 },
  { id: 'glm-5.4', provider: 'GLM', name: 'GLM 5.4', contextWindow: '128K', weight: 1, dollarsPer1M: 0.25 },
  { id: 'kimi-k3.1-pro', provider: 'Kimi', name: 'Kimi K3.1 Pro', contextWindow: '200K', weight: 1, dollarsPer1M: 0.25 },
  { id: 'gemini-3.8-flash', provider: 'Gemini', name: 'Gemini 3.8 Flash', contextWindow: '1M', weight: 1, dollarsPer1M: 0.25 },
  { id: 'grok-4.7', provider: 'Grok', name: 'Grok 4.7', contextWindow: '128K', weight: 1, dollarsPer1M: 0.25 },
  { id: 'minimax-m4', provider: 'MiniMax', name: 'MiniMax M4', contextWindow: '128K', weight: 1, dollarsPer1M: 0.25 },
]

function formatSpend(usd: number) {
  if (!Number.isFinite(usd)) return '—'
  return formatIdr(usd)
}

function rupiah(idr: number) {
  return `Rp${Math.round(idr).toLocaleString('id-ID')}`
}

function quotaLabel(tokens: number) {
  if (tokens > 0 && tokens % 1_000_000 === 0) return `${tokens / 1_000_000} juta`
  return formatTokenCount(tokens)
}

function tokenWords(tokens: number) {
  const base = formatTokenCount(tokens)
  return `${base} token`
}

/* ——— Motion helpers ——— */

const EASE = [0.22, 1, 0.36, 1] as const

function Reveal({
  children,
  className,
  id,
  delay = 0,
}: {
  children: ReactNode
  className?: string
  id?: string
  delay?: number
}) {
  const reduce = useReducedMotion()
  return (
    <motion.section
      id={id}
      className={className}
      initial={reduce ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.65, delay, ease: EASE }}
    >
      {children}
    </motion.section>
  )
}

function useCountUp(target: number, start: boolean, duration = 1100) {
  const reduce = useReducedMotion()
  const [value, setValue] = useState(reduce ? target : 0)
  useEffect(() => {
    if (!start) return
    if (reduce) {
      setValue(target)
      return
    }
    let frame = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      setValue(target * eased)
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, start, duration, reduce])
  return value
}

function CountStat({
  target,
  format,
  className,
}: {
  target: number
  format: (n: number) => string
  className?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.6 })
  const value = useCountUp(target, inView)
  return (
    <span ref={ref} className={className}>
      {format(value)}
    </span>
  )
}

function Tilt({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion()
  const rx = useMotionValue(0)
  const ry = useMotionValue(0)
  const srx = useSpring(rx, { stiffness: 170, damping: 20 })
  const sry = useSpring(ry, { stiffness: 170, damping: 20 })
  return (
    <motion.div
      className={className}
      style={reduce ? undefined : { rotateX: srx, rotateY: sry, transformPerspective: 1100 }}
      onPointerMove={(event) => {
        if (reduce) return
        const rect = event.currentTarget.getBoundingClientRect()
        const px = (event.clientX - rect.left) / rect.width - 0.5
        const py = (event.clientY - rect.top) / rect.height - 0.5
        ry.set(px * 6)
        rx.set(-py * 4)
      }}
      onPointerLeave={() => {
        rx.set(0)
        ry.set(0)
      }}
    >
      {children}
    </motion.div>
  )
}

/* ——— Hero console ——— */

function HeroConsole({ models }: { models: PublicModel[] }) {
  const reduce = useReducedMotion()
  const paid = useMemo(
    () =>
      (models.length > 0 ? models : FALLBACK_PAID_MODELS).filter(
        (model) =>
          model.provider !== 'Free' &&
          !model.id.startsWith('free/') &&
          Number(model.dollarsPer1M) > 0,
      ),
    [models],
  )
  const showcase = paid[0] ?? FALLBACK_PAID_MODELS[0]
  const chips = useMemo(() => {
    const seen = new Set<string>()
    const picked: PublicModel[] = []
    for (const model of paid) {
      const key = model.provider.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      picked.push(model)
      if (picked.length === 4) break
    }
    return picked
  }, [paid])
  const exampleId = showcase.id

  const official = officialPriceForModel(showcase.id)
  const selectedInput = Number(showcase.inputDollarsPer1M ?? showcase.dollarsPer1M) || 0
  const selectedOutput = Number(showcase.outputDollarsPer1M ?? showcase.dollarsPer1M) || selectedInput
  const millions = 10
  const oursTotal = (selectedInput * millions + selectedOutput * millions) / 2
  const officialAvg = official
    ? (official.inputPer1M * millions + official.outputPer1M * millions) / 2
    : oursTotal * 1.6
  const savingsPercent =
    officialAvg > 0 && oursTotal < officialAvg
      ? Math.round(((officialAvg - oursTotal) / officialAvg) * 100)
      : 0

  const lines = useMemo(
    () => [
      <span key="l1">
        <span className="cm">curl</span> {apiOrigin()}/v1/chat/completions \
      </span>,
      <span key="l2">
        {'  '}-H <span className="str">"Authorization: Bearer sk-..."</span> \
      </span>,
      <span key="l3">
        {'  '}-H <span className="str">"Content-Type: application/json"</span> \
      </span>,
      <span key="l4">
        {'  '}-d <span className="str">{"'{'"}</span>
      </span>,
      <span key="l5">
        <span className="str">{`    "model": "${exampleId}",`}</span>
      </span>,
      <span key="l6">
        <span className="str">{'    "messages": [{ "role": "user",'}</span>
      </span>,
      <span key="l7">
        <span className="str">{'      "content": "Halo!" }]'}</span>
      </span>,
      <span key="l8">
        <span className="str">{"  }'"}</span>
      </span>,
    ],
    [exampleId],
  )

  const [visible, setVisible] = useState(reduce ? lines.length : 0)
  useEffect(() => {
    if (reduce) {
      setVisible(lines.length)
      return
    }
    setVisible(0)
    const timers = lines.map((_, i) =>
      window.setTimeout(() => setVisible((v) => Math.max(v, i + 1)), 380 + i * 240),
    )
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [lines, reduce])

  return (
    <div className="lp-console-wrap">
      <motion.div
        className="lp-float lp-float-balance"
        aria-hidden
        animate={reduce ? undefined : { y: [0, -8, 0] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
      >
        <span className="lp-float-label">SALDO</span>
        <strong>Rp128.400</strong>
        <span className="lp-float-chip">+ QRIS top-up instan</span>
      </motion.div>

      <Tilt className="lp-console">
        <div className="lp-console-head">
          <span className="lp-console-dots" aria-hidden>
            <i /> <i /> <i />
          </span>
          <span className="lp-console-title">request.sh</span>
          <span className="lp-console-model">
            <ProviderIcon provider={showcase.provider} modelId={showcase.id} size={14} />
            {showcase.name}
          </span>
        </div>

        <pre className="lp-console-code" aria-label="Contoh request API">
          <code>
            {lines.map((line, i) => (
              <div key={i} className={`lp-code-line ${i < visible ? 'is-in' : ''}`}>
                {i < visible ? line : '\u00A0'}
              </div>
            ))}
            <span className={`lp-caret ${visible >= lines.length ? 'is-blink' : ''}`} aria-hidden />
          </code>
        </pre>

        <div className="lp-compare">
          <div className="lp-compare-side">
            <span className="lp-compare-label">Vendor langsung</span>
            <strong className="lp-compare-price is-muted">{formatSpend(officialAvg)}</strong>
          </div>
          <span className="lp-compare-arrow" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 12h15" />
              <path d="m13 6 6 6-6 6" />
            </svg>
          </span>
          <div className="lp-compare-side is-ours">
            <span className="lp-compare-label">
              lewat <BrandName />
            </span>
            <span className="lp-compare-row">
              <strong className="lp-compare-price">{formatSpend(oursTotal)}</strong>
              {savingsPercent > 0 ? <span className="lp-save-chip">-{savingsPercent}%</span> : null}
            </span>
          </div>
        </div>
      </Tilt>

      <div className="lp-console-chips">
        {chips.map((model, i) => (
          <motion.span
            key={model.id}
            className="lp-chip"
            initial={reduce ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.85 + i * 0.1, duration: 0.45, ease: EASE }}
          >
            <ProviderIcon provider={model.provider} modelId={model.id} size={16} />
            {model.name}
          </motion.span>
        ))}
        <motion.span
          className="lp-chip lp-chip-live"
          initial={reduce ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.85 + chips.length * 0.1, duration: 0.45, ease: EASE }}
        >
          <span className="lp-live-dot" />
          99.99% uptime
        </motion.span>
      </div>
    </div>
  )
}

/* ——— Provider marquee ——— */

function ProviderBand({ activeCount }: { activeCount: number }) {
  const items = LANDING_PROVIDERS.filter((name) => name !== 'Kimi' && name !== 'GLM')
  const doubled = [...items, ...items]
  return (
    <section className="lp-band" aria-label="Provider model yang didukung">
      <span className="lp-band-label">
        {activeCount > 0 ? `${activeCount}+` : '30+'} model dari provider ternama
      </span>
      <div className="lp-marquee" aria-hidden>
        <div className="lp-marquee-track">
          {doubled.map((name, i) => (
            <span key={`${name}-${i}`} className="lp-marquee-item">
              <ProviderIcon provider={name} size={20} />
              {name}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ——— Plans ——— */

function PlansSection({
  plans,
  idrPerUsd,
  loggedIn,
}: {
  plans: PublicPlan[]
  idrPerUsd: number
  loggedIn: boolean
}) {
  const reduce = useReducedMotion()
  if (plans.length === 0) return null
  const cta = loggedIn ? '/subscriptions' : '/register'
  return (
    <Reveal className="lp-section lp-plans" id="paket">
      <div className="lp-section-head">
        <span className="lp-kicker">Harga transparan</span>
        <h2>Token makin banyak, makin hemat.</h2>
        <p>Harga Rupiah tetap. Tanpa kurs bulanan, tanpa biaya tersembunyi.</p>
      </div>
      <div className="lp-plans-grid">
        {plans.map((plan, i) => {
          const tokens = plan.tokenLimit ?? 0
          const priceIdr = (plan.priceCents / 100) * idrPerUsd
          const perMillion = tokens > 0 ? priceIdr / (tokens / 1_000_000) : 0
          return (
            <motion.a
              key={plan.key}
              href={cta}
              className={`lp-plan ${plan.isFeatured ? 'is-featured' : ''}`}
              initial={reduce ? false : { opacity: 0, y: 26 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55, delay: i * 0.07, ease: EASE }}
            >
              <span className="lp-plan-head">
                <span className="lp-plan-days">{plan.days} HARI</span>
                {plan.isFeatured ? <span className="lp-plan-badge">Best value</span> : null}
              </span>
              <strong className="lp-plan-tokens">
                {plan.kind === 'unlimited' ? 'Unlimited' : formatTokenCount(tokens)}
              </strong>
              <span className="lp-plan-sub">
                {plan.kind === 'unlimited' ? 'tanpa batas token' : tokenWords(tokens)}
              </span>
              <span className="lp-plan-price">{rupiah(priceIdr)}</span>
              <span className="lp-plan-per">
                {perMillion > 0 ? `≈ ${rupiah(perMillion)} / 1jt token` : 'akses penuh'}
              </span>
            </motion.a>
          )
        })}
      </div>
      <p className="lp-fineprint">
        Top-up mulai Rp10.000 · QRIS, e-wallet, VA · pay-as-you-go juga tersedia.
      </p>
    </Reveal>
  )
}

/* ——— Features ——— */

function FeatureGrid({ freeQuota }: { freeQuota: number }) {
  return (
    <Reveal className="lp-section lp-features" id="kenapa">
      <div className="lp-section-head">
        <span className="lp-kicker">
          Kenapa <BrandName />
        </span>
        <h2>
          Satu API untuk semua model.
          <br />
          Tanpa drama billing.
        </h2>
      </div>
      <div className="lp-feature-grid">
        <article className="lp-feature is-wide">
          <span className="lp-feature-icon" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m8 6-6 6 6 6" />
              <path d="m16 6 6 6-6 6" />
            </svg>
          </span>
          <h3>OpenAI-compatible</h3>
          <p>Ganti base URL — SDK OpenAI, LangChain, Cursor, dan Hermes langsung jalan tanpa ubah kode.</p>
          <code className="lp-feature-code">base_url = {apiOrigin()}/v1</code>
        </article>
        <article className="lp-feature">
          <span className="lp-feature-icon" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="5" width="20" height="14" rx="3" />
              <path d="M2 10h20" />
            </svg>
          </span>
          <h3>Wallet Rupiah</h3>
          <p>Top-up QRIS, e-wallet, VA. Saldo terpotong otomatis sesuai pemakaian.</p>
          <div className="lp-wallet-demo" aria-hidden>
            <span className="lp-wallet-label">SALDO</span>
            <strong>Rp128.400</strong>
            <span className="lp-wallet-bar">
              <i />
            </span>
          </div>
        </article>
        <article className="lp-feature">
          <span className="lp-feature-icon" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2v20" />
              <path d="M5 6h14" />
              <path d="M5 18h14" />
            </svg>
          </span>
          <h3>Limit per key</h3>
          <p>Budget bulanan tiap API key. Lewat limit, request berhenti otomatis (402).</p>
          <div className="lp-key-demo" aria-hidden>
            <div className="lp-key-track">
              <span />
            </div>
            <span className="lp-key-caption">Rp124.000 / Rp200.000</span>
          </div>
        </article>
        <article className="lp-feature">
          <strong className="lp-feature-big">
            <CountStat target={freeQuota} format={(n) => `${Math.round(n / 1_000_000)} juta`} />
          </strong>
          <h3>Gratis tiap hari</h3>
          <p>Token gratis harian untuk model Free. Reset otomatis, tanpa kartu kredit.</p>
        </article>
        <article className="lp-feature">
          <strong className="lp-feature-big">
            <CountStat target={60} format={(n) => `${Math.round(n)} RPM`} />
          </strong>
          <h3>Limit per akun</h3>
          <p>Naik instan kapan saja. Cocok untuk agent, crawler, dan batch job.</p>
        </article>
        <article className="lp-feature">
          <h3>Masuk sekali klik</h3>
          <span className="lp-google-demo" aria-hidden>
            <svg width="16" height="16" viewBox="0 0 48 48">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            Lanjut dengan Google
          </span>
          <p>
            Akun Google = akun <BrandName />. Tanpa form panjang.
          </p>
        </article>
      </div>
      <p className="lp-fineprint">*Kuota dihitung token input + output dikali faktor level akun.</p>
    </Reveal>
  )
}

/* ——— Free quota ——— */

function FreeModelsSection({
  freeModels,
  offers,
}: {
  freeModels: PublicModel[]
  offers: PublicOffers | null
}) {
  const quota = offers?.freeDailyTokens ?? 10_000_000
  const minTopup = offers?.minTopupIdr ?? 10_000
  return (
    <Reveal className="lp-section lp-free" id="gratis">
      <div className="lp-free-layout">
        <div className="lp-section-head">
          <span className="lp-kicker">Gratis dulu</span>
          <h2>
            Kuota AI gratis <span className="lp-grad-text">setiap hari</span>.
            <br />
            Tanpa kartu kredit.
          </h2>
          <p>
            Daftar pakai Google, buat satu API key, dan langsung akses model berlabel{' '}
            <strong>Free</strong> dengan kuota harian {quotaLabel(quota)} token. Reset otomatis
            setiap 00:00 UTC — cukup untuk belajar, eksperimen prompt, dan prototipe aplikasi.
          </p>
          <div className="lp-section-actions">
            <a className="btn btn-primary btn-lg" href="/register">
              Klaim kuota gratis
            </a>
            <a className="btn btn-secondary btn-lg" href="/models">
              Lihat semua model
            </a>
          </div>
          <p className="lp-fineprint">
            Kuota dihitung dari token input + output dikali faktor level akun: Level 1 = 3×, Level 5
            = 1×. Top-up berbayar mulai {rupiah(minTopup)}.
          </p>
        </div>
        <div className="lp-free-side">
          <div className="lp-free-stats">
            <div className="lp-free-stat">
              <strong>{quotaLabel(quota)}</strong>
              <span>token gratis / hari</span>
            </div>
            <div className="lp-free-stat">
              <strong>Rp0</strong>
              <span>biaya untuk mulai</span>
            </div>
            <div className="lp-free-stat">
              <strong>00:00 UTC</strong>
              <span>reset harian otomatis</span>
            </div>
            <div className="lp-free-stat">
              <strong>1 key</strong>
              <span>untuk semua model</span>
            </div>
          </div>
          {freeModels.length > 0 ? (
            <div className="lp-free-models" aria-label="Model gratis yang tersedia">
              <span className="lp-free-models-label">Model gratis yang bisa langsung dipakai</span>
              <div className="lp-free-model-chips">
                {freeModels.slice(0, 10).map((model) => (
                  <span key={model.id} className="lp-free-chip">
                    <span className="lp-free-chip-dot" aria-hidden />
                    <span>{model.name}</span>
                    {model.contextWindow ? <small>{model.contextWindow}</small> : null}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </Reveal>
  )
}

/* ——— Price table ——— */

function PricePreviewSection({
  models,
  offers,
}: {
  models: PublicModel[]
  offers: PublicOffers | null
}) {
  const idrPerUsd = offers?.idrPerUsd ?? 19_000
  const rows = useMemo(
    () =>
      models
        .filter((model) => model.dollarsPer1M > 0 && model.provider.toLowerCase() !== 'jev group')
        .sort((a, b) => a.dollarsPer1M - b.dollarsPer1M)
        .slice(0, 6)
        .map((model) => ({
          id: model.id,
          name: model.name,
          provider: model.provider,
          input: (model.inputDollarsPer1M ?? model.dollarsPer1M) * idrPerUsd,
          output: (model.outputDollarsPer1M ?? model.dollarsPer1M) * idrPerUsd,
        })),
    [models, idrPerUsd],
  )
  if (rows.length === 0) return null
  return (
    <Reveal className="lp-section lp-price" id="harga">
      <div className="lp-price-layout">
        <div className="lp-section-head">
          <span className="lp-kicker">Harga model</span>
          <h2>
            Bayar per token, <span className="lp-grad-text">dalam Rupiah</span>.
          </h2>
          <p>
            Enam model berbayar termurah saat ini. Kurs tetap {rupiah(idrPerUsd)} per USD dan harga
            per 1 juta token ditampilkan langsung, tanpa biaya langganan.
          </p>
          <div className="lp-section-actions">
            <a className="btn btn-secondary btn-lg" href="/pricing">
              Lihat semua model &amp; harga
            </a>
          </div>
          <p className="lp-fineprint">Model berlabel Free tetap Rp0 dengan kuota gratis harian.</p>
        </div>
        <div className="lp-price-card">
          <div className="lp-price-table-wrap">
            <table className="lp-price-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Input / 1 jt token</th>
                  <th>Output / 1 jt token</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <span className="lp-price-model">
                        <ProviderIcon provider={row.provider} modelId={row.id} size={18} />
                        <span>
                          {row.name}
                          <small>{row.provider}</small>
                        </span>
                      </span>
                    </td>
                    <td className="lp-price-num">{rupiah(row.input)}</td>
                    <td className="lp-price-num">{rupiah(row.output)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Reveal>
  )
}

/* ——— Bonus ——— */

function BonusSection({
  levels,
  offers,
  promo,
}: {
  levels: PublicLevel[]
  offers: PublicOffers | null
  promo: PromoEvent | null
}) {
  const referral = offers?.referral
  const promoLive = promo?.phase === 'live' && (promo.models?.length ?? 0) > 0
  const bestPromo = promoLive ? Math.max(...(promo?.models ?? []).map((model) => model.discountPct)) : 0

  return (
    <Reveal className="lp-section lp-bonus" id="bonus">
      <div className="lp-section-head">
        <span className="lp-kicker">Bonus &amp; hemat</span>
        <h2>Makin sering dipakai, makin murah.</h2>
        <p>
          Selain kuota gratis harian, ada tiga cara lain untuk menekan biaya: naik level dari
          top-up, undang teman lewat kode referral, dan ikut promo yang sedang berjalan.
        </p>
      </div>

      <div className="lp-bonus-grid">
        <article className="lp-bonus-card">
          <span className="lp-bonus-icon" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z" />
            </svg>
          </span>
          <h3>Level akun</h3>
          <p>Akumulasi top-up menaikkan level dan menurunkan faktor pemakaian model gratis.</p>
          <ul className="lp-level-list">
            {(levels.length > 0
              ? levels
              : [
                  { level: 1, topupUsd: 0, weight: 3 },
                  { level: 2, topupUsd: 20, weight: 2.5 },
                  { level: 3, topupUsd: 50, weight: 2 },
                  { level: 4, topupUsd: 100, weight: 1.5 },
                  { level: 5, topupUsd: 200, weight: 1 },
                ]
            ).map((level) => (
              <li key={level.level}>
                <span>
                  L{level.level}
                  {level.topupUsd > 0 ? <small> · top-up ${level.topupUsd}</small> : <small> · otomatis</small>}
                </span>
                <strong>{level.weight}×</strong>
              </li>
            ))}
          </ul>
        </article>

        <article className="lp-bonus-card">
          <span className="lp-bonus-icon" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </span>
          <h3>Bonus referral</h3>
          {referral?.enabled ? (
            <>
              <p>
                Bagikan kode referralmu. Kamu dan temanmu sama-sama dapat saldo setelah top-up
                pertama teman memenuhi minimum.
              </p>
              <div className="lp-referral-duo">
                <div>
                  <strong>{formatUsdExact(referral.referrerRewardUsd)}</strong>
                  <span>≈ {rupiah(referral.referrerRewardUsd * (offers?.idrPerUsd ?? 19_000))} untuk kamu</span>
                </div>
                <div>
                  <strong>{formatUsdExact(referral.refereeRewardUsd)}</strong>
                  <span>≈ {rupiah(referral.refereeRewardUsd * (offers?.idrPerUsd ?? 19_000))} untuk teman</span>
                </div>
              </div>
              <p className="lp-bonus-foot">
                Minimum top-up teman: {rupiah(referral.minPurchaseUsd * (offers?.idrPerUsd ?? 19_000))}.
              </p>
            </>
          ) : (
            <p>Program referral sedang tidak aktif. Pantau halaman Rewards di dashboard.</p>
          )}
          <a className="lp-bonus-link" href="/register">
            Mulai dan dapatkan kode →
          </a>
        </article>

        <article className="lp-bonus-card">
          <span className="lp-bonus-icon" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="8" width="18" height="4" rx="1" />
              <path d="M12 8v13" />
              <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
              <path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5" />
            </svg>
          </span>
          <h3>Promo &amp; diskon event</h3>
          {promoLive ? (
            <>
              <p>
                Sedang berlangsung: diskon hingga <strong>{bestPromo}%</strong> untuk{' '}
                {promo?.models?.length ?? 0} model pilihan.
              </p>
              <p className="lp-bonus-foot">
                Berlaku untuk pengguna yang memenuhi syarat top-up selama periode event.
              </p>
              <a className="lp-bonus-link" href="/pricing">
                Lihat harga promo →
              </a>
            </>
          ) : (
            <>
              <p>
                Promo top-up dan diskon model dijalankan berkala. Saat event aktif, diskon otomatis
                terlihat di halaman harga dan dashboard.
              </p>
              <a className="lp-bonus-link" href="/pricing">
                Cek harga terkini →
              </a>
            </>
          )}
        </article>

        <article className="lp-bonus-card">
          <span className="lp-bonus-icon" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2v20" />
              <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </svg>
          </span>
          <h3>Harga Rupiah transparan</h3>
          <p>
            Kurs tetap {rupiah(offers?.idrPerUsd ?? 19_000)} per USD. Harga per 1 juta token
            ditampilkan dalam Rupiah — tanpa biaya tersembunyi.
          </p>
          <p className="lp-bonus-foot">
            Top-up minimum {rupiah(offers?.minTopupIdr ?? 10_000)} via QRIS, virtual account, atau
            e-wallet.
          </p>
          <a className="lp-bonus-link" href="/pricing">
            Buka daftar harga →
          </a>
        </article>
      </div>
    </Reveal>
  )
}

/* ——— How it works ——— */

function HowItWorksSection({ exampleModelId }: { exampleModelId: string }) {
  return (
    <Reveal className="lp-section lp-how" id="mulai">
      <div className="lp-section-head">
        <span className="lp-kicker">Tiga langkah</span>
        <h2>Daftar sampai request pertama, di bawah satu menit.</h2>
      </div>
      <div className="lp-how-grid">
        <div className="lp-how-step">
          <span className="lp-how-num">01</span>
          <h3>Daftar pakai Google</h3>
          <p>Tanpa kartu kredit. Akun otomatis mendapat kuota gratis harian untuk model Free.</p>
        </div>
        <div className="lp-how-step">
          <span className="lp-how-num">02</span>
          <h3>Salin API key</h3>
          <p>Buat key di dashboard, salin sekali, lalu simpan di environment variable aplikasi.</p>
        </div>
        <div className="lp-how-step">
          <span className="lp-how-num">03</span>
          <h3>Panggil API</h3>
          <p>Ganti base URL ke endpoint kami. Format request tetap OpenAI-compatible.</p>
        </div>
      </div>
      <pre className="lp-how-code">
        <code>{`curl ${apiOrigin()}/v1/chat/completions \\
  -H "Authorization: Bearer sk-..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${exampleModelId}",
    "messages": [{ "role": "user",
      "content": "Halo!" }]
  }'`}</code>
      </pre>
      <p className="lp-fineprint">
        Untuk Claude Code gunakan <code>ANTHROPIC_BASE_URL={apiOrigin()}</code> tanpa{' '}
        <code>/v1</code>. Panduan lengkap ada di <a href="/docs">dokumentasi</a>.
      </p>
    </Reveal>
  )
}

/* ——— FAQ ——— */

const FAQ_ITEMS: Array<{ q: string; a: string }> = [
  {
    q: 'Apakah benar ada model AI gratis?',
    a: 'Ya. Model yang diberi label Free bisa dipakai dengan kuota harian gratis yang direset setiap 00:00 UTC. Tidak perlu kartu kredit untuk mulai.',
  },
  {
    q: 'Bagaimana kuota gratis dihitung?',
    a: 'Pemakaian dihitung dari token input ditambah token output, lalu dikali faktor level akun. Level 1 memakai faktor 3× dan Level 5 memakai 1×, jadi level yang lebih tinggi membuat kuota bertahan lebih lama.',
  },
  {
    q: 'Kalau mau lanjut setelah kuota habis, bagaimana?',
    a: 'Top-up saldo dalam Rupiah lewat QRIS, virtual account, atau e-wallet. Minimum Rp10.000 dengan kurs tetap Rp19.000 per USD, dan saldo langsung masuk setelah pembayaran terkonfirmasi.',
  },
  {
    q: 'Apakah kompatibel dengan OpenAI dan Anthropic SDK?',
    a: 'Kompatibel. Gunakan /v1/chat/completions untuk format OpenAI, /v1/messages untuk Anthropic Messages, dan /v1/responses untuk OpenAI Responses — semuanya dengan satu API key.',
  },
  {
    q: 'Bagaimana cara mendapat bonus referral?',
    a: 'Bagikan kode referral dari dashboard. Kamu dan temanmu sama-sama mendapat saldo bonus setelah teman melakukan top-up pertama yang memenuhi minimum pembelian.',
  },
  {
    q: 'CLI dan editor apa saja yang didukung?',
    a: 'Cursor, OpenCode, Hermes, Codex, dan Claude Code didukung lewat base URL yang sama. Claude Code memakai origin tanpa /v1 dan API key sebagai auth token.',
  },
]

function FaqSection() {
  const reduce = useReducedMotion()
  return (
    <Reveal className="lp-section lp-faq">
      <div className="lp-section-head">
        <span className="lp-kicker">FAQ</span>
        <h2>Pertanyaan yang sering muncul.</h2>
      </div>
      <div className="lp-faq-list">
        {FAQ_ITEMS.map((item, i) => (
          <motion.details
            key={item.q}
            className="lp-faq-item"
            initial={reduce ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.45, delay: i * 0.04, ease: EASE }}
          >
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </motion.details>
        ))}
      </div>
    </Reveal>
  )
}

/* ——— Final CTA ——— */

function FinalCtaSection({ loggedIn }: { loggedIn: boolean }) {
  return (
    <Reveal className="lp-final-wrap">
      <div className="lp-final">
        <div className="lp-final-glow" aria-hidden />
        <span className="lp-kicker">Siap mulai?</span>
        <h2>Siap panggil model pertamamu?</h2>
        <p>Gratis 10 juta token setiap hari. Tanpa kartu kredit.</p>
        <div className="lp-section-actions">
          <a className="btn lp-btn-on-grad btn-lg" href={loggedIn ? '/overview' : '/register'}>
            {loggedIn ? 'Buka dashboard' : 'Mulai gratis'}
          </a>
          <a className="btn lp-btn-ghost-on-grad btn-lg" href="/docs">
            Lihat dokumentasi
          </a>
        </div>
      </div>
    </Reveal>
  )
}

/* ——— Footer ——— */

function LandingFooter() {
  const links = useSiteLinks()
  return (
    <footer className="lp-footer">
      <div className="lp-footer-inner">
        <div className="lp-footer-brand">
          <a href="/" className="lp-brand">
            <img src="/brand/mark.png" alt="" />
            <span>
              <BrandName />
              <small>AI API GATEWAY</small>
            </span>
          </a>
          <p>AI API gateway dengan harga Rupiah. Satu kunci untuk puluhan model AI.</p>
          <div className="lp-footer-social">
            {links.telegram ? (
              <a href={links.telegram} target="_blank" rel="noreferrer" aria-label="Telegram">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden>
                  <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212-.07-.062-.174-.041-.249-.024-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
                </svg>
              </a>
            ) : null}
            {links.x ? (
              <a href={links.x} target="_blank" rel="noreferrer" aria-label="X">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden>
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77z" />
                </svg>
              </a>
            ) : null}
          </div>
        </div>
        <div className="lp-footer-col">
          <span>Produk</span>
          <a href="/models">Model</a>
          <a href="/pricing">Harga</a>
          <a href="/status">Status</a>
        </div>
        <div className="lp-footer-col">
          <span>Developer</span>
          <a href="/docs">Dokumentasi</a>
          <a href="/playground">Playground</a>
          <a href="/developers">API Reference</a>
        </div>
        <div className="lp-footer-col">
          <span>Akun</span>
          <a href="/login">Masuk</a>
          <a href="/register">Daftar</a>
          <a href="/overview">Dashboard</a>
        </div>
      </div>
      <div className="lp-footer-base">
        <span>© {new Date().getFullYear()} tokenation.biz.id — semua harga dalam Rupiah.</span>
      </div>
    </footer>
  )
}

/* ——— Page ——— */

export function Landing() {
  const reduce = useReducedMotion()
  const [loggedIn, setLoggedIn] = useState(false)
  const [models, setModels] = useState<PublicModel[]>([])
  const [offers, setOffers] = useState<PublicOffers | null>(null)
  const [levels, setLevels] = useState<PublicLevel[]>([])
  const [promo, setPromo] = useState<PromoEvent | null>(null)
  const [plans, setPlans] = useState<PublicPlan[]>([])
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    captureReferralFromUrl()
  }, [])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    userApi
      .me()
      .then((data) => {
        setLoggedIn(Boolean(data.user))
      })
      .catch(() => setLoggedIn(false))

    fetch('/api/public/models')
      .then(async (res) => {
        if (!res.ok) return
        const data = (await res.json()) as { models?: PublicModel[] }
        setModels(Array.isArray(data.models) ? data.models : [])
      })
      .catch(() => undefined)

    fetch('/api/public/offers')
      .then(async (res) => (res.ok ? ((await res.json()) as PublicOffers) : null))
      .then((data) => {
        if (data) setOffers(data)
      })
      .catch(() => undefined)

    fetch('/api/public/levels')
      .then(async (res) => {
        if (!res.ok) return
        const data = (await res.json()) as { levels?: PublicLevel[] }
        setLevels(Array.isArray(data.levels) ? data.levels : [])
      })
      .catch(() => undefined)

    fetch('/api/public/promo-event')
      .then(async (res) => (res.ok ? ((await res.json()) as PromoEvent) : null))
      .then((data) => {
        if (data) setPromo(data)
      })
      .catch(() => undefined)

    fetch('/api/public/subscriptions')
      .then(async (res) => {
        if (!res.ok) return
        const data = (await res.json()) as { plans?: PublicPlan[] }
        setPlans(Array.isArray(data.plans) ? data.plans : [])
      })
      .catch(() => undefined)
  }, [])

  const freeModels = useMemo(
    () =>
      models.filter(
        (model) =>
          model.provider.toLowerCase() === 'free' ||
          model.id.startsWith('free/') ||
          model.id.startsWith('free-'),
      ),
    [models],
  )

  const activeCount = useMemo(() => models.filter((model) => model.dollarsPer1M > 0).length, [models])
  const exampleModelId = freeModels[0]?.id ?? 'free/model'
  const idrPerUsd = offers?.idrPerUsd ?? 19_000
  const freeQuota = offers?.freeDailyTokens ?? 10_000_000

  const heroVariants = reduce ? undefined : { hidden: {}, show: { transition: { staggerChildren: 0.1, delayChildren: 0.05 } } }
  const heroItem = reduce
    ? undefined
    : {
        hidden: { opacity: 0, y: 26 },
        show: { opacity: 1, y: 0, transition: { duration: 0.65, ease: EASE } },
      }

  return (
    <div className="lp">
      <div className="lp-atmosphere" aria-hidden>
        <div className="lp-orb lp-orb-a" />
        <div className="lp-orb lp-orb-b" />
        <div className="lp-orb lp-orb-c" />
      </div>

      <header className={`lp-header ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="lp-header-inner">
          <a href="/" className="lp-brand">
            <img src="/brand/mark.png" alt="" />
            <span>
              <BrandName />
              <small>AI API GATEWAY</small>
            </span>
          </a>
          <nav className="lp-nav" aria-label="Navigasi utama">
            <a href="/models">Model</a>
            <a href="#harga">Harga</a>
            <a href="/docs">Dokumentasi</a>
            <a href="/status">Status</a>
          </nav>
          <div className="lp-header-actions">
            {loggedIn ? (
              <a className="btn btn-primary" href="/overview">
                Buka dashboard
              </a>
            ) : (
              <>
                <a className="btn btn-ghost lp-btn-login" href="/login">
                  Masuk
                </a>
                <a className="btn btn-primary" href="/register">
                  Mulai gratis
                </a>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="lp-hero">
        <motion.div
          className="lp-hero-copy"
          variants={heroVariants}
          initial={reduce ? false : 'hidden'}
          animate="show"
        >
          <motion.span className="lp-hero-badge" variants={heroItem}>
            <span className="lp-hero-badge-dot" />
            Harga Rupiah · QRIS &amp; e-wallet
          </motion.span>
          <motion.h1 className="lp-hero-headline" variants={heroItem}>
            Semua model AI.
            <br />
            Satu kunci.
            <br />
            <span className="lp-grad-text">Bayar Rupiah.</span>
          </motion.h1>
          <motion.p className="lp-hero-desc" variants={heroItem}>
            GPT, Claude, Gemini, DeepSeek, dan {activeCount > 0 ? activeCount : '30+'} model AI
            lainnya lewat satu endpoint OpenAI-compatible. Bayar sesuai pemakaian, mulai dari
            Rp10.000.
          </motion.p>
          <motion.div className="lp-hero-cta" variants={heroItem}>
            <a
              className="btn btn-primary btn-lg lp-hero-btn-main"
              href={loggedIn ? '/overview' : '/register'}
            >
              {loggedIn ? 'Buka dashboard' : 'Mulai gratis'}
            </a>
            <a className="btn btn-secondary btn-lg" href="/models">
              Lihat katalog model
            </a>
          </motion.div>
          <motion.div className="lp-hero-checks" variants={heroItem}>
            <span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m4 12 5 5L20 6" />
              </svg>
              {quotaLabel(freeQuota)} token gratis tiap hari
            </span>
            <span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m4 12 5 5L20 6" />
              </svg>
              Setup di bawah 1 menit
            </span>
          </motion.div>
        </motion.div>

        <motion.div
          className="lp-hero-visual"
          initial={reduce ? false : { opacity: 0, y: 34 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.15, ease: EASE }}
        >
          <HeroConsole models={models} />
        </motion.div>
      </section>

      <ProviderBand activeCount={activeCount} />

      <FeatureGrid freeQuota={freeQuota} />

      <PlansSection plans={plans} idrPerUsd={idrPerUsd} loggedIn={loggedIn} />

      <FreeModelsSection freeModels={freeModels} offers={offers} />

      <PricePreviewSection models={models} offers={offers} />

      <BonusSection levels={levels} offers={offers} promo={promo} />

      <HowItWorksSection exampleModelId={exampleModelId} />

      <FaqSection />

      <FinalCtaSection loggedIn={loggedIn} />

      <LandingFooter />
    </div>
  )
}
