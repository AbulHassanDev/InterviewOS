import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { lookupInviteApi } from '../lib/enterpriseApi';
import type { HiringPipeline } from '../types/enterprise';
import { FluidVoiceOrb } from './interviewer/FluidVoiceOrb';
import { MockInterviewView } from './views/MockInterviewView';
import { EASE_EDITORIAL } from './MotionPrimitives';

export function CandidateInvitePortal({
  inviteCode,
  onExitPortal,
}: {
  inviteCode: string;
  onExitPortal: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pipeline, setPipeline] = useState<HiringPipeline | null>(null);
  const [workspaceName, setWorkspaceName] = useState('');
  const [step, setStep] = useState<'welcome' | 'studio' | 'submitted'>('welcome');

  const [candidateName, setCandidateName] = useState('');
  const [candidateEmail, setCandidateEmail] = useState('');
  const [consentIntegrity, setConsentIntegrity] = useState(false);
  const [consentWebcam, setConsentWebcam] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(null);
    lookupInviteApi(inviteCode)
      .then((res) => {
        setPipeline(res.pipeline);
        setWorkspaceName(res.workspaceName);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Invite link is invalid or paused.');
      })
      .finally(() => setLoading(false));
  }, [inviteCode]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] text-[#121317] flex items-center justify-center">
        <div className="text-center space-y-4">
          <FluidVoiceOrb state="connecting" tone="light" size="compact" />
          <p className="text-sm text-[#5F6368]">Loading your interview invitation...</p>
        </div>
      </div>
    );
  }

  if (error || !pipeline) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] text-[#121317] flex items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl bg-white border border-[#E8EAED] p-8 text-center space-y-4 shadow-editorial">
          <h1 className="font-display text-2xl font-medium">Invitation unavailable</h1>
          <p className="text-sm text-[#5F6368]">{error || 'This interview link is no longer active.'}</p>
          <button
            type="button"
            onClick={onExitPortal}
            className="px-4 py-2 text-xs font-semibold text-[#F8F9FA] bg-[#121317] rounded-lg"
          >
            Return to InterviewOS
          </button>
        </div>
      </div>
    );
  }

  if (step === 'submitted') {
    return (
      <div className="min-h-screen bg-[#FFFFFF] text-[#121317] flex items-center justify-center px-4">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
          className="max-w-lg w-full rounded-2xl bg-white border border-[#E8EAED] p-10 text-center space-y-5 shadow-editorial"
        >
          <CheckCircle2 className="w-10 h-10 text-[#121317] mx-auto" />
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-medium">Interview submitted</h1>
            <p className="text-sm text-[#5F6368] leading-relaxed">
              Thank you, {candidateName || 'candidate'}. Your live interview, scorecard, and consented authenticity report for{' '}
              <strong className="text-[#121317]">{pipeline.title}</strong> have been delivered to {workspaceName}.
            </p>
          </div>
          <button
            type="button"
            onClick={onExitPortal}
            className="px-5 py-2.5 text-xs font-semibold text-[#F8F9FA] bg-[#121317] rounded-lg"
          >
            Done
          </button>
        </motion.div>
      </div>
    );
  }

  if (step === 'studio') {
    return (
      <div className="min-h-screen bg-[#FFFFFF] text-[#121317] p-4 sm:p-8">
        <div className="max-w-5xl mx-auto">
          <MockInterviewView
            invitePipeline={pipeline}
            inviteCode={inviteCode}
            candidateIdentity={{
              name: candidateName.trim(),
              email: candidateEmail.trim(),
              webcamOptedIn: consentWebcam,
              integrityConsented: consentIntegrity,
            }}
            onInviteComplete={() => setStep('submitted')}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#121317] flex items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
        className="max-w-4xl w-full rounded-2xl overflow-hidden bg-white border border-[#E8EAED] grid grid-cols-1 lg:grid-cols-12 shadow-editorial-lg"
      >
        <div className="lg:col-span-5 p-8 bg-[#F8F9FA] flex flex-col items-center justify-center text-center border-b lg:border-b-0 lg:border-r border-[#E8EAED]">
          <FluidVoiceOrb state="idle" tone="light" size="compact" />
          <p className="mt-2 text-xs font-medium text-[#121317]">{workspaceName}</p>
          <h2 className="mt-1 font-display text-2xl font-medium text-[#121317]">{pipeline.title}</h2>
          <p className="mt-1 text-xs text-[#5F6368] capitalize">
            {pipeline.seniority} · {pipeline.track.replace('_', ' ')} · {pipeline.targetQuestions} questions
          </p>
          <p className="mt-4 text-xs text-[#5F6368] leading-relaxed">{pipeline.jdSummary}</p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!candidateName.trim() || !candidateEmail.trim() || !consentIntegrity) return;
            setStep('studio');
          }}
          className="lg:col-span-7 p-8 space-y-5"
        >
          <div>
            <h1 className="font-display text-2xl font-medium text-[#121317]">Begin your interview</h1>
            <p className="mt-1 text-xs text-[#5F6368]">
              Enter your details and review the transparent consent notice prior to entering the room.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs font-medium text-[#5F6368]">
              <span>Full name</span>
              <input
                type="text"
                required
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                placeholder="Jordan Taylor"
                className="w-full px-3 py-2.5 text-sm bg-[#F8F9FA] border border-[#DADCE0] rounded-lg text-[#121317]"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[#5F6368]">
              <span>Email address</span>
              <input
                type="email"
                required
                value={candidateEmail}
                onChange={(e) => setCandidateEmail(e.target.value)}
                placeholder="jordan@example.com"
                className="w-full px-3 py-2.5 text-sm bg-[#F8F9FA] border border-[#DADCE0] rounded-lg text-[#121317]"
              />
            </label>
          </div>

          <div className="rounded-xl bg-[#F8F9FA] border border-[#E8EAED] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#121317]">
              <ShieldCheck className="w-4 h-4" />
              <span>Privacy & Integrity Notice</span>
            </div>
            <label className="flex items-start gap-2.5 text-xs text-[#121317] cursor-pointer">
              <input
                type="checkbox"
                required
                checked={consentIntegrity}
                onChange={(e) => setConsentIntegrity(e.target.checked)}
                className="mt-0.5 accent-[#121317]"
              />
              <span>
                I consent to non-invasive session integrity signals (tab focus switches, clipboard paste bursts, IDE code velocity, and extended-display indicator). Raw audio is never stored.
              </span>
            </label>
            {pipeline.integrityPolicy.optionalWebcamPresence && (
              <label className="flex items-start gap-2.5 text-xs text-[#5F6368] cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentWebcam}
                  onChange={(e) => setConsentWebcam(e.target.checked)}
                  className="mt-0.5 accent-[#121317]"
                />
                <span>
                  Optional: Enable browser-local webcam presence checks (multi-face / absent-face cues only — video never leaves my device).
                </span>
              </label>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={onExitPortal}
              className="text-xs text-[#5F6368] hover:text-[#121317]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!consentIntegrity || !candidateName.trim() || !candidateEmail.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#F8F9FA] bg-[#121317] rounded-lg hover:bg-[#292524] disabled:opacity-40"
            >
              <span>Enter interview studio</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
