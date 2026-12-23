import { useEffect, useState } from 'react';
import { Database, ShieldAlert } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { apiHealth } from '../../lib/api';
import {
  listAllUsersAdmin,
  listAuditEventsAdmin,
  listPublishedQuestions,
  saveFeatureFlags,
  seedCuratedQuestions,
  upsertCuratedQuestion,
} from '../../lib/firestoreService';
import type {
  AuditEvent,
  CuratedQuestion,
  Difficulty,
  FeatureFlags,
  Provenance,
  QuestionCategory,
  Seniority,
  UserProfile,
} from '../../types/interviewos';

export function AdminConsoleView() {
  const { firebaseUser, isAdmin, featureFlags, refreshFlags, notify } = useApp();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [questions, setQuestions] = useState<CuratedQuestion[]>([]);
  const [audits, setAudits] = useState<AuditEvent[]>([]);
  const [flagsDraft, setFlagsDraft] = useState<FeatureFlags>(featureFlags);
  const [health, setHealth] = useState<{ status: string; aiConfigured: boolean; model: string } | null>(null);
  const [loading, setLoading] = useState(true);

  // New curated question form
  const [qStatement, setQStatement] = useState('');
  const [qCat, setQCat] = useState<QuestionCategory>('behavioral');
  const [qRole, setQRole] = useState('Software Engineer');
  const [qSeniority, setQSeniority] = useState<Seniority>('senior');
  const [qDiff, setQDiff] = useState<Difficulty>('intermediate');
  const [qProv, setQProv] = useState<Provenance>('editorial');

  const loadAdmin = async () => {
    setLoading(true);
    try {
      const [u, q, a, h] = await Promise.all([
        listAllUsersAdmin(),
        listPublishedQuestions(true),
        listAuditEventsAdmin(),
        apiHealth().catch(() => null),
      ]);
      setUsers(u);
      setQuestions(q);
      setAudits(a);
      setHealth(h);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) loadAdmin();
  }, [isAdmin]);

  useEffect(() => {
    setFlagsDraft(featureFlags);
  }, [featureFlags]);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-red-600 mx-auto" />
        <h1 className="font-display text-xl font-semibold text-slate-900">Administrator access required</h1>
        <p className="text-sm text-slate-600">This console is restricted to verified administrator accounts.</p>
      </div>
    );
  }

  const handleSaveFlags = async () => {
    if (!firebaseUser) return;
    await saveFeatureFlags(firebaseUser.uid, flagsDraft);
    await refreshFlags();
    await loadAdmin();
    notify('Feature flags saved and audited.', 'success');
  };

  const handleSeedCatalog = async () => {
    if (!firebaseUser) return;
    const count = await seedCuratedQuestions(firebaseUser.uid);
    await loadAdmin();
    notify(`Seeded ${count} curated questions to Firestore.`, 'success');
  };

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || qStatement.trim().length < 5) return;
    await upsertCuratedQuestion(firebaseUser.uid, {
      statement: qStatement.trim(),
      category: qCat,
      role: qRole.trim(),
      company: '',
      seniority: qSeniority,
      competency: '',
      difficulty: qDiff,
      provenance: qProv,
      status: 'published',
      version: 1,
      exampleGuidance: '',
      tags: [],
    });
    setQStatement('');
    await loadAdmin();
    notify('Published new curated question.', 'success');
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Admin Console
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Operational overview, feature kill switches, editorial question bank management, and immutable audit trail. Private resume and transcript bodies are never displayed here by default.
        </p>
      </div>

      {/* Operational KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Registered users</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{users.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Catalog questions</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{questions.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Audit events</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{audits.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">API service</p>
          <p className="mt-2 font-mono text-sm font-semibold text-slate-900">
            {health ? `${health.status.toUpperCase()} · ${health.aiConfigured ? 'AI Ready' : 'Key Missing'}` : 'Checking...'}
          </p>
        </div>
      </section>

      {/* Feature Flags & Kill Switches (FR-ADMIN-005) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Feature flags & emergency kill switches
          </h2>
          <button
            type="button"
            onClick={handleSaveFlags}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524]"
          >
            Save & Audit Changes
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          {[
            { key: 'liveCoachingEnabled' as const, label: 'Permitted Live Coach enabled' },
            { key: 'audioCaptureEnabled' as const, label: 'Browser microphone capture enabled' },
            { key: 'aiGenerationEnabled' as const, label: 'AI generation endpoints enabled' },
            { key: 'codingSandboxEnabled' as const, label: 'Isolated coding sandbox enabled' },
          ].map((flag) => (
            <label key={flag.key} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 cursor-pointer">
              <span className="text-slate-800 font-medium text-xs">{flag.label}</span>
              <input
                type="checkbox"
                checked={flagsDraft[flag.key]}
                onChange={(e) => setFlagsDraft({ ...flagsDraft, [flag.key]: e.target.checked })}
                className="h-4 w-4 accent-[#1C453E]"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Editorial Question Management */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Question bank publishing
          </h2>
          <button
            type="button"
            onClick={handleSeedCatalog}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <Database className="w-3.5 h-3.5" />
            Sync Starter Catalog (16)
          </button>
        </div>

        <form onSubmit={handleCreateQuestion} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            required
            value={qStatement}
            onChange={(e) => setQStatement(e.target.value)}
            placeholder="New curated question statement..."
            className="md:col-span-6 px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <input
            type="text"
            value={qRole}
            onChange={(e) => setQRole(e.target.value)}
            placeholder="Role"
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <select
            value={qCat}
            onChange={(e) => setQCat(e.target.value as QuestionCategory)}
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="behavioral">Behavioral</option>
            <option value="technical">Technical</option>
            <option value="system_design">System Design</option>
            <option value="case">Case</option>
            <option value="leadership">Leadership</option>
          </select>
          <select
            value={qProv}
            onChange={(e) => setQProv(e.target.value as Provenance)}
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="editorial">Editorial</option>
            <option value="public_source_derived">Public-source</option>
            <option value="community_reported">Community</option>
          </select>
          <div className="md:col-span-12 flex justify-end gap-2">
            <select
              value={qSeniority}
              onChange={(e) => setQSeniority(e.target.value as Seniority)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="entry">Entry</option>
              <option value="mid">Mid</option>
              <option value="senior">Senior</option>
              <option value="staff">Staff</option>
              <option value="lead">Lead</option>
              <option value="executive">Executive</option>
            </select>
            <select
              value={qDiff}
              onChange={(e) => setQDiff(e.target.value as Difficulty)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="foundational">Foundational</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              Publish Question
            </button>
          </div>
        </form>
      </section>

      {/* Account Metadata (NO private resume/transcript content) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Account metadata ({users.length})
        </h2>
        {loading ? (
          <p className="text-xs text-slate-500">Loading accounts...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Name</th>
                  <th className="py-2 px-3 font-medium">Email</th>
                  <th className="py-2 px-3 font-medium">Plan</th>
                  <th className="py-2 px-3 font-medium text-right">Mocks</th>
                  <th className="py-2 pl-3 font-medium text-right">AI calls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-2 pr-3 font-medium text-slate-900">{u.displayName}</td>
                    <td className="py-2 px-3 text-slate-600">{u.email}</td>
                    <td className="py-2 px-3 font-mono text-slate-700">{u.plan}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{u.mockSessionsUsed || 0}</td>
                    <td className="py-2 pl-3 text-right font-mono tabular-nums">{u.aiCallsUsed || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Audit Trail */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Immutable audit log ({audits.length})
        </h2>
        {audits.length === 0 ? (
          <p className="text-xs text-slate-500">No audit events yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Action</th>
                  <th className="py-2 px-3 font-medium">Resource</th>
                  <th className="py-2 px-3 font-medium">Actor</th>
                  <th className="py-2 pl-3 font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {audits.slice(0, 25).map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 pr-3 font-mono text-slate-900">{a.action}</td>
                    <td className="py-2 px-3 text-slate-700">{a.resourceType}</td>
                    <td className="py-2 px-3 font-mono text-slate-500">{a.actorId.slice(0, 12)}</td>
                    <td className="py-2 pl-3 text-slate-600 max-w-[260px] truncate">{a.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
