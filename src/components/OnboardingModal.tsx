import { useState } from 'react';
import { useApp } from '../contexts/AppContext';
import type { ExperienceLevel } from '../types/interviewos';

export function OnboardingCard() {
  const { profile, patchProfile, notify, setActiveView } = useApp();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(profile?.experienceLevel || 'mid');
  const [targetRole, setTargetRole] = useState(profile?.targetRoles?.[0] || 'Software Engineer');
  const [preferredLanguage, setPreferredLanguage] = useState(profile?.preferredLanguage || 'English');
  const [location, setLocation] = useState(profile?.location || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await patchProfile({
        displayName: displayName.trim() || 'Candidate',
        experienceLevel,
        targetRoles: targetRole.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10),
        preferredLanguage,
        location: location.trim(),
        onboardingCompleted: true,
      });
      notify('Profile preferences saved. Next, upload a resume or add a job target.', 'success');
      setActiveView('profile');
    } catch {
      notify('Could not save profile preferences. Please try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-[#E6E3DC] rounded-xl p-6 sm:p-8 mb-8 shadow-editorial">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#1C453E]">Step 1 of 3 · Candidate setup</p>
          <h2 className="mt-1 font-display text-xl font-medium text-[#141413]">
            Complete your preparation profile
          </h2>
          <p className="mt-1 text-sm text-slate-600 max-w-xl">
            These preferences tailor question selection, mock interview tone, and language. No generated claims are added without your confirmation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => patchProfile({ onboardingCompleted: true })}
          className="text-xs text-slate-500 hover:text-slate-900 underline whitespace-nowrap shrink-0"
        >
          Skip for now
        </button>
      </div>

      <form onSubmit={handleSave} className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="ob-name">
            Preferred name
          </label>
          <input
            id="ob-name"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#141413]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="ob-level">
            Experience level
          </label>
          <select
            id="ob-level"
            value={experienceLevel}
            onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#141413]"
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
          <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="ob-roles">
            Target role(s)
          </label>
          <input
            id="ob-roles"
            type="text"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="e.g. Senior Backend Engineer"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#141413]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="ob-lang">
            Interview language
          </label>
          <select
            id="ob-lang"
            value={preferredLanguage}
            onChange={(e) => setPreferredLanguage(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#141413]"
          >
            <option value="English">English</option>
            <option value="Spanish">Spanish</option>
            <option value="French">French</option>
            <option value="German">German</option>
            <option value="Hindi">Hindi</option>
            <option value="Mandarin">Mandarin</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="ob-loc">
            Location (optional)
          </label>
          <input
            id="ob-loc"
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="City, Country"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#141413]"
          />
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={saving}
            className="w-full px-4 py-2 text-sm font-medium text-[#FAF9F6] bg-[#141413] rounded-md hover:bg-[#292524] transition-colors disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save & Continue to Resume'}
          </button>
        </div>
      </form>
    </div>
  );
}
