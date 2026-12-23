import { useEffect, useState } from 'react';
import { Archive, Trash2, Link2, GitCompare } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { fetchJdFromUrlApi, roleFitApi } from '../../lib/api';
import {
  createJobTarget,
  deleteJobTarget,
  incrementUsage,
  listJdVersions,
  updateJobTarget,
} from '../../lib/firestoreService';
import type { JobDescriptionVersion, RoleFitResult, Seniority } from '../../types/interviewos';

export function JobTargetsView() {
  const { firebaseUser, jobTargets, resumes, activeTargetId, setActiveTargetId, refreshCoreData, notify, setActiveView } = useApp();

  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [seniority, setSeniority] = useState<Seniority>('senior');
  const [interviewDate, setInterviewDate] = useState('');
  const [jdUrl, setJdUrl] = useState('');
  const [jdText, setJdText] = useState('');
  const [linkedResumeId, setLinkedResumeId] = useState('');
  const [creating, setCreating] = useState(false);
  const [fetchingUrl, setFetchingUrl] = useState(false);

  // Version & role-fit inspector
  const [selectedId, setSelectedId] = useState(activeTargetId || '');
  const [versions, setVersions] = useState<JobDescriptionVersion[]>([]);
  const [newVersionText, setNewVersionText] = useState('');
  const [roleFit, setRoleFit] = useState<RoleFitResult | null>(null);
  const [analyzingFit, setAnalyzingFit] = useState(false);

  useEffect(() => {
    if (activeTargetId && !selectedId) setSelectedId(activeTargetId);
  }, [activeTargetId, selectedId]);

  useEffect(() => {
    if (!firebaseUser || !selectedId) {
      setVersions([]);
      return;
    }
    listJdVersions(firebaseUser.uid, selectedId)
      .then(setVersions)
      .catch(() => setVersions([]));
    setRoleFit(null);
  }, [firebaseUser, selectedId]);

  const selectedTarget = jobTargets.find((t) => t.id === selectedId);
  const activeResume = resumes.find((r) => r.id === (selectedTarget?.linkedResumeId || '')) || resumes.find((r) => r.isActive) || resumes[0];

  const handleFetchUrl = async () => {
    if (!jdUrl.trim()) return;
    setFetchingUrl(true);
    try {
      const res = await fetchJdFromUrlApi(jdUrl.trim());
      setJdText(res.text);
      notify('Imported public page text. Review and trim before saving.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not fetch URL.', 'error');
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !company.trim() || !role.trim() || !jdText.trim()) return;
    setCreating(true);
    try {
      const id = await createJobTarget(firebaseUser.uid, {
        company: company.trim(),
        role: role.trim(),
        seniority,
        interviewDate,
        jdText: jdText.trim(),
        sourceUrl: jdUrl.trim(),
        linkedResumeId: linkedResumeId || resumes.find((r) => r.isActive)?.id || '',
      });
      setCompany('');
      setRole('');
      setInterviewDate('');
      setJdUrl('');
      setJdText('');
      await refreshCoreData();
      setActiveTargetId(id);
      setSelectedId(id);
      notify('Job target created with immutable JD version 1.', 'success');
    } catch {
      notify('Failed to create job target.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveNewJdVersion = async () => {
    if (!firebaseUser || !selectedTarget || !newVersionText.trim()) return;
    try {
      await updateJobTarget(
        firebaseUser.uid,
        selectedTarget.id,
        {},
        newVersionText.trim(),
        selectedTarget.activeJdVersion
      );
      setNewVersionText('');
      await refreshCoreData();
      const updatedVersions = await listJdVersions(firebaseUser.uid, selectedTarget.id);
      setVersions(updatedVersions);
      notify(`Saved immutable JD version ${selectedTarget.activeJdVersion + 1}.`, 'success');
    } catch {
      notify('Could not save new JD version.', 'error');
    }
  };

  const handleAnalyzeRoleFit = async () => {
    if (!firebaseUser || !selectedTarget || !activeResume) {
      notify('Upload a resume first to run a role-fit comparison.', 'info');
      return;
    }
    setAnalyzingFit(true);
    try {
      const result = await roleFitApi({
        resumeText: activeResume.rawText,
        jdText: selectedTarget.jdText,
        role: selectedTarget.role,
        company: selectedTarget.company,
      });
      setRoleFit(result);
      await incrementUsage(firebaseUser.uid, 'ai_generation', 1, 'Role-fit map');
      await refreshCoreData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Role-fit analysis failed.', 'error');
    } finally {
      setAnalyzingFit(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Job Targets
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Each job target snapshots its job description as immutable versions so generated prep plans and feedback remain traceable.
        </p>
      </div>

      {/* Create Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="font-display text-base font-semibold text-slate-900 pb-4 border-b border-slate-200">
          Create a new job target
        </h2>
        <form onSubmit={handleCreate} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="jt-company">
                Company
              </label>
              <input
                id="jt-company"
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Northstar Labs"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="jt-role">
                Role title
              </label>
              <input
                id="jt-role"
                type="text"
                required
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Senior Backend Engineer"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="jt-seniority">
                Seniority
              </label>
              <select
                id="jt-seniority"
                value={seniority}
                onChange={(e) => setSeniority(e.target.value as Seniority)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="entry">Entry</option>
                <option value="mid">Mid</option>
                <option value="senior">Senior</option>
                <option value="staff">Staff</option>
                <option value="lead">Lead</option>
                <option value="executive">Executive</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="jt-date">
                Interview date (optional)
              </label>
              <input
                id="jt-date"
                type="date"
                value={interviewDate}
                onChange={(e) => setInterviewDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 flex gap-2">
              <input
                type="url"
                value={jdUrl}
                onChange={(e) => setJdUrl(e.target.value)}
                placeholder="Optional public job posting URL (https://...)"
                className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                onClick={handleFetchUrl}
                disabled={fetchingUrl || !jdUrl.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5" />
                {fetchingUrl ? 'Importing...' : 'Import URL'}
              </button>
            </div>
            {resumes.length > 0 && (
              <select
                value={linkedResumeId}
                onChange={(e) => setLinkedResumeId(e.target.value)}
                className="sm:w-56 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Use active resume</option>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fileName} (v{r.version})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="jt-jd">
              Job description text
            </label>
            <textarea
              id="jt-jd"
              rows={5}
              required
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Paste the complete job description, responsibilities, and qualifications..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524] disabled:opacity-60"
            >
              {creating ? 'Saving...' : 'Create Job Target'}
            </button>
          </div>
        </form>
      </section>

      {/* Targets list & inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Saved targets ({jobTargets.length})
          </h2>
          {jobTargets.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
              No targets created yet.
            </div>
          ) : (
            jobTargets.map((t) => (
              <div
                key={t.id}
                onClick={() => {
                  setSelectedId(t.id);
                  setActiveTargetId(t.id);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedId(t.id);
                    setActiveTargetId(t.id);
                  }
                }}
                className={`bg-white border rounded-xl p-4 cursor-pointer transition-colors ${
                  selectedId === t.id ? 'border-[#141413]' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{t.role}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t.company} · {t.seniority} · v{t.activeJdVersion}
                      {t.status === 'archived' ? ' · Archived' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!firebaseUser) return;
                        await updateJobTarget(firebaseUser.uid, t.id, {
                          status: t.status === 'active' ? 'archived' : 'active',
                        });
                        await refreshCoreData();
                      }}
                      className="p-1.5 text-slate-400 hover:text-slate-700"
                      title={t.status === 'active' ? 'Archive target' : 'Restore target'}
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!firebaseUser) return;
                        await deleteJobTarget(firebaseUser.uid, t.id);
                        if (selectedId === t.id) setSelectedId('');
                        await refreshCoreData();
                        notify('Job target deleted.', 'info');
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                      title="Delete target"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-7">
          {!selectedTarget ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500 text-center">
              Select a job target to inspect its JD version history and run a role-fit skill map.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <h3 className="font-display text-lg font-semibold text-slate-900">
                    {selectedTarget.role} — {selectedTarget.company}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Active JD version v{selectedTarget.activeJdVersion} · {selectedTarget.seniority}
                    {activeResume ? ` · Compared against ${activeResume.fileName}` : ' · No resume linked'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleAnalyzeRoleFit}
                    disabled={analyzingFit}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524] disabled:opacity-60"
                  >
                    <GitCompare className="w-3.5 h-3.5" />
                    {analyzingFit ? 'Analyzing...' : 'Run Role-Fit Map'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('plan')}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    Open Prep Plan
                  </button>
                </div>
              </div>

              {/* Role-Fit Map Result */}
              {roleFit && (
                <div className="space-y-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-sm font-medium text-slate-900">{roleFit.summary}</p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <p className="font-semibold text-emerald-800 mb-2">Verified in resume ({roleFit.verifiedSkills.length})</p>
                      <ul className="space-y-2 text-slate-700">
                        {roleFit.verifiedSkills.map((s) => (
                          <li key={s.skill}>
                            <span className="font-medium text-slate-900">{s.skill}:</span> {s.evidence}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-amber-800 mb-2">Inferred / adjacent ({roleFit.inferredSkills.length})</p>
                      <ul className="space-y-2 text-slate-700">
                        {roleFit.inferredSkills.map((s) => (
                          <li key={s.skill}>
                            <span className="font-medium text-slate-900">{s.skill}:</span> {s.rationale}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-red-800 mb-2">Missing evidence ({roleFit.missingSkills.length})</p>
                      <ul className="space-y-2 text-slate-700">
                        {roleFit.missingSkills.map((s) => (
                          <li key={s.skill}>
                            <span className="font-medium text-slate-900">{s.skill}:</span> {s.recommendation}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* Current JD + Add Version */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-700">Active job description snapshot</p>
                <div className="max-h-48 overflow-y-auto p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {selectedTarget.jdText}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 space-y-2">
                <label className="block text-xs font-medium text-slate-700" htmlFor="new-jd-ver">
                  Publish updated JD version (preserves prior snapshots)
                </label>
                <textarea
                  id="new-jd-ver"
                  rows={3}
                  value={newVersionText}
                  onChange={(e) => setNewVersionText(e.target.value)}
                  placeholder="Paste updated job description text to create an immutable snapshot..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleSaveNewJdVersion}
                  disabled={!newVersionText.trim()}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                >
                  Save as v{selectedTarget.activeJdVersion + 1}
                </button>
              </div>

              {versions.length > 0 && (
                <div className="pt-4 border-t border-slate-200">
                  <p className="text-xs font-medium text-slate-700 mb-2">Version history ({versions.length})</p>
                  <ul className="space-y-1.5 text-xs text-slate-500">
                    {versions.map((v) => (
                      <li key={v.id} className="font-mono">
                        v{v.version} · {v.sourceText.length.toLocaleString()} chars
                        {v.sourceUrl ? ` · ${v.sourceUrl}` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
