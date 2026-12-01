import { useState, useMemo } from 'react'
import { motion } from 'framer-motion'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { dashFadeUp as fadeUp } from '../../../../styles/animations'
import { SkeletonBlock } from './CardSkeleton'
import AnimatedNumber from '../../../../components/AnimatedNumber/AnimatedNumber'
import { allowedGranularities, buildEngagementSeries } from '../../../../utils/engagementSeries'

const GRANULARITIES = [
  { label: 'Diário',  value: 'daily' },
  { label: 'Semanal', value: 'weekly' },
  { label: 'Mensal',  value: 'monthly' },
]

const METRICS = [
  { key: 'views',    label: 'Visualizações', color: '#4F35E8' },
  { key: 'likes',    label: 'Curtidas',      color: '#E84FA5' },
  { key: 'comments', label: 'Comentários',   color: '#10B981' },
  // Seguidores é um nível (total naquele momento), não soma do intervalo:
  // o card mostra o valor atual e o resumo mostra a variação no período
  { key: 'followers', label: 'Seguidores',   color: '#F59E0B', level: true },
]

const fmtCompact = (n) => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`
  return `${Math.round(n)}`
}

const PERIOD_WORD = { daily: 'dia', weekly: 'semana', monthly: 'mês' }

function MetricTooltip({ active, payload, color, metricLabel }) {
  if (!active || !payload?.length) return null
  return (
    <div className="eng-tooltip">
      <span className="eng-tooltip__date">{payload[0].payload.fullDate}</span>
      <span className="eng-tooltip__value" style={{ color }}>
        <span className="eng-tooltip__dot" style={{ background: color }} />
        {metricLabel}: <strong>{payload[0].value == null ? '—' : payload[0].value.toLocaleString('pt-BR')}</strong>
      </span>
    </div>
  )
}

export default function EngagementChart({ data: rawData, period = 'all', granularity, onGranularityChange }) {
  const isLoading = rawData === undefined
  const [metricKey, setMetricKey] = useState('views')
  // Em "Geral" corta os anos de buckets zerados antes da primeira atividade
  const data = useMemo(
    () => (isLoading ? undefined : buildEngagementSeries(rawData, { period, granularity })),
    [rawData, isLoading, period, granularity]
  )
  const isEmpty = !data || data.length === 0
  const allowed = allowedGranularities(period)

  // Pontos de seguidores com coleta (antes da primeira coleta o backend manda null)
  const followerPoints = useMemo(() => (data ?? []).filter(d => d.followers != null), [data])

  const totals = useMemo(() => {
    const acc = { views: 0, likes: 0, comments: 0, followers: null }
    data?.forEach(d => {
      acc.views += d.views || 0
      acc.likes += d.likes || 0
      acc.comments += d.comments || 0
    })
    if (followerPoints.length) acc.followers = followerPoints[followerPoints.length - 1].followers
    return acc
  }, [data, followerPoints])

  const metric = METRICS.find(m => m.key === metricKey)

  // Contexto que reconcilia o total (no card) com a escala do gráfico (por período)
  const stats = useMemo(() => {
    if (!data || data.length === 0) return null
    if (metric.level) {
      if (!followerPoints.length) return null
      return { change: followerPoints[followerPoints.length - 1].followers - followerPoints[0].followers }
    }
    const vals = data.map(d => d[metricKey] || 0)
    return {
      avg: vals.reduce((a, b) => a + b, 0) / vals.length,
      max: Math.max(...vals),
    }
  }, [data, metricKey, metric, followerPoints])

  return (
    <motion.div
      className="chart-card eng-chart"
      variants={fadeUp} initial="hidden" animate="visible" custom={5}
    >
      <div className="chart-card__header">
        <h3>Engajamento ao longo do tempo</h3>
        <div className="chart-card__period">
          {GRANULARITIES.map(g => {
            const disabled = !allowed.includes(g.value)
            return (
            <button
              key={g.value}
              type="button"
              disabled={disabled}
              title={disabled ? 'Escolha um período maior no topo para ver assim' : undefined}
              className={`chart-card__period-btn ${granularity === g.value ? 'chart-card__period-btn--active' : ''}`}
              onClick={() => onGranularityChange(g.value)}
            >
              {g.label}
            </button>
            )
          })}
        </div>
      </div>

      {/* Seletor de métrica — funciona como legenda + resumo + filtro */}
      <div className="eng-metrics">
        {METRICS.map(m => (
          <button
            key={m.key}
            type="button"
            className={`eng-metric ${metricKey === m.key ? 'eng-metric--active' : ''}`}
            style={{ '--metric': m.color }}
            onClick={() => setMetricKey(m.key)}
          >
            <span className="eng-metric__top">
              <span className="eng-metric__dot" style={{ background: m.color }} />
              {m.label}
            </span>
            <span className="eng-metric__value">
              {totals[m.key] == null ? '—' : <AnimatedNumber value={fmtCompact(totals[m.key])} />}
            </span>
            <span className="eng-metric__caption">{m.level ? 'atual' : 'total no período'}</span>
          </button>
        ))}
      </div>

      {isLoading ? (
        <div style={{ paddingTop: 8 }}><SkeletonBlock height={232} /></div>
      ) : isEmpty ? (
        <div className="chart-card__empty">Sem dados para o período selecionado.</div>
      ) : (
        <>
          {stats && metric.level && (
            <div className="eng-summary">
              <span className="eng-summary__dot" style={{ background: metric.color }} />
              Variação no período:
              <strong>{stats.change > 0 ? '+' : stats.change < 0 ? '−' : ''}{fmtCompact(Math.abs(stats.change))}</strong>
              seguidores
            </div>
          )}
          {metric.level && !followerPoints.length && (
            <div className="eng-summary">Ainda não há coleta de seguidores neste período.</div>
          )}
          {stats && !metric.level && (
            <div className="eng-summary">
              <span className="eng-summary__dot" style={{ background: metric.color }} />
              {metric.label} por {PERIOD_WORD[granularity]}:
              <strong><AnimatedNumber value={fmtCompact(stats.avg)} /></strong> em média
              <span className="eng-summary__sep">·</span>
              pico de <strong><AnimatedNumber value={fmtCompact(stats.max)} /></strong>
            </div>
          )}
          <ResponsiveContainer width="100%" height={210}>
          <AreaChart data={data} margin={{ top: 10, right: 6, left: -16, bottom: 0 }}>
            <defs>
              <linearGradient id="engFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor={metric.color} stopOpacity={0.28} />
                <stop offset="100%" stopColor={metric.color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="var(--color-border)" />
            <XAxis
              dataKey="tick"
              tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={28}
              dy={6}
            />
            <YAxis
              tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
              tickFormatter={fmtCompact}
              // Seguidores: escala a partir do menor valor, senão a curva fica achatada no topo
              domain={metric.level ? ['auto', 'auto'] : [0, 'auto']}
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              width={48}
            />
            <Tooltip
              content={<MetricTooltip color={metric.color} metricLabel={metric.label} />}
              cursor={{ stroke: metric.color, strokeWidth: 1, strokeDasharray: '4 4' }}
            />
            <Area
              type="monotone"
              dataKey={metricKey}
              stroke={metric.color}
              strokeWidth={2.5}
              fill="url(#engFill)"
              dot={false}
              activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--color-card-bg)', fill: metric.color }}
            />
          </AreaChart>
          </ResponsiveContainer>
        </>
      )}
    </motion.div>
  )
}
