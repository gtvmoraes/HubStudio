import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  LuArrowRight, LuChevronDown, LuCalendarClock, LuSend, LuImage, LuSparkles, LuHeart,
} from 'react-icons/lu'
import { FaInstagram, FaTiktok, FaYoutube, FaFacebookF, FaLinkedinIn } from 'react-icons/fa'
import { PLANS, fadeUp } from '../data'

// Hero exclusivo do celular (≤768px). No desktop quem aparece é o conteúdo +
// HeroMockup de sempre; aqui o mockup do dashboard dá lugar a uma miniatura do
// criador de posts, que cabe na largura do telefone.
const NETWORKS = [
  { Icon: FaInstagram, bg: 'linear-gradient(45deg,#F58529,#DD2A7B 50%,#8134AF)' },
  { Icon: FaTiktok, bg: '#111' },
  { Icon: FaYoutube, bg: '#FF0000' },
  { Icon: FaFacebookF, bg: '#1877F2' },
  { Icon: FaLinkedinIn, bg: '#0A66C2' },
]

const freePlan = PLANS.find(p => p.monthly === 0)

function scrollToSteps(e) {
  e.preventDefault()
  document.getElementById('sobre')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

export default function HeroMobile() {
  const navigate = useNavigate()
  return (
    <motion.div
      className="l-hm"
      initial="hidden"
      animate="visible"
      variants={{ visible: { transition: { staggerChildren: 0.08 } } }}
    >
      <motion.h1 variants={fadeUp} className="l-hm__title">
        Agende posts para todas as suas redes{' '}
        <span className="l-hero__highlight">em um só lugar.</span>
      </motion.h1>

      {/* Miniatura do Composer */}
      <motion.div variants={fadeUp} className="l-hm__mock" aria-hidden="true">
        <div className="l-hm__nets">
          <span className="l-hm__nets-label">Selecione as redes</span>
          <div className="l-hm__nets-row">
            {NETWORKS.map(({ Icon, bg }, i) => (
              <span key={i} className="l-hm__net" style={{ background: bg }}><Icon /></span>
            ))}
          </div>
        </div>

        <div className="l-hm__window">
          <div className="l-hm__form">
            <span className="l-hm__label">Texto do post</span>
            <div className="l-hm__text">
              <i style={{ width: '92%' }} /><i style={{ width: '78%' }} /><i style={{ width: '55%' }} />
              <span className="l-hm__ai"><LuSparkles /> Legenda com IA</span>
            </div>
            <span className="l-hm__label">Mídia</span>
            <div className="l-hm__media">
              <span><LuImage /></span><span><LuImage /></span>
            </div>
            <span className="l-hm__label">Data e horário</span>
            <div className="l-hm__date"><LuCalendarClock /> Sex, 12 · 18:00</div>
          </div>

          <div className="l-hm__phone">
            <div className="l-hm__phone-img" />
            <div className="l-hm__phone-ui">
              <span className="l-hm__phone-avatar" />
              <i /><i />
            </div>
            <span className="l-hm__phone-like"><LuHeart /></span>
          </div>
        </div>

        <div className="l-hm__actions">
          <span className="l-hm__btn l-hm__btn--ghost"><LuSend /> Enviar p/ aprovação</span>
          <span className="l-hm__btn l-hm__btn--primary"><LuCalendarClock /> Agendar</span>
        </div>
      </motion.div>

      <motion.p variants={fadeUp} className="l-hm__sub">
        Crie, agende e acompanhe as métricas dos seus posts no Instagram, TikTok,
        YouTube, Facebook e LinkedIn — com poucos cliques e dicas da IA.
      </motion.p>

      {freePlan && (
        <motion.div variants={fadeUp} className="l-hm__price">
          <span>Comece por</span>
          <strong>R$ 0</strong>
          <em>/mês no plano {freePlan.name}</em>
        </motion.div>
      )}

      <motion.div variants={fadeUp} className="l-hm__ctas">
        <button type="button" className="l-hm__cta" onClick={() => navigate('/cadastro')}>
          Começar grátis <LuArrowRight />
        </button>
        <div className="l-hm__links">
          <Link to="/entrar">Já tenho conta</Link>
          <span aria-hidden="true">·</span>
          <a href="#sobre" onClick={scrollToSteps}>Como funciona? <LuChevronDown /></a>
        </div>
      </motion.div>
    </motion.div>
  )
}
