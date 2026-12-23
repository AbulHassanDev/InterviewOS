import { useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppProvider, useApp } from './contexts/AppContext';
import { EnterpriseProvider } from './contexts/EnterpriseContext';
import { LandingPage } from './components/LandingPage';
import { WorkspaceShell } from './components/WorkspaceShell';
import { CandidateInvitePortal } from './components/CandidateInvitePortal';
import { EASE_EDITORIAL, PageTransition } from './components/MotionPrimitives';
import { DashboardView } from './components/views/DashboardView';
import { ProfileResumesView } from './components/views/ProfileResumesView';
import { PipelinesView } from './components/views/PipelinesView';
import { PrepPlanView } from './components/views/PrepPlanView';
import { QuestionBankView } from './components/views/QuestionBankView';
import { AnswerLibraryView } from './components/views/AnswerLibraryView';
import { MockInterviewView } from './components/views/MockInterviewView';
import { TechPracticeView } from './components/views/TechPracticeView';
import { LiveCoachView } from './components/views/LiveCoachView';
import { CandidatesIntegrityView } from './components/views/CandidatesIntegrityView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { EnterpriseBillingView } from './components/views/EnterpriseBillingView';
import { PrivacyCenterView } from './components/views/PrivacyCenterView';
import { SettingsView } from './components/views/SettingsView';
import { AdminConsoleView } from './components/views/AdminConsoleView';

function readInitialInviteCode(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('invite')?.trim();
    return code || null;
  } catch {
    return null;
  }
}

function InterviewOSRouter() {
  const { authReady, firebaseUser, profile, activeView } = useApp();
  const [inviteCode, setInviteCode] = useState<string | null>(() => readInitialInviteCode());

  const handleExitInvite = () => {
    setInviteCode(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('invite');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors
    }
  };

  if (inviteCode) {
    return (
      <MotionConfig reducedMotion={profile?.reducedMotion ? 'always' : 'user'}>
        <ErrorBoundary scope="view" resetKey={inviteCode}>
          <CandidateInvitePortal inviteCode={inviteCode} onExitPortal={handleExitInvite} />
        </ErrorBoundary>
      </MotionConfig>
    );
  }

  const renderView = () => {
    switch (activeView) {
      case 'dashboard':
        return <DashboardView />;
      case 'profile':
        return <ProfileResumesView />;
      case 'targets':
        return <PipelinesView />;
      case 'plan':
        return <PrepPlanView />;
      case 'questions':
        return <QuestionBankView />;
      case 'answers':
        return <AnswerLibraryView />;
      case 'mock':
        return <MockInterviewView />;
      case 'tech_practice':
        return <TechPracticeView />;
      case 'live_coach':
        return <LiveCoachView />;
      case 'history':
        return <CandidatesIntegrityView />;
      case 'analytics':
        return <AnalyticsView />;
      case 'billing':
        return <EnterpriseBillingView />;
      case 'privacy':
        return <PrivacyCenterView />;
      case 'settings':
        return <SettingsView />;
      case 'admin':
        return <AdminConsoleView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <MotionConfig reducedMotion={profile?.reducedMotion ? 'always' : 'user'}>
      {!authReady ? (
        <div className="min-h-screen bg-white flex items-center justify-center">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE_EDITORIAL }}
            className="text-center space-y-5"
          >
            <div className="mx-auto w-10 h-10 rounded-full bg-[#121317] text-white flex items-center justify-center font-display text-xs font-semibold tracking-tight">
              OS
            </div>
            <div className="space-y-1">
              <p className="font-display text-lg font-medium tracking-tight text-[#121317]">InterviewOS</p>
              <p className="text-xs text-[#5F6368]">Preparing workspace</p>
            </div>
            <div className="w-32 h-[2px] bg-[#E8EAED] rounded-full overflow-hidden mx-auto">
              <motion.div
                className="h-full w-1/2 bg-[#121317] rounded-full"
                animate={{ x: ['-100%', '200%'] }}
                transition={{ duration: 1.15, repeat: Infinity, ease: 'easeInOut' }}
              />
            </div>
          </motion.div>
        </div>
      ) : !firebaseUser ? (
        <LandingPage />
      ) : (
        <WorkspaceShell>
          <ErrorBoundary scope="view" resetKey={activeView}>
            <AnimatePresence mode="wait">
              <PageTransition viewKey={activeView}>{renderView()}</PageTransition>
            </AnimatePresence>
          </ErrorBoundary>
        </WorkspaceShell>
      )}
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <EnterpriseProvider>
          <InterviewOSRouter />
        </EnterpriseProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}
