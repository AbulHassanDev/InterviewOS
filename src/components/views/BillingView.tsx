import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { createSupportTicket, listUsageEvents } from '../../lib/firestoreService';
import { PLAN_LIMITS, type UsageEvent } from '../../types/interviewos';

export function BillingView() {
  const { firebaseUser, profile, notify } = useApp();
  const [events, setEvents] = useState<UsageEvent[]>([]);
  const [billingNote, setBillingNote] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseUser) return;
    listUsageEvents(firebaseUser.uid).then(setEvents).catch(() => setEvents([]));
  }, [firebaseUser]);

  const currentPlan = profile?.plan || 'free';
  const limits = PLAN_LIMITS[currentPlan];

  const handleRequestPlanChange = async (targetTier: 'free' | 'pro' | 'team') => {
    if (!firebaseUser) return;
    await createSupportTicket(firebaseUser.uid, {
      category: 'billing',
      subject: `Plan change request: ${targetTier.toUpperCase()}`,
      message: `Requested plan transition from ${currentPlan} to ${targetTier}. Self-serve checkout activates once a live billing webhook provider is connected.`,
    });
    setBillingNote(
      `Your ${PLAN_LIMITS[targetTier].label} request was logged for billing verification. Entitlements are updated only by signed server webhooks — never by client-side redirects.`
    );
    notify('Plan change request logged securely.', 'info');
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Plan & Usage
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Track monthly consumption against your server-enforced plan quota. Billing changes require verified server webhooks.
        </p>
      </div>

      {/* Current Usage */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs text-slate-500">Current plan</p>
            <h2 className="font-display text-xl font-semibold text-slate-900">{limits.label}</h2>
          </div>
          <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">{limits.price}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { label: 'Mock interviews', used: profile?.mockSessionsUsed || 0, max: limits.mockSessions },
            { label: 'AI requests', used: profile?.aiCallsUsed || 0, max: limits.aiCalls },
            { label: 'Speech minutes', used: profile?.speechMinutesUsed || 0, max: limits.speechMinutes },
          ].map((m) => (
            <div key={m.label} className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700">{m.label}</span>
                <span className="font-mono text-slate-900 tabular-nums">
                  {m.used} / {m.max}
                </span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#141413] rounded-full transition-all"
                  style={{ width: `${Math.min(100, (m.used / m.max) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {billingNote && (
        <div role="status" className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-950">
          {billingNote}
        </div>
      )}

      {/* Plan Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {(['free', 'pro', 'team'] as const).map((tier) => {
          const p = PLAN_LIMITS[tier];
          const isCurrent = tier === currentPlan;
          return (
            <div
              key={tier}
              className={`bg-white border rounded-xl p-6 flex flex-col justify-between ${
                isCurrent ? 'border-[#141413]' : 'border-slate-200'
              }`}
            >
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900">{p.label}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{p.audience}</p>
                <p className="mt-4 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{p.price}</p>
                <ul className="mt-5 space-y-2.5 text-xs text-slate-700">
                  {p.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#1C453E] mt-0.5 shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                disabled={isCurrent}
                onClick={() => handleRequestPlanChange(tier)}
                className={`mt-6 w-full py-2 text-xs font-semibold rounded-lg transition-colors ${
                  isCurrent
                    ? 'bg-slate-100 text-slate-500 cursor-default'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {isCurrent ? 'Active Plan' : `Request ${p.label}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Recent Usage Events */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Recent metered usage events ({events.length})
        </h2>
        {events.length === 0 ? (
          <p className="text-xs text-slate-500">No metered usage events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Metric</th>
                  <th className="py-2 px-3 font-medium">Detail</th>
                  <th className="py-2 pl-3 font-medium text-right">Quantity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {events.slice(0, 15).map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2 pr-3 font-mono text-slate-800">{ev.metric}</td>
                    <td className="py-2 px-3 text-slate-600">{ev.detail || '—'}</td>
                    <td className="py-2 pl-3 text-right font-mono tabular-nums text-slate-900">{ev.quantity}</td>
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
