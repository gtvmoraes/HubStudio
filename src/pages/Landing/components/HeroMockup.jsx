import { motion } from 'framer-motion'
import {
  LuTrendingUp, LuBell, LuSparkles, LuLayoutDashboard, LuCalendarDays, LuFileText,
  LuUsers, LuSettings, LuEye, LuHeart, LuMessageCircle, LuPlus, LuClock,
} from 'react-icons/lu'
import { FaInstagram, FaTiktok, FaYoutube } from 'react-icons/fa'

// Miniatura do dashboard real (tema escuro, mesma estrutura do /dashboard):
// barra lateral, KPIs, gráfico de engajamento, melhor horário e próximos posts
// (estes em linha, pra janela ficar mais larga do que alta).
// Tudo em `em` a partir do font-size do .l-dash (que segue a largura do
// mockup via container query), então escala junto em qualquer breakpoint.

const NAV = [LuLayoutDashboard, LuCalendarDays, LuFileText, LuUsers, LuSettings]

const KPIS = [
  { Icon: LuUsers, label: 'Seguidores', value: '12.480', change: '+8%' },
  { Icon: LuEye, label: 'Visualizações', value: '98.213', change: '+21%' },
  { Icon: LuHeart, label: 'Curtidas', value: '16.812', change: '+12%' },
  { Icon: LuMessageCircle, label: 'Comentários', value: '1.634', change: '+5%' },
]

// Curva do gráfico (0–100, de baixo pra cima), um ponto por dia
const SERIES = [30, 42, 36, 55, 48, 62, 58, 74, 66, 80, 72, 88]
const W = 240
const H = 80
const pts = SERIES.map((v, i) => [(i / (SERIES.length - 1)) * W, H - (v / 100) * H])
const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
const area = `${line} L${W},${H} L0,${H} Z`

const HOURS = [35, 50, 42, 70, 100, 60]

const UPCOMING = [
  { Icon: FaInstagram, color: '#E1306C', label: 'Reels', time: 'Hoje · 18:00' },
  { Icon: FaTiktok, color: '#F8FAFC', label: 'Vídeo', time: 'Amanhã · 09:00' },
  { Icon: FaYoutube, color: '#FF3B3B', label: 'Short', time: 'Sex · 12:30' },
]

export default function HeroMockup() {
  return (
    <motion.div
      className="l-hero__visual"
      initial={{ opacity: 0, x: 60, y: 10 }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ duration: 0.9, delay: 0.25, ease: [0.4, 0, 0.2, 1] }}
    >
      <div className="l-mockup" aria-hidden="true">
        <div className="l-mockup__bar">
          <div className="l-mockup__dots">
            <span style={{ background: '#FF5F57' }} />
            <span style={{ background: '#FFBD2E' }} />
            <span style={{ background: '#28CA42' }} />
          </div>
          <span className="l-mockup__title">HubStudio — Dashboard</span>
        </div>

        <div className="l-dash">
          <aside className="l-dash__side">
            <span className="l-dash__logo">H</span>
            {NAV.map((Icon, i) => (
              <span key={i} className={`l-dash__nav${i === 0 ? ' is-active' : ''}`}><Icon /></span>
            ))}
          </aside>

          <div className="l-dash__main">
            <div className="l-dash__head">
              <div>
                <strong>Bom dia! 👋</strong>
                <span>Seus resultados dos últimos 30 dias</span>
              </div>
              <span className="l-dash__new"><LuPlus /> Novo post</span>
            </div>

            <div className="l-dash__kpis">
              {KPIS.map(({ Icon, label, value, change }) => (
                <div key={label} className="l-dash__kpi">
                  <div className="l-dash__kpi-top">
                    <span className="l-dash__kpi-icon"><Icon /></span>
                    <em>{change}</em>
                  </div>
                  <span className="l-dash__kpi-label">{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>

            <div className="l-dash__row">
              <div className="l-dash__card l-dash__chart">
                <div className="l-dash__card-head">
                  <strong>Engajamento</strong>
                  <span className="l-dash__seg"><i className="is-on">Diário</i><i>Semanal</i></span>
                </div>
                <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="l-dash-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7C5FE8" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="#7C5FE8" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[0.25, 0.5, 0.75].map(f => (
                    <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} className="l-dash__grid" />
                  ))}
                  <path d={area} fill="url(#l-dash-grad)" />
                  <motion.path
                    d={line}
                    fill="none"
                    stroke="#9E8CFF"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ delay: 0.7, duration: 1.2, ease: 'easeOut' }}
                  />
                </svg>
              </div>

              <div className="l-dash__card l-dash__best">
                <span className="l-dash__best-label"><LuClock /> Melhor horário</span>
                <strong>Qua · 18h</strong>
                <div className="l-dash__hours">
                  {HOURS.map((h, i) => (
                    <motion.i
                      key={i}
                      className={h === 100 ? 'is-top' : ''}
                      style={{ height: `${h}%` }}
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ delay: 0.8 + i * 0.06, duration: 0.4, ease: 'easeOut' }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="l-dash__upcoming">
              {UPCOMING.map(({ Icon, color, time, label }, i) => (
                <div key={i} className="l-dash__card l-dash__post">
                  <span className="l-dash__post-net" style={{ '--net': color }}><Icon /></span>
                  <span className="l-dash__post-text">
                    <strong>{label}</strong>
                    <span>{time}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <motion.div
        className="l-float l-float--1"
        animate={{ y: [0, -10, 0] }}
        transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
      >
        <div className="l-float__icon"><LuTrendingUp /></div>
        <div>
          <strong>+127%</strong>
          <span>engajamento</span>
        </div>
      </motion.div>

      <motion.div
        className="l-float l-float--2"
        animate={{ y: [0, 10, 0] }}
        transition={{ repeat: Infinity, duration: 4, ease: 'easeInOut' }}
      >
        <div className="l-float__icon"><LuBell /></div>
        <div>
          <strong>Post agendado</strong>
          <span>amanhã, 09:00</span>
        </div>
      </motion.div>

      <motion.div
        className="l-float l-float--3"
        animate={{ y: [0, -8, 0] }}
        transition={{ repeat: Infinity, duration: 3.5, ease: 'easeInOut' }}
      >
        <div className="l-float__icon"><LuSparkles /></div>
        <div>
          <strong>IA sugeriu</strong>
          <span>5 hashtags</span>
        </div>
      </motion.div>
    </motion.div>
  )
}
