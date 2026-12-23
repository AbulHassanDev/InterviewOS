import { useEffect, useState } from 'react';
import { useApp } from '../../contexts/AppContext';
import { getSessionFeedback } from '../../lib/firestoreService';
import type { FeedbackReport, PracticeSession } from '../../types/interviewos';

interface EnrichedSession {
  session: PracticeSession;
  report: FeedbackReport;
}

export function AnalyticsView() {
  const { firebaseUser, sessions, setActiveView } = useApp();
  const [enriched, setEnriched] = useState<EnrichedSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [compareA, setCompareA] = useState('');
  const [compareB, setCompareB] = useState('');

  useEffect(() => {
    if (!firebaseUser) return;
    setLoading(true);
    const completed = sessions.filter((s) => s.feedbackStatus === 'ready').slice(0, 12);
    Promise.all(
      completed.map(async (s) => {
        const fb = await getSessionFeedback(firebaseUser.uid, s.id);
        return fb ? { session: s, report: fb } : null;
      })
    )
      .then((res) => {
        const valid = res.filter(Boolean) as EnrichedSession[];
        setEnriched(valid);
        if (valid.length >= 2) {
          setCompareA(valid[1].session.id);
          setCompareB(valid[0].session.id);
        }
      })
      .finally(() => setLoading(false));
  }, [firebaseUser, sessions]);

  // Dimension averages across enriched sessions
  const dimensionStats = new Map<string, number[]>();
  enriched.forEach(({ report }) => {
    report.rubricScores.forEach((r) => {
      const list = dimensionStats.get(r.dimension) || [];
      list.push(r.score);
      dimensionStats.set(r.dimension, list);
    });
  });

  const itemA = enriched.find((e) => e.session.id === compareA);
  const itemB = enriched.find((e) => e.session.id === compareB);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Progress Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Evidence-backed competency trends are shown only when sufficient comparable sessions exist.
        </p>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500 text-center">
          Computing rubric metrics...
        </div>
      ) : enriched.length < 2 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Insufficient comparable sample size
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            You currently have {enriched.length} scored session{enriched.length === 1 ? '' : 's'}. Complete at least 2 mock interviews with generated feedback reports to unlock meaningful competency trends and attempt comparisons.
          </p>
          <button
            type="button"
            onClick={() => setActiveView('mock')}
            className="mt-2 px-5 py-2 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524]"
          >
            Start Mock Interview
          </button>
        </div>
      ) : (
        <>
          {/* Score Progression Chart (clean accessible SVG bar strip) */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Overall score trajectory ({enriched.length} scored sessions)
            </h2>
            <div className="flex items-end gap-3 h-40 pt-4">
              {[...enriched].reverse().map(({ session, report }) => (
                <div key={session.id} className="flex-1 flex flex-col items-center gap-2 min-w-0">
                  <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {report.overallScore}
                  </span>
                  <div className="w-full max-w-[56px] bg-slate-100 rounded-t-md flex items-end h-28 overflow-hidden">
                    <div
                      className="w-full bg-[#141413] rounded-t-md transition-all"
                      style={{ height: `${Math.max(6, report.overallScore)}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-slate-500 truncate w-full text-center">
                    {session.interviewType}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Average per Dimension */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Competency averages (1–5 scale)
            </h2>
            <div className="space-y-3">
              {Array.from(dimensionStats.entries()).map(([dim, vals]) => {
                const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
                return (
                  <div key={dim} className="grid grid-cols-12 gap-3 items-center text-xs">
                    <span className="col-span-4 sm:col-span-3 font-medium text-slate-800">{dim}</span>
                    <div className="col-span-6 sm:col-span-7 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#141413] rounded-full"
                        style={{ width: `${(avg / 5) * 100}%` }}
                      />
                    </div>
                    <span className="col-span-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {avg.toFixed(1)}/5
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Compare Two Attempts (FR-AN-006) */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Compare two attempts
              </h2>
              <div className="flex flex-wrap gap-2 text-xs">
                <select
                  value={compareA}
                  onChange={(e) => setCompareA(e.target.value)}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  {enriched.map(({ session }) => (
                    <option key={session.id} value={session.id}>
                      Baseline: {session.title}
                    </option>
                  ))}
                </select>
                <select
                  value={compareB}
                  onChange={(e) => setCompareB(e.target.value)}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  {enriched.map(({ session }) => (
                    <option key={session.id} value={session.id}>
                      Compare: {session.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {itemA && itemB && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Dimension</th>
                      <th className="py-2 px-3 font-medium text-right">Baseline</th>
                      <th className="py-2 px-3 font-medium text-right">Compare</th>
                      <th className="py-2 pl-3 font-medium text-right">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {itemB.report.rubricScores.map((rB) => {
                      const rA = itemA.report.rubricScores.find((x) => x.dimension === rB.dimension);
                      const delta = rA ? rB.score - rA.score : 0;
                      return (
                        <tr key={rB.dimension}>
                          <td className="py-2.5 pr-3 font-medium text-slate-900">{rB.dimension}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                            {rA ? `${rA.score}/5` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                            {rB.score}/5
                          </td>
                          <td
                            className={`py-2.5 pl-3 text-right font-mono font-semibold tabular-nums ${
                              delta > 0 ? 'text-emerald-700' : delta < 0 ? 'text-red-700' : 'text-slate-500'
                            }`}
                          >
                            {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
