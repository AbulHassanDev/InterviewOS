import { useEffect, useMemo, useState } from 'react';
import { Search, Bookmark, BookmarkCheck, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  createCustomQuestion,
  deleteCustomQuestion,
  listCustomQuestions,
  listPublishedQuestions,
  listSavedQuestions,
  removeSavedQuestion,
  saveOrUpdateQuestionNote,
} from '../../lib/firestoreService';
import type {
  CuratedQuestion,
  CustomQuestion,
  Difficulty,
  QuestionCategory,
  SavedQuestion,
} from '../../types/interviewos';

export function QuestionBankView() {
  const { firebaseUser, isAdmin, jobTargets, activeTargetId, notify, setActiveView } = useApp();
  const [questions, setQuestions] = useState<CuratedQuestion[]>([]);
  const [saved, setSaved] = useState<SavedQuestion[]>([]);
  const [customs, setCustoms] = useState<CustomQuestion[]>([]);
  const [loading, setLoading] = useState(true);

  const [queryText, setQueryText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | QuestionCategory>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | Difficulty>('all');
  const [savedOnly, setSavedOnly] = useState(false);

  // Note modal state
  const [editingNoteQ, setEditingNoteQ] = useState<CuratedQuestion | null>(null);
  const [noteText, setNoteText] = useState('');
  const [confidence, setConfidence] = useState(3);

  // Custom question form
  const [newStatement, setNewStatement] = useState('');
  const [newCat, setNewCat] = useState<QuestionCategory>('behavioral');
  const [newDiff, setNewDiff] = useState<Difficulty>('intermediate');
  const [newNotes, setNewNotes] = useState('');

  const loadAll = async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [qList, sList, cList] = await Promise.all([
        listPublishedQuestions(isAdmin),
        listSavedQuestions(firebaseUser.uid),
        listCustomQuestions(firebaseUser.uid),
      ]);
      setQuestions(qList);
      setSaved(sList);
      setCustoms(cList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [firebaseUser, isAdmin]);

  const savedMap = useMemo(() => new Map(saved.map((s) => [s.questionId, s])), [saved]);

  const filtered = useMemo(() => {
    return questions.filter((q) => {
      if (categoryFilter !== 'all' && q.category !== categoryFilter) return false;
      if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) return false;
      if (savedOnly && !savedMap.has(q.id)) return false;
      if (queryText.trim()) {
        const needle = queryText.toLowerCase();
        const hay = `${q.statement} ${q.role} ${q.competency || ''} ${(q.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [questions, categoryFilter, difficultyFilter, savedOnly, savedMap, queryText]);

  const handleToggleSave = async (q: CuratedQuestion) => {
    if (!firebaseUser) return;
    const existing = savedMap.get(q.id);
    if (existing) {
      await removeSavedQuestion(firebaseUser.uid, q.id);
      notify('Removed from saved questions.', 'info');
    } else {
      await saveOrUpdateQuestionNote(firebaseUser.uid, q.id, 3, '', false);
      notify('Question saved to your library.', 'success');
    }
    await loadAll();
  };

  const handleSaveNote = async () => {
    if (!firebaseUser || !editingNoteQ) return;
    const exists = savedMap.has(editingNoteQ.id);
    await saveOrUpdateQuestionNote(firebaseUser.uid, editingNoteQ.id, confidence, noteText, exists);
    setEditingNoteQ(null);
    await loadAll();
    notify('Saved private notes and confidence rating.', 'success');
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || newStatement.trim().length < 5) return;
    await createCustomQuestion(firebaseUser.uid, {
      targetId: activeTargetId || '',
      statement: newStatement.trim(),
      category: newCat,
      difficulty: newDiff,
      notes: newNotes.trim(),
    });
    setNewStatement('');
    setNewNotes('');
    await loadAll();
    notify('Custom question added privately to your library.', 'success');
  };

  const provenanceLabel = (p: CuratedQuestion['provenance']) => {
    if (p === 'editorial') return 'Editorial';
    if (p === 'public_source_derived') return 'Public-source-derived';
    return 'Community-reported';
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Question Bank
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Browse provenance-labeled questions, track your confidence, keep private notes, or add custom target-specific questions. No question is presented as confidential or guaranteed.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search by question, role, competency, or tag..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | QuestionCategory)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="all">All types</option>
          <option value="behavioral">Behavioral</option>
          <option value="technical">Technical</option>
          <option value="system_design">System Design</option>
          <option value="case">Case</option>
          <option value="leadership">Leadership</option>
        </select>
        <select
          value={difficultyFilter}
          onChange={(e) => setDifficultyFilter(e.target.value as 'all' | Difficulty)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="all">All levels</option>
          <option value="foundational">Foundational</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </select>
        <button
          type="button"
          onClick={() => setSavedOnly(!savedOnly)}
          className={`px-3.5 py-2 text-sm font-medium rounded-lg border whitespace-nowrap transition-colors ${
            savedOnly
              ? 'bg-[#141413] border-[#141413] text-white'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Saved ({saved.length})
        </button>
      </div>

      {/* Curated List */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500 text-center">
          Loading question catalog...
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500 text-center">
              No questions match your current filters.
            </div>
          ) : (
            filtered.map((q) => {
              const s = savedMap.get(q.id);
              return (
                <article key={q.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500">
                        {q.category.replace('_', ' ')} · {q.role} · {q.seniority} · {q.difficulty} · {provenanceLabel(q.provenance)} · v{q.version}
                      </p>
                      <h2 className="mt-1.5 text-base font-medium text-slate-900 leading-snug">
                        {q.statement}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleSave(q)}
                      className={`p-2 rounded-lg border transition-colors shrink-0 ${
                        s
                          ? 'text-[#1C453E] border-[#141413]/30 bg-[#141413]/5'
                          : 'text-slate-400 border-slate-200 hover:text-slate-700'
                      }`}
                      aria-label={s ? 'Unsave question' : 'Save question'}
                    >
                      {s ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                    </button>
                  </div>

                  {q.exampleGuidance && (
                    <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-100 rounded-lg p-3">
                      <span className="font-medium text-slate-800">Example guidance (replace with your own facts):</span>{' '}
                      {q.exampleGuidance}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                    <div className="text-slate-500">
                      {s ? `Confidence: ${s.confidence}/5${s.notes ? ` · Note saved` : ''}` : 'Not saved yet'}
                    </div>
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteQ(q);
                          setNoteText(s?.notes || '');
                          setConfidence(s?.confidence || 3);
                        }}
                        className="text-slate-700 font-medium hover:text-[#1C453E]"
                      >
                        {s ? 'Edit notes & confidence' : 'Add private note'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveView('answers')}
                        className="text-[#1C453E] font-medium hover:underline"
                      >
                        Draft Answer Card
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Private Custom Questions */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Your private custom questions ({customs.length})
        </h2>
        <form onSubmit={handleAddCustom} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={newStatement}
            onChange={(e) => setNewStatement(e.target.value)}
            placeholder="Write a custom interview question for your target role..."
            className="md:col-span-6 px-3 py-2 text-sm border border-slate-200 rounded-lg"
            required
          />
          <select
            value={newCat}
            onChange={(e) => setNewCat(e.target.value as QuestionCategory)}
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="behavioral">Behavioral</option>
            <option value="technical">Technical</option>
            <option value="system_design">System Design</option>
            <option value="case">Case</option>
            <option value="leadership">Leadership</option>
          </select>
          <select
            value={newDiff}
            onChange={(e) => setNewDiff(e.target.value as Difficulty)}
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="foundational">Foundational</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
          <button
            type="submit"
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </form>

        {customs.length > 0 && (
          <ul className="divide-y divide-slate-200 pt-2">
            {customs.map((c) => {
              const target = jobTargets.find((t) => t.id === c.targetId);
              return (
                <li key={c.id} className="py-3 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{c.statement}</p>
                    <p className="text-xs text-slate-500">
                      {c.category.replace('_', ' ')} · {c.difficulty}
                      {target ? ` · Linked to ${target.company}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!firebaseUser) return;
                      await deleteCustomQuestion(firebaseUser.uid, c.id);
                      await loadAll();
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                    aria-label="Delete custom question"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Edit Note Dialog */}
      {editingNoteQ && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-slate-900">Private notes & confidence</h3>
            <p className="text-xs text-slate-600">{editingNoteQ.statement}</p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Confidence rating ({confidence}/5)
              </label>
              <input
                type="range"
                min={1}
                max={5}
                value={confidence}
                onChange={(e) => setConfidence(Number(e.target.value))}
                className="w-full accent-[#1C453E]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Private notes</label>
              <textarea
                rows={4}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Outline real stories, metrics to verify, or reminders..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingNoteQ(null)}
                className="px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveNote}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524]"
              >
                Save Note
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
