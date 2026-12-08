import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { LuCircleAlert, LuX } from 'react-icons/lu'
import { getSocialAccounts, NETWORK_META } from '../../services/posts'
import { useTeam } from '../../contexts/TeamContext'
import './ReconnectBanner.css'

// Contas com status "expired" (token vencido ou recusado pela rede — ex: senha
// trocada no Facebook). Enquanto não reconectar, toda publicação nelas falha.
export default function ReconnectBanner() {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { activeContext } = useTeam()
  const companyId = activeContext?.personal ? null : activeContext?.id
  const [expired, setExpired] = useState([])
  const [dismissedKey, setDismissedKey] = useState(() => sessionStorage.getItem('hs-reconnect-dismissed'))

  const load = useCallback(async () => {
    const accounts = await getSocialAccounts(companyId)
    setExpired(accounts.filter(a => a.status === 'expired'))
  }, [companyId])

  useEffect(() => {
    // Volta do OAuth (mesma aba) ou de outra aba: confere de novo
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])

  // Carrega ao montar e a cada navegação: um post que acabou de falhar pode ter marcado a conta
  useEffect(() => { load() }, [pathname, load])

  const key = expired.map(a => a.id).sort().join(',')
  const onRedesTab = pathname === '/dashboard/configuracoes' && new URLSearchParams(search).get('tab') === 'redes'
  if (expired.length === 0 || dismissedKey === key || onRedesTab) return null

  const names = [...new Set(expired.map(a => NETWORK_META[a.platform]?.label || a.platform))]
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names.at(-1)}` : names[0]

  const dismiss = () => {
    sessionStorage.setItem('hs-reconnect-dismissed', key)
    setDismissedKey(key)
  }

  return (
    <div className="reconnect-banner" role="alert">
      <LuCircleAlert size={18} className="reconnect-banner__icon" />
      <p className="reconnect-banner__text">
        <strong>Reconecte {names.length > 1 ? 'suas contas' : 'sua conta'} do {list}.</strong>{' '}
        O acesso expirou ou foi revogado pela rede (por exemplo, após troca de senha). Até reconectar, os posts nessa rede vão falhar.
      </p>
      <button
        type="button"
        className="reconnect-banner__action"
        onClick={() => navigate('/dashboard/configuracoes?tab=redes')}
      >
        Reconectar
      </button>
      <button type="button" className="reconnect-banner__close" onClick={dismiss} aria-label="Dispensar aviso">
        <LuX size={16} />
      </button>
    </div>
  )
}
