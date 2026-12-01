import { useState, useEffect } from 'react'
import { getInitials } from '../../utils/string'

// A foto nova costuma voltar com a mesma URL; o `updatedAt` força o navegador a
// buscar de novo. URL assinada (já tem "?") não pode ganhar parâmetro extra.
export const avatarSrc = (user) => {
  const url = user?.profilePictureUrl
  if (!url) return null
  if (url.startsWith('data:') || url.startsWith('blob:') || url.includes('?') || !user.updatedAt) return url
  return `${url}?v=${encodeURIComponent(user.updatedAt)}`
}

/**
 * Foto de perfil com fallback pras iniciais (sem foto ou se a imagem falhar).
 * `src` sobrescreve a foto do usuário (ex.: prévia local antes de salvar).
 */
export default function UserAvatar({ user, src, className = '', alt = '' }) {
  const url = src ?? avatarSrc(user)
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [url])

  return (
    <div className={className}>
      {url && !failed
        ? <img src={url} alt={alt} onError={() => setFailed(true)} />
        : <span>{getInitials(user?.name)}</span>}
    </div>
  )
}
