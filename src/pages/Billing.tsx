import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BadgeIndianRupee, Check, Copy, Download, Edit3, Palette, RefreshCw, Undo2 } from 'lucide-react';
import { getDb, useDb } from '../lib/store';
import { can, useAdmin } from '../lib/session';
import { ActionError, refundPayment, retryPayment, upsertRow } from '../lib/actions';
import { download, fmtDate, fmtDateTime, inr, uid } from '../lib/utils';
import { Badge, PageHeader, RouteTabs, RowMenu, Stat } from '../components/ui/Misc';
import { DataTable } from '../components/ui/DataTable';
import { FormDrawer } from '../components/ui/EntityForm';
import { Modal } from '../components/ui/Modal';
import { Field, Input, Textarea } from '../components/ui/Form';
import { useToast } from '../components/ui/Toast';
import { StatusBadge, SubBadge, label } from '../components/common';
import { mrrOf } from './Dashboard';
import type { Invoice, Payment, Plan, StoreTxn, Subscription } from '../lib/types';

type V = Record<string, unknown>;
const B2C_MODS = ['insurance', 'warranties', 'maintenance', 'qr', 'reports', 'health', 'savings'];
const B2B_MODS = ['assets', 'documents', 'renewals', 'tasks', 'custody', 'requests', 'maintenance', 'warranties', 'insurance', 'labels', 'compliance', 'finance', 'vendors', 'reports'];
const lim = (n: number | null) => (n === null ? 'Unlimited' : n.toLocaleString('en-IN'));

// ---------------------------------------------------------------- plans & entitlements (PRD §10.2, §10.8, §10.9)
export function PlansPage() {
  const db = useDb();
  const admin = useAdmin();
  const toast = useToast();
  const [edit, setEdit] = useState<{ plan?: Plan; copy?: boolean } | null>(null);
  const subs = (id: string) => db.subscriptions.filter((s) => s.planId === id && ['trialing', 'active', 'past_due', 'cancelled'].includes(s.status)).length;
  const editable = can(admin, 'plans');
  return (
    <>
      <PageHeader icon={<Palette size={20} />} title="Plans & entitlements" subtitle="Plans per country and account type: prices, trial, limits, modules and store product ids. Prices are indicative (PRD §10.2 “to decide”)."
        actions={editable && <button className="btn btn-primary btn-sm" onClick={() => setEdit({})}>New plan</button>} />
      {(['b2c', 'b2b'] as const).map((aud) => (
        <section key={aud} style={{ marginBottom: 22 }}>
          <h2 style={{ fontSize: '1rem', marginBottom: 10 }}>{aud === 'b2c' ? 'Family app (B2C) — subscription mandatory' : 'Business (B2B) — assigned by contract'}</h2>
          <div className="plan-grid">
            {db.plans.filter((p) => p.audience === aud).sort((a, b) => a.sort - b.sort).map((p) => (
              <div key={p.id} className={`card plan-card${p.active ? '' : ' off'}`}>
                <div className="row between"><b>{p.name}</b>{p.active ? <Badge tone="success">Active</Badge> : <Badge>Retired</Badge>}</div>
                <code className="xs">{p.code}</code>
                <div className="plan-price">{p.monthly ? <><b>{inr(p.monthly)}</b><span className="xs muted">/month</span> · <b>{inr(p.yearly)}</b><span className="xs muted">/year</span></> : <b>Custom pricing</b>}</div>
                <span className="xs muted">+ {p.gstPct}% GST · {p.trialDays}-day trial · {subs(p.id)} live subscriptions</span>
                <ul className="ent-list">
                  {aud === 'b2c' ? <li><Check size={12} /> {p.ent.maxMembers ? `Owner + ${p.ent.maxMembers} members` : 'Owner only'}</li> : <li><Check size={12} /> {lim(p.ent.maxUsers)} users · {lim(p.ent.maxBranches)} branches</li>}
                  <li><Check size={12} /> {lim(p.ent.maxAssets)} assets</li>
                  <li><Check size={12} /> {p.ent.storageMb >= 1024 ? `${Math.round(p.ent.storageMb / 1024)} GB` : `${p.ent.storageMb} MB`} storage · {p.ent.aiCaptures} AI captures/mo</li>
                  <li><Check size={12} /> Reminders: {p.ent.reminderChannels.join(', ')}</li>
                  <li><Check size={12} /> Sharing: {p.ent.externalShare} · Reports: {p.ent.reports}</li>
                  <li><Check size={12} /> {p.ent.modules.length} modules</li>
                </ul>
                {p.storeIds.google && <span className="xs muted">Play: <code>{p.storeIds.google}</code> · App Store: <code>{p.storeIds.apple}</code></span>}
                {editable && <div className="row" style={{ marginTop: 'auto', paddingTop: 10 }}><button className="btn btn-sm" onClick={() => setEdit({ plan: p })}><Edit3 size={13} /> Edit</button><button className="btn btn-sm btn-ghost" onClick={() => setEdit({ plan: p, copy: true })}><Copy size={13} /> Duplicate</button></div>}
              </div>
            ))}
          </div>
        </section>
      ))}
      <FormDrawer<V> open={!!edit} onClose={() => setEdit(null)} title={edit?.plan && !edit.copy ? `Edit ${edit.plan.name}` : 'New plan'}
        fields={[
          { key: 'name', label: 'Plan name', type: 'text', required: true, section: 'Plan' }, { key: 'code', label: 'Code', type: 'text', required: true, validate: (x) => (/^[a-z0-9_]+$/.test(String(x)) ? undefined : 'lower-case, digits, _') },
          { key: 'audience', label: 'Account type', type: 'select', required: true, options: [{ value: 'b2c', label: 'B2C family' }, { value: 'b2b', label: 'B2B company' }], disabled: !!edit?.plan && !edit.copy },
          { key: 'country', label: 'Country', type: 'select', required: true, options: db.countryPacks.map((c) => ({ value: c.code, label: c.name })) },
          { key: 'monthly', label: 'Price / month (₹, ex-GST)', type: 'currency', required: true, min: 0, section: 'Price', hint: '0 = custom / contract pricing' }, { key: 'yearly', label: 'Price / year (₹, ex-GST)', type: 'currency', required: true, min: 0, validate: (x, v) => (Number(v.monthly) > 0 && Number(x) >= Number(v.monthly) * 12 ? 'Yearly should be cheaper than 12 × monthly' : undefined) },
          { key: 'gstPct', label: 'GST %', type: 'number', required: true, min: 0 }, { key: 'trialDays', label: 'Trial days', type: 'number', required: true, min: 0 },
          { key: 'maxAssets', label: 'Max assets', type: 'number', min: 0, section: 'Limits (blank = unlimited)' }, { key: 'maxMembers', label: 'Max joined members (B2C)', type: 'number', min: 0, showIf: (v) => v.audience === 'b2c' },
          { key: 'maxUsers', label: 'Max users (B2B)', type: 'number', min: 1, showIf: (v) => v.audience === 'b2b' }, { key: 'maxBranches', label: 'Max branches (B2B)', type: 'number', min: 1, showIf: (v) => v.audience === 'b2b' },
          { key: 'storageGb', label: 'Storage (GB)', type: 'number', required: true, min: 1 }, { key: 'aiCaptures', label: 'AI captures / month', type: 'number', required: true, min: 0 },
          { key: 'modules', label: 'Modules', type: 'multiselect', required: true, options: (v) => (v.audience === 'b2b' ? B2B_MODS : B2C_MODS).map((m) => ({ value: m, label: label(m) })), section: 'Features' },
          { key: 'reminderChannels', label: 'Reminder channels', type: 'multiselect', required: true, options: ['push', 'whatsapp', 'email', 'sms'].map((m) => ({ value: m, label: label(m) })) },
          { key: 'externalShare', label: 'Sharing outside family / company', type: 'select', required: true, options: ['No', '7-day links', 'Any expiry'].map((x) => ({ value: x, label: x })) }, { key: 'reports', label: 'Reports', type: 'text', required: true },
          { key: 'apple', label: 'App Store product id', type: 'text', showIf: (v) => v.audience === 'b2c', section: 'Store products' }, { key: 'google', label: 'Play product id', type: 'text', showIf: (v) => v.audience === 'b2c' },
          { key: 'active', label: 'Active', type: 'checkbox', hint: 'Offered to new customers (existing subscribers keep it either way)' },
        ]}
        initial={edit?.plan ? { ...edit.plan, ...edit.plan.ent, storageGb: Math.round(edit.plan.ent.storageMb / 1024), ...edit.plan.storeIds, name: edit.copy ? `${edit.plan.name} (copy)` : edit.plan.name, code: edit.copy ? `${edit.plan.code}_copy` : edit.plan.code } : { audience: 'b2c', country: 'IN', gstPct: 18, trialDays: 14, storageGb: 5, aiCaptures: 10, modules: [], reminderChannels: ['push'], externalShare: 'No', reports: 'All core', active: true }}
        onSubmit={(v) => {
          const id = edit?.plan && !edit.copy ? edit.plan.id : uid('pl');
          if (getDb().plans.some((x) => x.id !== id && x.code === v.code)) throw new ActionError('Plan code already used');
          if (edit?.plan && !edit.copy && !v.active && subs(id)) toast({ type: 'info', title: 'Plan retired for new customers', message: `${subs(id)} existing subscriptions keep it until they change plan` });
          const n = (x: unknown) => (x === undefined || x === '' || x === null ? null : Number(x));
          const p: Plan = { id, code: String(v.code), name: String(v.name), audience: v.audience as 'b2c', country: String(v.country), monthly: Number(v.monthly), yearly: Number(v.yearly), gstPct: Number(v.gstPct), trialDays: Number(v.trialDays), sort: edit?.plan?.sort ?? 99, active: !!v.active,
            storeIds: { apple: (v.apple as string) || undefined, google: (v.google as string) || undefined },
            ent: { maxAssets: n(v.maxAssets), maxMembers: v.audience === 'b2c' ? n(v.maxMembers) ?? 0 : null, maxUsers: v.audience === 'b2b' ? n(v.maxUsers) : null, maxBranches: v.audience === 'b2b' ? n(v.maxBranches) : null, storageMb: Number(v.storageGb) * 1024, aiCaptures: Number(v.aiCaptures), modules: v.modules as string[], reminderChannels: v.reminderChannels as string[], externalShare: String(v.externalShare), reports: String(v.reports) } };
          upsertRow('plans', p, 'Plan', `${p.code}${edit?.plan && !edit.copy ? '' : ' (new)'}`);
          toast({ type: 'success', title: 'Plan saved', message: 'Limits apply to new checks immediately; downgrades never delete data' }); setEdit(null);
        }} />
    </>
  );
}

// ---------------------------------------------------------------- subscriptions / payments / invoices / store
export function BillingPage() {
  const { tab = 'subscriptions' } = useParams();
  const db = useDb();
  if (!['subscriptions', 'payments', 'invoices', 'store'].includes(tab)) return <Navigate to="/billing/subscriptions" replace />;
  const mrr = db.subscriptions.reduce((s, x) => s + mrrOf(db, x), 0);
  const failed = db.payments.filter((p) => p.status === 'failed').length;
  return (
    <>
      <PageHeader icon={<BadgeIndianRupee size={20} />} title="Subscriptions & payments" subtitle="One subscription record per workspace, whichever channel it came from (web gateway, App Store, Play or contract)." />
      <div className="stats">
        <Stat icon={<BadgeIndianRupee size={18} />} label="MRR (ex-GST)" value={inr(mrr, { compact: true })} sub={`ARR ${inr(mrr * 12, { compact: true })}`} />
        <Stat icon={<RefreshCw size={18} />} label="Trialing" value={db.subscriptions.filter((s) => s.status === 'trialing').length} tone="info" />
        <Stat icon={<RefreshCw size={18} />} label="Past due" value={db.subscriptions.filter((s) => s.status === 'past_due').length} tone="warn" />
        <Stat icon={<Undo2 size={18} />} label="Failed payments" value={failed} tone={failed ? 'danger' : 'neutral'} />
      </div>
      <RouteTabs tabs={[
        { to: '/billing/subscriptions', label: 'Subscriptions', count: db.subscriptions.length }, { to: '/billing/payments', label: 'Payments & refunds', count: db.payments.length },
        { to: '/billing/invoices', label: 'Invoices', count: db.invoices.length }, { to: '/billing/store', label: 'Store transactions', count: db.store.length },
      ]} />
      {tab === 'subscriptions' && <Subs />}
      {tab === 'payments' && <Payments />}
      {tab === 'invoices' && <Invoices />}
      {tab === 'store' && <Store />}
    </>
  );
}

function Subs() {
  const db = useDb();
  const nav = useNavigate();
  const tn = (id: string) => db.tenants.find((t) => t.id === id);
  const pn = (id: string) => db.plans.find((p) => p.id === id);
  return (
    <DataTable<Subscription> rows={db.subscriptions} rowKey={(s) => s.id} onRowClick={(s) => nav(`/tenants/${s.tenantId}/billing`)} exportName="subscriptions" initialSort={{ key: 'end', dir: 'asc' }}
      search={(s) => `${tn(s.tenantId)?.name} ${tn(s.tenantId)?.ownerName} ${pn(s.planId)?.name}`}
      filters={[
        { key: 'status', label: 'Status', options: ['trialing', 'active', 'past_due', 'cancelled', 'expired'].map((x) => ({ value: x, label: label(x) })), test: (s, v) => s.status === v },
        { key: 'channel', label: 'Channel', options: ['web', 'app_store', 'play_store', 'contract'].map((x) => ({ value: x, label: label(x) })), test: (s, v) => s.channel === v },
        { key: 'plan', label: 'Plan', options: db.plans.map((p) => ({ value: p.id, label: p.name })), test: (s, v) => s.planId === v },
      ]}
      columns={[
        { key: 'tenant', header: 'Workspace', sort: (s) => tn(s.tenantId)?.name ?? '', exportValue: (s) => tn(s.tenantId)?.name, render: (s) => <div><div className="cell-main">{tn(s.tenantId)?.name}</div><div className="cell-sub">{tn(s.tenantId)?.ownerName}</div></div> },
        { key: 'plan', header: 'Plan', exportValue: (s) => pn(s.planId)?.name, render: (s) => <div><div>{pn(s.planId)?.name}</div><div className="cell-sub">{s.cycle}{s.seats ? ` · ${s.seats} seats` : ''}</div></div> },
        { key: 'channel', header: 'Channel', exportValue: (s) => s.channel, render: (s) => <Badge>{label(s.channel)}</Badge> },
        { key: 'status', header: 'Status', exportValue: (s) => s.status, render: (s) => <SubBadge s={s.status} /> },
        { key: 'mrr', header: 'MRR', className: 'num', sort: (s) => mrrOf(db, s), exportValue: (s) => Math.round(mrrOf(db, s)), render: (s) => inr(mrrOf(db, s)) },
        { key: 'end', header: 'Renews / ends', sort: (s) => s.periodEnd, exportValue: (s) => s.periodEnd, render: (s) => <div><div className="small">{fmtDate(s.periodEnd)}</div><div className="cell-sub">{s.status === 'trialing' ? 'trial ends' : s.autoRenew ? 'auto-renew' : 'no renewal'}</div></div> },
      ]} />
  );
}

function Payments() {
  const db = useDb();
  const admin = useAdmin();
  const toast = useToast();
  const [params] = useSearchParams();
  const [ref, setRef] = useState<Payment | null>(null);
  const [amt, setAmt] = useState('');
  const [why, setWhy] = useState('');
  const [err, setErr] = useState<string>();
  const tn = (id: string) => db.tenants.find((t) => t.id === id)?.name ?? '—';
  const canRefund = can(admin, 'refunds');
  return (
    <>
      <DataTable<Payment> rows={db.payments} rowKey={(p) => p.id} exportName="payments" initialSort={{ key: 'at', dir: 'desc' }} initialQuery={params.get('q') ?? undefined}
        search={(p) => `${p.no} ${p.gatewayRef} ${tn(p.tenantId)}`}
        filters={[
          { key: 'status', label: 'Status', options: ['succeeded', 'failed', 'refunded', 'pending'].map((x) => ({ value: x, label: label(x) })), test: (p, v) => p.status === v },
          { key: 'method', label: 'Method', options: ['upi_autopay', 'card', 'netbanking'].map((x) => ({ value: x, label: label(x) })), test: (p, v) => p.method === v },
        ]}
        columns={[
          { key: 'no', header: 'Payment', sort: (p) => p.no, exportValue: (p) => p.no, render: (p) => <div><div className="cell-main">{p.no}</div><div className="cell-sub"><code>{p.gatewayRef}</code></div></div> },
          { key: 'tenant', header: 'Workspace', sort: (p) => tn(p.tenantId), exportValue: (p) => tn(p.tenantId), render: (p) => <Link to={`/tenants/${p.tenantId}/billing`} onClick={(e) => e.stopPropagation()}>{tn(p.tenantId)}</Link> },
          { key: 'amt', header: 'Amount (incl. GST)', className: 'num', sort: (p) => p.amount, exportValue: (p) => p.amount, render: (p) => inr(p.amount) },
          { key: 'method', header: 'Method', exportValue: (p) => p.method, render: (p) => <span className="small">{label(p.method)}</span> },
          { key: 'status', header: 'Status', exportValue: (p) => p.status, render: (p) => <div><StatusBadge s={p.status} />{p.failureReason && <div className="cell-sub">{p.failureReason}</div>}{p.refund && <div className="cell-sub">Refunded {inr(p.refund.amount)} · {p.refund.reason}</div>}</div> },
          { key: 'at', header: 'Date', sort: (p) => p.at, exportValue: (p) => p.at, render: (p) => <span className="small nowrap">{fmtDateTime(p.at)}</span> },
          { key: 'm', header: '', className: 'actions', render: (p) => <RowMenu items={[
            { label: 'Refund…', icon: <Undo2 size={14} />, hidden: p.status !== 'succeeded' || !canRefund, onClick: () => { setRef(p); setAmt(String(p.amount)); setWhy(''); setErr(undefined); } },
            { label: 'Retry charge', icon: <RefreshCw size={14} />, hidden: p.status !== 'failed' || !can(admin, 'billing') || db.payments.some((x) => x.subscriptionId === p.subscriptionId && x.status === 'succeeded' && x.at > p.at), onClick: () => { retryPayment(p.id); toast({ type: 'success', title: 'Charge succeeded', message: 'Subscription active; invoice issued' }); } },
          ]} /> },
        ]} />
      {!canRefund && <p className="xs muted" style={{ marginTop: 8 }}>Refunds need a Super admin.</p>}
      <Modal open={!!ref} onClose={() => setRef(null)} title={`Refund ${ref?.no}`} subtitle={ref ? `${tn(ref.tenantId)} · paid ${inr(ref.amount)} by ${label(ref.method)}` : ''} size="sm"
        footer={<><button className="btn" onClick={() => setRef(null)}>Cancel</button><button className="btn btn-danger" onClick={() => { try { refundPayment(ref!.id, Number(amt), why); toast({ type: 'success', title: 'Refund issued', message: 'Credit note created; gateway refund in 5–7 working days' }); setRef(null); } catch (e) { setErr((e as Error).message); } }}>Refund</button></>}>
        <div className="stack-sm">
          <Field label="Amount (₹, incl. GST)"><Input inputMode="decimal" maxLength={12} value={amt} onChange={(e) => { const c = e.target.value.replace(/[^\d.]/g, ''); const [i, ...r] = c.split('.'); setAmt(r.length ? `${i}.${r.join('').slice(0, 2)}` : i); setErr(undefined); }} /></Field>
          <Field label="Reason"><Textarea value={why} maxLength={500} onChange={(e) => { setWhy(e.target.value); setErr(undefined); }} placeholder="e.g. Duplicate charge" /></Field>
          {err && <div className="alert alert-danger">{err}</div>}
          <p className="xs muted">Refund policy is an open point in the PRD (§10.7) — this follows a full / partial refund with a GST credit note.</p>
        </div>
      </Modal>
    </>
  );
}

function Invoices() {
  const db = useDb();
  const tn = (id: string) => db.tenants.find((t) => t.id === id);
  const pdf = (i: Invoice) => download(`${i.no.replace(/\//g, '-')}.txt`, [`MYNAGES TECHNOLOGIES PVT LTD`, `GSTIN 27AAMCM1234A1Z9 · Pune, Maharashtra`, ``, `${i.status === 'credit_note' ? 'CREDIT NOTE' : 'TAX INVOICE'} ${i.no}`, `Date: ${fmtDate(i.date)}`, `Bill to: ${tn(i.tenantId)?.name}${i.gstin ? ` · GSTIN ${i.gstin}` : ''}`, ``, ...i.lines.map((l) => `${l.text}  ₹${l.amount.toLocaleString('en-IN')}`), `GST 18%  ₹${i.gst.toLocaleString('en-IN')}`, `TOTAL  ₹${(i.amount + i.gst).toLocaleString('en-IN')}`].join('\n'), 'text/plain');
  return (
    <DataTable<Invoice> rows={db.invoices} rowKey={(i) => i.id} exportName="invoices" initialSort={{ key: 'date', dir: 'desc' }} search={(i) => `${i.no} ${tn(i.tenantId)?.name} ${i.gstin ?? ''}`}
      filters={[{ key: 'status', label: 'Type', options: [{ value: 'paid', label: 'Invoice' }, { value: 'credit_note', label: 'Credit note' }], test: (i, v) => i.status === v }]}
      columns={[
        { key: 'no', header: 'Number', sort: (i) => i.no, exportValue: (i) => i.no, render: (i) => <b className="small">{i.no}</b> },
        { key: 'tenant', header: 'Billed to', exportValue: (i) => tn(i.tenantId)?.name, render: (i) => <div><div>{tn(i.tenantId)?.name}</div>{i.gstin && <div className="cell-sub">GSTIN {i.gstin}</div>}</div> },
        { key: 'line', header: 'For', exportValue: (i) => i.lines[0]?.text, render: (i) => <span className="small">{i.lines[0]?.text}</span> },
        { key: 'amt', header: 'Taxable', className: 'num', sort: (i) => i.amount, exportValue: (i) => i.amount, render: (i) => inr(i.amount) },
        { key: 'gst', header: 'GST', className: 'num', exportValue: (i) => i.gst, render: (i) => inr(i.gst) },
        { key: 'total', header: 'Total', className: 'num', sort: (i) => i.amount + i.gst, exportValue: (i) => i.amount + i.gst, render: (i) => <b>{inr(i.amount + i.gst)}</b> },
        { key: 'date', header: 'Date', sort: (i) => i.date, exportValue: (i) => i.date, render: (i) => fmtDate(i.date) },
        { key: 'st', header: '', render: (i) => <StatusBadge s={i.status} text={i.status === 'credit_note' ? 'Credit note' : 'Paid'} /> },
        { key: 'dl', header: '', className: 'actions', render: (i) => <button className="btn btn-ghost btn-xs btn-icon" aria-label={`Download ${i.no}`} onClick={(e) => { e.stopPropagation(); pdf(i); }}><Download size={14} /></button> },
      ]} />
  );
}

function Store() {
  const db = useDb();
  const tn = (id: string) => db.tenants.find((t) => t.id === id)?.name ?? '—';
  return (
    <>
      <DataTable<StoreTxn> rows={db.store} rowKey={(s) => s.id} exportName="store-transactions" search={(s) => `${tn(s.tenantId)} ${s.originalTxnId} ${s.productId}`}
        filters={[{ key: 'store', label: 'Store', options: [{ value: 'app_store', label: 'App Store' }, { value: 'play_store', label: 'Google Play' }], test: (s, v) => s.store === v }, { key: 'status', label: 'Status', options: ['active', 'in_grace', 'expired', 'refunded', 'revoked'].map((x) => ({ value: x, label: label(x) })), test: (s, v) => s.status === v }]}
        columns={[
          { key: 'tenant', header: 'Workspace', exportValue: (s) => tn(s.tenantId), render: (s) => <Link to={`/tenants/${s.tenantId}/billing`}>{tn(s.tenantId)}</Link> },
          { key: 'store', header: 'Store', exportValue: (s) => s.store, render: (s) => <Badge>{s.store === 'app_store' ? 'App Store' : 'Google Play'}</Badge> },
          { key: 'prod', header: 'Product', exportValue: (s) => s.productId, render: (s) => <code className="xs">{s.productId}</code> },
          { key: 'txn', header: 'Original transaction', exportValue: (s) => s.originalTxnId, render: (s) => <code className="xs">{s.originalTxnId}</code> },
          { key: 'status', header: 'Status', exportValue: (s) => s.status, render: (s) => <div><StatusBadge s={s.status} /><div className="cell-sub">{s.autoRenew ? 'auto-renew on' : 'auto-renew off'}</div></div> },
          { key: 'exp', header: 'Expires', sort: (s) => s.expiresAt, exportValue: (s) => s.expiresAt, render: (s) => fmtDate(s.expiresAt) },
          { key: 'ev', header: 'Last server notification', exportValue: (s) => s.lastEvent, render: (s) => <span className="xs">{s.lastEvent}<br />{fmtDateTime(s.at)}</span> },
        ]} />
      <p className="xs muted" style={{ marginTop: 8 }}>Read-only: verified from App Store Server Notifications and Google Real-time Developer Notifications. Refunds happen in the stores.</p>
    </>
  );
}
