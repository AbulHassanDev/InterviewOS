import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  DEFAULT_FEATURE_FLAGS,
  getFeatureFlags,
  getOrCreateUserProfile,
  listJobTargets,
  listResumes,
  listSessions,
  updateUserProfile,
} from '../lib/firestoreService';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  type FeatureFlags,
  type JobTarget,
  type PracticeSession,
  type ResumeRecord,
  type UserProfile,
  type WorkspaceView,
} from '../types/interviewos';

interface AppContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  featureFlags: FeatureFlags;
  resumes: ResumeRecord[];
  jobTargets: JobTarget[];
  sessions: PracticeSession[];
  activeTargetId: string;
  activeView: WorkspaceView;
  preferredPersona: string;
  authError: string | null;
  loadingData: boolean;
  setActiveView: (view: WorkspaceView) => void;
  setActiveTargetId: (id: string) => void;
  setPreferredPersona: (persona: string) => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshCoreData: () => Promise<void>;
  refreshFlags: () => Promise<void>;
  patchProfile: (updates: Partial<UserProfile>) => Promise<void>;
  notify: (message: string, tone?: 'info' | 'success' | 'error') => void;
  toast: { message: string; tone: 'info' | 'success' | 'error' } | null;
  clearToast: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [featureFlags, setFeatureFlags] = useState<FeatureFlags>(DEFAULT_FEATURE_FLAGS);
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [jobTargets, setJobTargets] = useState<JobTarget[]>([]);
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  const [activeTargetId, setActiveTargetId] = useState('');
  const [activeView, setActiveView] = useState<WorkspaceView>('dashboard');
  const [preferredPersona, setPreferredPersona] = useState('Behavioral Lead');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'info' | 'success' | 'error' } | null>(null);

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, tone });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  // Apply accessibility preferences directly to <html>
  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('a11y-high-contrast', Boolean(profile?.highContrast));
    html.classList.toggle('a11y-large-text', Boolean(profile?.largeText));
    html.classList.toggle('a11y-reduced-motion', Boolean(profile?.reducedMotion));
  }, [profile?.highContrast, profile?.largeText, profile?.reducedMotion]);

  const isAdmin = Boolean(
    firebaseUser?.emailVerified &&
      (firebaseUser.email === ADMIN_BOOTSTRAP_EMAIL || profile?.role === 'admin')
  );

  const refreshFlags = useCallback(async () => {
    const flags = await getFeatureFlags();
    setFeatureFlags(flags);
  }, []);

  const refreshCoreData = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    setLoadingData(true);
    try {
      const [resList, targetList, sessionList, flags] = await Promise.all([
        listResumes(uid),
        listJobTargets(uid),
        listSessions(uid),
        getFeatureFlags(),
      ]);
      setResumes(resList);
      setJobTargets(targetList);
      setSessions(sessionList);
      setFeatureFlags(flags);
      if (targetList.length > 0 && !targetList.some((t) => t.id === activeTargetId)) {
        const firstActive = targetList.find((t) => t.status === 'active') || targetList[0];
        setActiveTargetId(firstActive.id);
      }
      // Refresh profile counters silently
      if (auth.currentUser?.email) {
        const updatedProfile = await getOrCreateUserProfile(
          uid,
          auth.currentUser.email,
          auth.currentUser.displayName || 'Candidate'
        );
        setProfile(updatedProfile);
      }
    } catch (err) {
      console.error('Data load error:', err);
      notify('Unable to load some workspace records. Please retry.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [activeTargetId, notify]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (user) {
        try {
          const prof = await getOrCreateUserProfile(
            user.uid,
            user.email || '',
            user.displayName || 'Candidate'
          );
          setProfile(prof);
          const [resList, targetList, sessionList, flags] = await Promise.all([
            listResumes(user.uid),
            listJobTargets(user.uid),
            listSessions(user.uid),
            getFeatureFlags(),
          ]);
          setResumes(resList);
          setJobTargets(targetList);
          setSessions(sessionList);
          setFeatureFlags(flags);
          if (targetList.length > 0) {
            const firstActive = targetList.find((t) => t.status === 'active') || targetList[0];
            setActiveTargetId(firstActive.id);
          }
        } catch (err) {
          console.error('Profile initialization error:', err);
          setAuthError('Signed in, but could not load your profile yet. Please refresh.');
        }
      } else {
        setProfile(null);
        setResumes([]);
        setJobTargets([]);
        setSessions([]);
        setActiveTargetId('');
        setActiveView('dashboard');
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.';
      setAuthError(msg);
      notify('Could not complete Google sign-in. Allow popups and try again.', 'error');
    }
  }, [notify]);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const patchProfile = useCallback(
    async (updates: Partial<UserProfile>) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      await updateUserProfile(uid, updates);
      setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
    },
    []
  );

  return (
    <AppContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        isAdmin,
        featureFlags,
        resumes,
        jobTargets,
        sessions,
        activeTargetId,
        activeView,
        preferredPersona,
        authError,
        loadingData,
        setActiveView,
        setActiveTargetId,
        setPreferredPersona,
        signInWithGoogle,
        logout,
        refreshCoreData,
        refreshFlags,
        patchProfile,
        notify,
        toast,
        clearToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
