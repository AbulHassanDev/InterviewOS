import { useRef, useState } from 'react';
import { Upload, CheckCircle2, AlertTriangle, Trash2 } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { parseResumeApi } from '../../lib/api';
import {
  deleteResume,
  incrementUsage,
  saveResume,
  updateResumeConfirmation,
} from '../../lib/firestoreService';
import type { ExperienceLevel, ResumeRecord } from '../../types/interviewos';

const ALLOWED_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

export function ProfileResumesView() {
  const { firebaseUser, profile, resumes, patchProfile, refreshCoreData, notify } = useApp();
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Profile fields
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(profile?.experienceLevel || 'mid');
  const [targetRolesText, setTargetRolesText] = useState((profile?.targetRoles || []).join(', '));
  const [skillsText, setSkillsText] = useState((profile?.skills || []).join(', '));
  const [summary, setSummary] = useState(profile?.summary || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Resume upload / paste state
  const [pasteText, setPasteText] = useState('');
  const [pasteName, setPasteName] = useState('Resume_Draft.txt');
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [editingResume, setEditingResume] = useState<ResumeRecord | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await patchProfile({
        displayName: displayName.trim() || 'Candidate',
        experienceLevel,
        targetRoles: targetRolesText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10),
        skills: skillsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 40),
        summary: summary.trim(),
        onboardingCompleted: true,
      });
      notify('Candidate profile updated.', 'success');
    } catch {
      notify('Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const processParsedResult = async (result: Awaited<ReturnType<typeof parseResumeApi>>) => {
    if (!firebaseUser) return;
    setParseWarnings(result.warnings || []);
    const nextVersion = resumes.length > 0 ? Math.max(...resumes.map((r) => r.version)) + 1 : 1;

    // Deactivate previous active resumes
    for (const r of resumes.filter((x) => x.isActive)) {
      await updateResumeConfirmation(firebaseUser.uid, r.id, { isActive: false });
    }

    await saveResume(firebaseUser.uid, {
      fileName: result.fileName,
      mimeType: result.mimeType,
      sizeBytes: result.sizeBytes,
      fileHash: result.fileHash,
      scanStatus: result.scanStatus,
      version: nextVersion,
      isActive: true,
      confirmedByUser: false, // FR-PROF-004: requires explicit confirmation
      rawText: result.rawText,
      extractedSummary: result.summary,
      extractedSkills: result.skills,
      extractedHighlights: result.highlights,
    });
    await incrementUsage(firebaseUser.uid, 'ai_generation', 1, 'Resume extraction');
    await refreshCoreData();
    notify('Resume parsed into a draft. Review and confirm accuracy below.', 'success');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    if (!ALLOWED_TYPES.has(file.type) && !file.name.match(/\.(pdf|docx|txt)$/i)) {
      setParseError('Unsupported file type. Upload a PDF, DOCX, or plain text (.txt) resume.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setParseError('File exceeds the 5 MB safety limit. Please upload a smaller document.');
      return;
    }

    setParsing(true);
    try {
      const mimeType =
        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
          ? 'application/pdf'
          : file.name.toLowerCase().endsWith('.docx')
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'text/plain';

      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const out = String(reader.result || '');
          resolve(out.includes(',') ? out.split(',')[1] : out);
        };
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });

      const result = await parseResumeApi({
        fileName: file.name,
        mimeType,
        fileBase64: base64,
      });
      await processParsedResult(result);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to parse uploaded resume.');
    } finally {
      setParsing(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handlePasteParse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim()) return;
    setParseError(null);
    setParsing(true);
    try {
      const result = await parseResumeApi({
        fileName: pasteName.trim() || 'Pasted_Resume.txt',
        mimeType: 'text/plain',
        rawText: pasteText.trim(),
      });
      await processParsedResult(result);
      setPasteText('');
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Could not extract resume content.');
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmResume = async (resume: ResumeRecord) => {
    if (!firebaseUser) return;
    await updateResumeConfirmation(firebaseUser.uid, resume.id, {
      confirmedByUser: true,
      isActive: true,
      extractedSummary: editingResume?.id === resume.id ? editingResume.extractedSummary : resume.extractedSummary,
      extractedSkills: editingResume?.id === resume.id ? editingResume.extractedSkills : resume.extractedSkills,
    });
    // Also merge verified skills into profile if user confirms
    const mergedSkills = Array.from(
      new Set([...(profile?.skills || []), ...(resume.extractedSkills || [])])
    ).slice(0, 40);
    await patchProfile({
      skills: mergedSkills,
      summary: profile?.summary || resume.extractedSummary || '',
    });
    setSkillsText(mergedSkills.join(', '));
    setEditingResume(null);
    await refreshCoreData();
    notify('Resume version verified and saved as active source.', 'success');
  };

  const handleSetActive = async (target: ResumeRecord) => {
    if (!firebaseUser) return;
    for (const r of resumes) {
      if (r.id === target.id) {
        await updateResumeConfirmation(firebaseUser.uid, r.id, { isActive: true });
      } else if (r.isActive) {
        await updateResumeConfirmation(firebaseUser.uid, r.id, { isActive: false });
      }
    }
    await refreshCoreData();
    notify(`Set ${target.fileName} (v${target.version}) as active resume.`, 'info');
  };

  const handleDelete = async (id: string) => {
    if (!firebaseUser) return;
    await deleteResume(firebaseUser.uid, id);
    await refreshCoreData();
    notify('Resume version deleted.', 'info');
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Profile & Resumes
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Extracted resume fields remain drafts until you explicitly verify them. Maintain multiple versions and select the active one per job target.
        </p>
      </div>

      {/* Candidate Profile Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="font-display text-base font-semibold text-slate-900 pb-4 border-b border-slate-200">
          Structured candidate profile
        </h2>
        <form onSubmit={handleSaveProfile} className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="prof-name">
              Display name
            </label>
            <input
              id="prof-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="prof-exp">
              Experience level
            </label>
            <select
              id="prof-exp"
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="early">Early career</option>
              <option value="mid">Mid-level</option>
              <option value="senior">Senior</option>
              <option value="staff">Staff / Principal</option>
              <option value="executive">Executive / Manager</option>
              <option value="career_switcher">Career switcher</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="prof-roles">
              Target roles (comma-separated)
            </label>
            <input
              id="prof-roles"
              type="text"
              value={targetRolesText}
              onChange={(e) => setTargetRolesText(e.target.value)}
              placeholder="Backend Engineer, Platform Engineer"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="prof-skills">
              Verified skills (comma-separated)
            </label>
            <input
              id="prof-skills"
              type="text"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="TypeScript, PostgreSQL, Distributed Systems"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="prof-summary">
              Professional summary
            </label>
            <textarea
              id="prof-summary"
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Write a concise, truthful summary of your background..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524] disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </section>

      {/* Resume Upload / Paste */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Upload or paste resume
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Accepts PDF, DOCX, or TXT up to 5 MB. Signature validation runs before extraction.
            </p>
          </div>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              onChange={handleFileUpload}
              className="sr-only"
              id="resume-file-input"
            />
            <label
              htmlFor="resume-file-input"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4" />
              <span>{parsing ? 'Processing...' : 'Upload PDF / DOCX / TXT'}</span>
            </label>
          </div>
        </div>

        <form onSubmit={handlePasteParse} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={pasteName}
              onChange={(e) => setPasteName(e.target.value)}
              placeholder="Version label (e.g. Resume_2026_Backend.txt)"
              className="sm:w-72 px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <textarea
            rows={5}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="Or paste your plain-text resume content here for structured extraction..."
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono text-xs"
          />
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-slate-500">
              Embedded instructions inside resumes are isolated and ignored during extraction.
            </span>
            <button
              type="submit"
              disabled={parsing || !pasteText.trim()}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524] disabled:opacity-50"
            >
              {parsing ? 'Extracting...' : 'Extract Draft Profile'}
            </button>
          </div>
        </form>

        {parseError && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
            {parseError}
          </div>
        )}
        {parseWarnings.length > 0 && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
            <p className="font-semibold">Extraction notes requiring verification:</p>
            {parseWarnings.map((w) => (
              <p key={w}>· {w}</p>
            ))}
          </div>
        )}
      </section>

      {/* Saved Resume Versions */}
      <section className="space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Resume versions ({resumes.length})
        </h2>
        {resumes.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
            No resume versions stored yet. Upload or paste one above to ground your preparation plans and answer drafts.
          </div>
        ) : (
          <div className="space-y-4">
            {resumes.map((r) => {
              const isEditing = editingResume?.id === r.id;
              return (
                <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                    <div>
                      <p className="font-medium text-slate-900">
                        {r.fileName} <span className="font-mono text-xs text-slate-500">v{r.version}</span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {r.scanStatus === 'clean' ? 'Scanned clean' : r.scanStatus} · {(r.sizeBytes / 1024).toFixed(1)} KB
                        {r.isActive ? ' · Active version' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      {r.confirmedByUser ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed by you
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <AlertTriangle className="w-3.5 h-3.5" /> Draft — review required
                        </span>
                      )}
                      {!r.isActive && (
                        <button
                          type="button"
                          onClick={() => handleSetActive(r)}
                          className="text-[#1C453E] font-medium hover:underline"
                        >
                          Set active
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(r.id)}
                        className="text-slate-400 hover:text-red-600 p-1"
                        aria-label={`Delete ${r.fileName}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-3">
                      <textarea
                        rows={3}
                        value={editingResume.extractedSummary || ''}
                        onChange={(e) =>
                          setEditingResume({ ...editingResume, extractedSummary: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                      <input
                        type="text"
                        value={(editingResume.extractedSkills || []).join(', ')}
                        onChange={(e) =>
                          setEditingResume({
                            ...editingResume,
                            extractedSkills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                          })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleConfirmResume(r)}
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524]"
                        >
                          Save Edits & Confirm Verified
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingResume(null)}
                          className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="text-sm text-slate-700 leading-relaxed">{r.extractedSummary || 'No summary extracted.'}</p>
                      {(r.extractedSkills || []).length > 0 && (
                        <p className="text-xs text-slate-600">
                          <span className="font-medium text-slate-800">Skills:</span>{' '}
                          {(r.extractedSkills || []).join(' · ')}
                        </p>
                      )}
                      {(r.extractedHighlights || []).length > 0 && (
                        <ul className="space-y-1.5 text-xs text-slate-600 pt-2 border-t border-slate-100">
                          {(r.extractedHighlights || []).map((h) => (
                            <li key={h}>· {h}</li>
                          ))}
                        </ul>
                      )}
                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        {!r.confirmedByUser && (
                          <button
                            type="button"
                            onClick={() => handleConfirmResume(r)}
                            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524]"
                          >
                            Confirm Fields Are Accurate
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingResume(r)}
                          className="px-3.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                        >
                          Edit Extracted Fields
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
