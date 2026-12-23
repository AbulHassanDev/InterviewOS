import { useEffect, useState } from 'react';
import { Download, Trash2, ShieldCheck } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  createDeletionRequest,
  deleteAllUserTranscripts,
  listAnswerCards,
  listConsentRecords,
  listCustomQuestions,
  listDeletionRequests,
  listSavedQuestions,
  recordConsent,
} from '../../lib/firestoreService';
import type { ConsentRecord, DeletionRequest } from '../../types/interviewos';

export function PrivacyCenterView() {
  const { firebaseUser, profile, resumes, jobTargets, sessions, patchProfile, refreshCoreData, notify } = useApp();
  const [consents, setConsents] = useState<ConsentRecord[]>([]);
  const [deletions, setDeletions] = useState<DeletionRequest[]>([]);
  const [retentionDays, setRetentionDays] = useState(profile?.transcriptRetentionDays || 90);
  const [modelOptIn, setModelOptIn] = useState(Boolean(profile?.modelTrainingOptIn));
  const [audioOptIn, setAudioOptIn] = useState(Boolean(profile?.audioRetentionOptIn));
  const [exporting, setExporting] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState<'none' | 'transcripts' | 'account'>('none');

  const loadPrivacyData = async () => {
    if (!firebaseUser) return;
    const [c, d] = await Promise.all([
      listConsentRecords(firebaseUser.uid),
      listDeletionRequests(firebaseUser.uid),
    ]);
    setConsents(c);
    setDeletions(d);
  };

  useEffect(() => {
    loadPrivacyData();
  }, [firebaseUser]);

  const handleSavePreferences = async () => {
    if (!firebaseUser) return;
    await patchProfile({
      transcriptRetentionDays: retentionDays,
      modelTrainingOptIn: modelOptIn,
      audioRetentionOptIn: audioOptIn,
    });
    if (modelOptIn !== Boolean(profile?.modelTrainingOptIn)) {
      await recordConsent(firebaseUser.uid, 'model_training', modelOptIn ? 'granted' : 'revoked', 'Privacy Center');
    }
    if (audioOptIn !== Boolean(profile?.audioRetentionOptIn)) {
      await recordConsent(firebaseUser.uid, 'audio_retention', audioOptIn ? 'granted' : 'revoked', 'Privacy Center');
    }
    await loadPrivacyData();
    notify('Privacy preferences updated and consent history recorded.', 'success');
  };

  const handleExportAll = async () => {
    if (!firebaseUser) return;
    setExporting(true);
    try {
      const [answers, saved, customs] = await Promise.all([
        listAnswerCards(firebaseUser.uid),
        listSavedQuestions(firebaseUser.uid),
        listCustomQuestions(firebaseUser.uid),
      ]);
      const exportBundle = {
        exportedAt: new Date().toISOString(),
        profile,
        resumes,
        jobTargets,
        sessions,
        answerCards: answers,
        savedQuestions: saved,
        customQuestions: customs,
        consentRecords: consents,
      };
      const blob = new Blob([JSON.stringify(exportBundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `InterviewOS_data_export_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Portable JSON data export downloaded.', 'success');
    } finally {
      setExporting(false);
    }
  };

  const handleExecuteDelete = async () => {
    if (!firebaseUser) return;
    if (confirmDeleteOpen === 'transcripts') {
      const count = await deleteAllUserTranscripts(firebaseUser.uid);
      await createDeletionRequest(firebaseUser.uid, 'transcripts_only', deleteReason || 'User requested transcript purge');
      await refreshCoreData();
      notify(`Deleted ${count} session transcript(s).`, 'success');
    } else if (confirmDeleteOpen === 'account') {
      await createDeletionRequest(firebaseUser.uid, 'full_account', deleteReason || 'User requested account deletion');
      notify('Full account deletion request recorded and queued.', 'info');
    }
    setConfirmDeleteOpen('none');
    setDeleteReason('');
    await loadPrivacyData();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Privacy Center
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Inspect personal data held, configure retention boundaries, audit purpose-specific consents, export data, or request deletion.
        </p>
      </div>

      {/* Data Inventory (FR-PRIV-001) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#1C453E]" />
          <h2 className="font-display text-base font-semibold text-slate-900">Data inventory & retention baseline</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Data category</th>
                <th className="py-2 px-3 font-medium">Purpose</th>
                <th className="py-2 px-3 font-medium">Current count</th>
                <th className="py-2 pl-3 font-medium">Default handling</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-700">
              <tr>
                <td className="py-2.5 pr-3 font-medium text-slate-900">Profile & preferences</td>
                <td className="py-2.5 px-3">Tailor plans & accessibility</td>
                <td className="py-2.5 px-3 font-mono tabular-nums">1 record</td>
                <td className="py-2.5 pl-3">Active while account exists</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-medium text-slate-900">Resumes</td>
                <td className="py-2.5 px-3">Ground drafts & role-fit maps</td>
                <td className="py-2.5 px-3 font-mono tabular-nums">{resumes.length} version(s)</td>
                <td className="py-2.5 pl-3">Private; delete per version</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-medium text-slate-900">Job targets & JD versions</td>
                <td className="py-2.5 px-3">Role-specific prep containers</td>
                <td className="py-2.5 px-3 font-mono tabular-nums">{jobTargets.length} target(s)</td>
                <td className="py-2.5 pl-3">Immutable JD snapshots</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-medium text-slate-900">Practice transcripts</td>
                <td className="py-2.5 px-3">Session review & rubric feedback</td>
                <td className="py-2.5 px-3 font-mono tabular-nums">{sessions.length} session(s)</td>
                <td className="py-2.5 pl-3">Retained {profile?.transcriptRetentionDays || 90} days</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-medium text-slate-900">Raw audio</td>
                <td className="py-2.5 px-3">Real-time speech transcription</td>
                <td className="py-2.5 px-3 font-mono tabular-nums">0 stored</td>
                <td className="py-2.5 pl-3">Off by default</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Retention & Consent Toggles */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Retention & model-use controls
        </h2>
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-slate-900">Transcript retention window</p>
              <p className="text-xs text-slate-500">Applies to text transcripts saved after practice sessions.</p>
            </div>
            <select
              value={retentionDays}
              onChange={(e) => setRetentionDays(Number(e.target.value))}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
              <option value={180}>180 days</option>
              <option value={365}>365 days</option>
            </select>
          </div>

          <label className="flex items-start justify-between gap-4 pt-3 border-t border-slate-200 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-slate-900">Raw audio storage opt-in</p>
              <p className="text-xs text-slate-500">Keep OFF unless you explicitly want audio retained (default: OFF).</p>
            </div>
            <input
              type="checkbox"
              checked={audioOptIn}
              onChange={(e) => setAudioOptIn(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#1C453E]"
            />
          </label>

          <label className="flex items-start justify-between gap-4 pt-3 border-t border-slate-200 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-slate-900">Optional model-improvement opt-in</p>
              <p className="text-xs text-slate-500">Your content is excluded from model training unless you explicitly opt in (default: OFF).</p>
            </div>
            <input
              type="checkbox"
              checked={modelOptIn}
              onChange={(e) => setModelOptIn(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#1C453E]"
            />
          </label>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSavePreferences}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524]"
            >
              Save Privacy Preferences
            </button>
          </div>
        </div>
      </section>

      {/* Export & Deletion */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">Export your data</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Download a portable JSON archive containing your profile, resumes, job targets, sessions, answer cards, notes, and consent records.
          </p>
          <button
            type="button"
            onClick={handleExportAll}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{exporting ? 'Preparing Archive...' : 'Download JSON Export'}</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">Data deletion controls</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Purge all session transcripts immediately or submit a formal full-account deletion request tracked in your privacy ledger.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen('transcripts')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 border border-red-200 bg-red-50 rounded-lg hover:bg-red-100"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete All Transcripts
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen('account')}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Request Account Deletion
            </button>
          </div>
          {deletions.length > 0 && (
            <ul className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-1">
              {deletions.slice(0, 4).map((d) => (
                <li key={d.id}>· {d.scope.replace('_', ' ')} — status: {d.status}</li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Consent Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Consent audit ledger ({consents.length})
        </h2>
        {consents.length === 0 ? (
          <p className="text-xs text-slate-500">No consent events logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Purpose</th>
                  <th className="py-2 px-3 font-medium">Action</th>
                  <th className="py-2 px-3 font-medium">Policy version</th>
                  <th className="py-2 pl-3 font-medium">Context</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {consents.slice(0, 20).map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 pr-3 font-mono text-slate-900">{c.purpose}</td>
                    <td className="py-2 px-3 text-slate-700">{c.action}</td>
                    <td className="py-2 px-3 font-mono text-slate-500">{c.policyVersion}</td>
                    <td className="py-2 pl-3 text-slate-600">{c.clientContext || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Confirm Deletion Modal */}
      {confirmDeleteOpen !== 'none' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              {confirmDeleteOpen === 'transcripts'
                ? 'Delete all session transcripts?'
                : 'Request full account deletion?'}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {confirmDeleteOpen === 'transcripts'
                ? 'This permanently removes all saved practice sessions, turns, and feedback reports from your account.'
                : 'This logs a formal deletion request across primary stores and queues processing within 30 days.'}
            </p>
            <input
              type="text"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Optional reason for audit record"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen('none')}
                className="px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteDelete}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700"
              >
                Confirm Deletion
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
