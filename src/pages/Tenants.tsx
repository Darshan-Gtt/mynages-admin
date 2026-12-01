import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  Activity, Archive, Building2, CheckCircle2, CircleDashed, Download, ExternalLink, Globe, KeyRound, Loader2, Lock, Palette, PauseCircle, PlayCircle, Plus, RefreshCw, RotateCcw, ShieldAlert, Trash2, Unlock, Users, XCircle,
} from 'lucide-react';
import { useDb } from '../lib/store';
import { can, useAdmin } from '../lib/session';
import {
  ActionError, addDomain, assignPlan, exportTenant, extendTrial, lockBrand, nextLifecycle, publishBrand, removeDomain, requestAccess, resetBrand, runProvisioning, saveBrandDraft, setLifecycle, setModules,
  setSubscriptionStatus, syncUsage, verifyDomain,
} from '../lib/actions';
import { APPROVED_FONTS, checkBrand, previewStyle } from '../lib/branding';
import { cx, fmtDate, fmtDateTime, inr, timeAgo } from '../lib/utils';
import { Badge, KV, PageHeader, RouteTabs, SectionCard, Stat } from '../components/ui/Misc';
import { DataTable } from '../components/ui/DataTable';
import { Modal } from '../components/ui/Modal';
import { FormDrawer } from '../components/ui/EntityForm';
import { Field, Input, Select, Textarea } from '../components/ui/Form';
import { TrendChart } from '../components/ui/Charts';
import { useToast } from '../components/ui/Toast';
import { LifeBadge, ProvBadge, StatusBadge, SubBadge, Usage, label } from '../components/common';
import { mrrOf } from './Dashboard';
import type { BrandTokens, LifecycleState, Tenant, TenantType } from '../lib/types';

const MOD_LABEL: Record<string, string> = {
  insurance: 'Insurance', warranties: 'Warranties & AMC', maintenance: 'Maintenance', qr: 'QR labels', reports: 'Reports', health: 'Health records', savings: 'Savings & investments',
  assets: 'Assets', documents: 'Documents', renewals: 'Renewals', tasks: 'Tasks', custody: 'Asset custody', requests: 'Requests & approvals', labels: 'QR / barcode & audit', compliance: 'Compliance', finance: 'Depreciation & finance', vendors: 'Vendors & procurement',
};

// ---------------------------------------------------------------- list
export function TenantsPage({ type }: { type: TenantType }) {
  const db = useDb();
  const nav = useNavigate();
  const rows = db.tenants.filter((t) => t.type === type);
  const sub = (t: Tenant) => db.subscriptions.find((s) => s.tenantId === t.id);
  const plan = (t: Tenant) => db.plans.find((p) => p.id === sub(t)?.planId);
  const biz = type === 'business';
  return (
    <>
      <PageHeader icon={biz ? <Building2 size={20} /> : <Users size={20} />} title={biz ? 'Business workspaces' : 'Individual workspaces'} subtitle={biz ? 'Companies — each with its own database, URL and branding' : 'Families and individuals on the shared B2C database'} />
      <div className="stats">
        <Stat icon={<CheckCircle2 size={18} />} label="Live" value={rows.filter((t) => t.provisioning === 'active' && t.lifecycle === 'active').length} />
        <Stat icon={<CircleDashed size={18} />} label="Trialing" value={rows.filter((t) => sub(t)?.status === 'trialing').length} tone="info" />
        <Stat icon={<ShieldAlert size={18} />} label="Past due / expired" value={rows.filter((t) => ['past_due', 'expired'].includes(sub(t)?.status ?? '')).length} tone="warn" />
        <Stat icon={<PauseCircle size={18} />} label="Suspended / cancelled" value={rows.filter((t) => t.lifecycle !== 'active').length} tone="neutral" />
      </div>
      <DataTable<Tenant>
        rows={rows} rowKey={(t) => t.id} onRowClick={(t) => nav(`/tenants/${t.id}`)} exportName={`tenants-${type}`} initialSort={{ key: 'created', dir: 'desc' }}
        search={(t) => [t.name, t.slug, t.ownerName, t.ownerEmail, t.ownerMobile, t.city, t.industry].join(' ')} searchPlaceholder="Search name, slug, owner, mobile, city…"
        filters={[
          { key: 'plan', label: 'Plan', options: db.plans.filter((p) => p.audience === (biz ? 'b2b' : 'b2c')).map((p) => ({ value: p.id, label: p.name })), test: (t, v) => sub(t)?.planId === v },
          { key: 'sub', label: 'Subscription', options: ['trialing', 'active', 'past_due', 'cancelled', 'expired'].map((s) => ({ value: s, label: label(s) })), test: (t, v) => sub(t)?.status === v },
          { key: 'life', label: 'Lifecycle', options: ['active', 'suspended', 'cancelled', 'archived', 'purged'].map((s) => ({ value: s, label: label(s) })), test: (t, v) => t.lifecycle === v },
          ...(biz ? [{ key: 'prov', label: 'Provisioning', options: ['pending', 'provisioning', 'active', 'failed'].map((s) => ({ value: s, label: s === 'active' ? 'Live' : label(s) })), test: (t: Tenant, v: string) => t.provisioning === v }] : []),
        ]}
        columns={[
          { key: 'name', header: biz ? 'Company' : 'Family', sort: (t) => t.name, exportValue: (t) => t.name, render: (t) => <div><div className="cell-main">{t.name}</div><div className="cell-sub">{biz ? `${t.slug}.mynages.com` : t.ownerMobile} · {t.city}</div></div> },
          { key: 'owner', header: 'Owner', sort: (t) => t.ownerName, exportValue: (t) => t.ownerEmail, render: (t) => <div><div>{t.ownerName}</div><div className="cell-sub">{t.ownerEmail}</div></div> },
          ...(biz ? [{ key: 'industry', header: 'Industry', sort: (t: Tenant) => t.industry ?? '', exportValue: (t: Tenant) => t.industry, render: (t: Tenant) => t.industry }] : []),
          { key: 'plan', header: 'Plan', sort: (t) => plan(t)?.sort ?? 0, exportValue: (t) => plan(t)?.name, render: (t) => <div><div>{plan(t)?.name}</div><div className="cell-sub">{sub(t)?.cycle} · {label(sub(t)?.channel ?? '')}</div></div> },
          { key: 'sub', header: 'Subscription', exportValue: (t) => sub(t)?.status, render: (t) => sub(t) && <SubBadge s={sub(t)!.status} /> },
          { key: 'usage', header: biz ? 'Assets · users' : 'Assets · members', className: 'num', sort: (t) => t.usage.assets, exportValue: (t) => t.usage.assets, render: (t) => `${t.usage.assets.toLocaleString('en-IN')} · ${t.usage.members}` },
          { key: 'state', header: 'Status', exportValue: (t) => `${t.provisioning}/${t.lifecycle}`, render: (t) => (t.provisioning !== 'active' ? <ProvBadge s={t.provisioning} /> : <LifeBadge s={t.lifecycle} />) },
          { key: 'created', header: 'Created', sort: (t) => t.createdAt, exportValue: (t) => t.createdAt.slice(0, 10), render: (t) => <span className="small">{fmtDate(t.createdAt)}</span> },
        ]}
      />
    </>
  );
}

// ---------------------------------------------------------------- detail
const TABS = ['overview', 'provisioning', 'usage', 'branding', 'billing', 'support', 'lifecycle', 'audit'] as const;
type Tab = (typeof TABS)[number];

export function TenantPage() {
  const { id, tab = 'overview' } = useParams();
  const db = useDb();
  const t = db.tenants.find((x) => x.id === id);
  if (!t) return <div className="empty"><h4>Workspace not found</h4><Link className="btn btn-sm" to="/tenants/business">Back</Link></div>;
  if (!TABS.includes(tab as Tab) || (tab === 'branding' && t.type !== 'business')) return <Navigate to={`/tenants/${t.id}`} replace />;
  const s = db.subscriptions.find((x) => x.tenantId === t.id);
  const biz = t.type === 'business';
  return (
    <>
      <div className="crumbs small"><Link to={`/tenants/${biz ? 'business' : 'individual'}`}>{biz ? 'Business workspaces' : 'Individual workspaces'}</Link> / {t.name}</div>
      <PageHeader icon={biz ? <Building2 size={20} /> : <Users size={20} />} title={t.name}
        subtitle={<span className="row-wrap" style={{ gap: 6 }}>{biz ? `${t.slug}.mynages.com` : `Owner ${t.ownerName} · ${t.ownerMobile}`} · {t.provisioning !== 'active' ? <ProvBadge s={t.provisioning} /> : <StatusBadge s={t.lifecycle} text={`Workspace ${t.lifecycle}`} />} {s && <StatusBadge s={s.status} text={`Subscription ${label(s.status).toLowerCase()}`} />}</span>}
        actions={biz && t.provisioning === 'active' && <a className="btn btn-sm" href={import.meta.env.VITE_B2B_URL ?? 'http://localhost:5102/'} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Open company URL</a>} />
      <RouteTabs tabs={[
        { to: `/tenants/${t.id}`, label: 'Overview' }, { to: `/tenants/${t.id}/provisioning`, label: 'Provisioning', hidden: !biz }, { to: `/tenants/${t.id}/usage`, label: 'Usage' },
        { to: `/tenants/${t.id}/branding`, label: 'Branding', hidden: !biz }, { to: `/tenants/${t.id}/billing`, label: 'Plan & billing' }, { to: `/tenants/${t.id}/support`, label: 'Support' },
        { to: `/tenants/${t.id}/lifecycle`, label: 'Lifecycle' }, { to: `/tenants/${t.id}/audit`, label: 'Audit' },
      ]} />
      {tab === 'overview' && <Overview t={t} />}
      {tab === 'provisioning' && <Provisioning t={t} />}
      {tab === 'usage' && <UsageTab t={t} />}
      {tab === 'branding' && <BrandingTab t={t} />}
      {tab === 'billing' && <BillingTab t={t} />}
      {tab === 'support' && <SupportTab t={t} />}
      {tab === 'lifecycle' && <LifecycleTab t={t} />}
      {tab === 'audit' && <AuditTab t={t} />}
    </>
  );
}

function Overview({ t }: { t: Tenant }) {
  const db = useDb();
  const admin = useAdmin();
  const toast = useToast();
  const [mods, setMods] = useState(false);
  const s = db.subscriptions.find((x) => x.tenantId === t.id);
  const p = db.plans.find((x) => x.id === s?.planId);
  const pk = db.packages.find((x) => (t.type === 'individual' ? x.audience === 'b2c' : x.code === t.templateCode));
  const all = t.type === 'business' ? Object.keys(MOD_LABEL).filter((m) => !['health', 'savings', 'qr'].includes(m)) : ['insurance', 'warranties', 'maintenance', 'qr', 'reports', 'health', 'savings'];
  return (
    <div className="grid-2">
      <SectionCard title="Workspace">
        <KV rows={[
          ['Type', t.type === 'business' ? 'Business (company)' : 'Individual (family)'], ['Owner', `${t.ownerName} · ${t.ownerEmail}`], ['Mobile', `+91 ${t.ownerMobile}`], ['City', t.city], ['Industry', t.industry],
          ['URL', t.type === 'business' ? t.domains.map((d) => d.host).join(', ') : 'app.mynages.com (shared)'], ['Country pack', db.countryPacks.find((c) => c.id === t.countryPackId)?.name], ['Currency · time zone', `${t.currency} · ${t.timeZone}`],
          ['Data region', t.dataRegion], ['Deployment', t.type === 'business' ? `${t.deployment} database` : 'Main DB (B2C schema, row-level security)'], ['Schema version', t.schemaVersion],
          ['Category package', pk ? `${pk.code} v${t.packageVersion}${t.packageVersion < pk.version ? ` (v${pk.version} available)` : ''}` : '—'], ['Created', fmtDateTime(t.createdAt)], ['Last active', timeAgo(t.usage.lastActiveAt)],
        ]} />
      </SectionCard>
      <div className="stack">
        <SectionCard title="Plan & modules" actions={can(admin, 'plans') && <button className="btn btn-sm" onClick={() => setMods(true)}>Edit modules</button>}>
          <KV rows={[['Plan', p?.name], ['Billing', s && `${s.cycle} · ${label(s.channel)}${s.seats ? ` · ${s.seats} seats` : ''}`], ['Status', s && <SubBadge s={s.status} />], [s?.status === 'trialing' ? 'Trial ends' : 'Period ends', s && fmtDate(s.periodEnd)]]} />
          <div className="chips" style={{ marginTop: 10 }}>{t.modules.map((m) => <span key={m} className="badge tone-brand">{MOD_LABEL[m] ?? m}</span>)}</div>
        </SectionCard>
        <SectionCard title="Usage vs plan">
          <div className="stack-sm">
            <span className="xs muted">Assets</span><Usage used={t.usage.assets} max={p?.ent.maxAssets ?? null} />
            <span className="xs muted">{t.type === 'business' ? 'Users' : 'Joined members'}</span><Usage used={t.usage.members} max={t.type === 'business' ? p?.ent.maxUsers ?? null : p?.ent.maxMembers ?? null} />
            <span className="xs muted">Storage</span><Usage used={Math.round(t.usage.storageMb / 1024 * 10) / 10} max={p ? Math.round(p.ent.storageMb / 1024) : null} unit=" GB" />
            <span className="xs muted">AI captures this month</span><Usage used={t.usage.aiCaptures} max={p?.ent.aiCaptures ?? null} />
          </div>
        </SectionCard>
      </div>
      <Modal open={mods} onClose={() => setMods(false)} title="Modules" subtitle="Override the plan’s modules for this workspace. Turning a module off hides it; data is kept." footer={<button className="btn btn-primary" onClick={() => setMods(false)}>Done</button>}>
        <div className="chips">{all.map((m) => <button key={m} className="chip-toggle" aria-pressed={t.modules.includes(m)} onClick={() => { setModules(t.id, t.modules.includes(m) ? t.modules.filter((x) => x !== m) : [...t.modules, m]); toast({ type: 'success', title: `${MOD_LABEL[m]} ${t.modules.includes(m) ? 'off' : 'on'}` }); }}>{MOD_LABEL[m]}</button>)}</div>
      </Modal>
    </div>
  );
}

function Provisioning({ t }: { t: Tenant }) {
  const db = useDb();
  const toast = useToast();
  const jobs = db.jobs.filter((j) => j.tenantId === t.id);
  const order = ['create_db', 'migrate', 'load_catalogues', 'create_owner', 'route_domain'];
  const icon = (s: string) => (s === 'succeeded' ? <CheckCircle2 size={18} className="text-success" /> : s === 'failed' ? <XCircle size={18} className="text-danger" /> : s === 'running' ? <Loader2 size={18} className="spinner text-brand" /> : <CircleDashed size={18} className="muted" />);
  const names: Record<string, string> = { create_db: 'Create company database', migrate: 'Run schema migrations', load_catalogues: 'Load industry template & masters', create_owner: 'Create Owner account & send welcome', route_domain: 'Route subdomain & issue SSL' };
  return (
    <SectionCard title="Provisioning steps" actions={<>
      {t.provisioning === 'failed' && <button className="btn btn-primary btn-sm" onClick={() => { runProvisioning(t.id, true); toast({ type: 'info', title: 'Retrying provisioning', message: 'Completed steps are skipped' }); }}><RefreshCw size={14} /> Retry</button>}
      {t.provisioning === 'pending' && <button className="btn btn-primary btn-sm" onClick={() => runProvisioning(t.id)}><PlayCircle size={14} /> Start</button>}
    </>}>
      <p className="small muted" style={{ marginBottom: 12 }}>Each business gets its own database. Steps are idempotent: a retry resumes from the failed step.</p>
      <ol className="steps-v">
        {order.map((step) => { const j = jobs.find((x) => x.step === step); return (
          <li key={step} className={cx(j?.status)}>
            {icon(j?.status ?? 'queued')}
            <div className="grow"><b className="small">{names[step]}</b><span className="xs muted" style={{ display: 'block' }}>{j ? `${label(j.status)} · attempts ${j.attempts} · ${fmtDateTime(j.at)}` : 'Not started'}</span>{j?.error && <span className="xs text-danger" style={{ display: 'block' }}>{j.error}</span>}</div>
            <code className="xs">{step}</code>
          </li>
        ); })}
      </ol>
    </SectionCard>
  );
}

function UsageTab({ t }: { t: Tenant }) {
  const toast = useToast();
  return (
    <div className="stack">
      <div className="stats">
        <Stat icon={<Building2 size={18} />} label="Assets" value={t.usage.assets.toLocaleString('en-IN')} />
        <Stat icon={<Users size={18} />} label={t.type === 'business' ? 'Users' : 'Members'} value={t.usage.members} sub={t.usage.branches !== undefined ? `${t.usage.branches} branches` : undefined} />
        <Stat icon={<Archive size={18} />} label="Storage" value={`${(t.usage.storageMb / 1024).toFixed(1)} GB`} />
        <Stat icon={<Activity size={18} />} label="AI captures (month)" value={t.usage.aiCaptures} />
      </div>
      <SectionCard title="Assets over time" actions={<button className="btn btn-sm" onClick={() => { syncUsage(t.id); toast({ type: 'success', title: 'Usage synced now' }); }}><RefreshCw size={14} /> Sync now</button>}>
        <p className="xs muted" style={{ marginBottom: 8 }}>Copied nightly at 12:00 AM from the workspace database. Last sync {fmtDateTime(t.usage.syncedAt)} ({t.usage.syncMode}).</p>
        {t.usageHistory.length > 1 ? <TrendChart data={t.usageHistory.map((h) => ({ label: fmtDate(h.date).slice(0, 6), assets: h.assets }))} series={[{ key: 'assets', label: 'Assets' }]} format={(n) => Math.round(n).toLocaleString('en-IN')} /> : <p className="small muted">Not enough history yet.</p>}
      </SectionCard>
    </div>
  );
}

function BrandingTab({ t }: { t: Tenant }) {
  const db = useDb();
  const toast = useToast();
  const b = t.branding!;
  const [draft, setDraft] = useState<BrandTokens>(b.draft);
  const [dom, setDom] = useState('');
  const [domErr, setDomErr] = useState<string>();
  const rep = checkBrand(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(b.draft);
  const unpublished = JSON.stringify(b.draft) !== JSON.stringify(b.published);
  const set = (p: Partial<BrandTokens>) => setDraft({ ...draft, ...p });
  return (
    <div className="brand-layout">
      <div className="stack">
        <SectionCard title="Branding override" icon={<Palette size={16} />} actions={<Badge tone={b.locked ? 'warning' : 'neutral'} icon={b.locked ? <Lock size={11} /> : <Unlock size={11} />}>{b.locked ? 'Locked for Owner' : 'Owner can edit'}</Badge>}>
          <p className="xs muted" style={{ marginBottom: 12 }}>Published v{b.version}{b.publishedAt ? ` · ${fmtDateTime(b.publishedAt)}` : ' · platform default'}{unpublished ? ' · draft has unpublished changes' : ''}. Tokens only — no custom CSS or HTML.</p>
          <div className="form-grid">
            <Field label="Display name" className="full" required error={draft.displayName.trim().length < 2 ? 'Enter at least 2 characters' : undefined}><Input value={draft.displayName} maxLength={40} invalid={draft.displayName.trim().length < 2} onChange={(e) => set({ displayName: e.target.value })} /></Field>
            {(['primary', 'secondary', 'accent'] as const).map((k) => (
              <Field key={k} label={label(k)}><div className="row"><input type="color" value={draft[k]} onChange={(e) => set({ [k]: e.target.value.toUpperCase() })} aria-label={k} style={{ width: 40, height: 36, border: 0, background: 'none', padding: 0 }} /><Input value={draft[k]} onChange={(e) => set({ [k]: e.target.value })} /></div></Field>
            ))}
            <Field label="Font"><Select value={draft.font} onChange={(e) => set({ font: e.target.value })}>{APPROVED_FONTS.map((f) => <option key={f}>{f}</option>)}</Select></Field>
            <Field label="Corners"><Select value={draft.radius} onChange={(e) => set({ radius: e.target.value as 'rounded' })}><option value="rounded">Rounded</option><option value="sharp">Sharp</option></Select></Field>
            <Field label="Mode"><Select value={draft.mode} onChange={(e) => set({ mode: e.target.value as 'light' })}><option value="light">Light</option><option value="dark">Dark</option><option value="auto">Auto</option></Select></Field>
            <Field label="Login welcome text" className="full"><Textarea value={draft.loginWelcome} maxLength={255} onChange={(e) => set({ loginWelcome: e.target.value })} /></Field>
          </div>
          {rep.messages.length > 0 && <div className={cx('alert', rep.ok ? 'alert-warning' : 'alert-danger')} style={{ marginTop: 12 }}><ShieldAlert size={16} /><div>{rep.messages.map((m) => <div key={m}>{m}</div>)}</div></div>}
          <div className="row-wrap" style={{ marginTop: 14 }}>
            <button className="btn btn-sm" disabled={!dirty} onClick={() => { saveBrandDraft(t.id, draft); toast({ type: 'success', title: 'Draft saved' }); }}>Save draft</button>
            <button className="btn btn-primary btn-sm" disabled={!rep.ok || (!dirty && !unpublished) || draft.displayName.trim().length < 2} title={!rep.ok ? 'Fix contrast first' : draft.displayName.trim().length < 2 ? 'Enter a display name' : undefined} onClick={() => { if (dirty) saveBrandDraft(t.id, draft); publishBrand(t.id); toast({ type: 'success', title: `Published v${b.version + 1}`, message: 'Login page, PDFs and labels pick it up on next load' }); }}>Publish</button>
            <button className="btn btn-sm" onClick={() => { lockBrand(t.id, !b.locked); toast({ type: 'success', title: b.locked ? 'Unlocked' : 'Locked — Owner can’t change branding' }); }}>{b.locked ? <Unlock size={14} /> : <Lock size={14} />} {b.locked ? 'Unlock' : 'Lock'}</button>
            <span className="grow" />
            <Select style={{ width: 'auto', height: 32, fontSize: '0.8rem' }} value="" onChange={(e) => { const p = db.themes.find((x) => x.id === e.target.value); if (!p) return; resetBrand(t.id, p); setDraft({ ...draft, primary: p.primary, secondary: p.secondary, accent: p.accent, font: p.font, radius: p.radius, logo: undefined }); toast({ type: 'success', title: `Reset to “${p.name}”` }); }} aria-label="Reset to theme preset">
              <option value="">Reset to preset…</option>{db.themes.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </div>
        </SectionCard>
        <SectionCard title="Domains" icon={<Globe size={16} />}>
          {t.domains.map((d) => (
            <div key={d.id} className="list-row">
              <div className="meta"><b>{d.host}</b><span>{d.type === 'subdomain' ? 'Mynages subdomain' : 'Custom domain'} · added {fmtDate(d.addedAt)}</span></div>
              {d.verified ? <Badge tone="success">Verified · SSL</Badge> : <><Badge tone="warning">Pending DNS</Badge><button className="btn btn-xs" onClick={() => { verifyDomain(t.id, d.id, true); toast({ type: 'success', title: 'Domain verified' }); }}>Check DNS</button></>}
              {d.type === 'custom' && <button className="btn btn-ghost btn-xs btn-icon" aria-label={`Remove ${d.host}`} onClick={() => { removeDomain(t.id, d.id); toast({ type: 'success', title: 'Domain removed' }); }}><Trash2 size={13} /></button>}
            </div>
          ))}
          <form className="row" style={{ marginTop: 10, alignItems: 'flex-start' }} onSubmit={(e) => { e.preventDefault(); try { addDomain(t.id, dom); setDom(''); setDomErr(undefined); toast({ type: 'success', title: 'Domain added', message: `Ask the company to add CNAME ${t.slug}.mynages.com` }); } catch (err) { setDomErr((err as Error).message); } }}>
            <Field error={domErr} className="grow"><Input placeholder="assets.company.com" maxLength={80} inputMode="url" autoCapitalize="off" value={dom} invalid={!!domErr} onChange={(e) => { setDom(e.target.value); setDomErr(undefined); }} aria-label="Custom domain" /></Field>
            <button className="btn btn-sm" type="submit"><Plus size={14} /> Add custom domain</button>
          </form>
          <p className="xs muted" style={{ marginTop: 6 }}>Custom domains are verified by Support (v1 decision 24).</p>
        </SectionCard>
      </div>
      <div className="brand-side">
        <SectionCard title="Live preview (draft)">
          <div className="brand-preview" style={previewStyle(draft)}>
            <div className="bp-side"><b style={{ fontSize: '0.8rem', marginBottom: 6 }}>{draft.displayName}</b>{['Dashboard', 'Assets', 'Renewals', 'Reports'].map((x, i) => <span key={x} className={cx('bp-link', i === 1 && 'on')}>{x}</span>)}</div>
            <div className="bp-main"><b>Assets</b><div className="bp-card">Toyota Innova Crysta · <span style={{ color: 'var(--brand-700)' }}>AST-0004</span></div><div className="row"><span className="btn btn-primary btn-sm">Add asset</span><span className="btn btn-accent btn-sm">Export</span></div><div className="bp-card" style={{ fontSize: '0.7rem' }}>{draft.loginWelcome}</div></div>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

function BillingTab({ t }: { t: Tenant }) {
  const db = useDb();
  const admin = useAdmin();
  const toast = useToast();
  const [plan, setPlan] = useState(false);
  const [trial, setTrial] = useState(false);
  const s = db.subscriptions.find((x) => x.tenantId === t.id);
  const p = db.plans.find((x) => x.id === s?.planId);
  const pays = db.payments.filter((x) => x.tenantId === t.id);
  const invs = db.invoices.filter((x) => x.tenantId === t.id);
  const store = db.store.filter((x) => x.tenantId === t.id);
  if (!s) return null;
  const editable = can(admin, 'plans');
  return (
    <div className="stack">
      <SectionCard title="Subscription" actions={editable && <>
        <button className="btn btn-sm" onClick={() => setPlan(true)}>{t.type === 'business' ? 'Assign plan (contract)' : 'Change plan'}</button>
        {s.status === 'trialing' && <button className="btn btn-sm" onClick={() => setTrial(true)}>Extend trial</button>}
        {(s.status === 'expired' || s.status === 'past_due') && <button className="btn btn-sm btn-primary" onClick={() => { setSubscriptionStatus(t.id, 'active', 'Manually reactivated by admin'); toast({ type: 'success', title: 'Subscription active' }); }}>Mark active</button>}
      </>}>
        <KV rows={[['Plan', p?.name], ['Status', <SubBadge s={s.status} />], ['Cycle', s.cycle], ['Channel', label(s.channel)], ['Started', fmtDate(s.startedAt)], [s.status === 'trialing' ? 'Trial ends' : 'Period ends', fmtDate(s.periodEnd)], ['Auto-renew', s.autoRenew ? 'On' : 'Off'], ['MRR', inr(mrrOf(db, s))], ['Seats', s.seats]]} />
        {s.channel !== 'web' && s.channel !== 'contract' && <p className="xs muted" style={{ marginTop: 8 }}>Bought in the {s.channel === 'app_store' ? 'App Store' : 'Play Store'} — refunds and cancellations happen in the store; the server listens to store notifications.</p>}
      </SectionCard>
      {store.length > 0 && <SectionCard title="Store transactions">{store.map((x) => <div key={x.id} className="list-row"><div className="meta"><b>{x.productId}</b><span>{x.store === 'app_store' ? 'App Store' : 'Google Play'} · {x.originalTxnId} · last event {x.lastEvent}</span></div><StatusBadge s={x.status} /></div>)}</SectionCard>}
      <SectionCard title="Payments" count={pays.length}>
        {pays.length === 0 ? <p className="small muted">No web or contract payments.</p> : pays.map((x) => <div key={x.id} className="list-row"><div className="meta"><b>{x.no} · {inr(x.amount)}</b><span>{fmtDateTime(x.at)} · {label(x.method)}{x.failureReason ? ` · ${x.failureReason}` : ''}{x.refund ? ` · refunded: ${x.refund.reason}` : ''}</span></div><StatusBadge s={x.status} /></div>)}
        {pays.length > 0 && can(admin, 'billing') && <Link to={`/billing/payments?q=${encodeURIComponent(t.name)}`} className="link-btn xs" style={{ marginTop: 8 }}>Refund or retry in Payments →</Link>}
      </SectionCard>
      <SectionCard title="Invoices" count={invs.length}>
        {invs.length === 0 ? <p className="small muted">None.</p> : invs.map((x) => <div key={x.id} className="list-row"><div className="meta"><b>{x.no}</b><span>{fmtDate(x.date)} · {x.lines[0]?.text}</span></div><span className="small">{inr(x.amount + x.gst)}</span><StatusBadge s={x.status} /></div>)}
      </SectionCard>
      <FormDrawer<Record<string, unknown>> open={plan} onClose={() => setPlan(false)} title="Assign plan"
        fields={[
          { key: 'planId', label: 'Plan', type: 'select', required: true, full: true, options: db.plans.filter((x) => x.active && x.audience === (t.type === 'business' ? 'b2b' : 'b2c')).map((x) => ({ value: x.id, label: `${x.name} — ${x.monthly ? `${inr(x.monthly)}/mo · ${inr(x.yearly)}/yr` : 'custom pricing'}` })) },
          { key: 'cycle', label: 'Billing cycle', type: 'select', required: true, options: [{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }] },
          ...(t.type === 'business' ? [{ key: 'seats', label: 'Contracted seats', type: 'number' as const, min: 1 }, { key: 'note', label: 'Contract / PO reference', type: 'text' as const, full: true, placeholder: 'e.g. PO 4500012345' }] : []),
        ]}
        initial={{ planId: s.planId, cycle: s.cycle, seats: s.seats }}
        before={() => <p className="xs muted" style={{ marginBottom: 12 }}>{t.type === 'business' ? 'B2B plans are assigned here against a contract, PO or offline invoice (PRD §10.8).' : 'Upgrades apply at once. Downgrades should normally wait for the period end; data is never deleted.'}</p>}
        onSubmit={(v) => { assignPlan(t.id, String(v.planId), v.cycle as 'yearly', v.seats ? Number(v.seats) : undefined, (v.note as string) || undefined); toast({ type: 'success', title: 'Plan updated', message: 'Modules and limits applied' }); setPlan(false); }} />
      <FormDrawer<Record<string, unknown>> open={trial} onClose={() => setTrial(false)} title="Extend trial" fields={[{ key: 'days', label: 'Extra days', type: 'number', required: true, min: 1 }, { key: 'why', label: 'Reason', type: 'text', required: true, full: true }]} initial={{ days: 7 }}
        onSubmit={(v) => { extendTrial(t.id, Number(v.days)); toast({ type: 'success', title: `Trial extended by ${v.days} days` }); setTrial(false); }} />
    </div>
  );
}

function SupportTab({ t }: { t: Tenant }) {
  const db = useDb();
  const admin = useAdmin();
  const toast = useToast();
  const [req, setReq] = useState(false);
  const grants = db.grants.filter((g) => g.tenantId === t.id);
  const tickets = db.tickets.filter((x) => x.tenantId === t.id);
  const privacy = db.privacy.filter((x) => x.tenantId === t.id);
  return (
    <div className="stack">
      <SectionCard title="Support access" icon={<KeyRound size={16} />} actions={can(admin, 'support_access') && <button className="btn btn-sm btn-primary" onClick={() => setReq(true)}>Request access</button>}>
        {grants.length === 0 ? <p className="small muted">No support access has been requested.</p> : grants.map((g) => <div key={g.id} className="list-row"><div className="meta"><b>{db.admins.find((a) => a.id === g.adminId)?.name} · {g.reason}</b><span>{fmtDateTime(g.startsAt)} → {fmtDateTime(g.expiresAt)}{g.revokedAt ? ` · ended ${fmtDateTime(g.revokedAt)}` : ''}</span></div><StatusBadge s={g.consent} text={`Consent ${g.consent}`} /></div>)}
        <Link to="/support-access" className="link-btn xs" style={{ marginTop: 8 }}>Manage all support access →</Link>
      </SectionCard>
      <SectionCard title="Tickets" count={tickets.length}>{tickets.length === 0 ? <p className="small muted">None.</p> : tickets.map((x) => <Link key={x.id} to={`/tickets?id=${x.id}`} className="list-row" style={{ color: 'inherit' }}><div className="meta"><b>{x.no} · {x.subject}</b><span>{x.raisedBy} · {timeAgo(x.createdAt)}</span></div><StatusBadge s={x.priority} /><StatusBadge s={x.status} /></Link>)}</SectionCard>
      <SectionCard title="Privacy requests" count={privacy.length}>{privacy.length === 0 ? <p className="small muted">None.</p> : privacy.map((x) => <div key={x.id} className="list-row"><div className="meta"><b>{x.no} · {x.type}</b><span>due {fmtDate(x.dueBy)}</span></div><StatusBadge s={x.status} /></div>)}</SectionCard>
      <FormDrawer<Record<string, unknown>> open={req} onClose={() => setReq(false)} title={`Request access — ${t.name}`}
        fields={[{ key: 'ticketId', label: 'Related ticket', type: 'select', options: tickets.map((x) => ({ value: x.id, label: `${x.no} · ${x.subject}` })), emptyLabel: 'None' }, { key: 'hours', label: 'Duration (hours, max 24)', type: 'number', required: true, min: 1 }, { key: 'reason', label: 'Reason (shown to the Owner)', type: 'textarea', required: true }]}
        initial={{ hours: 4 }} before={() => <p className="xs muted" style={{ marginBottom: 12 }}>The Owner gets a consent request in the app. Access starts only after consent, ends automatically and every view is logged.</p>}
        onSubmit={(v) => { requestAccess(t.id, String(v.reason), Number(v.hours), (v.ticketId as string) || undefined); toast({ type: 'success', title: 'Consent request sent to the Owner' }); setReq(false); }} />
    </div>
  );
}

function LifecycleTab({ t }: { t: Tenant }) {
  const admin = useAdmin();
  const toast = useToast();
  const [to, setTo] = useState<LifecycleState | null>(null);
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState<string>();
  const allowed = nextLifecycle(t.lifecycle).filter((s) => s !== 'purged' || can(admin, 'purge'));
  const meta: Record<LifecycleState, { icon: React.ReactNode; title: string; text: string; tone: string }> = {
    active: { icon: <PlayCircle size={18} />, title: 'Reactivate', text: 'Users can sign in again; subscription becomes active.', tone: 'btn-primary' },
    suspended: { icon: <PauseCircle size={18} />, title: 'Suspend', text: 'Users can’t sign in; data and URL are kept. Use for unpaid contracts or abuse.', tone: '' },
    cancelled: { icon: <XCircle size={18} />, title: 'Cancel', text: 'Subscription stops; support access is revoked. Data kept for the retention period.', tone: 'btn-danger-outline' },
    archived: { icon: <Archive size={18} />, title: 'Archive', text: 'Database moved to cold storage; URL released after 30 days.', tone: 'btn-danger-outline' },
    purged: { icon: <Trash2 size={18} />, title: 'Purge', text: 'Permanently erases the database and files. Cannot be undone. Invoices are kept for tax law.', tone: 'btn-danger' },
  };
  return (
    <div className="grid-2">
      <SectionCard title="Current state">
        <KV rows={[['Lifecycle', <LifeBadge s={t.lifecycle} />], ['Reason', t.lifecycleReason], ['Provisioning', <ProvBadge s={t.provisioning} />]]} />
        <div className="stack-sm" style={{ marginTop: 14 }}>
          {allowed.length === 0 && <p className="small muted">No further lifecycle changes possible.</p>}
          {can(admin, 'tenant_lifecycle') && allowed.map((s) => <button key={s} className={cx('btn btn-sm', meta[s].tone)} style={{ justifyContent: 'flex-start' }} onClick={() => { setTo(s); setReason(''); setConfirm(''); setErr(undefined); }}>{meta[s].icon} {meta[s].title} — <span className="xs" style={{ fontWeight: 400 }}>{meta[s].text}</span></button>)}
        </div>
      </SectionCard>
      <SectionCard title="Export">
        <p className="small muted" style={{ marginBottom: 10 }}>Full export of the workspace (JSON + documents). The download link is valid for 7 days and the export is audited.</p>
        <button className="btn btn-sm" disabled={t.lifecycle === 'purged'} onClick={() => { exportTenant(t.id); toast({ type: 'success', title: 'Export queued', message: 'You’ll get a notification when it is ready' }); }}><Download size={14} /> Export workspace data</button>
      </SectionCard>
      <Modal open={!!to} onClose={() => setTo(null)} title={to ? `${meta[to].title} ${t.name}?` : ''} subtitle={to ? meta[to].text : ''} size="sm"
        footer={<><button className="btn" onClick={() => setTo(null)}>Cancel</button><button className={cx('btn', to === 'active' ? 'btn-primary' : 'btn-danger')} onClick={() => { try { setLifecycle(t.id, to!, reason, confirm); toast({ type: 'success', title: `${meta[to!].title} done` }); setTo(null); } catch (e) { setErr((e as Error).message); } }}>{to && meta[to].title}</button></>}>
        <div className="stack-sm">
          <Field label="Reason (audited, shown to Owner)" error={err && !reason.trim() ? err : undefined}><Textarea value={reason} maxLength={500} onChange={(e) => { setReason(e.target.value); setErr(undefined); }} /></Field>
          {to === 'purged' && <Field label={`Type “${t.name}” to confirm`} error={err && reason.trim() ? err : undefined}><Input value={confirm} onChange={(e) => { setConfirm(e.target.value); setErr(undefined); }} /></Field>}
          {err && reason.trim() && to !== 'purged' && <div className="alert alert-danger">{err}</div>}
        </div>
      </Modal>
    </div>
  );
}

function AuditTab({ t }: { t: Tenant }) {
  const db = useDb();
  const rows = db.audit.filter((a) => a.tenantId === t.id);
  return (
    <DataTable rows={rows} rowKey={(a) => a.id} exportName={`audit-${t.slug}`} search={(a) => `${a.action} ${a.detail}`}
      columns={[
        { key: 'at', header: 'When', sort: (a) => a.at, exportValue: (a) => a.at, render: (a) => <span className="small nowrap">{fmtDateTime(a.at)}</span> },
        { key: 'by', header: 'Admin', exportValue: (a) => db.admins.find((x) => x.id === a.adminId)?.name ?? 'System', render: (a) => db.admins.find((x) => x.id === a.adminId)?.name ?? 'System' },
        { key: 'action', header: 'Action', exportValue: (a) => a.action, render: (a) => <b className="small">{a.action}</b> },
        { key: 'detail', header: 'Detail', exportValue: (a) => a.detail, render: (a) => <span className="small">{a.detail}</span> },
      ]} initialSort={{ key: 'at', dir: 'desc' }} />
  );
}

