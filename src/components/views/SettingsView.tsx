import { useEffect, useState } from 'react';
import { useApp } from '../../contexts/AppContext';
import { createSupportTicket, listSupportTickets } from '../../lib/firestoreService';
import type { SupportTicket } from '../../types/interviewos';

export function SettingsView() {
  const { firebaseUser, profile, patchProfile, notify } = useApp();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [category, setCategory] = useState<SupportTicket['category']>('technical');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const loadTickets = async () => {
    if (!firebaseUser) return;
    listSupportTickets(firebaseUser.uid).then(setTickets).catch(() => setTickets([]));
  };

  useEffect(() => {
    loadTickets();
  }, [firebaseUser]);

  const togglePref = async (key: 'highContrast' | 'largeText' | 'reducedMotion' | 'captionsEnabled') => {
    const next = !profile?.[key];
    await patchProfile({ [key]: next });
    notify('Accessibility preference updated.', 'success');
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || subject.trim().length < 3 || message.trim().length < 5) return;
    await createSupportTicket(firebaseUser.uid, {
      category,
      subject: subject.trim(),
      message: message.trim(),
    });
    setSubject('');
    setMessage('');
    await loadTickets();
    notify('Support ticket submitted.', 'success');
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Accessibility, Security & Support
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Customize WCAG 2.2 AA display preferences, inspect your authenticated session, or open a privacy-minimal support ticket.
        </p>
      </div>

      {/* Accessibility */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
          Accessibility preferences
        </h2>
        {[
          { key: 'highContrast' as const, title: 'High contrast mode', desc: 'Strengthens foreground ink and border contrast.' },
          { key: 'largeText' as const, title: 'Larger text scale (112.5%)', desc: 'Scales prose, buttons, and labels across the workspace.' },
          { key: 'reducedMotion' as const, title: 'Reduced motion', desc: 'Minimizes transitions and animated UI movement.' },
          { key: 'captionsEnabled' as const, title: 'Always show live captions', desc: 'Displays partial/final transcript text during voice practice.' },
        ].map((item) => (
          <label key={item.key} className="flex items-start justify-between gap-4 py-2 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-slate-900">{item.title}</p>
              <p className="text-xs text-slate-500">{item.desc}</p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(profile?.[item.key])}
              onChange={() => togglePref(item.key)}
              className="mt-1 h-4 w-4 accent-[#1C453E]"
            />
          </label>
        ))}
      </section>

      {/* Account Security Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-2 text-sm">
        <h2 className="font-display text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
          Authenticated session & identity
        </h2>
        <p className="text-slate-700"><span className="font-medium text-slate-900">Email:</span> {firebaseUser?.email}</p>
        <p className="text-slate-700"><span className="font-medium text-slate-900">Email verified:</span> {firebaseUser?.emailVerified ? 'Yes' : 'No'}</p>
        <p className="text-slate-700"><span className="font-medium text-slate-900">Provider:</span> Google OAuth</p>
        <p className="text-slate-700"><span className="font-medium text-slate-900">Role:</span> {profile?.role || 'candidate'}</p>
      </section>

      {/* Support Tickets */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Contact support (minimal metadata — avoid pasting sensitive transcripts)
        </h2>
        <form onSubmit={handleSubmitTicket} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="technical">Technical issue</option>
              <option value="billing">Billing</option>
              <option value="privacy">Privacy / data</option>
              <option value="content">Question bank content</option>
              <option value="accessibility">Accessibility</option>
            </select>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief subject"
              className="sm:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <textarea
            rows={3}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe how we can help without including confidential credentials..."
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              Submit Support Ticket
            </button>
          </div>
        </form>

        {tickets.length > 0 && (
          <ul className="pt-3 border-t border-slate-200 space-y-2 text-xs">
            {tickets.map((t) => (
              <li key={t.id} className="flex justify-between gap-4">
                <span className="text-slate-800 font-medium">{t.subject}</span>
                <span className="text-slate-500 whitespace-nowrap">{t.category} · {t.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
