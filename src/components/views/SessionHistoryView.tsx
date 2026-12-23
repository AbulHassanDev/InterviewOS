import { useEffect, useState } from 'react';
import { Download, Printer, Trash2, RefreshCw } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { feedbackReportApi } from '../../lib/api';
import {
  deleteSession,
  getSessionFeedback,
  listSessionTurns,
  saveFeedbackReport,
  updateFeedbackReflection,
  updateSession,
} from '../../lib/firestoreService';
import type { FeedbackReport, PracticeSession, SessionTurn } from '../../types/interviewos';

export function SessionHistoryView() {
  const { firebaseUser, sessions, resumes, refreshCoreData, notify } = useApp();
  const [selected, setSelected] = useState<PracticeSession | null>(null);
  const [turns, setTurns] = useState<SessionTurn[]>([]);
  const [feedback, setFeedback] = useState<FeedbackReport | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [reflection, setReflection] = useState('');

  useEffect(() => {
    if (!selected && sessions.length > 0) {
      setSelected(sessions[0]);
    }
  }, [sessions, selected]);

  useEffect(() => {
    if (!firebaseUser || !selected) {
      setTurns([]);
      setFeedback(null);
      return;
    }
    setLoadingDetail(true);
    Promise.all([
      listSessionTurns(firebaseUser.uid, selected.id),
      getSessionFeedback(firebaseUser.uid, selected.id),
    ])
      .then(([t, fb]) => {
        setTurns(t);
        setFeedback(fb);
        setReflection(fb?.userSelfReflection || '');
      })
      .finally(() => setLoadingDetail(false));
  }, [firebaseUser, selected?.id]);

  const activeResume = resumes.find((r) => r.isActive) || resumes[0];

  const handleGenerateFeedback = async () => {
    if (!firebaseUser || !selected || turns.length === 0) return;
    setRetrying(true);
    try {
      const report = await feedbackReportApi({
        title: selected.title,
        interviewType: selected.interviewType,
        turns: turns.map((t) => ({ speaker: t.speaker, text: t.correctedText || t.originalText })),
        resumeText: activeResume?.rawText,
      });
      await saveFeedbackReport(firebaseUser.uid, selected.id, report);
      await updateSession(firebaseUser.uid, selected.id, {
        feedbackStatus: 'ready',
        overallScore: report.overallScore,
      });
      const fresh = await getSessionFeedback(firebaseUser.uid, selected.id);
      setFeedback(fresh);
      await refreshCoreData();
      notify('Feedback report generated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Feedback generation failed.', 'error');
    } finally {
      setRetrying(false);
    }
  };

  const handleExportCsv = () => {
    if (!selected || !feedback) return;
    const rows = [
      ['Dimension', 'Score (1-5)', 'Source', 'Evidence Quote', 'Coaching Note'],
      ...feedback.rubricScores.map((r) => [
        r.dimension,
        String(r.score),
        r.assessmentSource,
        `"${r.evidenceQuote.replace(/"/g, '""')}"`,
        `"${r.note.replace(/"/g, '""')}"`,
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selected.title.replace(/[^a-z0-9]+/gi, '_')}_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Session History & Feedback
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect full transcripts, compare deterministic checks against AI judgments, and record your own reflection.
          </p>
        </div>
        {feedback && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
          </div>
        )}
      </div>

      {sessions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
          No practice sessions saved yet. Complete a mock interview or live coaching session to review transcripts and rubric feedback.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Session List */}
          <div className="lg:col-span-4 space-y-2.5 no-print">
            {sessions.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelected(s)}
                className={`w-full text-left bg-white border rounded-xl p-4 transition-colors ${
                  selected?.id === s.id ? 'border-[#141413]' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 truncate">{s.title}</p>
                  <span className="font-mono text-xs font-semibold text-[#1C453E] tabular-nums shrink-0">
                    {typeof s.overallScore === 'number' ? `${s.overallScore}` : '—'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {s.mode.replace('_', ' ')} · {s.status} · {s.turnCount} turns
                </p>
              </button>
            ))}
          </div>

          {/* Detail Panel */}
          <div className="lg:col-span-8 space-y-6">
            {selected && (
              <>
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-slate-900">{selected.title}</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {selected.interviewType} · {selected.difficulty} · {selected.status} · Feedback: {selected.feedbackStatus}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 no-print">
                      {turns.length > 0 && !feedback && (
                        <button
                          type="button"
                          onClick={handleGenerateFeedback}
                          disabled={retrying}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524] disabled:opacity-60"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          {retrying ? 'Generating...' : 'Generate Feedback'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          if (!firebaseUser) return;
                          await deleteSession(firebaseUser.uid, selected.id);
                          setSelected(null);
                          await refreshCoreData();
                          notify('Session and transcript permanently deleted.', 'info');
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                        title="Delete session and transcript"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {loadingDetail ? (
                    <p className="text-sm text-slate-500">Loading session record...</p>
                  ) : feedback ? (
                    <div className="space-y-6">
                      <div className="flex items-baseline gap-4">
                        <span className="font-mono text-4xl font-semibold text-slate-900 tabular-nums">
                          {feedback.overallScore}/100
                        </span>
                        <span className="text-xs text-slate-500">
                          Composite rubric score (weighted across 7 SRS dimensions)
                        </span>
                      </div>

                      {/* Deterministic Checks (FR-AN-003) */}
                      {(feedback.deterministicChecks || []).length > 0 && (
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs text-slate-700">
                          <p className="font-semibold text-slate-900">Deterministic checks (rule-based)</p>
                          {(feedback.deterministicChecks || []).map((c) => (
                            <p key={c}>· {c}</p>
                          ))}
                        </div>
                      )}

                      {/* 7-Dimension Rubric Table */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500">
                              <th className="py-2 pr-3 font-medium">Dimension</th>
                              <th className="py-2 px-3 font-medium text-right">Score</th>
                              <th className="py-2 px-3 font-medium">Evidence Quote</th>
                              <th className="py-2 pl-3 font-medium">AI Judgment Note</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {feedback.rubricScores.map((r) => (
                              <tr key={r.dimension} className="align-top">
                                <td className="py-3 pr-3 font-semibold text-slate-900 whitespace-nowrap">{r.dimension}</td>
                                <td className="py-3 px-3 font-mono font-semibold text-right text-slate-900 tabular-nums whitespace-nowrap">
                                  {r.score}/5
                                </td>
                                <td className="py-3 px-3 text-slate-600 italic max-w-[220px]">"{r.evidenceQuote}"</td>
                                <td className="py-3 pl-3 text-slate-700">{r.note}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="p-4 rounded-xl border border-slate-200">
                          <p className="font-semibold text-emerald-800 mb-2">Strengths</p>
                          <ul className="space-y-1 text-slate-700">{feedback.strengths.map((s) => <li key={s}>· {s}</li>)}</ul>
                        </div>
                        <div className="p-4 rounded-xl border border-slate-200">
                          <p className="font-semibold text-amber-800 mb-2">Priority gaps</p>
                          <ul className="space-y-1 text-slate-700">{feedback.gaps.map((g) => <li key={g}>· {g}</li>)}</ul>
                        </div>
                      </div>

                      <div className="space-y-2 text-xs">
                        <p className="font-semibold text-slate-900">Suggested structural rewrite (example only — keep factual)</p>
                        <p className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 leading-relaxed">
                          {feedback.suggestedRewrite}
                        </p>
                      </div>

                      <div className="text-xs">
                        <p className="font-semibold text-[#1C453E]">Recommended next exercise</p>
                        <p className="mt-1 text-slate-700">{feedback.nextExercise}</p>
                      </div>

                      {/* User Self-Assessment (FR-AN-003) */}
                      <div className="pt-4 border-t border-slate-200 space-y-2 no-print">
                        <label className="block text-xs font-semibold text-slate-900" htmlFor="self-ref">
                          Your self-assessment (kept separate from AI score)
                        </label>
                        <textarea
                          id="self-ref"
                          rows={2}
                          value={reflection}
                          onChange={(e) => setReflection(e.target.value)}
                          placeholder="What felt strong? What will you change next attempt?"
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (!firebaseUser) return;
                            await updateFeedbackReflection(firebaseUser.uid, selected.id, feedback.id, reflection);
                            notify('Self-assessment saved.', 'success');
                          }}
                          className="px-3.5 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-50"
                        >
                          Save Self-Assessment
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-600">
                      No feedback report attached yet. Click "Generate Feedback" above to score this transcript.
                    </p>
                  )}
                </section>

                {/* Transcript */}
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Transcript ({turns.length} turns)
                  </h3>
                  {turns.length === 0 ? (
                    <p className="text-xs text-slate-500">No turns recorded in this session.</p>
                  ) : (
                    <div className="space-y-3">
                      {turns.map((t) => (
                        <div key={t.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                          <p className="font-semibold text-slate-800">
                            #{t.sequence + 1} · {t.speaker} ({t.source})
                          </p>
                          <p className="text-slate-700 leading-relaxed">{t.correctedText || t.originalText}</p>
                          {t.correctedText && t.correctedText !== t.originalText && (
                            <p className="text-slate-500 italic">Original preserved: "{t.originalText}"</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
