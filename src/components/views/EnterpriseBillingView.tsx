import { useState } from 'react';
import { Check, UserPlus } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { useEnterprise } from '../../contexts/EnterpriseContext';
import { ENTERPRISE_PLANS, type EnterprisePlanTier, type EnterpriseRole } from '../../types/enterprise';

export function EnterpriseBillingView() {
  const { notify, profile } = useApp();
  const {
    workspace,
    billingMode,
    canManageBilling,
    activeRole,
    startCheckout,
    changePlanTier,
    inviteMember,
    setMemberRole,
    patchPolicies,
  } = useEnterprise();

  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRoleState] = useState<EnterpriseRole>('recruiter');
  const [memberTitle, setMemberTitle] = useState('');
  const [upgrading, setUpgrading] = useState<EnterprisePlanTier | null>(null);
  const [inviting, setInviting] = useState(false);

  if (!workspace) {
    return (
      <div className="p-8 text-center text-sm text-[#5F6368]">
        Loading workspace subscription and team settings...
      </div>
    );
  }

  const seatsUsed = workspace.members.filter((m) => m.active).length;

  const handlePlanChange = async (tier: EnterprisePlanTier) => {
    if (!canManageBilling) {
      notify('Only Workspace Admins can change the subscription tier.', 'info');
      return;
    }
    setUpgrading(tier);
    try {
      const checkout = await startCheckout(tier);
      if (checkout.billingMode === 'webhook') {
        notify(checkout.message, 'info');
        return;
      }
      const idemKey =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? `plan_${crypto.randomUUID().replace(/-/g, '')}`
          : `plan_${Date.now()}`;
      await changePlanTier(tier, profile?.displayName || 'Workspace Admin', idemKey);
      notify(`Workspace transitioned to ${ENTERPRISE_PLANS[tier].label} plan (preview checkout mode).`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update plan.', 'error');
    } finally {
      setUpgrading(null);
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim() || !memberEmail.trim()) return;
    setInviting(true);
    try {
      await inviteMember({
        name: memberName.trim(),
        email: memberEmail.trim(),
        role: memberRole,
        title: memberTitle.trim() || 'Hiring Team Member',
        actorName: profile?.displayName || 'Workspace Admin',
      });
      setMemberName('');
      setMemberEmail('');
      setMemberTitle('');
      notify('Team member added with assigned role.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to invite team member.', 'error');
    } finally {
      setInviting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="pb-6 border-b border-[#E8EAED]">
        <p className="text-xs font-medium text-[#5F6368]">Subscription & access control</p>
        <h1 className="mt-1 font-display text-3xl font-medium tracking-tight text-[#121317]">
          Billing & Workspace
        </h1>
        <p className="mt-1.5 text-sm text-[#5F6368]">
          Manage subscription tiers, monthly interview credits, consent defaults, and role-based team seats.
        </p>
        {billingMode === 'stub' && (
          <p className="mt-2 text-xs text-[#5F6368]">
            Billing is running in idempotent preview checkout mode. Configure a webhook secret to enable live payment confirmation.
          </p>
        )}
      </div>

      {/* Usage Meters */}
      <section className="rounded-2xl bg-white border border-[#E8EAED] p-7 space-y-5 shadow-editorial">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[#F1F3F4]">
          <div>
            <p className="text-xs text-[#5F6368]">Current plan</p>
            <h2 className="font-display text-2xl font-medium text-[#121317]">
              {ENTERPRISE_PLANS[workspace.planTier].label}
            </h2>
          </div>
          <div className="text-right">
            <p className="font-mono text-lg font-semibold text-[#121317] tabular-nums">
              {ENTERPRISE_PLANS[workspace.planTier].monthlyPrice}
            </p>
            <p className="text-xs text-[#5F6368]">Renews {workspace.renewalDate}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-[#5F6368]">Proctored interview credits</span>
              <span className="font-mono text-[#121317] tabular-nums">
                {workspace.interviewCreditsUsed} / {workspace.interviewCreditLimit}
              </span>
            </div>
            <div className="h-1.5 bg-[#F1F3F4] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#121317] transition-all"
                style={{
                  width: `${Math.min(100, (workspace.interviewCreditsUsed / Math.max(1, workspace.interviewCreditLimit)) * 100)}%`,
                }}
              />
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-[#5F6368]">Active team seats</span>
              <span className="font-mono text-[#121317] tabular-nums">
                {seatsUsed} / {workspace.seatLimit}
              </span>
            </div>
            <div className="h-1.5 bg-[#F1F3F4] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#121317] transition-all"
                style={{
                  width: `${Math.min(100, (seatsUsed / Math.max(1, workspace.seatLimit)) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Subscription Matrix */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {(['team', 'growth', 'enterprise'] as EnterprisePlanTier[]).map((tier) => {
          const plan = ENTERPRISE_PLANS[tier];
          const isCurrent = workspace.planTier === tier;
          return (
            <div
              key={tier}
              className={`rounded-2xl p-6 border flex flex-col justify-between bg-white shadow-editorial ${
                isCurrent ? 'border-[#121317]' : 'border-[#E8EAED]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-medium text-[#121317]">{plan.label}</h3>
                  {isCurrent && <span className="text-xs font-semibold text-[#121317]">Active</span>}
                </div>
                <p className="text-xs text-[#5F6368] mt-1">{plan.description}</p>
                <p className="mt-4 font-mono text-2xl font-semibold text-[#121317] tabular-nums">
                  {plan.monthlyPrice}
                </p>
                <ul className="mt-5 space-y-2.5 text-xs text-[#5F6368]">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#121317] mt-0.5 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                disabled={isCurrent || upgrading !== null || !canManageBilling}
                onClick={() => void handlePlanChange(tier)}
                className={`mt-6 w-full py-2.5 text-xs font-semibold rounded-lg transition-colors ${
                  isCurrent
                    ? 'bg-[#F1F3F4] text-[#5F6368] cursor-default'
                    : !canManageBilling
                    ? 'bg-[#F8F9FA] text-[#A8A29E] cursor-not-allowed'
                    : 'bg-[#121317] text-[#F8F9FA] hover:bg-[#292524]'
                }`}
              >
                {isCurrent
                  ? 'Active plan'
                  : upgrading === tier
                  ? 'Updating...'
                  : canManageBilling
                  ? `Switch to ${plan.label}`
                  : 'Admin required'}
              </button>
            </div>
          );
        })}
      </section>

      {/* Integrity Defaults */}
      <section className="rounded-2xl bg-white border border-[#E8EAED] p-7 space-y-4 shadow-editorial">
        <h2 className="font-display text-lg font-medium text-[#121317]">Workspace integrity & consent defaults</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <label className="flex items-start gap-3 p-4 rounded-xl bg-[#F8F9FA] border border-[#E8EAED] cursor-pointer">
            <input
              type="checkbox"
              checked={workspace.requireWebcamConsent}
              disabled={!canManageBilling}
              onChange={(e) => void patchPolicies({ requireWebcamConsent: e.target.checked })}
              className="mt-0.5 accent-[#121317]"
            />
            <div>
              <p className="font-semibold text-[#121317]">Offer optional local webcam presence check</p>
              <p className="text-[#5F6368] mt-0.5">
                Explicit opt-in consent before any session. Zero video frames are uploaded or stored.
              </p>
            </div>
          </label>
          <label className="flex items-start gap-3 p-4 rounded-xl bg-[#F8F9FA] border border-[#E8EAED] cursor-pointer">
            <input
              type="checkbox"
              checked={workspace.adaptiveVerificationEnabled}
              disabled={!canManageBilling}
              onChange={(e) => void patchPolicies({ adaptiveVerificationEnabled: e.target.checked })}
              className="mt-0.5 accent-[#121317]"
            />
            <div>
              <p className="font-semibold text-[#121317]">Adaptive comprehension probes on paste bursts</p>
              <p className="text-[#5F6368] mt-0.5">
                Prompts the AI interviewer to ask fair verification questions when large code blocks are injected.
              </p>
            </div>
          </label>
        </div>
      </section>

      {/* Team Members & RBAC */}
      <section className="rounded-2xl bg-white border border-[#E8EAED] overflow-hidden shadow-editorial">
        <div className="px-6 py-4 border-b border-[#E8EAED] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-medium text-[#121317]">Team members & roles</h2>
            <p className="text-xs text-[#5F6368]">
              Active view role: <span className="text-[#121317] font-medium capitalize">{activeRole.replace('_', ' ')}</span>
            </p>
          </div>
          <span className="font-mono text-xs text-[#5F6368] tabular-nums">
            {seatsUsed} / {workspace.seatLimit} seats
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#F1F3F4] text-[#5F6368] bg-[#F8F9FA]">
                <th className="py-3 px-6 font-medium">Member</th>
                <th className="py-3 px-4 font-medium">Title</th>
                <th className="py-3 px-6 font-medium text-right">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3F4]">
              {workspace.members.map((m) => (
                <tr key={m.id}>
                  <td className="py-3.5 px-6">
                    <p className="font-semibold text-[#121317]">{m.name}</p>
                    <p className="text-[#5F6368]">{m.email}</p>
                  </td>
                  <td className="py-3.5 px-4 text-[#5F6368]">{m.title}</td>
                  <td className="py-3.5 px-6 text-right">
                    <select
                      value={m.role}
                      disabled={!canManageBilling}
                      onChange={(e) => void setMemberRole(m.id, e.target.value as EnterpriseRole)}
                      className="px-2.5 py-1 rounded-md bg-white border border-[#DADCE0] text-[#121317] capitalize disabled:opacity-60"
                    >
                      <option value="admin">Admin</option>
                      <option value="hiring_manager">Hiring Manager</option>
                      <option value="recruiter">Recruiter</option>
                      <option value="candidate">Candidate</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {canManageBilling && (
          <form
            onSubmit={handleInviteMember}
            className="p-5 bg-[#F8F9FA] border-t border-[#E8EAED] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <label className="text-[11px] font-medium text-[#5F6368] space-y-1">
              <span>Full name</span>
              <input
                type="text"
                required
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full px-3 py-2 text-xs bg-white border border-[#DADCE0] rounded-lg text-[#121317]"
              />
            </label>
            <label className="text-[11px] font-medium text-[#5F6368] space-y-1">
              <span>Work email</span>
              <input
                type="email"
                required
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="alex@company.com"
                className="w-full px-3 py-2 text-xs bg-white border border-[#DADCE0] rounded-lg text-[#121317]"
              />
            </label>
            <label className="text-[11px] font-medium text-[#5F6368] space-y-1">
              <span>Title</span>
              <input
                type="text"
                value={memberTitle}
                onChange={(e) => setMemberTitle(e.target.value)}
                placeholder="Tech Recruiter"
                className="w-full px-3 py-2 text-xs bg-white border border-[#DADCE0] rounded-lg text-[#121317]"
              />
            </label>
            <label className="text-[11px] font-medium text-[#5F6368] space-y-1">
              <span>Role</span>
              <select
                value={memberRole}
                onChange={(e) => setMemberRoleState(e.target.value as EnterpriseRole)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#DADCE0] rounded-lg text-[#121317]"
              >
                <option value="recruiter">Recruiter</option>
                <option value="hiring_manager">Hiring Manager</option>
                <option value="admin">Admin</option>
                <option value="candidate">Candidate</option>
              </select>
            </label>
            <button
              type="submit"
              disabled={inviting}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F8F9FA] bg-[#121317] rounded-lg hover:bg-[#292524] disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{inviting ? 'Adding...' : 'Invite seat'}</span>
            </button>
          </form>
        )}
      </section>

      {/* Audit Trail */}
      <section className="rounded-2xl bg-white border border-[#E8EAED] p-6 space-y-3 shadow-editorial">
        <h2 className="font-display text-base font-medium text-[#121317]">Billing & policy audit trail</h2>
        <div className="divide-y divide-[#F1F3F4]">
          {workspace.billingAudit.slice(0, 8).map((ev) => (
            <div key={ev.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-mono text-[11px] text-[#121317] mr-2">{ev.action}</span>
                <span className="text-[#121317]">{ev.detail}</span>
              </div>
              <span className="text-[#5F6368] font-mono text-[11px]">
                {ev.actorName} · {ev.timestamp.slice(0, 10)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
