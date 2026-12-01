import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Inbox, KeyRound, LifeBuoy, Mail, MessageSquare, PlayCircle, RefreshCw, Send, ShieldCheck, StickyNote, UserPlus, XCircle } from 'lucide-react';
import { useDb } from '../lib/store';
import { can, useAdmin } from '../lib/session';
import {
  advancePrivacy, provisionSignup, replyEnquiry, replyTicket, requestAccess, resendSignupOtp, revokeAccess, setConsent, setSignupStatus, updateEnquiry, updateTicket,
} from '../lib/actions';
import { cx, daysUntil, download, fmtDate, fmtDateTime, timeAgo } from '../lib/utils';
import { Badge, KV, PageHeader, RowMenu, Stat } from '../components/ui/Misc';
import { DataTable } from '../components/ui/DataTable';
import { Drawer, Modal } from '../components/ui/Modal';
import { FormDrawer } from '../components/ui/EntityForm';
import { Field, Select, Textarea } from '../components/ui/Form';
import { useToast } from '../components/ui/Toast';
import { DueBadge, StatusBadge, label } from '../components/common';
import type { Message, PrivacyRequest, SignupRequest, SupportGrant } from '../lib/types';

// ---------------------------------------------------------------- sign-up requests
export function SignupsPage() {
  const db = useDb();
  const toast = useToast();
  const [params] = useSearchParams();
  const [view, setView] = useState<SignupRequest | null>(null);
  const [reject, setReject] = useState<SignupRequest | null>(null);
  const [why, setWhy] = useState('');
  const plan = (id?: string) => db.plans.find((p) => p.id === id)?.name;
  return (
    <>
      <PageHeader icon={<UserPlus size={20} />} title="Sign-up requests" subtitle="From the microsite. Business sign-ups are provisioned here; families are created automatically after OTP and payment." />
      <div className="stats">
        {(['pending', 'verified', 'provisioning', 'completed', 'failed', 'expired'] as const).map((s) => <Stat key={s} icon={<UserPlus size={18} />} label={label(s)} value={db.signups.filter((x) => x.status === s).length} tone={s === 'failed' ? 'danger' : s === 'verified' ? 'warn' : 'neutral'} />)}
      </div>
      <DataTable<SignupRequest>
        rows={db.signups} rowKey={(s) => s.id} onRowClick={setView} exportName="signups" initialQuery={params.get('q') ?? undefined} initialSort={{ key: 'at', dir: 'desc' }}
        search={(s) => [s.name, s.organisation, s.email, s.mobile, s.city].join(' ')}
        filters={[
          { key: 'type', label: 'Type', options: [{ value: 'individual', label: 'Individual' }, { value: 'business', label: 'Business' }], test: (s, v) => s.accountType === v },
          { key: 'status', label: 'Status', options: ['pending', 'verified', 'provisioning', 'completed', 'failed', 'expired'].map((x) => ({ value: x, label: label(x) })), test: (s, v) => s.status === v },
        ]}
        columns={[
          { key: 'who', header: 'Applicant', sort: (s) => s.organisation ?? s.name, exportValue: (s) => s.organisation ?? s.name, render: (s) => <div><div className="cell-main">{s.organisation ?? s.name}</div><div className="cell-sub">{s.organisation ? `${s.name} · ` : ''}{s.email}</div></div> },
          { key: 'type', header: 'Type', exportValue: (s) => s.accountType, render: (s) => <Badge tone={s.accountType === 'business' ? 'brand' : 'neutral'}>{s.accountType}</Badge> },
          { key: 'verify', header: 'Verified', exportValue: (s) => `${s.emailVerified ? 'email' : ''} ${s.mobileVerified ? 'mobile' : ''}`, render: (s) => <span className="xs">{s.emailVerified ? '✓ email' : '✗ email'} · {s.mobileVerified ? '✓ mobile' : '✗ mobile'}</span> },
          { key: 'captcha', header: 'Captcha', className: 'num', sort: (s) => s.captcha, exportValue: (s) => s.captcha, render: (s) => <span className={cx('small', s.captcha < 0.5 && 'text-danger')}>{s.captcha.toFixed(2)}</span> },
          { key: 'plan', header: 'Plan / industry', exportValue: (s) => plan(s.planId) ?? s.industry, render: (s) => <span className="small">{plan(s.planId) ?? s.industry ?? '—'}</span> },
          { key: 'status', header: 'Status', exportValue: (s) => s.status, render: (s) => <StatusBadge s={s.status} /> },
          { key: 'at', header: 'Received', sort: (s) => s.createdAt, exportValue: (s) => s.createdAt, render: (s) => <span className="small">{timeAgo(s.createdAt)}</span> },
          { key: 'm', header: '', className: 'actions', render: (s) => <RowMenu items={[
            { label: 'Provision workspace', icon: <PlayCircle size={14} />, hidden: s.status !== 'verified', onClick: () => { provisionSignup(s.id); toast({ type: 'success', title: 'Provisioning started', message: 'Open Business workspaces to watch the steps' }); } },
            { label: 'Open tenant', icon: <CheckCircle2 size={14} />, hidden: !s.tenantId, onClick: () => window.location.assign(`${import.meta.env.BASE_URL}tenants/${s.tenantId}/provisioning`) },
            { label: 'Resend verification OTP', icon: <RefreshCw size={14} />, hidden: !(s.status === 'pending' || s.status === 'expired'), onClick: () => { resendSignupOtp(s.id); toast({ type: 'success', title: 'OTP re-sent', message: s.email }); } },
            { label: 'Reject (spam / duplicate)', icon: <XCircle size={14} />, danger: true, hidden: !['pending', 'verified'].includes(s.status), onClick: () => { setReject(s); setWhy(''); } },
          ]} /> },
        ]}
      />
      <Drawer open={!!view} onClose={() => setView(null)} title={view?.organisation ?? view?.name ?? ''} icon={<UserPlus size={18} />}>
        {view && (() => { const s = db.signups.find((x) => x.id === view.id)!; return (
          <div className="stack">
            <KV rows={[['Status', <StatusBadge s={s.status} />], ['Account type', s.accountType], ['Name', s.name], ['Organisation', s.organisation], ['Industry', s.industry], ['Email', `${s.email} ${s.emailVerified ? '✓' : '(not verified)'}`], ['Mobile', `+91 ${s.mobile} ${s.mobileVerified ? '✓' : '(not verified)'}`], ['City', s.city], ['Plan', plan(s.planId)], ['Captcha score', s.captcha.toFixed(2)], ['Received', fmtDateTime(s.createdAt)], ['Expires', fmtDateTime(s.expiresAt)], ['Note', s.error]]} />
            {s.captcha < 0.5 && <div className="alert alert-warning">Low captcha score — likely a bot.</div>}
            <div className="row-wrap">
              {s.status === 'verified' && <button className="btn btn-primary btn-sm" onClick={() => { provisionSignup(s.id); toast({ type: 'success', title: 'Provisioning started' }); }}><PlayCircle size={14} /> Provision workspace</button>}
              {s.tenantId && <Link className="btn btn-sm" to={`/tenants/${s.tenantId}${s.accountType === 'business' ? '/provisioning' : ''}`} onClick={() => setView(null)}>Open tenant</Link>}
            </div>
            {s.accountType === 'business' && <p className="xs muted">Business workspaces get their own database: create → migrate → load industry template → create Owner → route subdomain.</p>}
          </div>
        ); })()}
      </Drawer>
      <Modal open={!!reject} onClose={() => setReject(null)} title="Reject sign-up?" size="sm" footer={<><button className="btn" onClick={() => setReject(null)}>Cancel</button><button className="btn btn-danger" disabled={!why.trim()} onClick={() => { setSignupStatus(reject!.id, 'expired', `Rejected: ${why}`); toast({ type: 'success', title: 'Sign-up rejected' }); setReject(null); }}>Reject</button></>}>
        <Field label="Reason (audited)"><Textarea value={why} maxLength={500} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. Disposable email, captcha 0.12" /></Field>
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- support access
function useTick(ms = 30_000) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((x) => x + 1), ms); return () => clearInterval(t); }, [ms]);
}
export function grantState(g: SupportGrant) {
  const n = new Date().toISOString();
  if (g.revokedAt) return 'ended';
  if (g.consent === 'declined') return 'declined';
  if (g.expiresAt <= n) return 'expired';
  if (g.consent === 'pending') return 'awaiting consent';
  return 'active';
}
export function SupportAccessPage() {
  const db = useDb();
  const admin = useAdmin();
  const toast = useToast();
  const [req, setReq] = useState(false);
  useTick();
  const left = (g: SupportGrant) => { const m = Math.max(0, Math.round((new Date(g.expiresAt).getTime() - Date.now()) / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} m` : `${m} m`; };
  const tone = (s: string) => (s === 'active' ? 'success' : s === 'awaiting consent' ? 'warning' : s === 'declined' ? 'danger' : 'neutral');
  return (
    <>
      <PageHeader icon={<KeyRound size={20} />} title="Support access" subtitle="Time-boxed access to one workspace, with a reason and the Owner’s consent. Maximum 24 hours; every view is logged."
        actions={<button className="btn btn-primary btn-sm" onClick={() => setReq(true)}><KeyRound size={14} /> Request access</button>} />
      <DataTable<SupportGrant>
        rows={db.grants} rowKey={(g) => g.id} initialSort={{ key: 'at', dir: 'desc' }} exportName="support-access"
        search={(g) => `${db.tenants.find((t) => t.id === g.tenantId)?.name} ${g.reason}`}
        filters={[{ key: 's', label: 'State', options: ['active', 'awaiting consent', 'declined', 'expired', 'ended'].map((x) => ({ value: x, label: label(x) })), test: (g, v) => grantState(g) === v }]}
        columns={[
          { key: 'tenant', header: 'Workspace', exportValue: (g) => db.tenants.find((t) => t.id === g.tenantId)?.name, render: (g) => <Link to={`/tenants/${g.tenantId}/support`}>{db.tenants.find((t) => t.id === g.tenantId)?.name}</Link> },
          { key: 'admin', header: 'Admin', exportValue: (g) => db.admins.find((a) => a.id === g.adminId)?.name, render: (g) => db.admins.find((a) => a.id === g.adminId)?.name },
          { key: 'reason', header: 'Reason', exportValue: (g) => g.reason, render: (g) => <div><div className="small">{g.reason}</div>{g.ticketId && <div className="cell-sub">{db.tickets.find((t) => t.id === g.ticketId)?.no}</div>}</div> },
          { key: 'window', header: 'Window', exportValue: (g) => `${g.startsAt} → ${g.expiresAt}`, render: (g) => <span className="xs">{fmtDateTime(g.startsAt)} →<br />{fmtDateTime(g.expiresAt)}</span> },
          { key: 'state', header: 'State', exportValue: (g) => grantState(g), render: (g) => { const s = grantState(g); return <div><Badge tone={tone(s)}>{label(s)}</Badge>{s === 'active' && <div className="cell-sub">{left(g)} left</div>}</div>; } },
          { key: 'at', header: 'Requested', sort: (g) => g.createdAt, render: (g) => <span className="small">{timeAgo(g.createdAt)}</span> },
          { key: 'm', header: '', className: 'actions', render: (g) => { const s = grantState(g); return <RowMenu items={[
            { label: 'Simulate Owner consent', icon: <CheckCircle2 size={14} />, hidden: s !== 'awaiting consent', onClick: () => { setConsent(g.id, 'given'); toast({ type: 'success', title: 'Owner gave consent', message: 'Access is active' }); } },
            { label: 'Simulate Owner decline', icon: <XCircle size={14} />, hidden: s !== 'awaiting consent', onClick: () => { setConsent(g.id, 'declined'); toast({ type: 'info', title: 'Owner declined' }); } },
            { label: s === 'active' ? 'End access now' : 'Withdraw request', icon: <XCircle size={14} />, danger: true, hidden: !(s === 'active' || s === 'awaiting consent') || (g.adminId !== admin?.id && admin?.role !== 'super_admin'), onClick: () => { revokeAccess(g.id); toast({ type: 'success', title: 'Access ended' }); } },
          ]} />; } },
        ]}
      />
      <FormDrawer<Record<string, unknown>> open={req} onClose={() => setReq(false)} title="Request support access"
        fields={[
          { key: 'tenantId', label: 'Workspace', type: 'select', required: true, full: true, options: db.tenants.filter((t) => t.lifecycle === 'active' || t.lifecycle === 'suspended').map((t) => ({ value: t.id, label: `${t.name} (${t.type})` })) },
          { key: 'ticketId', label: 'Related ticket', type: 'select', full: true, options: (v) => db.tickets.filter((t) => t.tenantId === v.tenantId).map((t) => ({ value: t.id, label: `${t.no} · ${t.subject}` })), emptyLabel: 'None' },
          { key: 'hours', label: 'Duration (hours)', type: 'number', required: true, min: 1, hint: 'Maximum 24 hours' },
          { key: 'reason', label: 'Reason (shown to the Owner)', type: 'textarea', required: true },
        ]}
        initial={{ hours: 4 }}
        onSubmit={(v) => { requestAccess(String(v.tenantId), String(v.reason), Number(v.hours), (v.ticketId as string) || undefined); toast({ type: 'success', title: 'Consent request sent to the Owner' }); setReq(false); }} />
    </>
  );
}

// ---------------------------------------------------------------- shared thread view
function Thread({ items, who }: { items: Message[]; who: string }) {
  const db = useDb();
  if (!items.length) return <p className="small muted">No replies yet.</p>;
  return (
    <div className="thread">
      {items.map((m) => (
        <div key={m.id} className={cx('msg', m.by === 'customer' ? 'cust' : 'agent', m.internal && 'note')}>
          <span className="xs muted">{m.by === 'customer' ? who : db.admins.find((a) => a.id === m.by)?.name ?? 'Admin'}{m.internal ? ' · internal note' : ''} · {fmtDateTime(m.at)}</span>
          <p className="small">{m.text}</p>
        </div>
      ))}
    </div>
  );
}
function ReplyBox({ onSend, templates }: { onSend: (t: string, internal: boolean) => void; templates: string[] }) {
  const [t, setT] = useState('');
  const [err, setErr] = useState<string>();
  const send = (internal: boolean) => { if (!t.trim()) { setErr('Write something first'); return; } onSend(t, internal); setT(''); };
  return (
    <div className="stack-sm">
      <Field label="Reply" error={err}><Textarea value={t} maxLength={2000} invalid={!!err} onChange={(e) => { setT(e.target.value); setErr(undefined); }} placeholder="Type a reply…" /></Field>
      <div className="row-wrap">
        <Select style={{ width: 'auto', height: 32, fontSize: '0.8rem' }} value="" onChange={(e) => e.target.value && setT(e.target.value)} aria-label="Insert template"><option value="">Insert template…</option>{templates.map((x) => <option key={x} value={x}>{x.slice(0, 50)}…</option>)}</Select>
        <span className="grow" />
        <button className="btn btn-sm" onClick={() => send(true)}><StickyNote size={14} /> Internal note</button>
        <button className="btn btn-primary btn-sm" onClick={() => send(false)}><Send size={14} /> Send reply</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- enquiries (ADM-12)
export function EnquiriesPage() {
  const db = useDb();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const openId = params.get('id');
  const e = db.enquiries.find((x) => x.id === openId);
  const admins = db.admins.filter((a) => a.status === 'active');
  return (
    <>
      <PageHeader icon={<Inbox size={20} />} title="Enquiry inbox" subtitle="Contact-us enquiries from the microsite. Replies go out by email; the first reply acknowledges the enquiry." />
      <DataTable
        rows={db.enquiries} rowKey={(x) => x.id} onRowClick={(x) => setParams({ id: x.id })} exportName="enquiries" initialSort={{ key: 'at', dir: 'desc' }}
        search={(x) => [x.no, x.name, x.email, x.organisation, x.message].join(' ')}
        filters={[
          { key: 'status', label: 'Status', options: ['new', 'in_progress', 'closed'].map((s) => ({ value: s, label: label(s) })), test: (x, v) => x.status === v },
          { key: 'type', label: 'Type', options: ['sales', 'support', 'partnership', 'other'].map((s) => ({ value: s, label: label(s) })), test: (x, v) => x.type === v },
          { key: 'as', label: 'From', options: [{ value: 'individual', label: 'Individual' }, { value: 'business', label: 'Business' }], test: (x, v) => x.as === v },
        ]}
        columns={[
          { key: 'no', header: 'No.', sort: (x) => x.no, exportValue: (x) => x.no, render: (x) => <b className="small">{x.no}</b> },
          { key: 'from', header: 'From', exportValue: (x) => x.name, render: (x) => <div><div className="cell-main">{x.name}</div><div className="cell-sub">{x.organisation ?? x.email}</div></div> },
          { key: 'type', header: 'Type', exportValue: (x) => x.type, render: (x) => <Badge>{label(x.type)}</Badge> },
          { key: 'msg', header: 'Message', exportValue: (x) => x.message, render: (x) => <span className="small clamp2">{x.message}</span> },
          { key: 'owner', header: 'Assignee', exportValue: (x) => db.admins.find((a) => a.id === x.assigneeId)?.name, render: (x) => <span className="small">{db.admins.find((a) => a.id === x.assigneeId)?.name ?? '—'}</span> },
          { key: 'status', header: 'Status', exportValue: (x) => x.status, render: (x) => <StatusBadge s={x.status} /> },
          { key: 'at', header: 'Received', sort: (x) => x.createdAt, exportValue: (x) => x.createdAt, render: (x) => <span className="small nowrap">{timeAgo(x.createdAt)}</span> },
        ]}
      />
      <Drawer open={!!e} onClose={() => setParams({})} title={e ? `${e.no} · ${e.name}` : ''} icon={<Mail size={18} />}>
        {e && (
          <div className="stack">
            <KV rows={[['From', `${e.name}${e.organisation ? ` · ${e.organisation}` : ''}`], ['Email', e.email], ['Mobile', `+91 ${e.mobile}`], ['Enquiring as', e.as], ['Type', label(e.type)], ['Page', e.sourcePage], ['Received', fmtDateTime(e.createdAt)], ['Acknowledged', e.acknowledgedAt ? fmtDateTime(e.acknowledgedAt) : 'Not yet']]} />
            <div className="card card-pad small">{e.message}</div>
            <div className="grid-2">
              <Field label="Status"><Select value={e.status} onChange={(x) => { updateEnquiry(e.id, { status: x.target.value as 'new' }); toast({ type: 'success', title: 'Status updated' }); }}>{['new', 'in_progress', 'closed'].map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select></Field>
              <Field label="Assignee"><Select value={e.assigneeId ?? ''} onChange={(x) => { updateEnquiry(e.id, { assigneeId: x.target.value || undefined }); toast({ type: 'success', title: 'Assigned' }); }}><option value="">Unassigned</option>{admins.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
            </div>
            <b className="small">Conversation</b>
            <Thread items={e.thread} who={e.name} />
            <ReplyBox onSend={(t, internal) => { replyEnquiry(e.id, t, internal); toast({ type: 'success', title: internal ? 'Note added' : 'Reply emailed', message: internal ? undefined : e.email }); }}
              templates={['Thanks for reaching out! Could we schedule a 30-minute demo this week? Please share a suitable time.', 'Thank you for your interest. Please find our pricing at mynages.com/pricing — happy to discuss a custom plan.', 'Sorry for the trouble. Please use Account recovery on the sign-in screen: verify your email, then your new mobile.']} />
          </div>
        )}
      </Drawer>
    </>
  );
}

// ---------------------------------------------------------------- tickets (P1)
export function TicketsPage() {
  const db = useDb();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const t = db.tickets.find((x) => x.id === params.get('id'));
  const tn = (id: string) => db.tenants.find((x) => x.id === id)?.name ?? '—';
  return (
    <>
      <PageHeader icon={<LifeBuoy size={20} />} title="Support tickets" subtitle="Feedback, bugs, questions and billing issues from both apps." />
      <DataTable
        rows={db.tickets} rowKey={(x) => x.id} onRowClick={(x) => setParams({ id: x.id })} exportName="tickets" initialSort={{ key: 'at', dir: 'desc' }}
        search={(x) => [x.no, x.subject, x.raisedBy, tn(x.tenantId)].join(' ')}
        filters={[
          { key: 'status', label: 'Status', options: ['open', 'in_progress', 'resolved', 'closed'].map((s) => ({ value: s, label: label(s) })), test: (x, v) => x.status === v },
          { key: 'priority', label: 'Priority', options: ['high', 'normal', 'low'].map((s) => ({ value: s, label: label(s) })), test: (x, v) => x.priority === v },
          { key: 'type', label: 'Type', options: ['feedback', 'bug', 'question', 'billing'].map((s) => ({ value: s, label: label(s) })), test: (x, v) => x.type === v },
          { key: 'app', label: 'App', options: [{ value: 'b2c', label: 'Family app' }, { value: 'b2b', label: 'Business app' }], test: (x, v) => x.app === v },
        ]}
        columns={[
          { key: 'no', header: 'No.', sort: (x) => x.no, exportValue: (x) => x.no, render: (x) => <b className="small">{x.no}</b> },
          { key: 'subject', header: 'Subject', exportValue: (x) => x.subject, render: (x) => <div><div className="cell-main">{x.subject}</div><div className="cell-sub">{x.raisedBy} · {tn(x.tenantId)}</div></div> },
          { key: 'type', header: 'Type', exportValue: (x) => x.type, render: (x) => <Badge>{label(x.type)}</Badge> },
          { key: 'pri', header: 'Priority', sort: (x) => ['low', 'normal', 'high'].indexOf(x.priority), exportValue: (x) => x.priority, render: (x) => <StatusBadge s={x.priority} /> },
          { key: 'owner', header: 'Assignee', exportValue: (x) => db.admins.find((a) => a.id === x.assigneeId)?.name, render: (x) => <span className="small">{db.admins.find((a) => a.id === x.assigneeId)?.name ?? '—'}</span> },
          { key: 'status', header: 'Status', exportValue: (x) => x.status, render: (x) => <StatusBadge s={x.status} /> },
          { key: 'at', header: 'Opened', sort: (x) => x.createdAt, exportValue: (x) => x.createdAt, render: (x) => <span className="small nowrap">{timeAgo(x.createdAt)}</span> },
        ]}
      />
      <Drawer open={!!t} onClose={() => setParams({})} title={t ? `${t.no} · ${t.subject}` : ''} icon={<MessageSquare size={18} />}>
        {t && (
          <div className="stack">
            <KV rows={[['Workspace', <Link to={`/tenants/${t.tenantId}/support`}>{tn(t.tenantId)}</Link>], ['Raised by', t.raisedBy], ['App', t.app === 'b2c' ? 'Family app' : 'Business app'], ['Type', label(t.type)], ['Opened', fmtDateTime(t.createdAt)], ['Closed', t.closedAt && fmtDateTime(t.closedAt)]]} />
            <div className="card card-pad small">{t.description}</div>
            <div className="grid-3">
              <Field label="Status"><Select value={t.status} onChange={(x) => { updateTicket(t.id, { status: x.target.value as 'open' }); toast({ type: 'success', title: 'Status updated' }); }}>{['open', 'in_progress', 'resolved', 'closed'].map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select></Field>
              <Field label="Priority"><Select value={t.priority} onChange={(x) => { updateTicket(t.id, { priority: x.target.value as 'low' }); toast({ type: 'success', title: 'Priority updated' }); }}>{['low', 'normal', 'high'].map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select></Field>
              <Field label="Assignee"><Select value={t.assigneeId ?? ''} onChange={(x) => { updateTicket(t.id, { assigneeId: x.target.value || undefined }); toast({ type: 'success', title: 'Assigned' }); }}><option value="">Unassigned</option>{db.admins.filter((a) => a.status === 'active').map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
            </div>
            <Link to="/support-access" className="link-btn xs"><KeyRound size={12} /> Need to look inside the workspace? Request support access</Link>
            <b className="small">Conversation</b>
            <Thread items={t.thread} who={t.raisedBy} />
            <ReplyBox onSend={(x, internal) => { replyTicket(t.id, x, internal); toast({ type: 'success', title: internal ? 'Note added' : 'Reply sent', message: internal ? undefined : 'In-app and by email' }); }}
              templates={['Thanks for reporting this. We are looking into it and will update you within 24 hours.', 'This is fixed now — please update the app and try again. Let us know if it still happens.', 'We have refunded the duplicate debit. It reaches your account in 5–7 working days.']} />
          </div>
        )}
      </Drawer>
    </>
  );
}

// ---------------------------------------------------------------- privacy requests (P1, DPDP)
export function PrivacyPage() {
  const db = useDb();
  const toast = useToast();
  const [rej, setRej] = useState<PrivacyRequest | null>(null);
  const [why, setWhy] = useState('');
  const step: Record<string, PrivacyRequest['status'] | undefined> = { received: 'verified', verified: 'in_progress', in_progress: 'completed' };
  const stepLabel: Record<string, string> = { verified: 'Mark identity verified (OTP)', in_progress: 'Start work', completed: 'Complete' };
  return (
    <>
      <PageHeader icon={<ShieldCheck size={20} />} title="Privacy requests" subtitle="Export, deletion and correction requests under the DPDP Act, tracked against their legal due date." />
      <DataTable<PrivacyRequest>
        rows={db.privacy} rowKey={(r) => r.id} exportName="privacy-requests" initialSort={{ key: 'due', dir: 'asc' }}
        search={(r) => [r.no, r.requester, r.contact, r.details].join(' ')}
        filters={[
          { key: 'status', label: 'Status', options: ['received', 'verified', 'in_progress', 'completed', 'rejected'].map((s) => ({ value: s, label: label(s) })), test: (r, v) => r.status === v },
          { key: 'type', label: 'Type', options: ['export', 'delete', 'correction', 'other'].map((s) => ({ value: s, label: label(s) })), test: (r, v) => r.type === v },
        ]}
        columns={[
          { key: 'no', header: 'No.', exportValue: (r) => r.no, render: (r) => <b className="small">{r.no}</b> },
          { key: 'who', header: 'Requester', exportValue: (r) => r.requester, render: (r) => <div><div className="cell-main">{r.requester}</div><div className="cell-sub">{r.contact}{r.tenantId ? ` · ${db.tenants.find((t) => t.id === r.tenantId)?.name}` : ''}</div></div> },
          { key: 'type', header: 'Type', exportValue: (r) => r.type, render: (r) => <Badge tone={r.type === 'delete' ? 'danger' : 'neutral'}>{label(r.type)}</Badge> },
          { key: 'details', header: 'Details', exportValue: (r) => r.details, render: (r) => <span className="small clamp2">{r.details}</span> },
          { key: 'status', header: 'Status', exportValue: (r) => r.status, render: (r) => <StatusBadge s={r.status} /> },
          { key: 'due', header: 'Due', sort: (r) => (r.status === 'completed' || r.status === 'rejected' ? 'z' : r.dueBy), exportValue: (r) => r.dueBy, render: (r) => <div><DueBadge due={r.dueBy} done={r.status === 'completed' || r.status === 'rejected'} /><div className="cell-sub">{fmtDate(r.dueBy)}</div></div> },
          { key: 'm', header: '', className: 'actions', render: (r) => <RowMenu items={[
            ...(step[r.status] ? [{ label: stepLabel[step[r.status]!], icon: <CheckCircle2 size={14} />, onClick: () => { advancePrivacy(r.id, step[r.status]!); if (step[r.status] === 'completed' && r.type === 'export') download(`${r.no}-data-export.json`, JSON.stringify({ request: r.no, requester: r.requester, generatedAt: new Date().toISOString(), note: 'Demo export' }, null, 2), 'application/json'); toast({ type: 'success', title: label(step[r.status]!), message: step[r.status] === 'completed' && r.type === 'delete' ? 'Workspace archived; purge after 30-day grace' : undefined }); } }] : []),
            { label: 'Reject', icon: <XCircle size={14} />, danger: true, hidden: r.status === 'completed' || r.status === 'rejected', onClick: () => { setRej(r); setWhy(''); } },
          ]} /> },
        ]}
      />
      <p className="xs muted" style={{ marginTop: 8 }}>Due dates come from the request record; the exact statutory period is to be confirmed by legal (PRD open point).</p>
      <Modal open={!!rej} onClose={() => setRej(null)} title={`Reject ${rej?.no}?`} size="sm" footer={<><button className="btn" onClick={() => setRej(null)}>Cancel</button><button className="btn btn-danger" onClick={() => { try { advancePrivacy(rej!.id, 'rejected', why); toast({ type: 'success', title: 'Rejected', message: 'Requester informed' }); setRej(null); } catch (e) { toast({ type: 'error', title: (e as Error).message }); } }}>Reject</button></>}>
        <Field label="Reason sent to the requester"><Textarea value={why} maxLength={500} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. Identity could not be verified" /></Field>
      </Modal>
    </>
  );
}

