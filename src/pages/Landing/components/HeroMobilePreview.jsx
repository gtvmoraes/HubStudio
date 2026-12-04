import { motion } from 'framer-motion'
import { LuCalendarClock, LuTrendingUp, LuSparkles } from 'react-icons/lu'
import { FaInstagram, FaTiktok, FaYoutube, FaFacebookF, FaLinkedinIn } from 'react-icons/fa'

// Visual compacto do hero no celular: o HeroMockup (dashboard inteiro) some
// abaixo de 1024px, então aqui vai um cartão de "post agendado" + mini métricas.
const NETWORKS = [
  { Icon: FaInstagram, color: '#E1306C' },
  { Icon: FaTiktok, color: '#111' },
  { Icon: FaYoutube, color: '#FF0000' },
]
const BARS = [38, 52, 44, 66, 58, 80, 72]

export default function HeroMobilePreview() {
  return (
    <motion.div
      className="l-hero-m"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.35 }}
      aria-hidden="true"
    >
      <div className="l-hero-m__card">
        <div className="l-hero-m__head">
          <span className="l-hero-m__icon"><LuCalendarClock /></span>
          <div className="l-hero-m__title">
            <strong>Post agendado</strong>
            <span>Hoje · 18:00</span>
          </div>
          <span className="l-hero-m__pill">Agendado</span>
        </div>
        <div className="l-hero-m__nets">
          {NETWORKS.map(({ Icon, color }, i) => (
            <span key={i} className="l-hero-m__net" style={{ '--net': color }}><Icon /></span>
          ))}
          <span className="l-hero-m__more">3 redes</span>
        </div>
        <div className="l-hero-m__chart">
          <div className="l-hero-m__chart-label">
            <span>Engajamento</span>
            <em><LuTrendingUp /> +24%</em>
          </div>
          <div className="l-hero-m__bars">
            {BARS.map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}
          </div>
        </div>
      </div>

      <div className="l-hero-m__tip">
        <LuSparkles />
        <span><strong>Dica da IA:</strong> seu melhor horário é 18h</span>
      </div>
    </motion.div>
  )
}

export const HERO_NETWORKS = [FaInstagram, FaTiktok, FaYoutube, FaFacebookF, FaLinkedinIn]
