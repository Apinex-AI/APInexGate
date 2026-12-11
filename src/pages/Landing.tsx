import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { PROVIDER_ORDER } from '../../shared/providers'
import { officialPriceForModel } from '../../shared/officialPrices'
import { providerSlug } from '../lib/providerStyle'

import { ProviderIcon } from '../components/ProviderIcon'
import { userApi } from '../auth/userApi'
import { captureReferralFromUrl } from '../auth/referral'
import { useSiteLinks } from '../lib/siteLinks'
import { apiOrigin } from '../lib/brand'
import { formatIdr, formatIdrCompact } from '../lib/currency'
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

function cheaperTimes(official: number, ours: number) {
  if (!(official > 0) || !(ours > 0) || official <= ours) return null
  const times = official / ours
  return times >= 10 ? Math.round(times) : Math.round(times * 10) / 10
}

function GatewayControlDeck({ models }: { models: PublicModel[] }) {
  const [modelOpen, setModelOpen] = useState(false)
  const [modelSearch, setModelSearch] = useState('')
  const modelPickRef = useRef<HTMLDivElement>(null)

  // Paid models only (strictly NO Free models)
  const options = useMemo(
    () =>
      models.filter(
        (model) =>
          model.provider !== 'Free' &&
          !model.id.startsWith('free/') &&
          Number(model.dollarsPer1M) > 0,
      ),
    [models],
  )
  const [modelId, setModelId] = useState('claude-opus-5.5')
  const [millions, setMillions] = useState(10)
  const filteredOptions = useMemo(() => {
    const list = options.length > 0 ? options : FALLBACK_PAID_MODELS
    const q = modelSearch.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q),
    )
  }, [options, modelSearch])

  const selected = options.find((model) => model.id === modelId) ?? FALLBACK_PAID_MODELS.find((m) => m.id === modelId) ?? options[0] ?? FALLBACK_PAID_MODELS[0]

  useEffect(() => {
    const list = options.length > 0 ? options : FALLBACK_PAID_MODELS
    if (!selected && list[0]) setModelId(list[0].id)
  }, [options, selected])

  useEffect(() => {
    if (!modelOpen) return
    function handleOutside(event: Event) {
      if (modelPickRef.current && !modelPickRef.current.contains(event.target as Node)) {
        setModelOpen(false)
        setModelSearch('')
      }
    }
    document.addEventListener('pointerdown', handleOutside)
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('touchstart', handleOutside)
    return () => {
      document.removeEventListener('pointerdown', handleOutside)
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('touchstart', handleOutside)
    }
  }, [modelOpen])

  const official = selected ? officialPriceForModel(selected.id) : null
  const selectedInput = selected ? Number(selected.inputDollarsPer1M ?? selected.dollarsPer1M) || 0 : 0
  const selectedOutput = selected ? Number(selected.outputDollarsPer1M ?? selected.dollarsPer1M) || selectedInput : 0
  const oursInput = selectedInput * millions
  const oursOutput = selectedOutput * millions
  const oursTotal = (oursInput + oursOutput) / 2
  const officialInput = official
    ? official.inputPer1M * millions
    : oursTotal * 1.5
  const officialOutput = official
    ? official.outputPer1M * millions
    : oursTotal * 3.5
  const officialAvg = (officialInput + officialOutput) / 2
  const savingsMult = cheaperTimes(officialAvg, oursTotal)
  const savingsPercent = officialAvg > 0 && oursTotal < officialAvg
    ? Math.round(((officialAvg - oursTotal) / officialAvg) * 100)
    : 0

  return (
    <div className="lp-console-card">
      {/* Window Titlebar */}
      <div className="lp-console-bar">
        <div className="lp-console-dots" aria-hidden>
          <span className="dot dot-red" />
          <span className="dot dot-amber" />
          <span className="dot dot-green" />
        </div>
        <div className="lp-console-host">
          <span className="live-pulse-dot" />
          <span>{apiOrigin().replace(/^https?:\/\//, '')} · 99.99%</span>
        </div>
      </div>

      <div className="lp-console-body">
        {/* Controls: Custom Model Picker & Volume Slider */}
        <div className="lp-deck-controls">
          <div className="lp-deck-field has-model-picker" ref={modelPickRef}>
            <label className="lp-deck-label">Target Model</label>
            <div className="lp-model-picker-wrap">
              <button
                type="button"
                className="lp-model-btn"
                onClick={() => setModelOpen((o) => !o)}
              >
                {selected ? (
                  <span className="lp-model-btn-lead">
                    <ProviderIcon provider={selected.provider} modelId={selected.id} size={18} />
                    <span className="lp-model-btn-name">{selected.name}</span>
                  </span>
                ) : (
                  <span>Select model</span>
                )}
                <div className="lp-model-btn-meta">
                  {selected ? (
                    <span className="lp-model-price-badge">
                      {formatIdrCompact(selectedInput)} / {formatIdrCompact(selectedOutput)}
                    </span>
                  ) : null}
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className={`lp-chevron ${modelOpen ? 'is-open' : ''}`}>
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>
              </button>

              {modelOpen && (
                <div className="lp-model-dropdown">
                  <div className="lp-model-dropdown-head">
                    <span>Available Models</span>
                    <span className="lp-model-count">{filteredOptions.length} models</span>
                  </div>
                  <div className="lp-model-search-wrap">
                    <input
                      type="text"
                      placeholder="Search model or provider…"
                      value={modelSearch}
                      onChange={(e) => setModelSearch(e.target.value)}
                      className="lp-model-search-input"
                    />
                  </div>
                  <div className="lp-model-list">
                    {filteredOptions.map((m) => {
                      const isSelected = selected?.id === m.id
                      return (
                        <button
                          key={m.id}
                          type="button"
                          className={`lp-model-item ${isSelected ? 'is-active' : ''}`}
                          onClick={() => {
                            setModelId(m.id)
                            setModelOpen(false)
                            setModelSearch('')
                          }}
                        >
                          <div className="lp-model-item-lead">
                            <span className="lp-model-icon">
                              <ProviderIcon provider={m.provider} modelId={m.id} size={18} />
                            </span>
                            <div className="lp-model-item-text">
                              <span className="lp-model-title">{m.name}</span>
                              <code className="lp-model-code">{m.id}</code>
                            </div>
                          </div>
                          <span className="lp-model-cost">
                            {formatIdrCompact(Number(m.inputDollarsPer1M ?? m.dollarsPer1M) || 0)} / {formatIdrCompact(Number(m.outputDollarsPer1M ?? m.dollarsPer1M) || Number(m.inputDollarsPer1M ?? m.dollarsPer1M) || 0)}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="lp-deck-field has-volume">
            <div className="lp-deck-vol-label">
              <span>Volume</span>
              <strong>{millions}M Tokens</strong>
            </div>
            <input
              type="range"
              min={1}
              max={100}
              step={1}
              value={millions}
              onChange={(e) => setMillions(Number(e.target.value))}
              className="lp-deck-slider"
              style={{
                background: `linear-gradient(to right, #2f6bff 0%, #ffb020 ${millions}%, rgba(255, 255, 255, 0.08) ${millions}%, rgba(255, 255, 255, 0.08) 100%)`,
              }}
            />
            <div className="lp-deck-preset-pills">
              {[5, 10, 25, 50, 100].map((v) => (
                <button
                  key={v}
                  type="button"
                  className={`lp-deck-pill ${millions === v ? 'is-active' : ''}`}
                  onClick={() => setMillions(v)}
                >
                  {v}M
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Pricing Comparison Duel Display */}
        <div className="lp-comparison-duel">
          <div className="lp-duel-card lp-duel-official">
            <div className="lp-duel-header">
              <span className="lp-duel-tag">Direct Vendor</span>
              <small>Official list price</small>
            </div>
            <div className="lp-duel-split-grid">
              <div className="lp-split-box">
                <span className="lp-split-name">Input</span>
                <strong className="lp-split-num">{formatSpend(officialInput)}</strong>
              </div>
              <div className="lp-split-divider" />
              <div className="lp-split-box">
                <span className="lp-split-name">Output</span>
                <strong className="lp-split-num">{formatSpend(officialOutput)}</strong>
              </div>
            </div>
          </div>

          <div className="lp-duel-card lp-duel-ours">
            <div className="lp-duel-header">
              <span className="lp-duel-tag is-ours"><BrandName /> Gateway</span>
              {savingsMult ? (
                <span className="lp-savings-badge">
                  {savingsMult}× cheaper
                </span>
              ) : null}
            </div>
            <div className="lp-duel-amount is-ours">
              <strong>{formatSpend(oursTotal)}</strong>
              {savingsPercent > 0 ? (
                <small className="lp-percent-badge">-{savingsPercent}%</small>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Modern Providers Ribbon */}
      <div className="lp-deck-providers-bar">
        <span className="lp-deck-prov-title">Upstream:</span>
        <div className="lp-deck-prov-list">
          {LANDING_PROVIDERS.map((name) => (
            <span key={name} className={`lp-deck-chip lp-deck-chip-${providerSlug(name)}`}>
              <ProviderIcon provider={name} size={15} />
              <span>{name}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

function Reveal({
  children,
  className,
  id,
}: {
  children: ReactNode
  className?: string
  id?: string
}) {
  const reduce = useReducedMotion()
  return (
    <motion.section
      id={id}
      className={className}
      initial={reduce ? false : { opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.section>
  )
}

function quotaLabel(tokens: number) {
  if (tokens > 0 && tokens % 1_000_000 === 0) return `${tokens / 1_000_000} juta`
  return formatTokenCount(tokens)
}

function rupiah(idr: number) {
  return `Rp${Math.round(idr).toLocaleString('id-ID')}`
}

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
      <div className="lp-section-head">
        <span className="lp-kicker">Gratis dulu</span>
        <h2>
          Kuota AI gratis <span className="lp-hero-gradient-text">setiap hari</span>.
          <br />
          Tanpa kartu kredit.
        </h2>
        <p>
          Daftar pakai Google, buat satu API key, dan langsung akses model berlabel{' '}
          <strong>Free</strong> dengan kuota harian {quotaLabel(quota)} token. Reset otomatis setiap
          00:00 UTC — cukup untuk belajar, eksperimen prompt, dan prototipe aplikasi.
        </p>
      </div>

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
                {model.contextWindow ? (
                  <small>{model.contextWindow}</small>
                ) : null}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="lp-section-actions">
        <a className="btn btn-primary btn-lg" href="/register">
          Klaim kuota gratis
        </a>
        <a className="btn btn-secondary btn-lg" href="/models">
          Lihat semua model
        </a>
      </div>

      <p className="lp-fineprint">
        Kuota dihitung dari token input + output dikali faktor level akun: Level 1 = 3×, Level 5 =
        1×. Makin tinggi level, makin lama kuota bertahan. Top-up berbayar mulai {rupiah(minTopup)}.
      </p>
    </Reveal>
  )
}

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
  const bestPromo = promoLive
    ? Math.max(...(promo?.models ?? []).map((model) => model.discountPct))
    : 0

  return (
    <Reveal className="lp-section lp-bonus">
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
            ⚡
          </span>
          <h3>Level akun</h3>
          <p>Akumulasi top-up menaikkan level dan menurunkan faktor pemakaian model gratis.</p>
          <ul className="lp-level-list">
            {(levels.length > 0 ? levels : [
              { level: 1, topupUsd: 0, weight: 3 },
              { level: 2, topupUsd: 20, weight: 2.5 },
              { level: 3, topupUsd: 50, weight: 2 },
              { level: 4, topupUsd: 100, weight: 1.5 },
              { level: 5, topupUsd: 200, weight: 1 },
            ]).map((level) => (
              <li key={level.level}>
                <span>
                  L{level.level}
                  {level.topupUsd > 0 ? <small> · top-up ${level.topupUsd}</small> : <small> · otomatis</small>}
                </span>
                <strong>{level.weight}×</strong>
              </li>
            ))}
          </ul>
          <p className="lp-bonus-foot">Faktor 1× berarti kuota gratis bertahan paling lama.</p>
        </article>

        <article className="lp-bonus-card">
          <span className="lp-bonus-icon" aria-hidden>
            🤝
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
            🎁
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
            💸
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

function HowItWorksSection({ exampleModelId }: { exampleModelId: string }) {
  return (
    <Reveal className="lp-section lp-how">
      <div className="lp-section-head">
        <span className="lp-kicker">Tiga langkah</span>
        <h2>Dari daftar sampai request pertama, di bawah satu menit.</h2>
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
    "messages": [{ "role": "user", "content": "Halo!" }]
  }'`}</code>
      </pre>
      <p className="lp-fineprint">
        Untuk Claude Code gunakan <code>ANTHROPIC_BASE_URL={apiOrigin()}</code> tanpa{' '}
        <code>/v1</code>. Panduan lengkap ada di <a href="/docs">dokumentasi</a>.
      </p>
    </Reveal>
  )
}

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
  return (
    <Reveal className="lp-section lp-faq">
      <div className="lp-section-head">
        <span className="lp-kicker">FAQ</span>
        <h2>Pertanyaan yang sering muncul.</h2>
      </div>
      <div className="lp-faq-list">
        {FAQ_ITEMS.map((item) => (
          <details key={item.q} className="lp-faq-item">
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </Reveal>
  )
}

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
      <div className="lp-section-head">
        <span className="lp-kicker">Harga transparan</span>
        <h2>
          Bayar per token, <span className="lp-hero-gradient-text">dalam Rupiah</span>.
        </h2>
        <p>
          Enam model berbayar termurah saat ini. Kurs tetap {rupiah(idrPerUsd)} per USD dan harga
          per 1 juta token ditampilkan langsung, tanpa biaya langganan.
        </p>
      </div>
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
                    {row.name}
                    <small>{row.provider}</small>
                  </span>
                </td>
                <td className="lp-price-num">{rupiah(row.input)}</td>
                <td className="lp-price-num">{rupiah(row.output)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="lp-fineprint">
        Model berlabel Free tetap Rp0 dengan kuota gratis harian. Harga mengikuti katalog terbaru di
        halaman harga.
      </p>
      <div className="lp-section-actions">
        <a className="btn btn-secondary btn-lg" href="/pricing">
          Lihat semua model &amp; harga
        </a>
      </div>
    </Reveal>
  )
}

function FinalCtaSection() {  return (
    <Reveal className="lp-final">
      <div className="lp-final-inner">
        <span className="lp-kicker">Siap mulai?</span>
        <h2>
          Kuota gratis hari ini <span className="lp-hero-gradient-text">hangus kalau tidak dipakai</span>.
        </h2>
        <p>Daftar sekali, dapat API key, dan coba model gratis sekarang juga.</p>
        <div className="lp-section-actions">
          <a className="btn btn-primary btn-lg" href="/register">
            Daftar gratis
          </a>
          <a className="btn btn-secondary btn-lg" href="/pricing">
            Lihat harga
          </a>
        </div>
      </div>
    </Reveal>
  )
}

export function Landing() {
  const reduce = useReducedMotion()
  const [loggedIn, setLoggedIn] = useState(false)
  const [models, setModels] = useState<PublicModel[]>([])
  const [offers, setOffers] = useState<PublicOffers | null>(null)
  const [levels, setLevels] = useState<PublicLevel[]>([])
  const [promo, setPromo] = useState<PromoEvent | null>(null)
  const links = useSiteLinks()

  useEffect(() => {
    captureReferralFromUrl()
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

  const exampleModelId = freeModels[0]?.id ?? 'free/model'

  return (
    <div className="lp">
      {/* Cybernetic Atmosphere */}
      <div className="lp-atmosphere" aria-hidden>
        <div className="lp-orb lp-orb-a" />
        <div className="lp-orb lp-orb-b" />
        <div className="lp-grid" />
      </div>

      {/* Header */}
      <header className="lp-header">
        <div className="lp-header-inner">
          <a href="/" className="lp-brand">
            <img src="/brand/mark.png" alt="" />
            <span><BrandName /></span>
          </a>
          <nav className="lp-nav">
            <a href="#gratis">Gratis</a>
            <a href="/models">Model</a>
            <a href="#harga">Harga</a>
            <a href="/docs">Dokumentasi</a>
            <a href="/status">Status</a>

          </nav>
          <div className="lp-header-actions">
            <div className="lp-social" aria-label="Community">
              {links.telegram ? (
              <a
                className="lp-social-btn lp-social-tg"
                href={links.telegram}
                target="_blank"
                rel="noreferrer"
                aria-label="Telegram"
                title="Telegram"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden>
                  <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212-.07-.062-.174-.041-.249-.024-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
                </svg>
              </a>
              ) : null}
              {links.x ? (
              <a
                className="lp-social-btn lp-social-x"
                href={links.x}
                target="_blank"
                rel="noreferrer"
                aria-label="Follow on X"
                title="X"
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden>
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77z" />
                </svg>
              </a>
              ) : null}
            </div>
            {loggedIn ? (
              <a className="btn btn-primary" href="/overview">
                Open dashboard
              </a>
            ) : (
              <>
                <a className="btn btn-ghost lp-btn-login" href="/login">
                  Masuk
                </a>
                <a className="btn btn-primary" href="/register">
                  Daftar
                </a>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Single-Screen Main Section */}
      <section className="lp-hero">
        <div className="lp-hero-glow" aria-hidden />

        <motion.div
          className="lp-hero-copy"
          initial={reduce ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <h1 className="lp-hero-headline">
            Semua Model AI. <br />
            <span className="lp-hero-gradient-text">Satu Saldo.</span>
          </h1>

          <p className="lp-hero-desc">
            Satu API key untuk GPT, Claude, Gemini, DeepSeek, Grok, dan model AI lainnya. Harga dalam
            Rupiah, kuota gratis harian, hingga 10× lebih hemat dari harga resmi.
          </p>

          <div className="lp-metric-pill">
            <span className="lp-metric-dot" />
            <span className="lp-metric-label">Mulai dari</span>
            <strong className="lp-metric-num">Rp0</strong>
            <span className="lp-metric-unit">/ 1 juta token</span>
          </div>

          <div className="lp-hero-cta">
            <a className="btn btn-primary btn-lg lp-hero-btn-main" href={loggedIn ? '/overview' : '/register'}>
              {loggedIn ? 'Buka dashboard' : 'Ambil API key gratis'}
            </a>
            <a className="btn btn-secondary btn-lg" href="/models">
              Jelajahi model
            </a>
          </div>
        </motion.div>

        <motion.div
          className="lp-hero-visual"
          initial={reduce ? false : { opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        >
          <GatewayControlDeck models={models} />
        </motion.div>
      </section>

      <FreeModelsSection freeModels={freeModels} offers={offers} />
      <BonusSection levels={levels} offers={offers} promo={promo} />
      <PricePreviewSection models={models} offers={offers} />
      <HowItWorksSection exampleModelId={exampleModelId} />
      <FaqSection />
      <FinalCtaSection />
    </div>
  )
}
