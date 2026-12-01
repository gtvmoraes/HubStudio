import { useState, useRef, useEffect } from 'react'
import { LuCamera, LuCheck, LuAtSign, LuLock } from 'react-icons/lu'
import { useAuth } from '../../../../contexts/AuthContext'
import Button from '../../../../components/Button/Button'
import UserAvatar from '../../../../components/UserAvatar/UserAvatar'
import { updateProfile } from '../../../../services/settings'
import { normalizeUsername, validateUsername, suggestUsername, USERNAME_MAX } from '../../../../utils/username'

const TIMEZONES = [
  'America/Sao_Paulo (GMT-3)',
  'America/Manaus (GMT-4)',
  'America/Noronha (GMT-2)',
  'Europe/Lisbon (GMT+1)',
]
const LANGUAGES = ['Português (Brasil)', 'English (US)', 'Español']
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const PHOTO_MAX = 5 * 1024 * 1024

const formFromUser = (user) => ({
  username: user?.username || '',
  bio: user?.bio || '',
  timezone: TIMEZONES.find(t => t.startsWith(user?.timezone || 'America/Sao_Paulo')) || TIMEZONES[0],
  language: user?.language || LANGUAGES[0],
})

export default function PerfilTab() {
  const { user, updateUser } = useAuth()
  const fileRef = useRef(null)
  const [photoPreview, setPhotoPreview] = useState(null)   // prévia local antes de salvar
  const [photoFile, setPhotoFile] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState(() => formFromUser(user))
  const [saved, setSaved] = useState(false)

  // Libera a URL da prévia quando ela é trocada ou o componente sai
  useEffect(() => () => { if (photoPreview) URL.revokeObjectURL(photoPreview) }, [photoPreview])

  const update = (key, value) => { setForm(f => ({ ...f, [key]: value })); setError('') }

  // AGUARDANDO BACKEND: o @ deveria ser gerado no cadastro (nome_sobrenome + contador).
  // Enquanto a conta não tiver um, sugerimos a base e a pessoa salva.
  const hasUsername = Boolean(user?.username)
  const suggestion = suggestUsername(user?.name)
  const usernameError = form.username ? validateUsername(form.username) : ''
  const original = formFromUser(user)
  const dirty = Boolean(photoFile) || Object.keys(original).some(k => form[k] !== original[k])

  const handlePhoto = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''   // permite escolher o mesmo arquivo de novo depois
    if (!file) return
    if (file.size > PHOTO_MAX || !PHOTO_TYPES.includes(file.type)) {
      setError('Selecione uma imagem JPG, PNG, WebP ou GIF de até 5 MB.')
      return
    }
    setError('')
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
  }

  const cancelPhoto = () => { setPhotoFile(null); setPhotoPreview(null) }

  const handleSave = async (e) => {
    e.preventDefault()
    const problem = validateUsername(form.username)
    if (problem) { setError(`Nome de usuário: ${problem}`); return }
    setLoading(true)
    setError('')
    try {
      // Nome e e-mail não são editáveis aqui, mas o backend exige os dois no PUT
      const updated = await updateProfile({
        name: user.name,
        email: user.email,
        username: form.username,
        bio: form.bio,
        timezone: form.timezone.split(' ')[0],
        language: form.language,
      }, photoFile)
      updateUser({ ...user, ...updated })
      setForm(formFromUser({ ...user, ...updated }))
      setPhotoFile(null)
      setPhotoPreview(null)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <form className="set-section" onSubmit={handleSave}>
      <div className="set-section__head">
        <h2>Perfil pessoal</h2>
        <p>Atualize suas informações e como você aparece na plataforma.</p>
      </div>

      <div className="set-card">
        <div className="set-avatar-row">
          <div className="set-avatar">
            <UserAvatar user={user} src={photoPreview ?? undefined} className="set-avatar__media" />
            <button type="button" className="set-avatar__edit" onClick={() => fileRef.current?.click()} aria-label="Trocar foto">
              <LuCamera size={14} />
            </button>
            <input ref={fileRef} type="file" accept={PHOTO_TYPES.join(',')} hidden onChange={handlePhoto} />
          </div>
          <div className="set-avatar-info">
            <strong>{user?.name || 'Seu nome'}</strong>
            {hasUsername
              ? <span>@{user.username}</span>
              : <span className="set-avatar-info__muted">Você ainda não tem um @</span>}
            {photoFile ? (
              <span className="set-avatar-info__photo">
                Nova foto pronta. Clique em <b>Salvar alterações</b> para enviar.
                <button type="button" onClick={cancelPhoto}>Desfazer</button>
              </span>
            ) : (
              <button type="button" className="set-avatar-info__link" onClick={() => fileRef.current?.click()}>
                {user?.profilePictureUrl ? 'Trocar foto' : 'Adicionar foto'}
              </button>
            )}
          </div>
        </div>

        <div className="set-form-grid">
          <div className="set-field set-field--full">
            <label htmlFor="pf-name">Nome completo</label>
            <div className="set-input-locked">
              <input id="pf-name" value={user?.name || ''} readOnly aria-readonly="true" />
              <LuLock size={14} aria-hidden="true" />
            </div>
          </div>

          <div className="set-field">
            <label htmlFor="pf-user">Nome de usuário</label>
            <div className={`set-input-prefix${usernameError ? ' set-input-prefix--error' : ''}`}>
              <LuAtSign size={15} />
              <input
                id="pf-user"
                value={form.username}
                maxLength={USERNAME_MAX}
                onChange={e => update('username', normalizeUsername(e.target.value))}
                placeholder={suggestion}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={Boolean(usernameError)}
                aria-describedby="pf-user-hint"
              />
            </div>
            {usernameError ? (
              <p id="pf-user-hint" className="set-field__error">{usernameError}</p>
            ) : !form.username ? (
              <p id="pf-user-hint">
                Sugestão: <b>@{suggestion}</b>{' '}
                <button type="button" className="set-field__inline-btn" onClick={() => update('username', suggestion)}>Usar</button>
              </p>
            ) : (
              <p id="pf-user-hint">Letras minúsculas, números, "_" e ".". Você pode trocar quando quiser.</p>
            )}
          </div>

          <div className="set-field">
            <label htmlFor="pf-email">E-mail</label>
            <div className="set-input-locked">
              <input id="pf-email" type="email" value={user?.email || ''} readOnly aria-readonly="true" />
              <LuLock size={14} aria-hidden="true" />
            </div>
          </div>

          <div className="set-field set-field--full">
            <label htmlFor="pf-bio">Bio</label>
            <textarea id="pf-bio" rows={3} value={form.bio} onChange={e => update('bio', e.target.value)} placeholder="Conte um pouco sobre você ou sua marca…" />
          </div>

          <div className="set-field">
            <label htmlFor="pf-tz">Fuso horário de preferência</label>
            <select id="pf-tz" value={form.timezone} onChange={e => update('timezone', e.target.value)}>
              {TIMEZONES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <p>Os horários de agendamento são informados no fuso de São Paulo.</p>
          </div>

          <div className="set-field">
            <label htmlFor="pf-lang">Idioma de preferência</label>
            <select id="pf-lang" value={form.language} onChange={e => update('language', e.target.value)}>
              {LANGUAGES.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
            <p>A interface está disponível em português.</p>
          </div>
        </div>

        <div className="set-card__actions">
          {error && <p role="alert">{error}</p>}
          <Button type="submit" loading={loading} disabled={loading || !dirty || Boolean(usernameError)} icon={saved ? <LuCheck size={16} /> : null}>
            {saved ? 'Salvo!' : 'Salvar alterações'}
          </Button>
        </div>
      </div>
    </form>
  )
}
