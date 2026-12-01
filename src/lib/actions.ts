/**
 * Platform operations. Every write goes through `audited()` so the Platform Audit Log records who did what (PRD §17.4).
 */
import { getDb, nextNo, setDb } from './store';
import { currentAdminId } from './session';
import { addDays, addMonths, today, uid } from './utils';
import type { Admin, BrandTokens, Db, Domain, Message, PrivacyRequest, ProvisioningJob, SignupRequest, SubStatus, Tenant, Ticket, Enquiry, LifecycleState } from './types';

export class ActionError extends Error {}
const now = () => new Date().toISOString();

export function audited(d: Db, action: string, entity: string, ref: string, detail = '', tenantId?: string): Db {
  return { ...d, audit: [{ id: uid('au'), at: now(), adminId: currentAdminId(), action, entity, ref, detail, tenantId, ip: '10.20.4.27' }, ...d.audit].slice(0, 2000) };
}
function notice(d: Db, text: string, link?: string): Db {
  return { ...d, notices: [{ id: uid('no'), at: now(), text, link, read: false }, ...d.notices].slice(0, 200) };
}
const tName = (d: Db, id?: string) => d.tenants.find((t) => t.id === id)?.name ?? '—';
const patchTenant = (d: Db, id: string, p: Partial<Tenant> | ((t: Tenant) => Partial<Tenant>)): Db => ({ ...d, tenants: d.tenants.map((t) => (t.id === id ? { ...t, ...(typeof p === 'function' ? p(t) : p) } : t)) });

/** Generic upsert / delete for list-shaped collections, always audited. */
export function upsertRow<K extends keyof Db>(key: K, row: Db[K] extends Array<infer T> ? T & { id: string } : never, entity: string, ref: string) {
  setDb((d) => {
    const list = d[key] as unknown as { id: string }[];
    const exists = list.some((x) => x.id === row.id);
    return audited({ ...d, [key]: exists ? list.map((x) => (x.id === row.id ? row : x)) : [...list, row] } as Db, exists ? 'updated' : 'created', entity, ref);
  });
}
export function deleteRow<K extends keyof Db>(key: K, id: string, entity: string, ref: string) {
  setDb((d) => audited({ ...d, [key]: (d[key] as unknown as { id: string }[]).filter((x) => x.id !== id) } as Db, 'deleted', entity, ref));
}

// ---------------------------------------------------------------- tenants: lifecycle (PRD §17.4 Lifecycle)
const ALLOWED: Record<LifecycleState, LifecycleState[]> = {
  active: ['suspended', 'cancelled'],
  suspended: ['active', 'cancelled'],
  cancelled: ['active', 'archived'],
  archived: ['purged', 'active'],
  purged: [],
};
export const nextLifecycle = (s: LifecycleState) => ALLOWED[s];
export function setLifecycle(tenantId: string, to: LifecycleState, reason: string, confirmName?: string) {
  const t = getDb().tenants.find((x) => x.id === tenantId)!;
  if (!ALLOWED[t.lifecycle].includes(to)) throw new ActionError(`A ${t.lifecycle} workspace can’t move to ${to}.`);
  if (reason.trim().length < 5) throw new ActionError('A reason is required (at least 5 characters) — it is written to the audit log and shown to the Owner.');
  if (to === 'purged' && confirmName !== t.name) throw new ActionError(`Type the exact workspace name “${t.name}” to confirm purge.`);
  setDb((d) => {
    let next = patchTenant(d, tenantId, (x) => ({
      lifecycle: to, lifecycleReason: reason,
      ...(to === 'purged' ? { usage: { ...x.usage, assets: 0, members: 0, storageMb: 0, aiCaptures: 0 }, domains: [] } : {}),
    }));
    if (to === 'cancelled' || to === 'suspended') next = { ...next, grants: next.grants.map((g) => (g.tenantId === tenantId && !g.revokedAt ? { ...g, revokedAt: now() } : g)) };
    if (to === 'cancelled') next = { ...next, subscriptions: next.subscriptions.map((s) => (s.tenantId === tenantId ? { ...s, status: 'cancelled', autoRenew: false } : s)) };
    if (to === 'active' && t.lifecycle !== 'active') next = { ...next, subscriptions: next.subscriptions.map((s) => (s.tenantId === tenantId && (s.status === 'expired' || s.status === 'cancelled') ? { ...s, status: 'active', autoRenew: true, periodEnd: addMonths(today(), s.cycle === 'yearly' ? 12 : 1) } : s)) };
    return audited(next, to === 'active' ? 'reactivated tenant' : `${to === 'purged' ? 'purged' : to === 'archived' ? 'archived' : to === 'cancelled' ? 'cancelled' : 'suspended'} tenant`, 'Tenant', t.name, reason, tenantId);
  });
}
export function exportTenant(tenantId: string) {
  setDb((d) => notice(audited(d, 'exported tenant data', 'Tenant', tName(d, tenantId), 'Full export (JSON + files) queued; link valid 7 days', tenantId), `Export ready for ${tName(d, tenantId)}`, `/tenants/${tenantId}/lifecycle`));
}

// ---------------------------------------------------------------- tenants: provisioning (retry is safe / idempotent)
const STEPS: ProvisioningJob['step'][] = ['create_db', 'migrate', 'load_catalogues', 'create_owner', 'route_domain'];
export function runProvisioning(tenantId: string, retry = false) {
  setDb((d) => {
    const jobs = d.jobs.filter((j) => j.tenantId === tenantId);
    const fresh: ProvisioningJob[] = jobs.length ? jobs.map((j) => (j.status === 'succeeded' ? j : { ...j, status: 'queued', error: undefined })) : STEPS.map((step, i) => ({ id: `job_${tenantId}_${i}`, tenantId, step, status: 'queued', attempts: 0, at: now() }));
    const next = { ...d, jobs: [...d.jobs.filter((j) => j.tenantId !== tenantId), ...fresh] };
    return audited(patchTenant(next, tenantId, { provisioning: 'provisioning' }), retry ? 'retried provisioning' : 'started provisioning', 'Tenant', tName(d, tenantId), retry ? 'Resumes from the failed step; completed steps are skipped' : '', tenantId);
  });
  const tick = () => {
    const d = getDb();
    const job = d.jobs.filter((j) => j.tenantId === tenantId).sort((a, b) => STEPS.indexOf(a.step) - STEPS.indexOf(b.step)).find((j) => j.status !== 'succeeded');
    if (!job) {
      setDb((x) => {
        let n = patchTenant(x, tenantId, (t) => ({ provisioning: 'active', schemaVersion: t.type === 'business' ? '2.1.0' : t.schemaVersion, domains: t.domains.map((dm) => ({ ...dm, verified: dm.type === 'subdomain' ? true : dm.verified })) }));
        n = { ...n, signups: n.signups.map((s) => (s.tenantId === tenantId && s.status === 'provisioning' ? { ...s, status: 'completed', error: undefined } : s)) };
        return notice(audited(n, 'provisioning completed', 'Tenant', tName(x, tenantId), 'Owner welcome email sent', tenantId), `${tName(x, tenantId)} is live`, `/tenants/${tenantId}`);
      });
      return;
    }
    setDb((x) => ({ ...x, jobs: x.jobs.map((j) => (j.id === job.id ? { ...j, status: 'running', attempts: j.attempts + 1, at: now() } : j)) }));
    setTimeout(() => { setDb((x) => ({ ...x, jobs: x.jobs.map((j) => (j.id === job.id ? { ...j, status: 'succeeded', at: now() } : j)) })); tick(); }, 650);
  };
  setTimeout(tick, 400);
}

export function syncUsage(tenantId: string) {
  setDb((d) => audited(patchTenant(d, tenantId, (t) => {
    const grow = t.lifecycle === 'active' && t.provisioning === 'active' ? 1 + Math.random() * 0.02 : 1;
    const usage = { ...t.usage, assets: Math.round(t.usage.assets * grow), storageMb: Math.round(t.usage.storageMb * grow), syncedAt: now(), syncMode: 'manual' as const };
    return { usage, usageHistory: [...t.usageHistory.slice(-11), { date: today(), assets: usage.assets, storageMb: usage.storageMb }] };
  }), 'synced usage', 'Tenant', tName(d, tenantId), 'Manual sync now', tenantId));
}
export function setModules(tenantId: string, modules: string[]) {
  setDb((d) => audited(patchTenant(d, tenantId, { modules }), 'changed modules', 'Tenant', tName(d, tenantId), modules.join(', '), tenantId));
}

// ---------------------------------------------------------------- tenants: branding override (PRD §11.4)
export function saveBrandDraft(tenantId: string, tokens: BrandTokens) {
  setDb((d) => audited(patchTenant(d, tenantId, (t) => ({ branding: { ...t.branding!, draft: tokens } })), 'saved branding draft', 'Branding', tName(d, tenantId), 'Admin override (draft)', tenantId));
}
export function publishBrand(tenantId: string) {
  setDb((d) => audited(patchTenant(d, tenantId, (t) => ({ branding: { ...t.branding!, published: t.branding!.draft, version: t.branding!.version + 1, publishedAt: now(), overriddenBy: currentAdminId() } })), 'published branding override', 'Branding', tName(d, tenantId), 'Version bumped; cache cleared', tenantId));
}
export function lockBrand(tenantId: string, locked: boolean) {
  setDb((d) => audited(patchTenant(d, tenantId, (t) => ({ branding: { ...t.branding!, locked } })), locked ? 'locked branding' : 'unlocked branding', 'Branding', tName(d, tenantId), locked ? 'Owner can no longer change branding' : '', tenantId));
}
export function resetBrand(tenantId: string, preset: { primary: string; secondary: string; accent: string; font: string; radius: 'rounded' | 'sharp'; code: string }) {
  setDb((d) => audited(patchTenant(d, tenantId, (t) => { const b = { ...t.branding!.published, logo: undefined, logoDark: undefined, primary: preset.primary, secondary: preset.secondary, accent: preset.accent, font: preset.font, radius: preset.radius }; return { branding: { ...t.branding!, draft: b, published: b, version: t.branding!.version + 1, publishedAt: now(), presetCode: preset.code } }; }), 'reset branding to preset', 'Branding', tName(d, tenantId), preset.code, tenantId));
}
export function addDomain(tenantId: string, host: string) {
  const h = host.trim().toLowerCase();
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(h)) throw new ActionError('Enter a valid domain, e.g. assets.company.com');
  if (h.endsWith('.mynages.com')) throw new ActionError('Use the subdomain field for *.mynages.com addresses');
  if (getDb().tenants.some((t) => t.domains.some((x) => x.host === h))) throw new ActionError('This domain is already linked to a workspace');
  const dm: Domain = { id: uid('dm'), type: 'custom', host: h, verified: false, addedAt: now() };
  setDb((d) => audited(patchTenant(d, tenantId, (t) => ({ domains: [...t.domains, dm] })), 'added custom domain', 'Domain', h, 'Waiting for CNAME / TXT verification', tenantId));
}
export function verifyDomain(tenantId: string, domainId: string, ok: boolean) {
  setDb((d) => {
    const dm = d.tenants.find((t) => t.id === tenantId)!.domains.find((x) => x.id === domainId)!;
    if (!ok) return audited(d, 'domain check failed', 'Domain', dm.host, 'CNAME not found yet — DNS can take up to 48 h', tenantId);
    return audited(patchTenant(d, tenantId, (t) => ({ domains: t.domains.map((x) => (x.id === domainId ? { ...x, verified: true } : x)) })), 'verified custom domain', 'Domain', dm.host, 'SSL certificate issued', tenantId);
  });
}
export function removeDomain(tenantId: string, domainId: string) {
  setDb((d) => { const dm = d.tenants.find((t) => t.id === tenantId)!.domains.find((x) => x.id === domainId)!; return audited(patchTenant(d, tenantId, (t) => ({ domains: t.domains.filter((x) => x.id !== domainId) })), 'removed domain', 'Domain', dm.host, '', tenantId); });
}

// ---------------------------------------------------------------- subscriptions & billing (PRD §10)
export function assignPlan(tenantId: string, planId: string, cycle: 'monthly' | 'yearly', seats?: number, note?: string) {
  setDb((d) => {
    const p = d.plans.find((x) => x.id === planId)!;
    const t = d.tenants.find((x) => x.id === tenantId)!;
    if ((p.audience === 'b2b') !== (t.type === 'business')) throw new ActionError(`${p.name} is a ${p.audience.toUpperCase()} plan`);
    if (p.ent.maxAssets !== null && t.usage.assets > p.ent.maxAssets) throw new ActionError(`${t.name} has ${t.usage.assets} assets; ${p.name} allows ${p.ent.maxAssets}. Items over the limit would become read-only — choose a bigger plan or ask the Owner to archive first.`);
    const next = { ...d, subscriptions: d.subscriptions.map((s) => (s.tenantId === tenantId ? { ...s, planId, cycle, seats, status: (s.status === 'trialing' ? 'trialing' : 'active') as SubStatus, channel: t.type === 'business' ? ('contract' as const) : s.channel, pendingPlanId: undefined } : s)) };
    return audited(patchTenant(next, tenantId, { modules: p.ent.modules }), 'assigned plan', 'Subscription', t.name, `${p.name} · ${cycle}${seats ? ` · ${seats} seats` : ''}${note ? ` · ${note}` : ''}`, tenantId);
  });
}
export function setSubscriptionStatus(tenantId: string, status: SubStatus, reason: string) {
  setDb((d) => audited({ ...d, subscriptions: d.subscriptions.map((s) => (s.tenantId === tenantId ? { ...s, status, autoRenew: status !== 'cancelled' && status !== 'expired', periodEnd: status === 'active' && (s.status === 'expired' || s.status === 'past_due') ? addMonths(today(), s.cycle === 'yearly' ? 12 : 1) : s.periodEnd } : s)) }, `subscription → ${status.replace('_', ' ')}`, 'Subscription', tName(d, tenantId), reason, tenantId));
}
export function extendTrial(tenantId: string, days: number) {
  if (!(days > 0 && days <= 30)) throw new ActionError('Extend by 1 to 30 days');
  setDb((d) => audited({ ...d, subscriptions: d.subscriptions.map((s) => (s.tenantId === tenantId ? { ...s, trialEndsAt: addDays(s.trialEndsAt ?? today(), days), periodEnd: addDays(s.periodEnd, days) } : s)) }, 'extended trial', 'Subscription', tName(d, tenantId), `+${days} days`, tenantId));
}
export function refundPayment(paymentId: string, amount: number, reason: string) {
  const p = getDb().payments.find((x) => x.id === paymentId)!;
  if (p.status !== 'succeeded') throw new ActionError('Only successful payments can be refunded');
  if (!(amount > 0 && amount <= p.amount)) throw new ActionError(`Refund between ₹1 and ₹${p.amount.toLocaleString('en-IN')}`);
  if (reason.trim().length < 5) throw new ActionError('Add a reason for the refund (at least 5 characters)');
  setDb((d) => {
    const { no, counters } = nextNo(d, 'CN');
    let next: Db = { ...d, counters, payments: d.payments.map((x) => (x.id === paymentId ? { ...x, status: 'refunded', refund: { amount, reason, at: now(), by: currentAdminId() } } : x)) };
    next = { ...next, invoices: [{ id: uid('inv'), no: `MYN/CN/${no.slice(3)}`, tenantId: p.tenantId, paymentId, date: today(), amount: -Math.round(amount / 1.18), gst: -(amount - Math.round(amount / 1.18)), status: 'credit_note', lines: [{ text: `Credit note against ${p.no} — ${reason}`, amount: -Math.round(amount / 1.18) }] }, ...next.invoices] };
    return audited(next, 'refunded payment', 'Payment', `${p.no} · ${tName(d, p.tenantId)}`, `₹${amount.toLocaleString('en-IN')} — ${reason}`, p.tenantId);
  });
}
export function retryPayment(paymentId: string) {
  setDb((d) => {
    const p = d.payments.find((x) => x.id === paymentId)!;
    const { no, counters } = nextNo(d, 'PAY', 5);
    const plan = d.plans.find((x) => x.id === d.subscriptions.find((s) => s.id === p.subscriptionId)?.planId);
    const base = Math.round(p.amount / 1.18);
    const { no: ino, counters: c2 } = nextNo({ ...d, counters }, 'INV');
    let next: Db = { ...d, counters: c2, payments: [{ ...p, id: uid('pay'), no, status: 'succeeded', failureReason: undefined, at: now(), gatewayRef: `pay_${Math.random().toString(36).slice(2, 10).toUpperCase()}` }, ...d.payments] };
    next = { ...next, invoices: [{ id: uid('inv'), no: `MYN/26-27/${1000 + Number(ino.slice(4))}`, tenantId: p.tenantId, date: today(), amount: base, gst: p.amount - base, status: 'paid', lines: [{ text: `${plan?.name ?? 'Plan'} renewal`, amount: base }] }, ...next.invoices] };
    next = { ...next, subscriptions: next.subscriptions.map((s) => (s.id === p.subscriptionId ? { ...s, status: 'active', periodEnd: addMonths(today(), s.cycle === 'yearly' ? 12 : 1) } : s)) };
    return audited(next, 'retried payment', 'Payment', `${p.no} · ${tName(d, p.tenantId)}`, 'Gateway retry succeeded; subscription active', p.tenantId);
  });
}

// ---------------------------------------------------------------- sign-up requests
export function provisionSignup(id: string) {
  const s = getDb().signups.find((x) => x.id === id)!;
  if (s.status !== 'verified') throw new ActionError('Only verified sign-ups can be provisioned');
  const tid = uid('t');
  const slug = (s.organisation ?? s.name).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20);
  setDb((d) => {
    const isB = s.accountType === 'business';
    const plan = d.plans.find((p) => p.id === (s.planId ?? (isB ? 'pl_bstart' : 'pl_fam')))!;
    const t: Tenant = {
      id: tid, type: s.accountType, name: isB ? s.organisation! : `${s.name.split(' ')[0]}'s Family`, slug: isB ? slug : `fam-${slug}`, ownerName: s.name, ownerEmail: s.email, ownerMobile: s.mobile, country: 'IN', countryPackId: 'cp_in', city: s.city, currency: 'INR', timeZone: 'Asia/Kolkata', dataRegion: 'ap-south-1 (Mumbai)', industry: s.industry,
      templateCode: isB ? (s.industry === 'Healthcare' ? 'in_healthcare' : s.industry === 'Education' ? 'in_education' : 'in_manufacturing') : undefined, deployment: 'shared', schemaVersion: '—', packageVersion: 4, provisioning: 'pending', lifecycle: 'active', modules: plan.ent.modules,
      usage: { assets: 0, members: 1, branches: isB ? 1 : undefined, storageMb: 0, aiCaptures: 0, lastActiveAt: now(), syncedAt: now(), syncMode: 'manual' }, usageHistory: [], createdAt: now(),
      domains: isB ? [{ id: uid('dm'), type: 'subdomain', host: `${slug}.mynages.com`, verified: false, addedAt: now() }] : [],
      branding: isB ? (() => { const b: BrandTokens = { displayName: s.organisation!, primary: '#14B8A6', secondary: '#0F2D3D', accent: '#F4C76B', mode: 'light', font: 'Poppins', radius: 'rounded', loginWelcome: `Welcome to ${s.organisation}.`, pdfFooter: s.organisation!, emailFooter: `${s.organisation} · Powered by Mynages` }; return { draft: b, published: b, version: 1, locked: false, presetCode: 'mynages' }; })() : undefined,
    };
    const next: Db = { ...d, tenants: [t, ...d.tenants], signups: d.signups.map((x) => (x.id === id ? { ...x, status: 'provisioning', tenantId: tid } : x)), subscriptions: [...d.subscriptions, { id: uid('sub'), tenantId: tid, planId: plan.id, cycle: 'yearly', status: 'trialing', channel: isB ? 'contract' : 'web', startedAt: today(), trialEndsAt: addDays(today(), plan.trialDays), periodEnd: addDays(today(), plan.trialDays), autoRenew: true }] };
    return audited(next, 'approved sign-up', 'Sign-up', s.organisation ?? s.name, `Workspace ${t.slug} created`, tid);
  });
  runProvisioning(tid);
  return tid;
}
export function setSignupStatus(id: string, status: SignupRequest['status'], note: string) {
  setDb((d) => { const s = d.signups.find((x) => x.id === id)!; return audited({ ...d, signups: d.signups.map((x) => (x.id === id ? { ...x, status, error: note || x.error } : x)) }, `sign-up → ${status}`, 'Sign-up', s.organisation ?? s.name, note); });
}
export function resendSignupOtp(id: string) {
  setDb((d) => { const s = d.signups.find((x) => x.id === id)!; return audited({ ...d, signups: d.signups.map((x) => (x.id === id ? { ...x, expiresAt: addDays(today(), 1) + 'T23:59:00' } : x)) }, 'resent verification OTP', 'Sign-up', s.email, 'Link extended by 24 h'); });
}

// ---------------------------------------------------------------- support access (time-boxed, Owner consent, max 24 h)
export function requestAccess(tenantId: string, reason: string, hours: number, ticketId?: string) {
  if (reason.trim().length < 10) throw new ActionError('Describe why access is needed (at least 10 characters)');
  if (!(hours >= 1 && hours <= 24)) throw new ActionError('Access can last 1 to 24 hours');
  const d0 = getDb();
  const t = d0.tenants.find((x) => x.id === tenantId)!;
  if (t.lifecycle !== 'active' && t.lifecycle !== 'suspended') throw new ActionError(`Workspace is ${t.lifecycle}; support access is not possible`);
  if (d0.grants.some((g) => g.tenantId === tenantId && g.adminId === currentAdminId() && !g.revokedAt && g.expiresAt > now() && g.consent !== 'declined')) throw new ActionError('You already have an open request or active access for this workspace');
  setDb((d) => notice(audited({ ...d, grants: [{ id: uid('sg'), tenantId, adminId: currentAdminId(), ticketId, reason, consent: 'pending', startsAt: now(), expiresAt: new Date(Date.now() + hours * 3_600_000).toISOString(), createdAt: now() }, ...d.grants] }, 'requested support access', 'Support access', t.name, `${hours} h · ${reason}`, tenantId), `Consent request sent to ${t.ownerName} (${t.name})`, '/support-access'));
}
export function setConsent(id: string, consent: 'given' | 'declined') {
  setDb((d) => { const g = d.grants.find((x) => x.id === id)!; return audited({ ...d, grants: d.grants.map((x) => (x.id === id ? { ...x, consent, startsAt: consent === 'given' ? now() : x.startsAt } : x)) }, consent === 'given' ? 'owner gave consent' : 'owner declined consent', 'Support access', tName(d, g.tenantId), 'Simulated Owner response', g.tenantId); });
}
export function revokeAccess(id: string) {
  setDb((d) => { const g = d.grants.find((x) => x.id === id)!; return audited({ ...d, grants: d.grants.map((x) => (x.id === id ? { ...x, revokedAt: now() } : x)) }, 'ended support access', 'Support access', tName(d, g.tenantId), '', g.tenantId); });
}

// ---------------------------------------------------------------- enquiries & tickets
export function replyEnquiry(id: string, text: string, internal = false) {
  if (!text.trim()) throw new ActionError('Write a reply');
  setDb((d) => {
    const e = d.enquiries.find((x) => x.id === id)!;
    const m: Message = { id: uid('m'), at: now(), by: currentAdminId(), text, internal };
    return audited({ ...d, enquiries: d.enquiries.map((x) => (x.id === id ? { ...x, thread: [...x.thread, m], status: x.status === 'new' && !internal ? 'in_progress' : x.status, assigneeId: x.assigneeId ?? currentAdminId(), acknowledgedAt: x.acknowledgedAt ?? (internal ? undefined : now()) } : x)) }, internal ? 'added note' : 'replied to enquiry', 'Enquiry', e.no, internal ? 'Internal note' : `Email sent to ${e.email}`);
  });
}
export function updateEnquiry(id: string, p: Partial<Pick<Enquiry, 'status' | 'assigneeId'>>) {
  setDb((d) => { const e = d.enquiries.find((x) => x.id === id)!; return audited({ ...d, enquiries: d.enquiries.map((x) => (x.id === id ? { ...x, ...p } : x)) }, 'updated enquiry', 'Enquiry', e.no, Object.entries(p).map(([k, v]) => `${k}: ${k === 'assigneeId' ? d.admins.find((a) => a.id === v)?.name ?? 'unassigned' : v}`).join(', ')); });
}
export function replyTicket(id: string, text: string, internal = false) {
  if (!text.trim()) throw new ActionError('Write a reply');
  setDb((d) => {
    const t = d.tickets.find((x) => x.id === id)!;
    const m: Message = { id: uid('m'), at: now(), by: currentAdminId(), text, internal };
    return audited({ ...d, tickets: d.tickets.map((x) => (x.id === id ? { ...x, thread: [...x.thread, m], status: x.status === 'open' && !internal ? 'in_progress' : x.status, assigneeId: x.assigneeId ?? currentAdminId() } : x)) }, internal ? 'added note' : 'replied to ticket', 'Ticket', t.no, internal ? 'Internal note' : 'Reply sent in-app and by email', t.tenantId);
  });
}
export function updateTicket(id: string, p: Partial<Pick<Ticket, 'status' | 'assigneeId' | 'priority'>>) {
  setDb((d) => { const t = d.tickets.find((x) => x.id === id)!; return audited({ ...d, tickets: d.tickets.map((x) => (x.id === id ? { ...x, ...p, closedAt: p.status === 'closed' || p.status === 'resolved' ? now() : p.status ? undefined : x.closedAt } : x)) }, 'updated ticket', 'Ticket', t.no, Object.entries(p).map(([k, v]) => `${k}: ${k === 'assigneeId' ? d.admins.find((a) => a.id === v)?.name ?? 'unassigned' : v}`).join(', '), t.tenantId); });
}

// ---------------------------------------------------------------- privacy requests (DPDP)
export function advancePrivacy(id: string, status: PrivacyRequest['status'], note?: string) {
  const r = getDb().privacy.find((x) => x.id === id)!;
  const order: PrivacyRequest['status'][] = ['received', 'verified', 'in_progress', 'completed'];
  if (status === 'rejected' && !note?.trim()) throw new ActionError('Give the reason for rejecting — it is sent to the requester');
  if (status !== 'rejected' && order.indexOf(status) !== order.indexOf(r.status) + 1) throw new ActionError(`Move the request step by step: ${r.status} → ${order[order.indexOf(r.status) + 1]}`);
  setDb((d) => {
    let next: Db = { ...d, privacy: d.privacy.map((x) => (x.id === id ? { ...x, status, note: note ?? x.note, verifiedAt: status === 'verified' ? now() : x.verifiedAt, completedAt: status === 'completed' || status === 'rejected' ? now() : x.completedAt, assigneeId: x.assigneeId ?? currentAdminId() } : x)) };
    if (status === 'completed' && r.type === 'delete' && r.tenantId) next = patchTenant(next, r.tenantId, { lifecycle: 'archived', lifecycleReason: `Deletion request ${r.no}: archived, purge after 30-day grace` });
    return audited(next, `privacy request → ${status.replace('_', ' ')}`, 'Privacy request', r.no, note ?? '', r.tenantId);
  });
}

// ---------------------------------------------------------------- catalogues
export function markPackageDirty(d: Db, packageId: string): Db {
  return { ...d, packages: d.packages.map((p) => (p.id === packageId ? { ...p, draftChanges: p.draftChanges + 1 } : p)) };
}
export function publishPackage(packageId: string, note: string) {
  if (note.trim().length < 5) throw new ActionError('Add release notes for this version (at least 5 characters)');
  setDb((d) => {
    const p = d.packages.find((x) => x.id === packageId)!;
    if (!p.draftChanges) throw new ActionError('No unpublished changes');
    const fields = d.fields.filter((f) => f.packageId === packageId && f.active).length;
    const v = p.version + 1;
    const affected = d.tenants.filter((t) => (p.audience === 'b2c' ? t.type === 'individual' : t.templateCode === p.code) && t.lifecycle === 'active').length;
    let next: Db = { ...d, packages: d.packages.map((x) => (x.id === packageId ? { ...x, version: v, draftChanges: 0, versions: [{ version: v, at: now(), by: currentAdminId(), note, items: x.items.length, fields }, ...x.versions] } : x)) };
    next = { ...next, tenants: next.tenants.map((t) => ((p.audience === 'b2c' ? t.type === 'individual' : t.templateCode === p.code) && t.lifecycle === 'active' ? { ...t, packageVersion: v } : t)) };
    return notice(audited(next, 'published package', 'Category package', `${p.code} v${v}`, `${note} · pushed to ${affected} workspaces as additions (customisations kept)`), `${p.name} v${v} pushed to ${affected} workspaces`, `/catalogues/packages/${packageId}`);
  });
}
export function replaceIcon(id: string, svg: string, fileName: string) {
  setDb((d) => { const i = d.icons.find((x) => x.id === id)!; return audited({ ...d, icons: d.icons.map((x) => (x.id === id ? { ...x, svg, version: x.version + 1, updatedAt: now() } : x)) }, 'replaced icon', 'Icon', i.name, `${fileName} → v${i.version + 1}; propagates to all workspaces`); });
}

// ---------------------------------------------------------------- platform admins
export function saveAdmin(a: Admin) {
  const d0 = getDb();
  if (d0.admins.some((x) => x.id !== a.id && x.email.toLowerCase() === a.email.toLowerCase())) throw new ActionError('An admin with this email already exists');
  if (!a.email.toLowerCase().endsWith('@mynages.com')) throw new ActionError('Platform admins must use a @mynages.com email');
  const old = d0.admins.find((x) => x.id === a.id);
  const supers = d0.admins.filter((x) => x.role === 'super_admin' && x.status === 'active');
  if (old?.role === 'super_admin' && (a.role !== 'super_admin' || a.status !== 'active') && supers.length === 1) throw new ActionError('At least one active Super admin is required');
  if (a.id === currentAdminId() && a.status !== 'active') throw new ActionError('You can’t disable your own account');
  upsertRow('admins', a, 'Platform admin', a.email);
}
export function resetMfa(id: string) {
  setDb((d) => { const a = d.admins.find((x) => x.id === id)!; return audited({ ...d, admins: d.admins.map((x) => (x.id === id ? { ...x, mfa: false } : x)) }, 'reset MFA', 'Platform admin', a.email, 'Must enrol an authenticator at next sign-in'); });
}

// ---------------------------------------------------------------- demo events
export function simulate(kind: 'signup' | 'enquiry' | 'ticket' | 'sync' | 'payment_fail') {
  setDb((d) => {
    if (kind === 'signup') return notice(audited({ ...d, signups: [{ id: uid('su'), accountType: 'business', name: 'Deepa Hegde', organisation: 'Hegde Hospitality', email: 'deepa@hegdehospitality.in', mobile: '9845123456', emailVerified: true, mobileVerified: true, industry: 'Hospitality', city: 'Udupi', captcha: 0.93, status: 'verified', createdAt: now(), expiresAt: addDays(today(), 1) + 'T23:00:00' }, ...d.signups] }, 'new sign-up', 'Sign-up', 'Hegde Hospitality', 'From microsite (simulated)'), 'New business sign-up: Hegde Hospitality', '/signups');
    if (kind === 'enquiry') { const { no, counters } = nextNo(d, 'ENQ'); return notice({ ...d, counters, enquiries: [{ id: uid('eq'), no, name: 'Rakesh Tiwari', email: 'rakesh@tiwariinfra.com', mobile: '9893012345', as: 'business', organisation: 'Tiwari Infra', type: 'sales', message: 'Need asset tracking for 40 construction machines across sites in MP.', sourcePage: '/business', status: 'new', thread: [], createdAt: now() }, ...d.enquiries] }, `New enquiry ${no} from Tiwari Infra`, '/enquiries'); }
    if (kind === 'ticket') { const { no, counters } = nextNo(d, 'TKT'); return notice({ ...d, counters, tickets: [{ id: uid('tk'), no, tenantId: 't_patel', raisedBy: 'Hiren Patel', app: 'b2c', type: 'question', subject: 'How do I add my father as view-only?', description: 'He has a phone but should not edit anything.', priority: 'normal', status: 'open', thread: [], createdAt: now() }, ...d.tickets] }, `New ticket ${no} from Patel Parivar`, '/tickets'); }
    if (kind === 'payment_fail') {
      const sub = d.subscriptions.find((s) => s.tenantId === 't_nair')!;
      const { no, counters } = nextNo(d, 'PAY', 5);
      return notice(audited({ ...d, counters, subscriptions: d.subscriptions.map((s) => (s.id === sub.id ? { ...s, status: 'past_due' } : s)), payments: [{ id: uid('pay'), no, tenantId: 't_nair', subscriptionId: sub.id, amount: 2348, method: 'upi_autopay', status: 'failed', gatewayRef: 'pay_SIMFAIL', failureReason: 'UPI mandate debit declined by bank', at: now() }, ...d.payments] }, 'payment failed', 'Payment', `${no} · Nair Family`, 'Gateway webhook (simulated) → subscription past due', 't_nair'), 'Renewal failed: Nair Family (past due)', '/billing/payments');
    }
    return audited({ ...d, tenants: d.tenants.map((t) => (t.provisioning === 'active' && t.lifecycle !== 'purged' ? { ...t, usage: { ...t.usage, syncedAt: now(), syncMode: 'nightly' } } : t)) }, 'nightly usage sync', 'Platform', 'All tenants', 'Simulated 12:00 AM run');
  });
}
export function markNotices(ids: string[] | 'all') {
  setDb((d) => ({ ...d, notices: d.notices.map((n) => (ids === 'all' || ids.includes(n.id) ? { ...n, read: true } : n)) }));
}
