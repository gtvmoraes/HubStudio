import { useState, useMemo } from 'react'
import { motion } from 'framer-motion'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { dashFadeUp as fadeUp } from '../../../../styles/animations'
import { SkeletonBlock } from './CardSkeleton'
import AnimatedNumber from '../../../../components/AnimatedNumber/AnimatedNumber'
import { LuCalendarRange } from 'react-icons/lu'
import { buildEngagementSeries, rangeLabel, RANGE_OPTIONS, DEFAULT_RANGE } from '../../../../utils/engagementSeries'
import { formatNumber } from '../../../../utils/number'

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
  { key: 'publications', label: 'Publicações', color: '#38BDF8' },
]

// Números exatos (107.329), arredondados pro inteiro (média pode vir quebrada)
const fmtExact = (n) => formatNumber(Math.round(Number(n) || 0))

const PERIOD_WORD = { daily: 'dia', weekly: 'semana', monthly: 'mês' }

function MetricTooltip({ active, payload, color, metricLabel, deltaKey }) {
  if (!active || !payload?.length) return null
  const delta = deltaKey ? payload[0].payload[deltaKey] : null
  return (
    <div className="eng-tooltip">
      <span className="eng-tooltip__date">{payload[0].payload.fullDate}</span>
      <span className="eng-tooltip__value" style={{ color }}>
        <span className="eng-tooltip__dot" style={{ background: color }} />
        {metricLabel}: <strong>{payload[0].value == null ? 'Sem dados' : payload[0].value.toLocaleString('pt-BR')}</strong>
      </span>
      {delta != null && (
        <span className="eng-tooltip__date">
          {delta > 0 ? '+' : delta < 0 ? '−' : '±'}{Math.abs(delta).toLocaleString('pt-BR')} em relação ao ponto anterior
        </span>
      )}
    </div>
  )
}

export default function EngagementChart({ data: rawData, network, overviewLikes, period = 'all', granularity, onGranularityChange }) {
  const isLoading = rawData === undefined
  const [metricKey, setMetricKey] = useState('views')
  // Janela do gráfico, por agrupamento: Diário = mês atual, Semanal = 12
  // semanas, Mensal = o ano atual; "Ampliar" estende cada uma
  const [spans, setSpans] = useState(DEFAULT_RANGE)
  const span = spans[granularity] ?? DEFAULT_RANGE[granularity]
  const data = useMemo(
    () => {
      if (isLoading) return undefined
      // Seguidores como cotação: cada ponto é o total do momento, e o tooltip
      // mostra quanto ganhou/perdeu desde o ponto anterior com coleta
      let prev = null
      return buildEngagementSeries(rawData, { granularity, span }).map(d => {
        const followersDelta = d.followers != null && prev != null ? d.followers - prev : null
        if (d.followers != null) prev = d.followers
        return { ...d, followersDelta }
      })
    },
    [rawData, isLoading, granularity, span]
  )
  const isEmpty = !data || data.length === 0
  // Meses que ainda não chegaram (Mensal) não entram em média/pico
  const pastData = useMemo(() => (data ?? []).filter(d => !d.future), [data])

  // Pontos de seguidores com coleta (antes da primeira coleta o backend manda null)
  const followerPoints = useMemo(() => (data ?? []).filter(d => d.followers != null), [data])

  const totals = useMemo(() => {
    const acc = { views: 0, likes: 0, comments: 0, followers: null, publications: 0 }
    data?.forEach(d => {
      acc.views += d.views || 0
      acc.likes += d.likes || 0
      acc.comments += d.comments || 0
      acc.publications += d.publications || 0
    })
    if (followerPoints.length) acc.followers = followerPoints[followerPoints.length - 1].followers
    return acc
  }, [data, followerPoints])

  const dailyChanges = granularity === 'daily' && (network === 'tiktok' || data?.[0]?.dailyActivity === true)
  const changeMetric = dailyChanges && ['views', 'likes'].includes(metricKey)
  const changeKey = `${metricKey}Change`
  const measuredPoints = changeMetric ? data?.filter(d => d[changeKey] != null).length ?? 0 : 0
  const showPostLikes = changeMetric && metricKey === 'likes' && measuredPoints === 0 && totals.likes > 0
  const seriesKey = showPostLikes ? point => point.likes > 0 ? point.likes : null
    : changeMetric ? changeKey : metricKey
  const metric = METRICS.find(m => m.key === metricKey)
  const seriesLabel = changeMetric
    ? `Variação diária de ${metric.label.toLowerCase()}`
    : metric.label

  // Contexto que reconcilia o total (no card) com a escala do gráfico (por período)
  const stats = useMemo(() => {
    if (!data || data.length === 0) return null
    if (changeMetric) return null
    if (metric.level) {
      if (!followerPoints.length) return null
      return { change: followerPoints[followerPoints.length - 1].followers - followerPoints[0].followers }
    }
    const vals = pastData.map(d => d[metricKey] || 0)
    return {
      avg: vals.reduce((a, b) => a + b, 0) / vals.length,
      max: Math.max(...vals),
    }
  }, [data, pastData, metricKey, metric, followerPoints, changeMetric])

  return (
    <motion.div
      className="chart-card eng-chart"
      variants={fadeUp} initial="hidden" animate="visible" custom={5}
    >
      <div className="chart-card__header">
        <h3>Engajamento ao longo do tempo</h3>
        <div className="chart-card__period">
          {GRANULARITIES.map(g => (
            <button
              key={g.value}
              type="button"
              className={`chart-card__period-btn ${granularity === g.value ? 'chart-card__period-btn--active' : ''}`}
              onClick={() => onGranularityChange(g.value)}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      {/* Qual janela o gráfico mostra + opção de ampliar */}
      <div className="eng-range">
        <span className="eng-range__label">
          <LuCalendarRange size={14} />
          {rangeLabel(granularity, span)}
        </span>
        <div className="eng-range__zoom" role="group" aria-label="Ampliar intervalo do gráfico">
          <span>Ampliar</span>
          <div className="chart-card__period">
            {RANGE_OPTIONS[granularity].map(o => (
              <button
                key={o.value}
                type="button"
                aria-pressed={span === o.value}
                className={`chart-card__period-btn ${span === o.value ? 'chart-card__period-btn--active' : ''}`}
                onClick={() => setSpans(prev => ({ ...prev, [granularity]: o.value }))}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Seletor de métrica — funciona como legenda + resumo + filtro */}
      <div className="eng-metrics">
        {METRICS.map(m => {
          const showOverviewLikes = m.key === 'likes' && period === 'all' && overviewLikes != null
            && granularity === 'monthly' && span === 0
          const value = showOverviewLikes ? overviewLikes : totals[m.key]
          const caption = m.level ? 'atual'
            : showOverviewLikes ? 'total geral'
            : m.key === 'publications' ? 'no intervalo' : 'dos posts publicados no intervalo'
          return (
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
              {value == null ? '—' : <AnimatedNumber value={fmtExact(value)} />}
            </span>
            <span className="eng-metric__caption">{caption}</span>
          </button>
          )
        })}
      </div>

      {isLoading ? (
        <div style={{ paddingTop: 8 }}><SkeletonBlock height={232} /></div>
      ) : isEmpty ? (
        <div className="chart-card__empty">Sem dados neste intervalo. Tente ampliar.</div>
      ) : (
        <>
          {stats && metric.level && (
            <div className="eng-summary">
              <span className="eng-summary__dot" style={{ background: metric.color }} />
              Variação no período:
              <strong>{stats.change > 0 ? '+' : stats.change < 0 ? '−' : ''}{fmtExact(Math.abs(stats.change))}</strong>
              seguidores
            </div>
          )}
          {metric.level && !changeMetric && !followerPoints.length && (
            <div className="eng-summary">Ainda não há coleta de seguidores neste período.</div>
          )}
          {showPostLikes && (
            <div className="eng-summary">
              <span className="eng-summary__dot" style={{ background: metric.color }} />
              Curtidas acumuladas dos posts, na data de publicação · Variação diária aguardando coletas comparáveis
            </div>
          )}
          {changeMetric && !showPostLikes && (
            <div className="eng-summary">
              <span className="eng-summary__dot" style={{ background: metric.color }} />
              {seriesLabel} · {measuredPoints
                ? `${measuredPoints} de ${data.length} dias com dados comparáveis`
                : 'Aguardando coletas comparáveis. Consulte Publicações para ver os dias com posts.'}
            </div>
          )}
          {stats && !metric.level && (
            <div className="eng-summary">
              <span className="eng-summary__dot" style={{ background: metric.color }} />
              {metric.label} por {PERIOD_WORD[granularity]}{metricKey === 'publications' ? '' : ' de publicação'}:
              <strong><AnimatedNumber value={fmtExact(stats.avg)} /></strong> em média
              <span className="eng-summary__sep">·</span>
              pico de <strong><AnimatedNumber value={fmtExact(stats.max)} /></strong>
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
              tickFormatter={fmtExact}
              // Seguidores: escala a partir do menor valor, senão a curva fica achatada no topo
              domain={metric.level || (changeMetric && !showPostLikes) ? ['auto', 'auto'] : [0, 'auto']}
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              width={60}
            />
            <Tooltip
              filterNull={!changeMetric}
              content={<MetricTooltip color={metric.color} metricLabel={showPostLikes ? 'Curtidas acumuladas dos posts' : seriesLabel} deltaKey={metric.level ? 'followersDelta' : null} />}
              cursor={{ stroke: metric.color, strokeWidth: 1, strokeDasharray: '4 4' }}
            />
            <Area
              type={changeMetric || metric.level || metricKey === 'publications' ? 'linear' : 'monotone'}
              dataKey={seriesKey}
              // No modo de reserva só os pontos aparecem, e o Recharts só desenha os
              // pontos quando a animação da área termina: sem animação eles nunca somem
              isAnimationActive={!showPostLikes}
              stroke={metric.color}
              strokeWidth={showPostLikes ? 0 : 2.5}
              fill={showPostLikes ? 'none' : 'url(#engFill)'}
              dot={changeMetric || data.length === 1 ? { r: showPostLikes ? 4 : 2, strokeWidth: 0, fill: metric.color } : false}
              activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--color-card-bg)', fill: metric.color }}
            />
          </AreaChart>
          </ResponsiveContainer>
        </>
      )}
    </motion.div>
  )
}
