import { useEffect, useState } from 'react';
import { GlobalSearchModal } from './components/layout/GlobalSearchModal';
import { SettingsTrashModal } from './components/layout/SettingsTrashModal';
import { Sidebar } from './components/layout/Sidebar';
import { TopHeader } from './components/layout/TopHeader';
import { SendToForgeModal } from './components/ecosystem/SendToForgeModal';
import { ComparisonLabView } from './components/modules/ComparisonLabView';
import { DashboardView } from './components/modules/DashboardView';
import { DecisionIntelligenceView } from './components/modules/DecisionIntelligenceView';
import { DocumentIntelligenceView } from './components/modules/DocumentIntelligenceView';
import { EcosystemHubView } from './components/modules/EcosystemHubView';
import { KnowledgeBaseView } from './components/modules/KnowledgeBaseView';
import { ProjectWorkspaceView } from './components/modules/ProjectWorkspaceView';
import { ResearchCenterView } from './components/modules/ResearchCenterView';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { ToastContainer } from './components/ui/ToastContainer';
import { EcosystemProvider } from './context/EcosystemContext';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';

function NexusShell() {
  const { activeModule } = useWorkspace();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'settings' | 'ai' | 'trash'>('settings');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openSettingsModal = (tab: 'settings' | 'ai' | 'trash') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenSettings={openSettingsModal}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopHeader
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenSettings={openSettingsModal}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeModule === 'dashboard' && <DashboardView />}
          {activeModule === 'research' && <ResearchCenterView />}
          {activeModule === 'compare' && <ComparisonLabView />}
          {activeModule === 'documents' && <DocumentIntelligenceView />}
          {activeModule === 'decision' && <DecisionIntelligenceView />}
          {activeModule === 'knowledge' && <KnowledgeBaseView />}
          {activeModule === 'projects' && <ProjectWorkspaceView />}
          {activeModule === 'ecosystem' && <EcosystemHubView />}
        </main>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <SendToForgeModal />
      <SettingsTrashModal
        open={settingsOpen}
        activeTab={settingsTab}
        onChangeTab={setSettingsTab}
        onClose={() => setSettingsOpen(false)}
      />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceProvider>
        <EcosystemProvider>
          <NexusShell />
        </EcosystemProvider>
      </WorkspaceProvider>
    </ErrorBoundary>
  );
}
