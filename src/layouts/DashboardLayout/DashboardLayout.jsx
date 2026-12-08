import { useState } from 'react'
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import Sidebar from '../../components/Sidebar/Sidebar'
import SearchModal from '../../components/SearchModal/SearchModal'
import ShortcutsModal from '../../components/ShortcutsModal/ShortcutsModal'
import { TourProvider } from '../../components/Tour/TourProvider'
import ImportAccountsModal from '../../pages/Dashboard/Equipes/components/ImportAccountsModal'
import ReconnectBanner from '../../components/ReconnectBanner/ReconnectBanner'
import LiveChatWidget from '../../pages/Dashboard/Suporte/components/LiveChatWidget'
import useKeyboardShortcuts from '../../hooks/useKeyboardShortcuts'
import { useTeam } from '../../contexts/TeamContext'
import './DashboardLayout.css'

export default function DashboardLayout() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // No Composer a barra de ações ocupa o rodapé: no celular o botão do chat sai de cena
  const onComposer = /^\/dashboard\/posts\/(novo|[^/]+\/editar)$/.test(pathname)
  const { pendingImport, dismissPendingImport, can } = useTeam()
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)

  // Substituiu o antigo PostModal por navegação pra página de composição
  const openComposer = () => navigate('/dashboard/posts/novo')

  useKeyboardShortcuts({
    'mod+k': () => setShowSearch(true),
    '/':     () => setShowSearch(true),
    'n':     () => { if (can('createPost')) openComposer() },
    '?':     () => setShowShortcuts(true),
  })

  return (
    <TourProvider onExpandSidebar={() => setIsCollapsed(false)} onSupportChatChange={setChatOpen}>
    <div className={`dashboard-layout ${isCollapsed ? 'dashboard-layout--collapsed' : ''}${onComposer ? ' dashboard-layout--composer' : ''}`}>
      <Sidebar
        isCollapsed={isCollapsed}
        onToggle={() => setIsCollapsed(c => !c)}
        onNewPost={openComposer}
        onOpenSearch={() => setShowSearch(true)}
      />
      <main className="dashboard-main">
        <ReconnectBanner />
        <Outlet context={{ openSupportChat: () => setChatOpen(true) }} />
      </main>

      <SearchModal
        isOpen={showSearch}
        onClose={() => setShowSearch(false)}
        onNewPost={openComposer}
      />

      <ShortcutsModal
        isOpen={showShortcuts}
        onClose={() => setShowShortcuts(false)}
      />

      <ImportAccountsModal
        team={pendingImport}
        isOpen={Boolean(pendingImport)}
        onClose={dismissPendingImport}
      />
      <LiveChatWidget open={chatOpen} onOpenChange={setChatOpen} />
    </div>
    </TourProvider>
  )
}
