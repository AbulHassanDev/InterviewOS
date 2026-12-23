import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  GitBranch,
  Mic,
  ShieldCheck,
  CreditCard,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { useEnterprise } from '../contexts/EnterpriseContext';
import { DEFAULT_AVATAR_PATH } from '../lib/constants';
import { EASE_EDITORIAL } from './MotionPrimitives';
import type { WorkspaceView } from '../types/interviewos';
import type { EnterpriseRole } from '../types/enterprise';

interface HubDef {
  id: 'overview' | 'pipelines' | 'interviews' | 'candidates' | 'billing';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultView: WorkspaceView;
  views: Array<{ id: WorkspaceView; label: string; adminOnly?: boolean }>;
}

const HUBS: HubDef[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutDashboard,
    defaultView: 'dashboard',
    views: [{ id: 'dashboard', label: 'Overview' }],
  },
  {
    id: 'pipelines',
    label: 'Pipelines',
    icon: GitBranch,
    defaultView: 'targets',
    views: [
      { id: 'targets', label: 'Hiring Pipelines' },
      { id: 'plan', label: 'Prep Plans' },
      { id: 'questions', label: 'Question Bank' },
      { id: 'answers', label: 'Answer Library' },
    ],
  },
  {
    id: 'interviews',
    label: 'Live Interviews',
    icon: Mic,
    defaultView: 'mock',
    views: [
      { id: 'mock', label: 'Interview Studio' },
      { id: 'tech_practice', label: 'Technical Lab' },
      { id: 'live_coach', label: 'Live Coach' },
    ],
  },
  {
    id: 'candidates',
    label: 'Candidates & Integrity',
    icon: ShieldCheck,
    defaultView: 'history',
    views: [
      { id: 'history', label: 'Shortlist & Integrity' },
      { id: 'analytics', label: 'Analytics' },
    ],
  },
  {
    id: 'billing',
    label: 'Billing & Workspace',
    icon: CreditCard,
    defaultView: 'billing',
    views: [
      { id: 'billing', label: 'Plan & Team' },
      { id: 'profile', label: 'Profile & Resumes' },
      { id: 'privacy', label: 'Privacy' },
      { id: 'settings', label: 'Accessibility' },
      { id: 'admin', label: 'Admin', adminOnly: true },
    ],
  },
];

const ROLE_LABELS: Record<EnterpriseRole, string> = {
  admin: 'Admin',
  hiring_manager: 'Hiring Manager',
  recruiter: 'Recruiter',
  candidate: 'Candidate',
};

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const {
    profile,
    firebaseUser,
    isAdmin,
    activeView,
    setActiveView,
    logout,
    toast,
    clearToast,
  } = useApp();
  const { workspace, activeRole, setActiveRole } = useEnterprise();
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeHub = HUBS.find((h) => h.views.some((v) => v.id === activeView)) || HUBS[0];
  const visibleSubViews = activeHub.views.filter((v) => !v.adminOnly || isAdmin);

  const handleSelectHub = (hub: HubDef) => {
    setActiveView(hub.defaultView);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen bg-white text-[#121317] flex">
      {/* Mobile overlay */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-40 bg-[#121317]/35 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* Clean Minimal Hairline Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#F8F9FA] border-r border-[#E8EAED] flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen lg:z-auto ${
          mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
        aria-label="Enterprise navigation"
      >
        <div className="h-14 px-5 border-b border-[#E8EAED] flex items-center justify-between">
          <button
            type="button"
            onClick={() => handleSelectHub(HUBS[0])}
            className="inline-flex items-center gap-2.5 text-left whitespace-nowrap"
          >
            <span className="w-6 h-6 rounded-full bg-[#121317] text-white font-display text-[10px] font-semibold flex items-center justify-center">
              OS
            </span>
            <div className="leading-tight">
              <p className="font-display text-[14px] font-semibold text-[#121317] tracking-tight">
                InterviewOS
              </p>
              <p className="text-[11px] text-[#5F6368] truncate max-w-[140px]">
                {workspace?.name || 'Enterprise'}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 text-[#5F6368] hover:text-[#121317] rounded-md"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-0.5">
          {HUBS.map((hub) => {
            const Icon = hub.icon;
            const isActive = activeHub.id === hub.id;
            return (
              <button
                key={hub.id}
                type="button"
                onClick={() => handleSelectHub(hub)}
                className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[13px] transition-colors whitespace-nowrap ${
                  isActive
                    ? 'font-medium text-[#121317]'
                    : 'font-normal text-[#5F6368] hover:text-[#121317] hover:bg-black/[0.03]'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                {isActive && (
                  <motion.span
                    layoutId="ent-hub-active"
                    transition={{ type: 'spring', stiffness: 460, damping: 38 }}
                    className="absolute inset-0 rounded-full bg-white border border-[#E8EAED] shadow-[0_1px_2px_rgba(18,19,23,0.04)]"
                    aria-hidden="true"
                  />
                )}
                <Icon className={`relative z-10 w-4 h-4 shrink-0 ${isActive ? 'text-[#121317]' : 'text-[#5F6368]'}`} />
                <span className="relative z-10 truncate">{hub.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quiet Credits Readout */}
        {workspace && (
          <div className="mx-4 mb-4 pt-4 border-t border-[#E8EAED] space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#5F6368] capitalize">{workspace.planTier} plan</span>
              <span className="font-mono text-[#121317] tabular-nums">
                {workspace.interviewCreditsUsed}/{workspace.interviewCreditLimit}
              </span>
            </div>
            <div className="h-1 bg-[#E8EAED] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#121317] transition-all duration-500"
                style={{
                  width: `${Math.min(100, (workspace.interviewCreditsUsed / Math.max(1, workspace.interviewCreditLimit)) * 100)}%`,
                }}
              />
            </div>
            <p className="text-[11px] text-[#5F6368]">Monthly interview credits</p>
          </div>
        )}

        <div className="p-4 border-t border-[#E8EAED] space-y-3">
          <div className="flex items-center gap-2.5">
            <img
              src={firebaseUser?.photoURL || DEFAULT_AVATAR_PATH}
              alt={profile?.displayName || 'Workspace User'}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-[#E8EAED] shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#121317] truncate">
                {profile?.displayName || 'Hiring Lead'}
              </p>
              <p className="text-[11px] text-[#5F6368] truncate">
                {ROLE_LABELS[activeRole]}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-full text-xs font-medium text-[#5F6368] border border-[#DADCE0] bg-white hover:text-[#121317] hover:border-[#121317]/30 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-14 bg-white/92 backdrop-blur border-b border-[#E8EAED] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#5F6368] hover:text-[#121317] rounded-md"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-[15px] font-medium text-[#121317] truncate">
              {activeHub.label}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <label className="hidden sm:flex items-center gap-2 text-xs text-[#5F6368]">
              <span className="whitespace-nowrap">Role view</span>
              <select
                value={activeRole}
                onChange={(e) => setActiveRole(e.target.value as EnterpriseRole)}
                className="bg-white border border-[#DADCE0] rounded-full px-3 py-1 text-xs font-medium text-[#121317] focus:outline-none focus:border-[#121317]"
              >
                <option value="admin">Admin</option>
                <option value="hiring_manager">Hiring Manager</option>
                <option value="recruiter">Recruiter</option>
                <option value="candidate">Candidate</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => setActiveView('mock')}
              className="px-4 py-1.5 text-xs font-medium text-white bg-[#121317] rounded-full hover:bg-[#2A2C32] transition-colors whitespace-nowrap shrink-0"
            >
              Open studio
            </button>
          </div>
        </header>

        {/* Contextual Sub-Tab Bar */}
        {visibleSubViews.length > 1 && (
          <div className="bg-white border-b border-[#E8EAED] px-4 sm:px-8 overflow-x-auto">
            <div className="max-w-[1240px] mx-auto flex items-center gap-7">
              {visibleSubViews.map((sv) => {
                const active = activeView === sv.id;
                return (
                  <button
                    key={sv.id}
                    type="button"
                    onClick={() => setActiveView(sv.id)}
                    className={`relative py-3 text-xs font-medium whitespace-nowrap transition-colors ${
                      active ? 'text-[#121317]' : 'text-[#5F6368] hover:text-[#121317]'
                    }`}
                  >
                    <span>{sv.label}</span>
                    {active && (
                      <motion.span
                        layoutId="ent-subtab-underline"
                        transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                        className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-[#121317]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <main className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-8 py-8">
          {children}
        </main>
      </div>

      {/* Quiet Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key="workspace-toast"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
            className={`fixed bottom-5 right-5 z-[60] max-w-sm rounded-2xl border px-4 py-3 text-sm font-medium flex items-center gap-3 shadow-editorial-lg ${
              toast.tone === 'error'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]'
                : toast.tone === 'success'
                ? 'bg-[#F0F7F5] border-[#BBD4CD] text-[#14332E]'
                : 'bg-white border-[#E8EAED] text-[#121317]'
            }`}
          >
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={clearToast}
              className="text-xs underline opacity-75 hover:opacity-100 whitespace-nowrap"
            >
              Dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
