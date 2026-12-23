import { useEffect, useState } from 'react';
import { Check, ArrowUp, ArrowDown, Trash2, Sparkles, Plus } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { prepPlanApi } from '../../lib/api';
import {
  deletePrepPlanItem,
  incrementUsage,
  listPrepPlan,
  savePrepPlanItems,
  updatePrepPlanItem,
} from '../../lib/firestoreService';
import type { PrepPlanItem } from '../../types/interviewos';

export function PrepPlanView() {
  const { firebaseUser, jobTargets, resumes, activeTargetId, refreshCoreData, notify, setActiveView } = useApp();
  const [items, setItems] = useState<PrepPlanItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customMins, setCustomMins] = useState(30);

  const target = jobTargets.find((t) => t.id === activeTargetId) || jobTargets[0];
  const activeResume = resumes.find((r) => r.isActive) || resumes[0];

  const loadPlan = async () => {
    if (!firebaseUser || !target) {
      setItems([]);
      return;
    }
    setLoading(true);
    try {
      const list = await listPrepPlan(firebaseUser.uid, target.id);
      setItems(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlan();
  }, [firebaseUser, target?.id]);

  const handleGenerate = async () => {
    if (!firebaseUser || !target) return;
    setGenerating(true);
    try {
      const res = await prepPlanApi({
        company: target.company,
        role: target.role,
        seniority: target.seniority,
        jdText: target.jdText,
        resumeText: activeResume?.rawText,
      });
      await savePrepPlanItems(
        firebaseUser.uid,
        target.id,
        res.items.map((it, idx) => ({ ...it, orderIndex: items.length + idx, status: 'pending' }))
      );
      await incrementUsage(firebaseUser.uid, 'ai_generation', 1, 'Preparation plan');
      await refreshCoreData();
      await loadPlan();
      notify('Preparation plan generated with provenance tags.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to generate plan.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !target || !customTitle.trim()) return;
    await savePrepPlanItems(firebaseUser.uid, target.id, [
      {
        title: customTitle.trim(),
        topicCluster: 'Custom',
        activityType: 'study',
        estimatedMinutes: customMins,
        orderIndex: items.length,
        rationale: 'Added manually by candidate.',
        evidenceSource: 'general_advice',
        status: 'pending',
      },
    ]);
    setCustomTitle('');
    await loadPlan();
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    if (!firebaseUser || !target) return;
    const swapIdx = index + delta;
    if (swapIdx < 0 || swapIdx >= items.length) return;
    const a = items[index];
    const b = items[swapIdx];
    await Promise.all([
      updatePrepPlanItem(firebaseUser.uid, target.id, a.id, { orderIndex: swapIdx }),
      updatePrepPlanItem(firebaseUser.uid, target.id, b.id, { orderIndex: index }),
    ]);
    await loadPlan();
  };

  const totalMinutes = items.filter((i) => i.status === 'pending').reduce((s, i) => s + i.estimatedMinutes, 0);
  const completedCount = items.filter((i) => i.status === 'completed').length;

  if (!target) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
        <h1 className="font-display text-xl font-semibold text-slate-900">Create a job target first</h1>
        <p className="text-sm text-slate-600">Preparation plans are always tied to a specific job description version.</p>
        <button
          type="button"
          onClick={() => setActiveView('targets')}
          className="px-4 py-2 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524]"
        >
          Go to Job Targets
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Preparation Plan
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {target.role} at {target.company} · JD v{target.activeJdVersion}
            {activeResume ? ` · Grounded with ${activeResume.fileName}` : ' · No resume attached'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524] disabled:opacity-60 whitespace-nowrap"
        >
          <Sparkles className="w-4 h-4" />
          <span>{generating ? 'Generating Plan...' : items.length ? 'Add AI Plan Items' : 'Generate Prep Plan'}</span>
        </button>
      </div>

      {/* Progress Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Completed items</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {completedCount} / {items.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Remaining effort</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {totalMinutes} min
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Resume grounded items</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {items.filter((i) => i.evidenceSource === 'resume_grounded').length}
          </p>
        </div>
      </div>

      {/* Add Custom Item */}
      <form onSubmit={handleAddCustom} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={customTitle}
          onChange={(e) => setCustomTitle(e.target.value)}
          placeholder="Add a custom study task or practice topic..."
          className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
        />
        <input
          type="number"
          min={5}
          max={240}
          value={customMins}
          onChange={(e) => setCustomMins(Number(e.target.value) || 30)}
          className="sm:w-28 px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
          aria-label="Estimated minutes"
        />
        <button
          type="submit"
          disabled={!customTitle.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          Add Task
        </button>
      </form>

      {/* Items List */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500 text-center">
          Loading preparation plan...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">No preparation plan items yet. Generate a tailored plan from your job description and active resume.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item, idx) => (
            <li
              key={item.id}
              className={`bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-4 ${
                item.status === 'dismissed' ? 'opacity-50' : ''
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <button
                  type="button"
                  onClick={async () => {
                    if (!firebaseUser) return;
                    const next = item.status === 'completed' ? 'pending' : 'completed';
                    await updatePrepPlanItem(firebaseUser.uid, target.id, item.id, { status: next });
                    await loadPlan();
                  }}
                  aria-label={item.status === 'completed' ? 'Mark incomplete' : 'Mark complete'}
                  className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                    item.status === 'completed'
                      ? 'bg-[#141413] border-[#141413] text-white'
                      : 'border-slate-300 hover:border-[#141413]'
                  }`}
                >
                  {item.status === 'completed' && <Check className="w-3.5 h-3.5" />}
                </button>
                <div className="min-w-0">
                  <p className={`text-sm font-semibold text-slate-900 ${item.status === 'completed' ? 'line-through text-slate-500' : ''}`}>
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.topicCluster || 'General'} · {item.activityType.replace('_', ' ')} ·{' '}
                    <span className="font-mono tabular-nums">{item.estimatedMinutes} min</span> ·{' '}
                    {item.evidenceSource === 'resume_grounded'
                      ? 'Grounded in resume'
                      : item.evidenceSource === 'jd_requirement'
                      ? 'JD requirement'
                      : 'General advice'}
                  </p>
                  {item.rationale && (
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">{item.rationale}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleMove(idx, -1)}
                  disabled={idx === 0}
                  className="p-1.5 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                  aria-label="Move up"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMove(idx, 1)}
                  disabled={idx === items.length - 1}
                  className="p-1.5 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                  aria-label="Move down"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!firebaseUser) return;
                    await deletePrepPlanItem(firebaseUser.uid, target.id, item.id);
                    await loadPlan();
                  }}
                  className="p-1.5 text-slate-400 hover:text-red-600"
                  aria-label="Delete item"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
