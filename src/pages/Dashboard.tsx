import { useNavigate } from 'react-router-dom';
import { AlertTriangle, BadgeIndianRupee, Building2, Inbox, LayoutDashboard, LifeBuoy, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { useDb } from '../lib/store';
import { can, useAdmin } from '../lib/session';
import { daysUntil, fmtDate, inr, timeAgo } from '../lib/utils';
import { PageHeader, SectionCard, Stat } from '../components/ui/Misc';
import { Donut, HBars, TrendChart } from '../components/ui/Charts';
import { DueBadge, StatusBadge } from '../components/common';
import type { Db, Subscription } from '../lib/types';

/** Monthly recurring revenue (₹, ex-GST) from live subscriptions; store purchases counted at list price. */
export function mrrOf(db: Db, s: Subscription) {
  if (!['active', 'past_due', 'cancelled'].includes(s.status)) return 0;
  const p = db.plans.find((x) => x.id === s.planId);
  if (!p) return 0;
  if (p.code === 'in_b2b_enterprise') return 150000;
  return s.cycle === 'yearly' ? p.yearly / 12 : p.monthly;
}

export function DashboardPage() {
  const db = useDb();
  const admin = useAdmin();
  const nav = useNavigate();
  const live = db.tenants.filter((t) => t.lifecycle !== 'purged');
  const biz = live.filter((t) => t.type === 'business');
  const fam = live.filter((t) => t.type === 'individual');
  const mrr = db.subscriptions.reduce((s, x) => s + mrrOf(db, x), 0);
  const signups7 = db.signups.filter((s) => daysUntil(s.createdAt) >= -7).length;
  const openEnq = db.enquiries.filter((e) => e.status !== 'closed').length;
  const openTk = db.tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
  const priv = db.privacy.filter((p) => p.status !== 'completed' && p.status !== 'rejected');
  const privDue = priv.filter((p) => daysUntil(p.dueBy) <= 7).length;

  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i)); return d; });
  const revenue = months.map((m) => {
    const k = m.toISOString().slice(0, 7);
    return { label: m.toLocaleDateString('en-IN', { month: 'short' }), revenue: Math.round(db.payments.filter((p) => p.status === 'succeeded' && p.at.startsWith(k)).reduce((s, p) => s + p.amount / 1.18, 0)) };
  });
  const planMix = db.plans.map((p) => ({ label: p.name, key: p.id, value: db.subscriptions.filter((s) => s.planId === p.id && ['active', 'trialing', 'past_due'].includes(s.status)).length })).filter((x) => x.value);
  const statusMix = (['trialing', 'active', 'past_due', 'cancelled', 'expired'] as const).map((s) => ({ label: s.replace('_', ' '), value: db.subscriptions.filter((x) => x.status === s).length }));

  const attention = [
    ...db.tenants.filter((t) => t.provisioning === 'failed').map((t) => ({ k: t.id, text: `Provisioning failed — ${t.name}`, to: `/tenants/${t.id}/provisioning`, tone: 'danger' as const })),
    ...db.signups.filter((s) => s.status === 'verified').map((s) => ({ k: s.id, text: `Verified sign-up waiting — ${s.organisation ?? s.name}`, to: '/signups', tone: 'warning' as const })),
    ...db.subscriptions.filter((s) => s.status === 'past_due').map((s) => ({ k: s.id, text: `Payment past due — ${db.tenants.find((t) => t.id === s.tenantId)?.name}`, to: `/tenants/${s.tenantId}/billing`, tone: 'warning' as const })),
    ...priv.filter((p) => daysUntil(p.dueBy) < 0).map((p) => ({ k: p.id, text: `Privacy request ${p.no} overdue`, to: '/privacy', tone: 'danger' as const })),
    ...db.tickets.filter((t) => t.priority === 'high' && t.status !== 'closed' && t.status !== 'resolved').map((t) => ({ k: t.id, text: `High-priority ${t.no}: ${t.subject}`, to: `/tickets?id=${t.id}`, tone: 'danger' as const })),
    ...db.tenants.flatMap((t) => t.domains.filter((d) => d.type === 'custom' && !d.verified).map((d) => ({ k: d.id, text: `Custom domain not verified — ${d.host}`, to: `/tenants/${t.id}/branding`, tone: 'info' as const }))),
  ];

  return (
    <>
      <PageHeader icon={<LayoutDashboard size={20} />} title="Dashboard" subtitle={`Platform overview · ${fmtDate(new Date().toISOString())}`} />
      <div className="stats">
        <Stat icon={<Building2 size={18} />} label="Business workspaces" value={biz.length} sub={`${biz.filter((t) => t.provisioning !== 'active').length} not live yet`} onClick={can(admin, 'tenants') ? () => nav('/tenants/business') : undefined} />
        <Stat icon={<Users size={18} />} label="Families" value={fam.length} sub={`${db.subscriptions.filter((s) => s.status === 'trialing').length} on trial`} onClick={can(admin, 'tenants') ? () => nav('/tenants/individual') : undefined} />
        {can(admin, 'billing') && <Stat icon={<BadgeIndianRupee size={18} />} label="MRR (ex-GST)" value={inr(mrr, { compact: true })} sub={`ARR ${inr(mrr * 12, { compact: true })}`} onClick={() => nav('/billing/subscriptions')} />}
        <Stat icon={<UserPlus size={18} />} label="Sign-ups (7 days)" value={signups7} sub={`${db.signups.filter((s) => s.status === 'verified').length} waiting`} tone="info" onClick={can(admin, 'signups') ? () => nav('/signups') : undefined} />
        <Stat icon={<Inbox size={18} />} label="Open enquiries" value={openEnq} sub={`${db.enquiries.filter((e) => e.status === 'new').length} new`} tone="info" onClick={can(admin, 'enquiries') ? () => nav('/enquiries') : undefined} />
        {can(admin, 'tickets') && <Stat icon={<LifeBuoy size={18} />} label="Open tickets" value={openTk} sub={`${db.tickets.filter((t) => t.priority === 'high' && t.status !== 'closed' && t.status !== 'resolved').length} high priority`} tone="warn" onClick={() => nav('/tickets')} />}
        {can(admin, 'privacy') && <Stat icon={<ShieldCheck size={18} />} label="Privacy requests due ≤ 7 days" value={privDue} sub={`${priv.length} open`} tone={privDue ? 'danger' : 'neutral'} onClick={() => nav('/privacy')} />}
      </div>
      <div className="dash-grid">
        <SectionCard title="Needs attention" icon={<AlertTriangle size={16} />} count={attention.length}>
          {attention.length === 0 ? <p className="small muted">All clear.</p> : attention.slice(0, 9).map((a) => (
            <button key={a.k} className="att-row" onClick={() => nav(a.to)}><span className={`dot tone-${a.tone}`} style={{ background: `var(--${a.tone})` }} /><span className="grow small">{a.text}</span></button>
          ))}
        </SectionCard>
        {can(admin, 'billing') ? (
          <SectionCard title="Revenue collected (web + contract, ex-GST)">
            <TrendChart data={revenue} series={[{ key: 'revenue', label: 'Revenue' }]} format={(n) => inr(n, { compact: true })} height={200} />
            <p className="xs muted" style={{ marginTop: 6 }}>App Store / Play purchases are reported by the stores and not included here.</p>
          </SectionCard>
        ) : (
          <SectionCard title="Recent sign-ups">
            {db.signups.slice(0, 6).map((s) => <div key={s.id} className="list-row"><div className="meta"><b>{s.organisation ?? s.name}</b><span>{s.accountType} · {s.city} · {timeAgo(s.createdAt)}</span></div><StatusBadge s={s.status} /></div>)}
          </SectionCard>
        )}
        <SectionCard title="Subscriptions by plan">
          <Donut data={planMix} centerLabel="Live subs" format={(n) => String(n)} onSelect={can(admin, 'billing') ? () => nav('/billing/subscriptions') : undefined} />
        </SectionCard>
        <SectionCard title="Subscription states">
          <HBars data={statusMix} format={(n) => String(n)} />
        </SectionCard>
        <SectionCard title="Privacy & support due">
          {priv.sort((a, b) => a.dueBy.localeCompare(b.dueBy)).slice(0, 5).map((p) => <div key={p.id} className="list-row"><div className="meta"><b>{p.no} · {p.type}</b><span>{p.requester}</span></div><DueBadge due={p.dueBy} /></div>)}
          {!priv.length && <p className="small muted">No open privacy requests.</p>}
        </SectionCard>
      </div>
    </>
  );
}
