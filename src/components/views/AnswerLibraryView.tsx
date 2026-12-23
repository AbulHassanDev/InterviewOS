import { useEffect, useState } from 'react';
import { Sparkles, Trash2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { draftAnswerApi } from '../../lib/api';
import {
  deleteAnswerCard,
  incrementUsage,
  listAnswerCards,
  saveAnswerCard,
} from '../../lib/firestoreService';
import type { AnswerCard, GroundedAnswerContract } from '../../types/interviewos';

export function AnswerLibraryView() {
  const { firebaseUser, resumes, jobTargets, activeTargetId, refreshCoreData, notify } = useApp();
  const [cards, setCards] = useState<AnswerCard[]>([]);
  const [questionText, setQuestionText] = useState('');
  const [framework, setFramework] = useState<'STAR' | 'CARL'>('STAR');
  const [s1, setS1] = useState('');
  const [s2, setS2] = useState('');
  const [s3, setS3] = useState('');
  const [s4, setS4] = useState('');
  const [notes, setNotes] = useState('');
  const [sourceType, setSourceType] = useState<'candidate_authored' | 'ai_example_draft'>('candidate_authored');
  const [confirmedTruthful, setConfirmedTruthful] = useState(false);
  const [contract, setContract] = useState<GroundedAnswerContract | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [saving, setSaving] = useState(false);

  const activeResume = resumes.find((r) => r.isActive) || resumes[0];
  const activeTarget = jobTargets.find((t) => t.id === activeTargetId);

  const loadCards = async () => {
    if (!firebaseUser) return;
    const list = await listAnswerCards(firebaseUser.uid);
    setCards(list);
  };

  useEffect(() => {
    loadCards();
  }, [firebaseUser]);

  const labels =
    framework === 'STAR'
      ? ['Situation', 'Task', 'Action', 'Result']
      : ['Context', 'Action', 'Result', 'Learning'];

  const handleAiDraft = async () => {
    if (!firebaseUser || questionText.trim().length < 5) {
      notify('Enter a question first to draft a grounded answer.', 'info');
      return;
    }
    setDrafting(true);
    try {
      const res = await draftAnswerApi({
        questionText: questionText.trim(),
        framework,
        resumeText: activeResume?.rawText,
        jdText: activeTarget?.jdText,
        userDraftNotes: notes.trim() || [s1, s2, s3, s4].filter(Boolean).join('\n'),
      });
      setContract(res);
      setS1(res.answer_outline[0] || '');
      setS2(res.answer_outline[1] || '');
      setS3(res.answer_outline[2] || '');
      setS4(res.answer_outline[3] || '');
      setSourceType('ai_example_draft');
      setConfirmedTruthful(false);
      await incrementUsage(firebaseUser.uid, 'ai_generation', 1, 'Grounded answer draft');
      await refreshCoreData();
      notify('Draft generated. Review missing info and replace placeholders with real facts.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Answer drafting failed.', 'error');
    } finally {
      setDrafting(false);
    }
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || questionText.trim().length < 3) return;
    setSaving(true);
    try {
      await saveAnswerCard(firebaseUser.uid, {
        targetId: activeTargetId || '',
        questionText: questionText.trim(),
        framework,
        section1: s1,
        section2: s2,
        section3: s3,
        section4: s4,
        sourceType,
        confirmedTruthful,
        confidence: contract?.confidence || 'medium',
        missingInformation: contract?.missing_information || [],
        unsupportedClaims: contract?.unsupported_claims || [],
        deliveryTips: contract?.delivery_tips || [],
      });
      setQuestionText('');
      setS1('');
      setS2('');
      setS3('');
      setS4('');
      setNotes('');
      setContract(null);
      setConfirmedTruthful(false);
      await loadCards();
      notify('Answer card saved to your library.', 'success');
    } catch {
      notify('Could not save answer card.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Answer Library
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Build reusable STAR or CARL answers. AI drafts strictly separate verified resume excerpts from missing details and unsupported claims.
        </p>
      </div>

      {/* Builder */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              {(['STAR', 'CARL'] as const).map((fw) => (
                <button
                  key={fw}
                  type="button"
                  onClick={() => setFramework(fw)}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                    framework === fw ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {fw}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500">
              {activeResume ? `Using ${activeResume.fileName}` : 'No resume uploaded (general guidance only)'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleAiDraft}
            disabled={drafting || questionText.trim().length < 5}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{drafting ? 'Drafting Grounded Outline...' : 'Generate Grounded Draft'}</span>
          </button>
        </div>

        <form onSubmit={handleSaveCard} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="al-q">
              Interview question
            </label>
            <input
              id="al-q"
              type="text"
              required
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="e.g. Tell me about a time you resolved a high-severity production issue."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="al-notes">
              Your rough factual notes (optional input for AI draft)
            </label>
            <textarea
              id="al-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Jot down real facts, dates, and actions you actually took..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          {/* Grounding Contract Banner */}
          {contract && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  AI Example Draft — replace placeholders with verified personal facts
                </span>
                <span className="font-mono text-slate-600">Confidence: {contract.confidence}</span>
              </div>
              {contract.evidence_used.length > 0 && (
                <div>
                  <p className="font-semibold text-emerald-800">Evidence referenced:</p>
                  <ul className="mt-1 space-y-1 text-slate-700">
                    {contract.evidence_used.map((ev, i) => (
                      <li key={i}>· [{ev.source_id}] "{ev.excerpt}"</li>
                    ))}
                  </ul>
                </div>
              )}
              {contract.missing_information.length > 0 && (
                <div>
                  <p className="font-semibold text-amber-800">Missing information you must supply:</p>
                  <ul className="mt-1 space-y-1 text-slate-700">
                    {contract.missing_information.map((m, i) => (
                      <li key={i}>· {m}</li>
                    ))}
                  </ul>
                </div>
              )}
              {contract.unsupported_claims.length > 0 && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-900">
                  <p className="font-semibold">Unsupported claims flagged:</p>
                  <ul className="mt-1 space-y-1">
                    {contract.unsupported_claims.map((u, i) => (
                      <li key={i}>· {u}</li>
                    ))}
                  </ul>
                </div>
              )}
              {contract.follow_up_questions.length > 0 && (
                <p className="text-slate-600">
                  <span className="font-medium text-slate-800">Likely follow-ups:</span>{' '}
                  {contract.follow_up_questions.join(' · ')}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { label: labels[0], val: s1, set: setS1 },
              { label: labels[1], val: s2, set: setS2 },
              { label: labels[2], val: s3, set: setS3 },
              { label: labels[3], val: s4, set: setS4 },
            ].map((field) => (
              <div key={field.label}>
                <label className="block text-xs font-medium text-slate-700 mb-1">{field.label}</label>
                <textarea
                  rows={3}
                  value={field.val}
                  onChange={(e) => field.set(e.target.value)}
                  placeholder={`Write your real ${field.label.toLowerCase()}...`}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
            <label className="inline-flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedTruthful}
                onChange={(e) => setConfirmedTruthful(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 accent-[#1C453E]"
              />
              <span>I have replaced any example placeholders and confirm this card reflects my truthful experience.</span>
            </label>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524] disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? 'Saving...' : 'Save Answer Card'}
            </button>
          </div>
        </form>
      </section>

      {/* Saved Cards */}
      <section className="space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Saved answer cards ({cards.length})
        </h2>
        {cards.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500 text-center">
            No saved answer cards yet. Build one above to keep your stories ready for practice.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {cards.map((c) => {
              const cardLabels = c.framework === 'STAR' ? ['Situation', 'Task', 'Action', 'Result'] : ['Context', 'Action', 'Result', 'Learning'];
              return (
                <article key={c.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        {c.framework} · {c.sourceType === 'ai_example_draft' ? 'AI draft origin' : 'Candidate authored'} · Confidence: {c.confidence || 'medium'}
                      </p>
                      <h3 className="mt-1 text-sm font-semibold text-slate-900">{c.questionText}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!firebaseUser) return;
                        await deleteAnswerCard(firebaseUser.uid, c.id);
                        await loadCards();
                      }}
                      className="p-1 text-slate-400 hover:text-red-600"
                      aria-label="Delete answer card"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="text-xs space-y-2 text-slate-700 pt-2 border-t border-slate-100">
                    <p><span className="font-semibold text-slate-900">{cardLabels[0]}:</span> {c.section1 || '—'}</p>
                    <p><span className="font-semibold text-slate-900">{cardLabels[1]}:</span> {c.section2 || '—'}</p>
                    <p><span className="font-semibold text-slate-900">{cardLabels[2]}:</span> {c.section3 || '—'}</p>
                    <p><span className="font-semibold text-slate-900">{cardLabels[3]}:</span> {c.section4 || '—'}</p>
                  </div>
                  <div className="pt-2 border-t border-slate-100 text-xs flex items-center gap-1.5">
                    {c.confirmedTruthful ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed truthful by candidate
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                        <AlertTriangle className="w-3.5 h-3.5" /> Draft — verify before using
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
