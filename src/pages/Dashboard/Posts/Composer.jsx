import { useState, useEffect, useMemo, useRef } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  LuArrowLeft, LuSave, LuSend, LuCalendarClock, LuImage, LuRepeat,
  LuSparkles, LuWandSparkles, LuHash, LuLoaderCircle,
} from 'react-icons/lu'
import { FaInstagram, FaTiktok, FaYoutube, FaFacebook, FaLinkedin } from 'react-icons/fa'
import {
  getPostById, mediaFromUrls, NETWORK_META, networkColor,
  buildContentTypeInsights, buildBestTimeSlots,
  getAllPosts, getSocialAccounts, PLATFORM_IMAGE_TYPES,
  createDraft, updateDraft, submitPost, uploadMedia,
} from '../../../services/posts'
import { getContentReach, getBestTimes } from '../../../services/analytics'
import { API_BASE, authFetch } from '../../../services/api'
import { showToast } from '../../../components/Toast'
import { useAuth } from '../../../contexts/AuthContext'
import { useTheme } from '../../../contexts/ThemeContext'
import { useTeam } from '../../../contexts/TeamContext'
import PhonePreview from './components/PhonePreview'
import MediaUploader, { MAX_VIDEO_BYTES } from './components/MediaUploader'
import DateTimePicker from './components/DateTimePicker'
import RecurrenceSelect from './components/RecurrenceSelect'
import SubmitOverlay from './components/SubmitOverlay'
import CaptionIdeaModal from './components/CaptionIdeaModal'
import HashtagIdeaModal from './components/HashtagIdeaModal'
import './Composer.css'

const NETWORK_ICONS = {
  instagram: FaInstagram,
  tiktok:    FaTiktok,
  youtube:   FaYoutube,
  facebook:  FaFacebook,
  linkedin:  FaLinkedin,
}

const NETWORK_IDS = ['instagram', 'tiktok', 'youtube', 'facebook', 'linkedin']

// Rótulos exibidos pra cada privacy_level que o TikTok pode retornar no
// creator_info. Algumas contas (ex: menores de idade) não recebem todas —
// só mostramos as que vierem na resposta.
const TIKTOK_PRIVACY_LABELS = {
  PUBLIC_TO_EVERYONE: 'Público',
  MUTUAL_FOLLOW_FRIENDS: 'Amigos',
  FOLLOWER_OF_CREATOR: 'Seguidores',
  SELF_ONLY: 'Somente eu',
}

// Instagram/Facebook rejeitam fotos de feed fora da proporção 4:5–1.91:1
// (retrato–paisagem). Reels/Stories têm faixas próprias, não entram aqui.
const FEED_PHOTO_TYPES = { instagram: ['feed', 'carousel'], facebook: ['post'] }

// Usado tanto na validação no momento do upload (MediaUploader) quanto na
// checagem de segurança se a rede/tipo mudar depois que a imagem já foi anexada.
function checkFeedAspectRatio(width, height, networks, typesByNetwork) {
  const affected = networks.filter(n => FEED_PHOTO_TYPES[n]?.includes(typesByNetwork[n]))
  if (affected.length === 0) return { valid: true }

  const ratio = width / height
  if (ratio >= 0.8 && ratio <= 1.91) return { valid: true }

  const labels = affected.map(n => NETWORK_META[n].label).join(' e ')
  return {
    valid: false,
    message: `Imagem com proporção ${ratio.toFixed(2)}:1 não é aceita pelo feed do ${labels} (precisa ficar entre 4:5 e 1.91:1). Recorte a imagem e tente de novo.`,
  }
}

// Estrutura padrão pra conteúdo de uma rede (mídia é compartilhada em form.media)
const emptyNetworkContent = () => ({ title: '', content: '' })

// Verifica se a rede/tipo selecionado exige título
function typeNeedsTitle(networkId, typeId) {
  const meta = NETWORK_META[networkId]
  if (!meta) return false
  if (meta.needsTitle) return true
  const typeMeta = meta.types.find(t => t.id === typeId)
  return typeMeta?.needsTitle === true
}

export default function Composer() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { user } = useAuth()
  const { theme } = useTheme()
  const { activeContext, can } = useTeam()
  const companyId = activeContext.personal ? null : activeContext.id

  // Dicas reais dos últimos 30 dias da conta ativa. Sem dado, ficam vazias e
  // a tela simplesmente não mostra a dica.
  const [typeInsights, setTypeInsights] = useState({})
  const [bestTimeRows, setBestTimeRows] = useState([])
  useEffect(() => {
    let alive = true
    getContentReach('30d', 'all', companyId).then(rows => { if (alive) setTypeInsights(buildContentTypeInsights(rows)) })
    getBestTimes('30d', 'all', companyId).then(rows => { if (alive) setBestTimeRows(rows) })
    return () => { alive = false }
  }, [companyId])
  const bestTimeSlots = useMemo(() => buildBestTimeSlots(bestTimeRows), [bestTimeRows])

  const canCreatePost = can('createPost')
  // Sem essa permissão (ex: Editor), tudo que a pessoa agenda vai pra aprovação.
  const canScheduleDirectly = can('scheduleDirectly')
  // Endpoints de post recebem companyId como query param (nunca no corpo JSON).
  const withCompany = (path) => companyId ? `${path}${path.includes('?') ? '&' : '?'}companyId=${companyId}` : path
  const isEditing = Boolean(id)
  const duplicateId = isEditing ? null : (searchParams.get('duplicar') || searchParams.get('duplicate'))
  const sourceId = id || duplicateId

  const initialDate = searchParams.get('date') || ''
  // Intenção vinda do dashboard (card "Atalhos da IA").
  const aiIntent = searchParams.get('ai') || ''
  // Tema pré-preenchido da legenda ("Repetir o que funcionou" no dashboard)
  const aiIdea = searchParams.get('idea') || ''

  const [form, setForm] = useState({
    networks: [],
    typesByNetwork: {},
    contentByNetwork: {},  // { instagram: { title, content }, ... }
    media: [],             // mídia única compartilhada entre todas as redes
    scheduledFor: initialDate,
    recurrence: '',        // '' | DAILY | WEEKLY | MONTHLY
  })

  // Post carregado no modo edição (status, autor, motivo da rejeição...)
  const [editingPost, setEditingPost] = useState(null)
  const [loadedDuplicate, setLoadedDuplicate] = useState(null)
  const duplicateReady = !duplicateId || loadedDuplicate === duplicateId

  // Rede atualmente sendo editada (sincronizada com o preview)
  const [activeNetwork, setActiveNetwork] = useState(null)

  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [aiBusy, setAiBusy] = useState(null)          // 'caption' | 'hashtags' | null
  const [captionModalOpen, setCaptionModalOpen] = useState(false)
  const [captionSeed, setCaptionSeed] = useState(aiIdea)   // usado só na 1ª abertura
  const [hashtagModalOpen, setHashtagModalOpen] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [imageDims, setImageDims] = useState({}) // { [mediaId]: { width, height } }

  // Tela de envio (SubmitOverlay): aberta do clique em Publicar/Agendar até o
  // usuário sair dela. O resultado de sucesso é gravado pelos fluxos; qualquer
  // outro fim do envio (loading volta a false sem sucesso) vira tela de erro.
  const [submitting, setSubmitting] = useState(false)
  const [submitResult, setSubmitResult] = useState(null)   // { title, message }
  const [submitError, setSubmitError] = useState('')
  useEffect(() => {
    if (submitting && !loading && !submitResult) {
      setSubmitError(feedback || 'Não foi possível concluir o envio. Tente de novo.')
    }
  }, [submitting, loading]) // eslint-disable-line react-hooks/exhaustive-deps
  // Sucesso: leva pra lista de posts sozinho depois de um tempo
  useEffect(() => {
    if (!submitResult || loading) return
    const t = setTimeout(() => navigate('/dashboard/posts'), 3000)
    return () => clearTimeout(t)
  }, [submitResult, loading, navigate])

  // Opções de privacidade do TikTok (público/amigos/seguidores/privado) — vêm
  // da própria conta conectada (creator_info), nunca são fixas no front: uma
  // conta pode não ter todas as opções disponíveis (ex: contas de menor de idade).
  const [tiktokCreatorInfo, setTiktokCreatorInfo] = useState(null)
  const [tiktokCreatorInfoLoading, setTiktokCreatorInfoLoading] = useState(false)
  const [tiktokCreatorInfoError, setTiktokCreatorInfoError] = useState('')

  // Mede a resolução de cada imagem anexada (o Instagram/Facebook rejeitam
  // posts de feed fora da proporção 4:5–1.91:1 — ver aspectRatioIssues abaixo)
  useEffect(() => {
    const images = form.media.filter(m => m.type === 'image' && !imageDims[m.id])
    images.forEach(m => {
      const img = new Image()
      img.onload = () => {
        setImageDims(prev => ({ ...prev, [m.id]: { width: img.naturalWidth, height: img.naturalHeight } }))
      }
      img.src = m.url
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.media])

  // Ao selecionar TikTok, busca do backend quais privacy_level essa conta
  // específica pode usar (o TikTok exige consultar isso antes de publicar —
  // nunca oferecer uma opção que a conta não suporta). Também aplica a
  // primeira opção como default se o usuário ainda não escolheu nenhuma.
  useEffect(() => {
    if (!form.networks.includes('tiktok') || tiktokCreatorInfo || tiktokCreatorInfoLoading) return
    setTiktokCreatorInfoLoading(true)
    setTiktokCreatorInfoError('')
    authFetch(withCompany('/posts/tiktok/creator-info'))
      .then(async res => {
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          throw new Error(err.message || err.detail || 'Não foi possível carregar as opções de privacidade do TikTok.')
        }
        return res.json()
      })
      .then(payload => {
        const info = payload?.data || null
        setTiktokCreatorInfo(info)
        const options = info?.privacy_level_options || []
        if (options.length > 0) {
          setForm(f => {
            const current = f.contentByNetwork['tiktok']
            if (current?.privacyLevel) return f
            return {
              ...f,
              contentByNetwork: {
                ...f.contentByNetwork,
                tiktok: { ...(current || emptyNetworkContent()), privacyLevel: options[0] },
              },
            }
          })
        }
      })
      .catch(err => setTiktokCreatorInfoError(err.message))
      .finally(() => setTiktokCreatorInfoLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.networks])

  // Edição e duplicação carregam o mesmo post de origem.
  useEffect(() => {
    if (!sourceId) return
    let cancelled = false
    setLoadedDuplicate(null)
    getPostById(sourceId, companyId).then(post => {
      if (cancelled) return
      if (post) {
        setEditingPost(isEditing ? post : null)
        const typesByNetwork = {}
        const contentByNetwork = {}
        ;(post.networks || []).forEach(n => {
          const meta = NETWORK_META[n]
          if (!meta) return
          // contentTypes guarda "photo" (TikTok foto) / "shorts" (YouTube Shorts)
          const matched = meta.types.find(t => t.id === (post.contentTypes?.[n] || post.type))
          typesByNetwork[n] = matched ? matched.id : meta.types[0].id
          contentByNetwork[n] = {
            title: duplicateId && typeNeedsTitle(n, typesByNetwork[n])
              ? post.title === 'Sem título' ? '' : post.title || ''
              : '',
            content: post.content || '',
            ...(n === 'tiktok' && post.tiktokPrivacyLevel ? { privacyLevel: post.tiktokPrivacyLevel } : {}),
          }
        })
        const scheduledFor = post.scheduledFor?.slice(0, 16) || ''
        setForm({
          networks: post.networks || [],
          typesByNetwork,
          contentByNetwork,
          media: mediaFromUrls(post.mediaUrl),
          scheduledFor: duplicateId && !(new Date(scheduledFor) > new Date()) ? '' : scheduledFor,
          recurrence: post.recurrence || '',
        })
        if (post.networks?.[0]) setActiveNetwork(post.networks[0])
        if (duplicateId) setLoadedDuplicate(duplicateId)
      } else if (duplicateId) {
        setFeedback('Não foi possível carregar a publicação para duplicar.')
      }
    })
    return () => { cancelled = true }
  }, [sourceId, companyId, isEditing, duplicateId])

  // Retorna a orientação do tipo selecionado de uma rede ('vertical' | 'horizontal' | 'square')
  const getTypeOrientation = (networkId, typeId) => {
    const meta = NETWORK_META[networkId]
    return meta?.types.find(t => t.id === typeId)?.orientation || 'square'
  }

  // Retorna true se o tipo aceita apenas vídeo (sem upload de imagem)
  const isVideoOnly = (networkId, typeId) =>
    PLATFORM_IMAGE_TYPES[networkId]?.[typeId] === null

  // Dado o conjunto atual de redes, retorna o tipo mais compatível para uma nova rede candidata.
  // Prioriza manter a orientação da sessão atual.
  const bestTypeForNetwork = (candidateId, networks, typesByNetwork, media = []) => {
    const meta = NETWORK_META[candidateId]
    if (!meta) return undefined

    // Orientações já em uso na sessão
    const sessionOrientations = new Set(
      networks.map(n => getTypeOrientation(n, typesByNetwork[n]))
    )
    // Verifica se a sessão é de imagem (algum tipo selecionado é image-only / não-vídeo)
    const sessionHasImageType = networks.some(n => !isVideoOnly(n, typesByNetwork[n]) && PLATFORM_IMAGE_TYPES[n]?.[typesByNetwork[n]] !== undefined)

    // Sessão de imagem: usa o 1º formato que aceita imagem (Post/Feed), ignorando a
    // orientação. Antes TikTok Foto (vertical) puxava Instagram/Facebook pra Reel —
    // formatos só de vídeo — e essas redes eram descartadas ao publicar uma imagem.
    // Mídia já enviada só com imagens também define a sessão como de imagem
    const mediaIsImagesOnly = media.length > 0 && media.every(m => m.type === 'image')
    if (sessionHasImageType || mediaIsImagesOnly) {
      const imageType = meta.types.find(t => !isVideoOnly(candidateId, t.id))
      if (imageType) return imageType.id
    }

    // Prefere tipo com orientação já usada na sessão (vertical > horizontal > square)
    for (const orientation of ['vertical', 'horizontal', 'square']) {
      if (sessionOrientations.has(orientation)) {
        const match = meta.types.find(t => t.orientation === orientation)
        if (match) return match.id
      }
    }
    return meta.types[0]?.id
  }

  // Retorna a razão de incompatibilidade ao tentar adicionar `candidateId`.
  // null = compatível.
  const getIncompatibilityReason = (candidateId, networks, typesByNetwork) => {
    const candidateMeta = NETWORK_META[candidateId]
    if (!candidateMeta) return null

    for (const existingId of networks) {
      const existingType = typesByNetwork[existingId]
      const existingOrientation = getTypeOrientation(existingId, existingType)
      const existingIsVideoOnly = isVideoOnly(existingId, existingType)

      // Se a sessão atual é de IMAGEM (tipo sem vídeo, como TikTok foto ou Instagram feed)
      // e o candidato só tem tipos de vídeo → incompatível
      if (!existingIsVideoOnly) {
        const platformTypes = PLATFORM_IMAGE_TYPES[existingId]
        const existingAcceptsImages = platformTypes && platformTypes[existingType] !== null
        if (existingAcceptsImages) {
          const candidateHasImageType = candidateMeta.types.some(
            t => PLATFORM_IMAGE_TYPES[candidateId]?.[t.id] !== null
          )
          if (!candidateHasImageType) {
            const existingLabel = NETWORK_META[existingId]?.label
            return `${existingLabel} (${existingType}) publica imagens, mas ${candidateMeta.label} só aceita vídeo`
          }
        }
      }

      // Conflito de orientação: vertical ↔ horizontal
      if (existingOrientation === 'vertical' || existingOrientation === 'horizontal') {
        const oppositeOrientation = existingOrientation === 'vertical' ? 'horizontal' : 'vertical'
        // O candidato tem ALGUM tipo compatível? (não bloqueia se ele tem alternativa)
        const candidateBestType = bestTypeForNetwork(candidateId, networks, typesByNetwork)
        const candidateBestOrientation = getTypeOrientation(candidateId, candidateBestType)
        if (candidateBestOrientation === oppositeOrientation) {
          // Sem alternativa compatível
          const allCandidateOrientations = candidateMeta.types.map(t => t.orientation)
          const hasCompatibleType = allCandidateOrientations.some(o => o !== oppositeOrientation)
          if (!hasCompatibleType) {
            const existingLabel = NETWORK_META[existingId]?.label
            return `${existingLabel} (${existingOrientation}) não é compatível com ${candidateMeta.label}`
          }
        }
      }
    }
    return null
  }

  // Toggle de rede: ao adicionar, escolhe o tipo mais compatível com a sessão atual.
  const toggleNetwork = (networkId) => {
    setForm(f => {
      const isSelected = f.networks.includes(networkId)
      if (isSelected) {
        const { [networkId]: _omitType, ...restTypes } = f.typesByNetwork
        const { [networkId]: _omitContent, ...restContent } = f.contentByNetwork
        return {
          ...f,
          networks: f.networks.filter(n => n !== networkId),
          typesByNetwork: restTypes,
          contentByNetwork: restContent,
        }
      }

      const reason = getIncompatibilityReason(networkId, f.networks, f.typesByNetwork)
      if (reason) {
        setFeedback(reason)
        setTimeout(() => setFeedback(''), 4000)
        return f
      }

      const chosenType = bestTypeForNetwork(networkId, f.networks, f.typesByNetwork, f.media)
      const defaultType = NETWORK_META[networkId]?.types[0]?.id
      if (chosenType && chosenType !== defaultType) {
        const label = NETWORK_META[networkId]?.label
        const typeLabel = NETWORK_META[networkId]?.types.find(t => t.id === chosenType)?.label
        setFeedback(`${label} adicionado como ${typeLabel} (compatível com a sessão atual)`)
        setTimeout(() => setFeedback(''), 3000)
      }

      const newNetworks = [...f.networks, networkId]
      if (newNetworks.length === 1) setActiveNetwork(networkId)
      return {
        ...f,
        networks: newNetworks,
        typesByNetwork: { ...f.typesByNetwork, [networkId]: chosenType },
        contentByNetwork: { ...f.contentByNetwork, [networkId]: emptyNetworkContent() },
      }
    })
  }

  const setTypeForNetwork = (networkId, typeId) => {
    setForm(f => {
      // Verifica se o novo tipo cria conflito de orientação com as outras redes
      const otherNetworks = f.networks.filter(n => n !== networkId)
      const newOrientation = getTypeOrientation(networkId, typeId)

      for (const otherId of otherNetworks) {
        const otherOrientation = getTypeOrientation(otherId, f.typesByNetwork[otherId])
        if (
          (newOrientation === 'vertical' && otherOrientation === 'horizontal') ||
          (newOrientation === 'horizontal' && otherOrientation === 'vertical')
        ) {
          const otherLabel = NETWORK_META[otherId]?.label
          const typeLabel = NETWORK_META[networkId]?.types.find(t => t.id === typeId)?.label
          setFeedback(`${typeLabel} (${newOrientation}) não é compatível com ${otherLabel} (${otherOrientation})`)
          setTimeout(() => setFeedback(''), 4000)
          return f
        }
      }
      return { ...f, typesByNetwork: { ...f.typesByNetwork, [networkId]: typeId } }
    })
  }

  // Atualiza um campo do conteúdo de uma rede específica
  const updateNetworkField = (networkId, key, value) => {
    setForm(f => ({
      ...f,
      contentByNetwork: {
        ...f.contentByNetwork,
        [networkId]: {
          ...(f.contentByNetwork[networkId] || emptyNetworkContent()),
          [key]: value,
        },
      },
    }))
  }

  // Copia o conteúdo da rede ativa pra todas as outras (atalho útil)
  const copyToAllNetworks = () => {
    if (!activeNetwork) return
    const source = form.contentByNetwork[activeNetwork]
    if (!source) return
    setForm(f => {
      const next = { ...f.contentByNetwork }
      f.networks.forEach(n => {
        if (n !== activeNetwork) {
          next[n] = {
            title: source.title,
            content: source.content.slice(0, NETWORK_META[n]?.maxChars || 5000),
          }
        }
      })
      return { ...f, contentByNetwork: next }
    })
    setFeedback('Conteúdo copiado pra todas as redes!')
    setTimeout(() => setFeedback(''), 1800)
  }

  // Validação: todas as redes precisam ter conteúdo e título (se exigido)
  const hasNetworks = form.networks.length > 0
  const validationByNetwork = useMemo(() => {
    return form.networks.map(n => {
      const c = form.contentByNetwork[n] || emptyNetworkContent()
      const t = form.typesByNetwork[n]
      const needsT = typeNeedsTitle(n, t)
      return {
        network: n,
        hasContent: (c.content?.trim().length || 0) > 0,
        hasTitle: !needsT || (c.title?.trim().length || 0) > 0,
        needsTitle: needsT,
      }
    })
  }, [form.networks, form.contentByNetwork, form.typesByNetwork])

  // Rede de segurança: se a rede/tipo mudar DEPOIS que a imagem já foi anexada
  // (a validação principal roda no upload, dentro do MediaUploader).
  const aspectRatioIssues = useMemo(() => {
    const imageItem = form.media.find(m => m.type === 'image')
    if (!imageItem) return []
    const dims = imageDims[imageItem.id]
    if (!dims) return [] // ainda carregando a resolução da imagem

    const check = checkFeedAspectRatio(dims.width, dims.height, form.networks, form.typesByNetwork)
    return check.valid ? [] : [check]
  }, [form.media, form.networks, form.typesByNetwork, imageDims])

  // Instagram Carrossel exige entre 2 e 10 imagens
  const carouselIssue = useMemo(() => {
    const isCarousel = form.networks.includes('instagram') && form.typesByNetwork.instagram === 'carousel'
    if (!isCarousel) return null
    const count = form.media.filter(m => m.type === 'image').length
    if (count === 0) return null // sem mídia anexada ainda, a validação de conteúdo cuida disso
    if (count < 2) return 'O carrossel do Instagram precisa de pelo menos 2 imagens.'
    if (count > 10) return 'O carrossel do Instagram aceita no máximo 10 imagens.'
    return null
  }, [form.networks, form.typesByNetwork, form.media])

  const canSubmit = hasNetworks && validationByNetwork.every(v => v.hasContent && v.hasTitle) && aspectRatioIssues.length === 0 && !carouselIssue

  // Interseção dos formatos de imagem aceitos por todas as redes selecionadas
  const allowedImageMimeTypes = useMemo(() => {
    const typeSets = []
    for (const networkId of form.networks) {
      const typeId = form.typesByNetwork[networkId]
      const allowed = PLATFORM_IMAGE_TYPES[networkId]?.[typeId]
      if (allowed === null) continue // tipo só aceita vídeo, ignora restrição de imagem
      if (Array.isArray(allowed)) typeSets.push(new Set(allowed))
    }
    if (typeSets.length === 0) return null
    const intersection = [...typeSets[0]].filter(t => typeSets.every(s => s.has(t)))
    return intersection.length > 0 ? intersection : null
  }, [form.networks, form.typesByNetwork])

  // Subiu só imagem: redes num formato só de vídeo (TikTok Vídeo, Reel, Shorts...)
  // passam pro formato de foto equivalente. Sem isso a foto era aceita no upload
  // e essas redes eram descartadas ao publicar.
  const handleMediaChange = (media) => {
    const imagesOnly = media.length > 0 && media.every(m => m.type === 'image')
    const types = { ...form.typesByNetwork }
    const switched = []
    const videoOnly = []
    if (imagesOnly) {
      for (const n of form.networks) {
        if (!isVideoOnly(n, types[n])) continue
        const imageType = NETWORK_META[n]?.types.find(t => !isVideoOnly(n, t.id))
        if (imageType) {
          types[n] = imageType.id
          switched.push(`${NETWORK_META[n].label} → ${imageType.label}`)
        } else {
          videoOnly.push(NETWORK_META[n]?.label || n)
        }
      }
    }
    setForm(f => ({ ...f, media, typesByNetwork: { ...f.typesByNetwork, ...types } }))

    const notes = []
    if (switched.length > 0) notes.push(`Formato ajustado para foto: ${switched.join(', ')}.`)
    if (videoOnly.length > 0) notes.push(`${videoOnly.join(', ')} só aceita vídeo — remova a rede ou envie um vídeo.`)
    if (notes.length > 0) {
      setFeedback(notes.join(' '))
      setTimeout(() => setFeedback(''), 6000)
    }
  }

  const handleMediaRejected = (rejectedFiles) => {
    const names = rejectedFiles.map(f => f.name).join(', ')
    const formatsAllowed = allowedImageMimeTypes
      ? allowedImageMimeTypes.map(t => t.split('/')[1].toUpperCase()).join(', ')
      : 'qualquer formato'
    setFeedback(`Formato não suportado pelas redes selecionadas: ${names}. Aceitos: ${formatsAllowed}.`)
    setTimeout(() => setFeedback(''), 5000)
  }

  // Impede a imagem de entrar na galeria se a proporção não servir pra
  // nenhuma rede/tipo selecionado (em vez de só avisar depois de já anexada).
  const validateImageAspect = (width, height) =>
    checkFeedAspectRatio(width, height, form.networks, form.typesByNetwork)

  const handleAspectRejected = (rejectedFiles, message) => {
    const names = rejectedFiles.map(f => f.name).join(', ')
    setFeedback(message || `Imagem fora da proporção aceita: ${names}`)
    setTimeout(() => setFeedback(''), 5000)
  }

  const hasAnyContent = validationByNetwork.some(v => v.hasContent)

const xhrUpload = (endpoint, formData, onProgress) =>
    new Promise((resolve, reject) => {
      const token = localStorage.getItem('hs-token')
      const xhr = new XMLHttpRequest()
      xhr.upload.addEventListener('progress', e => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100))
      })
      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try { resolve(JSON.parse(xhr.responseText)) } catch { resolve({}) }
        } else {
          try {
            const d = JSON.parse(xhr.responseText)
            reject(new Error(d.message || d.detail || `Erro HTTP ${xhr.status}`))
          } catch { reject(new Error(`Erro HTTP ${xhr.status}`)) }
        }
      })
      xhr.addEventListener('error', () => reject(new Error('A conexão caiu durante o envio do vídeo. Verifique a internet e tente de novo.')))
      xhr.open('POST', `${API_BASE}${endpoint}`)
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
      xhr.send(formData)
    })

  // Só rascunhos e posts rejeitados do próprio autor são editáveis — agendados
  // precisam ser cancelados antes (volta pra rascunho), pendentes retirados.
  const isMyPost = activeContext.personal || editingPost?.author?.id === user?.id
  const editable = !isEditing || (editingPost && ['draft', 'rejected'].includes(editingPost.status) && isMyPost)

  const toIso = (v) => (v && v.length === 16 ? `${v}:00` : v) || null

  // Monta o corpo de /posts/drafts a partir do formulário. O backend guarda um
  // conteúdo só por post (igual aos fluxos de agendamento): usa o da 1ª rede preenchida.
  const buildDraft = async () => {
    const accounts = await getSocialAccounts(companyId)
    const socialAccountIds = accounts
      .filter(a => form.networks.includes((a.platform || '').toLowerCase()))
      .map(a => a.id)
    if (socialAccountIds.length === 0) {
      throw new Error('Nenhuma conta conectada para as redes selecionadas. Vá em Configurações > Redes.')
    }

    const urls = []
    for (const item of form.media) {
      if (item.file) {
        setFeedback(item.type === 'video' ? 'Enviando vídeo…' : 'Enviando mídia…')
        urls.push(await uploadMedia(item.file))
      } else if (item.url && !item.url.startsWith('blob:')) {
        urls.push(item.url)
      }
    }

    let content = ''
    for (const n of form.networks) {
      const c = form.contentByNetwork[n]
      if (c?.content || c?.title) { content = c.content || c.title; break }
    }

    const contentTypes = {}
    if (form.networks.includes('tiktok') && form.typesByNetwork.tiktok === 'photo') contentTypes.TIKTOK = 'photo'
    if (form.networks.includes('youtube') && form.typesByNetwork.youtube === 'shorts') contentTypes.YOUTUBE = 'shorts'
    if (form.networks.includes('instagram') && form.typesByNetwork.instagram) contentTypes.INSTAGRAM = form.typesByNetwork.instagram
    if (duplicateId) {
      for (const network of form.networks) {
        if (form.typesByNetwork[network]) contentTypes[network.toUpperCase()] = form.typesByNetwork[network]
      }
    }

    return {
      content,
      mediaUrl: urls.length > 0 ? urls.join(',') : null,
      scheduledAt: toIso(form.scheduledFor),
      socialAccountIds,
      tiktokPrivacyLevel: form.contentByNetwork.tiktok?.privacyLevel || null,
      contentTypes,
      recurrence: form.recurrence || null,
    }
  }

  const saveDraft = async () => {
    const draft = await buildDraft()
    return editingPost ? updateDraft(editingPost.id, draft) : createDraft(draft, companyId)
  }

  // Mensagem de sucesso da tela de envio: quem não agenda direto teve o post
  // enviado pra aprovação pelo backend, não agendado.
  const scheduledLabel = () => new Date(form.scheduledFor).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
  const RECURRENCE_TEXT = { DAILY: 'todo dia', WEEKLY: 'toda semana', MONTHLY: 'todo mês' }
  const notifyScheduled = (immediate, pending = !canScheduleDirectly) => {
    const repeat = !immediate && form.recurrence ? ` e vai se repetir ${RECURRENCE_TEXT[form.recurrence]}` : ''
    setSubmitResult(pending
      ? { title: 'Enviado para aprovação', message: 'Um revisor da equipe precisa aprovar antes da publicação.' }
      : immediate
        ? { title: 'Post enviado!', message: 'Ele já está sendo publicado nas redes selecionadas.' }
        : { title: 'Post agendado!', message: `Vai ser publicado em ${scheduledLabel()}${repeat}.` })
  }

  const handleSave = async (status) => {
    if (!duplicateReady) return
    setLoading(true)
    setFeedback('')
    setUploadProgress(0)
    if (status !== 'draft') {
      setSubmitResult(null)
      setSubmitError('')
      setSubmitting(true)
    }

    const token = localStorage.getItem('hs-token')

    if (status === 'draft') {
      try {
        await saveDraft()
        showToast({ type: 'success', title: 'Rascunho salvo', message: 'Ele fica em Posts → Rascunhos.' })
        setTimeout(() => navigate('/dashboard/posts'), 700)
      } catch (err) {
        setFeedback(`Erro ao salvar rascunho: ${err.message}`)
      }
      setLoading(false)
      return
    }

    // Quem precisa de aprovação sempre escolhe a data (o revisor agenda nela).
    // Rascunho existente também: o envio é pelo /submit, que exige data.
    if ((!canScheduleDirectly || isEditing) && !form.scheduledFor) {
      setFeedback('Escolha a data e hora de publicação antes de enviar.')
      setLoading(false)
      return
    }

    // Rascunho/rejeitado já existe: salva as alterações e envia ele mesmo,
    // em vez de criar um post novo.
    if (isEditing) {
      try {
        const saved = await saveDraft()
        setFeedback('Enviando…')
        const sent = await submitPost(saved.id, toIso(form.scheduledFor))
        notifyScheduled(false, sent.status === 'pending')
      } catch (err) {
        setFeedback(`Erro ao enviar: ${err.message}`)
      }
      setLoading(false)
      return
    }

    if (duplicateId && token) {
      const immediate = !form.scheduledFor
      try {
        const draft = await buildDraft()
        const res = await authFetch(withCompany(immediate ? '/posts/publish' : '/posts/schedule'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(draft),
        })
        if (!res.ok) {
          const error = await res.json().catch(() => ({}))
          throw new Error(error.message || error.detail || `Erro HTTP ${res.status}`)
        }
        notifyScheduled(immediate)
      } catch (err) {
        setFeedback(`Erro ao enviar: ${err.message}`)
      } finally {
        setLoading(false)
      }
      return
    }

    if (status === 'scheduled' && token) {
      // Quando não há data definida, publica imediatamente usando o horário atual
      const effectiveDate = form.scheduledFor || (() => {
        const now = new Date()
        const pad = n => String(n).padStart(2, '0')
        return `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
      })()

      const tiktokType = form.typesByNetwork['tiktok']
      const youtubeType = form.typesByNetwork['youtube']

      // Redes de vídeo: qualquer rede cujo tipo selecionado só aceite vídeo
      // (TikTok Vídeo, YouTube, Instagram Reel, Facebook Reel...) — o arquivo
      // é enviado uma única vez e publicado em todas via /posts/schedule/video,
      // que já suporta Instagram/Facebook no dispatch do PostSchedulerJob.
      const videoNetworks = form.networks.filter(n =>
        PLATFORM_IMAGE_TYPES[n]?.[form.typesByNetwork[n]] === null
      )

      // Redes por URL (Instagram/Facebook/LinkedIn) que NÃO são vídeo —
      // essas já foram roteadas pra videoNetworks acima.
      const urlNetworks = form.networks.filter(n =>
        ['instagram', 'facebook', 'linkedin'].includes(n) && !videoNetworks.includes(n)
      )

      // TikTok foto (fluxo separado)
      const tiktokPhotoSelected = form.networks.includes('tiktok') && tiktokType === 'photo'

      const isoDate = effectiveDate.length === 16 ? effectiveDate + ':00' : effectiveDate

      // Checagem antes de publicar qualquer coisa: cada fluxo abaixo só envia
      // as redes que consegue atender, e o resto era descartado em silêncio
      // (ex: YouTube/Facebook Reel sem vídeo, ou rede sem conta conectada) —
      // o usuário via "Post enviado!" e o post saía só em parte das redes.
      {
        const connected = await getSocialAccounts(companyId)
        const connectedNets = new Set(connected.map(a => (a.platform || '').toLowerCase()))
        const label = n => NETWORK_META[n]?.label || n
        const noAccount = form.networks.filter(n => !connectedNets.has(n))
        const hasVideo = form.media.some(m => m.type === 'video' && m.file)
        const noVideo = hasVideo ? [] : videoNetworks.filter(n => connectedNets.has(n))
        const needsReconnect = form.networks.filter(n =>
          connected.some(a => (a.platform || '').toLowerCase() === n && a.status === 'expired'))
        const problems = []
        if (needsReconnect.length > 0) {
          problems.push(`o acesso expirou ou foi revogado: ${needsReconnect.map(label).join(', ')} (reconecte em Configurações > Redes)`)
        }
        if (noAccount.length > 0) {
          problems.push(`sem conta conectada: ${noAccount.map(label).join(', ')} (conecte em Configurações > Redes)`)
        }
        if (noVideo.length > 0) {
          problems.push(`o formato escolhido exige vídeo: ${noVideo.map(n => `${label(n)} (${form.typesByNetwork[n]})`).join(', ')}. Envie um vídeo ou troque o formato`)
        }
        if (problems.length > 0) {
          setFeedback(`Nada foi publicado. Ajuste antes de enviar — ${problems.join('; ')}.`)
          setLoading(false)
          return
        }
      }

      // ── Fluxo de FOTOS (TikTok Photo) ──────────────────────────────
      if (tiktokPhotoSelected) {
        const imageItems = form.media.filter(m => m.type === 'image' && m.file)
        if (imageItems.length === 0) {
          setFeedback('Selecione ao menos uma imagem para publicar no TikTok.')
          setLoading(false)
          return
        }
        try {
          const accounts = await getSocialAccounts(companyId)
          const matchingIds = accounts
            .filter(a => (a.platform || '').toLowerCase() === 'tiktok')
            .map(a => a.id)

          if (matchingIds.length === 0) {
            setFeedback('Nenhuma conta TikTok conectada. Vá em Configurações > Redes.')
            setLoading(false)
            return
          }

          const tiktokContent = form.contentByNetwork['tiktok'] || {}
          const photoTitle = tiktokContent.title || tiktokContent.content?.slice(0, 60) || ''
          const immediate = !form.scheduledFor
          if (!(immediate ? canScheduleDirectly : canCreatePost)) {
            setFeedback(`Você não tem permissão para ${immediate ? 'publicar' : 'agendar'} em ${activeContext.name}.`)
            setLoading(false)
            return
          }
          const fd = new FormData()
          imageItems.forEach(item => fd.append('photos', item.file))
          fd.append('title', photoTitle)
          if (tiktokContent.privacyLevel) fd.append('tiktokPrivacyLevel', tiktokContent.privacyLevel)
          if (!immediate) fd.append('scheduledAt', isoDate)
          if (!immediate && form.recurrence) fd.append('recurrence', form.recurrence)
          matchingIds.forEach(id => fd.append('socialAccountIds', id))

          setFeedback('Enviando fotos…')
          await xhrUpload(withCompany(immediate ? '/posts/publish/photo' : '/posts/schedule/photo'), fd, pct => {
            setUploadProgress(pct)
            setFeedback(pct < 100 ? `Enviando fotos… ${pct}%` : (immediate ? 'Publicando no TikTok…' : 'Registrando agendamento…'))
          })

          notifyScheduled(!form.scheduledFor)

          // Se também há vídeo ou redes por URL (Instagram/Facebook/LinkedIn), continua; senão, sai.
          // Antes só olhava o vídeo e as redes por URL selecionadas junto eram descartadas.
          if (videoNetworks.length === 0 && urlNetworks.length === 0) {
            setLoading(false)
            return
          }
        } catch (err) {
          setFeedback(`Erro ao publicar fotos: ${err.message}`)
          setLoading(false)
          return
        }
      }

      // ── Fluxo de VÍDEO (TikTok Vídeo, YouTube, Instagram Reel, Facebook Reel, LinkedIn Vídeo) ───
      const videoFile = form.media.find(m => m.type === 'video' && m.file)?.file
      let videoTitle = ''
      for (const n of videoNetworks) {
        const c = form.contentByNetwork[n]
        if (c?.title || c?.content) {
          // Texto inteiro: cada rede corta no próprio limite no backend (YouTube 100, LinkedIn 3000...)
          videoTitle = c.title || c.content
          break
        }
      }

      if (videoNetworks.length > 0 && videoFile) {
        setSubmitResult(null) // um fluxo anterior pode ter dado certo; o resultado final é o deste
        // Mesmo teto do backend; acima disso o upload era cortado no meio e
        // aparecia só "erro de rede".
        if (videoFile.size > MAX_VIDEO_BYTES) {
          setFeedback(`Vídeo muito grande (${(videoFile.size / 1e6).toFixed(0)} MB). O limite é 100 MB.`)
          setLoading(false)
          return
        }
        try {
          const accounts = await getSocialAccounts(companyId)
          const matchingIds = accounts
            .filter(a => videoNetworks.includes((a.platform || '').toLowerCase()))
            .map(a => a.id)

          if (matchingIds.length === 0) {
            setFeedback('Nenhuma conta conectada para as redes de vídeo selecionadas. Vá em Configurações > Redes.')
            setLoading(false)
            return
          }

          const youtubeIsShort = form.networks.includes('youtube') && youtubeType === 'shorts'
          const immediate = !form.scheduledFor
          if (!(immediate ? canScheduleDirectly : canCreatePost)) {
            setFeedback(`Você não tem permissão para ${immediate ? 'publicar' : 'agendar'} em ${activeContext.name}.`)
            setLoading(false)
            return
          }
          const fd = new FormData()
          fd.append('video', videoFile)
          fd.append('title', videoTitle)
          if (videoNetworks.includes('tiktok')) {
            const tiktokPrivacyLevel = form.contentByNetwork['tiktok']?.privacyLevel
            if (tiktokPrivacyLevel) fd.append('tiktokPrivacyLevel', tiktokPrivacyLevel)
          }
          if (!immediate) fd.append('scheduledAt', isoDate)
          if (!immediate && form.recurrence) fd.append('recurrence', form.recurrence)
          matchingIds.forEach(id => fd.append('socialAccountIds', id))
          if (youtubeIsShort) fd.append('youtubeIsShort', 'true')

          setFeedback('Enviando vídeo…')
          await xhrUpload(withCompany(immediate ? '/posts/publish/video' : '/posts/schedule/video'), fd, pct => {
            setUploadProgress(pct)
            setFeedback(pct < 100 ? `Enviando vídeo… ${pct}%` : (immediate ? 'Publicando…' : 'Registrando agendamento…'))
          })

          notifyScheduled(!form.scheduledFor)

          // Se também há redes por URL (ex: Instagram Feed junto de TikTok Vídeo), continua; senão, sai
          if (urlNetworks.length === 0) {
            setLoading(false)
            return
          }
        } catch (err) {
          setFeedback(`Erro ao publicar: ${err.message}`)
          setLoading(false)
          return
        }
      }

      // ── Fluxo por URL (Instagram/Facebook/LinkedIn) ────────────────
      // Sem data → /posts/publish (imediato, sem gastar mensagem de fila).
      // Com data → /posts/schedule (mesmo endpoint JSON usado pra qualquer agendamento).
      // Instagram (carrossel/Stories) e LinkedIn recebem todas as imagens num
      // Post à parte (mediaUrl com URLs separadas por vírgula); o Facebook não
      // entende isso e recebe só a primeira imagem.
      if (urlNetworks.length > 0) {
        setSubmitResult(null) // um fluxo anterior pode ter dado certo; o resultado final é o deste
        try {
          const accounts = await getSocialAccounts(companyId)
          const immediate = !form.scheduledFor
          if (!(immediate ? canScheduleDirectly : canCreatePost)) {
            setFeedback(`Você não tem permissão para ${immediate ? 'publicar' : 'agendar'} em ${activeContext.name}.`)
            setLoading(false)
            return
          }
          const instagramIsCarousel = form.networks.includes('instagram') && form.typesByNetwork['instagram'] === 'carousel'
          // Story com várias fotos: o backend publica um Story por imagem, na ordem
          const instagramIsStory = form.networks.includes('instagram') && form.typesByNetwork['instagram'] === 'story'
          const imageItems = form.media.filter(m => m.type === 'image' && m.file)

          if (instagramIsStory && imageItems.length > 10) {
            throw new Error('Envie no máximo 10 imagens por sequência de Stories.')
          }
          if (instagramIsCarousel) {
            if (imageItems.length < 2) throw new Error('Selecione pelo menos 2 imagens pra publicar um carrossel no Instagram.')
            if (imageItems.length > 10) throw new Error('O Instagram aceita no máximo 10 imagens por carrossel.')
          }
          if (urlNetworks.includes('linkedin') && imageItems.length > 20) {
            throw new Error('O LinkedIn aceita no máximo 20 imagens por post.')
          }

          const urls = []
          if (imageItems.length > 0) {
            setFeedback(imageItems.length > 1 ? 'Enviando imagens…' : 'Enviando imagem…')
            for (const item of imageItems) {
              const fd = new FormData()
              fd.append('file', item.file)
              const uploadRes = await authFetch('/posts/media', { method: 'POST', body: fd })
              if (!uploadRes.ok) throw new Error('Falha ao enviar imagem')
              urls.push((await uploadRes.json()).mediaUrl)
            }
          }

          const contentFor = (networks) => {
            for (const n of networks) {
              const c = form.contentByNetwork[n]
              if (c?.content) return c.content
            }
            return ''
          }

          const publishBatch = async (networks, content, mediaUrl) => {
            const matchingIds = accounts
              .filter(a => networks.includes((a.platform || '').toLowerCase()))
              .map(a => a.id)
            if (matchingIds.length === 0) return false

            const res = await authFetch(withCompany(immediate ? '/posts/publish' : '/posts/schedule'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                content,
                mediaUrl,
                ...(immediate ? {} : { scheduledAt: isoDate, recurrence: form.recurrence || null }),
                socialAccountIds: matchingIds,
                // Sem isso o backend não sabe que é Story e publica no feed
                ...(networks.includes('instagram') && form.typesByNetwork.instagram
                  ? { contentTypes: { INSTAGRAM: form.typesByNetwork.instagram } }
                  : {}),
              }),
            })
            if (!res.ok) {
              const d = await res.json().catch(() => ({}))
              throw new Error(d.message || d.detail || `Erro HTTP ${res.status}`)
            }
            return true
          }

          setFeedback(immediate ? 'Publicando agora…' : 'Registrando agendamento…')

          // Redes que publicam todas as imagens juntas, cada uma num post próprio (com o próprio texto);
          // as demais (Facebook) recebem só a primeira imagem
          const multiNetworks = urlNetworks.filter(n =>
            (n === 'instagram' && (instagramIsCarousel || (instagramIsStory && urls.length > 1))) ||
            (n === 'linkedin' && urls.length > 1)
          )
          const singleNetworks = urlNetworks.filter(n => !multiNetworks.includes(n))
          // Cada lote é um post próprio no backend: a falha de um não pode impedir
          // o envio dos outros (antes a exceção do 1º lote abortava o resto).
          const batches = [
            ...multiNetworks.map(n => ({ networks: [n], content: contentFor([n]), mediaUrl: urls.join(',') })),
            ...(singleNetworks.length > 0
              ? [{ networks: singleNetworks, content: contentFor(singleNetworks), mediaUrl: urls[0] || null }]
              : []),
          ]
          let published = false
          const failures = []
          for (const b of batches) {
            try {
              published = (await publishBatch(b.networks, b.content, b.mediaUrl)) || published
            } catch (err) {
              failures.push(`${b.networks.map(n => NETWORK_META[n]?.label || n).join(', ')}: ${err.message}`)
            }
          }

          if (failures.length > 0) {
            setFeedback(`${published ? 'Publicado em parte das redes. ' : ''}Falhou — ${failures.join('; ')}`)
            setLoading(false)
            return
          }

          if (!published) {
            setFeedback('Nenhuma conta Instagram/Facebook/LinkedIn conectada. Vá em Configurações > Redes.')
            setLoading(false)
            return
          }

          notifyScheduled(immediate)
          setLoading(false)
          return
        } catch (err) {
          setFeedback(`Erro ao publicar: ${err.message}`)
          setLoading(false)
          return
        }
      }
    }

    // Nenhum dos fluxos acima se aplicou.
    setLoading(false)
    setFeedback('Nada foi enviado: nenhuma das redes selecionadas tem publicação disponível ainda.')
  }

  // Dados do conteúdo ativo (pra renderizar o form)
  const activeContent = activeNetwork
    ? (form.contentByNetwork[activeNetwork] || emptyNetworkContent())
    : null
  const activeType = activeNetwork ? form.typesByNetwork[activeNetwork] : null
  const activeMeta = activeNetwork ? NETWORK_META[activeNetwork] : null
  const activeNeedsTitle = activeNetwork ? typeNeedsTitle(activeNetwork, activeType) : false

  // Pré-requisitos das ferramentas de IA do conteúdo
  const activeHasContent = (activeContent?.content?.trim().length || 0) > 0
  const activeHasTitle = (activeContent?.title?.trim().length || 0) > 0
  const canHashtags = activeHasContent || activeHasTitle   // hashtags: precisa de conteúdo ou título

  // IA — abre o modal de ideia; depois chama o endpoint Groq via backend
  const handleGenerateCaption = () => {
    if (!activeNetwork || aiBusy) return
    setCaptionModalOpen(true)
  }

  const handleGeneratePostIdeas = async () => {
    const posts = await getAllPosts(companyId, { throwOnError: true })
    const publishedPosts = posts
      .filter(post => post.publishedAt)
      .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
      .map(post => [post.title, post.content].filter(Boolean).join('\n').trim().slice(0, 500))
      .filter(Boolean)
    const res = await authFetch('/ai/generate-post-ideas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ networkId: activeNetwork, publishedPosts: [...new Set(publishedPosts)].slice(0, 5) }),
    })
    if (!res.ok) {
      const error = await res.json().catch(() => ({}))
      throw new Error(error.message || 'Não foi possível gerar ideias. Tente novamente.')
    }
    const { ideas } = await res.json()
    return ideas
  }

  const handleCaptionGenerate = async (idea) => {
    setAiBusy('caption')
    try {
      const res = await authFetch('/ai/generate-caption', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          networkId: activeNetwork,
          idea,
          maxChars: activeMeta?.maxChars || 2200,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || `Erro ${res.status}`)
      }
      return await res.json()
    } finally {
      setAiBusy(null)
    }
  }

  const handleCaptionSelect = (caption, cta) => {
    const content = cta ? `${caption}\n\n${cta}` : caption
    updateNetworkField(activeNetwork, 'content', content)
    setCaptionModalOpen(false)
    setFeedback('Legenda gerada pela IA!')
    setTimeout(() => setFeedback(''), 2000)
  }

  // IA — sugere hashtags via Groq e anexa ao final da legenda
  // Pede hashtags à IA a partir de um texto (legenda escrita ou tema digitado)
  const requestHashtags = async (content, title = '') => {
    const res = await authFetch('/ai/suggest-hashtags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ networkId: activeNetwork, content, title }),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.message || `Erro ${res.status}`)
    }
    const { hashtags } = await res.json()
    return Array.isArray(hashtags) ? hashtags : []
  }

  const appendHashtags = (tags) => {
    const existing = (activeContent?.content || '').trimEnd()
    const block = (existing ? existing + '\n\n' : '') + tags.join(' ')
    updateNetworkField(activeNetwork, 'content', block.slice(0, activeMeta?.maxChars || 5000))
  }

  // Janela de tema (sem legenda ainda): a IA sugere e a pessoa escolhe quais entram
  const handleHashtagsGenerate = async (topic) => {
    setAiBusy('hashtags')
    try { return await requestHashtags(topic) } finally { setAiBusy(null) }
  }
  const handleHashtagsSelect = (tags) => {
    appendHashtags(tags)
    setHashtagModalOpen(false)
    setFeedback('Hashtags adicionadas!')
    setTimeout(() => setFeedback(''), 2000)
  }

  const handleSuggestHashtags = async () => {
    if (!activeNetwork || aiBusy) return
    // Sem legenda nem título não há do que tirar hashtags: pergunta o tema
    if (!canHashtags) { setHashtagModalOpen(true); return }
    setAiBusy('hashtags')
    setFeedback('')
    try {
      const hashtags = await requestHashtags(activeContent?.content || '', activeContent?.title || '')
      appendHashtags(hashtags)
      setFeedback('Hashtags adicionadas!')
    } catch (err) {
      setFeedback(`Erro: ${err.message}`)
    } finally {
      setAiBusy(null)
      setTimeout(() => setFeedback(''), 2000)
    }
  }

  // Intenção de IA vinda do dashboard.
  // As ferramentas de IA precisam de uma rede ativa pra saber formato e limite
  // de caracteres. Se o usuário chegou aqui pelo card de sugestões e ainda não
  // escolheu rede nenhuma, seleciona a primeira conta conectada (ou Instagram)
  // pra que a ação aconteça de fato, em vez de abrir um compositor vazio.
  const aiIntentDone = useRef(false)
  useEffect(() => {
    if (isEditing || aiIntentDone.current || !['ideas', 'caption', 'hashtags'].includes(aiIntent)) return

    let cancelled = false
    ;(async () => {
      let target = activeNetwork
      if (!target) {
        let candidate = 'instagram'
        try {
          const accounts = await getSocialAccounts(companyId)
          const connected = accounts?.find(a => NETWORK_IDS.includes(a.platform))
          if (connected) candidate = connected.platform
        } catch { /* sem contas: segue com o padrão */ }
        if (cancelled) return
        toggleNetwork(candidate)
        target = candidate
      }
      if (cancelled || !target) return

      // A primeira execução do efeito pode ser cancelada pelo StrictMode.
      aiIntentDone.current = true
      if (aiIntent === 'hashtags') {
        setHashtagModalOpen(true)
      } else {
        setCaptionModalOpen(true)
      }
    })()

    return () => { cancelled = true }
  }, [aiIntent, isEditing]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="composer">
      <div className="composer__topbar">
        <button
          type="button"
          className="composer__back"
          onClick={() => navigate('/dashboard/posts')}
        >
          <LuArrowLeft size={16} /> Voltar
        </button>
        <h1>{isEditing ? 'Editar post' : duplicateId ? 'Duplicar post' : 'Novo post'}</h1>
        <span className="composer__context-badge" title="Trocar contexto no menu lateral">
          Publicando como: <strong>{activeContext.personal ? 'Pessoal' : activeContext.name}</strong>
        </span>
      </div>

      {!canCreatePost && (
        <div className="composer__notice composer__notice--error">
          Seu cargo em <strong>{activeContext.name}</strong> não permite criar posts. Peça a um administrador
          pra liberar a permissão "Criar posts" na aba Papéis da equipe.
        </div>
      )}
      {canCreatePost && isEditing && editingPost && !editable && (
        <div className="composer__notice">
          {editingPost.status === 'scheduled' && 'Este post está agendado. Para editar, cancele o agendamento na lista de posts — ele volta para rascunhos.'}
          {editingPost.status === 'pending' && (isMyPost
            ? 'Este post está aguardando aprovação. Para editar, retire-o da aprovação na lista de posts.'
            : 'Este post está aguardando aprovação. Revise-o pela lista de posts.')}
          {['draft', 'rejected'].includes(editingPost.status) && 'Só o autor pode editar este post.'}
          {editingPost.status === 'processing' && 'Este post está sendo processado pelas redes. Acompanhe o resultado na lista de posts.'}
          {editingPost.status === 'partial' && 'Este post foi publicado em parte das redes. Tente novamente nas redes com falha pela lista de posts.'}
          {editingPost.status === 'failed' && 'Este post falhou. Consulte os erros e tente novamente pela lista de posts.'}
          {editingPost.status === 'published' && 'Posts já publicados não podem ser editados.'}
        </div>
      )}
      {editable && editingPost?.status === 'rejected' && editingPost.rejectionReason && (
        <div className="composer__notice composer__notice--error">
          <strong>{editingPost.reviewedByName || 'O revisor'} pediu alterações:</strong> {editingPost.rejectionReason}
        </div>
      )}
      {canCreatePost && !canScheduleDirectly && editable && (
        <div className="composer__notice">
          Em <strong>{activeContext.name}</strong>, seus posts passam por aprovação: quando um revisor aprovar,
          ele é publicado na data escolhida.
        </div>
      )}

      <div className="composer__layout">
        {/* Coluna esquerda — formulário */}
        <div className="composer__form">

          {/* PASSO 1 — Redes */}
          <div className="composer__step">
            <div className="composer__step-head">
              <span className="composer__step-num">1</span>
              <h3>Em quais redes você quer publicar?</h3>
            </div>
            <div className="composer__networks" data-tour="composer-networks">
              {NETWORK_IDS.map(id => {
                const meta = NETWORK_META[id]
                const Icon = NETWORK_ICONS[id]
                const selected = form.networks.includes(id)
                const incompatReason = !selected
                  ? getIncompatibilityReason(id, form.networks, form.typesByNetwork)
                  : null
                const blocked = Boolean(incompatReason)
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={blocked}
                    aria-pressed={selected}
                    title={blocked ? incompatReason : undefined}
                    className={`composer__network-pill${selected ? ' composer__network-pill--active' : ''}${blocked ? ' composer__network-pill--blocked' : ''}`}
                    style={selected ? { borderColor: networkColor(id, theme), color: networkColor(id, theme) } : {}}
                    onClick={() => toggleNetwork(id)}
                  >
                    <Icon size={18} />
                    {meta.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* PASSO 2 — Tipo por rede */}
          {hasNetworks && (
            <div className="composer__step">
              <div className="composer__step-head">
                <span className="composer__step-num">2</span>
                <h3>Que tipo de conteúdo em cada rede?</h3>
              </div>
              <div className="composer__type-groups">
                {form.networks.map(networkId => {
                  const meta = NETWORK_META[networkId]
                  const Icon = NETWORK_ICONS[networkId]
                  const selectedType = form.typesByNetwork[networkId]
                  const insight = typeInsights[networkId]
                  return (
                    <div key={networkId} className="composer__type-group">
                      <span className="composer__type-group-label">
                        <Icon size={14} style={{ color: networkColor(networkId, theme) }} />
                        {meta.label}
                      </span>
                      <div className="composer__type-pills">
                        {meta.types.map(t => {
                          const recommended = insight?.type === t.id
                          return (
                            <button
                              key={t.id}
                              type="button"
                              className={`composer__type-pill${selectedType === t.id ? ' composer__type-pill--active' : ''}${recommended ? ' composer__type-pill--rec' : ''}`}
                              style={selectedType === t.id ? { borderColor: networkColor(networkId, theme), color: networkColor(networkId, theme), background: `${networkColor(networkId, theme)}10` } : {}}
                              onClick={() => setTypeForNetwork(networkId, t.id)}
                              title={recommended ? 'Formato que mais trouxe alcance neste perfil nos últimos 30 dias' : undefined}
                            >
                              {recommended && <LuSparkles size={11} className="composer__type-rec-ic" />}
                              {t.label}
                              <span className="composer__type-pill-orient">
                                {t.orientation === 'vertical' && '9:16'}
                                {t.orientation === 'square' && '1:1'}
                                {t.orientation === 'horizontal' && '16:9'}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                      {insight && (
                        <p className="composer__type-insight">
                          <LuSparkles size={13} />
                          <span>
                            <strong>{insight.label}</strong> trouxeram <strong>{insight.share}%</strong> do
                            seu alcance no {meta.label} nos últimos 30 dias.
                          </span>
                        </p>
                      )}
                      {networkId === 'youtube' && selectedType === 'shorts' && (
                        <p className="composer__type-warning">
                          O YouTube classifica vídeos como Shorts <strong>automaticamente</strong> com base no arquivo enviado: duração máxima de <strong>60 segundos</strong> e proporção <strong>vertical (9:16)</strong>. O hashtag #Shorts é adicionado para ajudar na descoberta, mas não substitui esses requisitos.
                        </p>
                      )}
                      {networkId === 'tiktok' && (
                        <div className="composer__type-privacy">
                          <span className="composer__type-group-label">Quem pode ver esse post no TikTok</span>
                          {tiktokCreatorInfoLoading && (
                            <p className="composer__type-insight">
                              <LuLoaderCircle size={13} className="composer__ai-spin" />
                              <span>Carregando as opções de privacidade da sua conta TikTok…</span>
                            </p>
                          )}
                          {!tiktokCreatorInfoLoading && tiktokCreatorInfoError && (
                            <p className="composer__type-warning">{tiktokCreatorInfoError}</p>
                          )}
                          {!tiktokCreatorInfoLoading && !tiktokCreatorInfoError && (
                            <div className="composer__type-pills">
                              {(tiktokCreatorInfo?.privacy_level_options || ['SELF_ONLY']).map(level => {
                                const active = (form.contentByNetwork['tiktok']?.privacyLevel || tiktokCreatorInfo?.privacy_level_options?.[0]) === level
                                return (
                                  <button
                                    key={level}
                                    type="button"
                                    className={`composer__type-pill${active ? ' composer__type-pill--active' : ''}`}
                                    style={active ? { borderColor: networkColor('tiktok', theme), color: networkColor('tiktok', theme), background: `${networkColor('tiktok', theme)}10` } : {}}
                                    onClick={() => updateNetworkField('tiktok', 'privacyLevel', level)}
                                  >
                                    {TIKTOK_PRIVACY_LABELS[level] || level}
                                  </button>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* PASSO 3 — Conteúdo (com tabs per-network) */}
          {hasNetworks && activeContent && (
            <div className="composer__step">
              <div className="composer__step-head">
                <span className="composer__step-num">3</span>
                <h3>Conteúdo da publicação</h3>
                {form.networks.length > 1 && (
                  <button
                    type="button"
                    className="composer__copy-all"
                    onClick={copyToAllNetworks}
                    title="Copia o conteúdo da rede atual pra todas as outras"
                  >
                    Aplicar a todas
                  </button>
                )}
              </div>

              {/* Tabs por rede (só com 2+) */}
              {form.networks.length > 1 && (
                <div className="composer__net-tabs">
                  {form.networks.map(n => {
                    const meta = NETWORK_META[n]
                    const Icon = NETWORK_ICONS[n]
                    const isActive = n === activeNetwork
                    return (
                      <button
                        key={n}
                        type="button"
                        className={`composer__net-tab${isActive ? ' composer__net-tab--active' : ''}`}
                        style={isActive ? { color: networkColor(n, theme), borderColor: networkColor(n, theme) } : {}}
                        onClick={() => setActiveNetwork(n)}
                      >
                        <Icon size={14} />
                        {meta.label}
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Formulário da rede ativa */}
              <div className="composer__net-form" style={{ borderColor: form.networks.length > 1 ? networkColor(activeNetwork, theme) : undefined }}>
                {activeNeedsTitle && (
                  <div className="composer__field">
                    <label htmlFor="title">
                      Título <span className="composer__required">obrigatório no {activeMeta?.label}</span>
                    </label>
                    <input
                      id="title"
                      type="text"
                      placeholder={`Título pro ${activeMeta?.label}...`}
                      value={activeContent.title}
                      onChange={e => updateNetworkField(activeNetwork, 'title', e.target.value.slice(0, 100))}
                    />
                    <span className="composer__counter">{activeContent.title.length} / 100</span>
                  </div>
                )}

                <div className="composer__field">
                  <label htmlFor="content">
                    {activeNeedsTitle ? 'Descrição' : 'Legenda'} pro {activeMeta?.label}
                  </label>

                  {/* Ferramentas de IA — geram legenda e hashtags */}
                  <div className="composer__ai-tools" data-tour="composer-ai">
                    <button
                      type="button"
                      className="composer__ai-btn"
                      onClick={handleGenerateCaption}
                      disabled={aiBusy !== null}
                      title="Gerar uma legenda com IA"
                    >
                      {aiBusy === 'caption'
                        ? <LuLoaderCircle size={14} className="composer__ai-spin" />
                        : <LuWandSparkles size={14} />}
                      Gerar legenda
                    </button>
                    <button
                      type="button"
                      className="composer__ai-btn"
                      onClick={handleSuggestHashtags}
                      disabled={aiBusy !== null}
                      title={canHashtags
                        ? 'Sugerir hashtags com IA baseadas no seu conteúdo'
                        : 'Diga o tema do post e a IA sugere as hashtags'}
                    >
                      {aiBusy === 'hashtags'
                        ? <LuLoaderCircle size={14} className="composer__ai-spin" />
                        : <LuHash size={14} />}
                      Hashtags
                    </button>
                  </div>

                  <textarea
                    id="content"
                    placeholder={`Escreva o conteúdo pro ${activeMeta?.label}...`}
                    value={activeContent.content}
                    onChange={e => updateNetworkField(
                      activeNetwork,
                      'content',
                      e.target.value.slice(0, activeMeta?.maxChars || 5000)
                    )}
                    rows={7}
                  />
                  <span className="composer__counter">
                    {activeContent.content.length} / {activeMeta?.maxChars}
                  </span>
                </div>

              </div>
            </div>
          )}

          {/* PASSO 4 — Mídia compartilhada entre todas as redes */}
          {hasNetworks && (
            <div className="composer__step">
              <div className="composer__step-head">
                <span className="composer__step-num">4</span>
                <h3>
                  <LuImage size={16} /> Mídia da publicação
                </h3>
              </div>
              <p className="composer__hint">
                Imagens e vídeos enviados aqui serão usados em todas as redes selecionadas.
              </p>
              <MediaUploader
                media={form.media}
                onChange={handleMediaChange}
                allowedImageMimeTypes={allowedImageMimeTypes}
                onRejected={allowedImageMimeTypes ? handleMediaRejected : null}
                validateImage={validateImageAspect}
                onAspectRejected={handleAspectRejected}
                onSizeRejected={handleAspectRejected}
              />
              {aspectRatioIssues.map((issue, idx) => (
                <p key={idx} className="composer__type-warning">
                  {issue.message}
                </p>
              ))}
              {carouselIssue && (
                <p className="composer__type-warning">{carouselIssue}</p>
              )}
            </div>
          )}

          {/* PASSO 5 — Agendamento (global) */}
          {hasNetworks && (
            <div className="composer__step" data-tour="composer-schedule">
              <div className="composer__step-head">
                <span className="composer__step-num">5</span>
                <h3>Quando publicar?</h3>
              </div>
              <div className="composer__field">
                <label>
                  <LuCalendarClock size={14} /> Data e hora
                </label>
                <DateTimePicker
                  value={form.scheduledFor}
                  onChange={(v) => setForm(f => ({ ...f, scheduledFor: v }))}
                  placeholder="Escolha quando publicar"
                  openUpward
                  getBestTimes={bestTimeSlots}
                />
                <span className="composer__hint">
                  {canScheduleDirectly && !isEditing
                    ? 'Deixe vazio pra publicar agora. Vale pra todas as redes.'
                    : 'Obrigatória pra enviar. Vale pra todas as redes.'}
                </span>
              </div>
              {form.scheduledFor && (
                <div className="composer__field">
                  <label htmlFor="composer-recurrence">
                    <LuRepeat size={14} /> Repetir
                  </label>
                  <RecurrenceSelect
                    id="composer-recurrence"
                    value={form.recurrence}
                    onChange={(v) => setForm(f => ({ ...f, recurrence: v }))}
                    scheduledFor={form.scheduledFor}
                    openUpward
                  />
                  {form.recurrence && (
                    <span className="composer__hint">
                      Cada publicação agenda a próxima. Para parar, cancele o próximo agendamento em Posts.
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Coluna direita — preview */}
        <aside className="composer__preview-wrap" data-tour="composer-preview">
          <PhonePreview
            networks={form.networks}
            typesByNetwork={form.typesByNetwork}
            contentByNetwork={form.contentByNetwork}
            media={form.media}
            user={user}
            activeNetwork={activeNetwork}
            onActiveNetworkChange={setActiveNetwork}
          />
        </aside>
      </div>

      {captionModalOpen && activeNetwork && (
        <CaptionIdeaModal
          networkLabel={activeMeta?.label || activeNetwork}
          initialIdea={captionSeed}
          onGenerateIdeas={aiIntent === 'ideas' ? handleGeneratePostIdeas : undefined}
          onGenerate={handleCaptionGenerate}
          onSelect={(caption, cta) => { setCaptionSeed(''); handleCaptionSelect(caption, cta) }}
          onClose={() => { setCaptionSeed(''); setCaptionModalOpen(false); setAiBusy(null) }}
        />
      )}

      {hashtagModalOpen && activeNetwork && (
        <HashtagIdeaModal
          networkLabel={activeMeta?.label || activeNetwork}
          onGenerate={handleHashtagsGenerate}
          onSelect={handleHashtagsSelect}
          onClose={() => { setHashtagModalOpen(false); setAiBusy(null) }}
        />
      )}

      {/* Tela de envio: carregando → concluído (ou erro) */}
      {submitting && (
        <SubmitOverlay
          phase={loading ? 'sending' : submitResult ? 'success' : submitError ? 'error' : 'sending'}
          title={loading
            ? (!canScheduleDirectly ? 'Enviando para aprovação' : form.scheduledFor || isEditing ? 'Agendando seu post' : 'Publicando seu post')
            : submitResult ? submitResult.title : 'Não deu pra enviar o post'}
          message={loading ? null : submitResult ? submitResult.message : submitError}
          step={feedback}
          progress={uploadProgress}
          onViewPosts={() => navigate('/dashboard/posts')}
          onClose={() => setSubmitting(false)}
        />
      )}

      {/* Barra fixa de ações */}
      <div className="composer__actions">
        {(feedback || !duplicateReady) && <span className="composer__feedback">{feedback || 'Carregando publicação…'}</span>}
        {loading && uploadProgress > 0 && uploadProgress < 100 && (
          <div className="composer__upload-bar">
            <div className="composer__upload-fill" style={{ width: `${uploadProgress}%` }} />
          </div>
        )}

        <button
          type="button"
          className="composer__btn composer__btn--ghost"
          onClick={() => handleSave('draft')}
          disabled={loading || !duplicateReady || !hasAnyContent || !canCreatePost || !editable}
        >
          <LuSave size={15} /> Salvar rascunho
        </button>

        <button
          type="button"
          className="composer__btn composer__btn--primary"
          onClick={() => handleSave('scheduled')}
          disabled={loading || !duplicateReady || !canSubmit || !canCreatePost || !editable}
        >
          {canScheduleDirectly
            ? <><LuCalendarClock size={15} /> {form.scheduledFor || isEditing ? 'Agendar' : 'Publicar agora'}</>
            : <><LuSend size={15} /> Enviar para aprovação</>}
        </button>
      </div>
    </div>
  )
}
