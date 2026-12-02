import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, BadgeIndianRupee, Bell, Bot, Boxes, Building2, CheckCheck, ChevronDown, FlaskConical, Globe, Inbox, KeyRound, LayoutDashboard, LifeBuoy, ListTree, LogOut,
  Menu, Moon, Palette, RotateCcw, ScrollText, Search, ShieldCheck, Sun, UserCog, UserPlus, Users, Wrench, X, type LucideIcon,
} from 'lucide-react';
import { useDb, resetSample } from '../../lib/store';
import { can, ROLE_LABEL, signIn, signOut, useAdmin, type Area } from '../../lib/session';
import { markNotices, simulate } from '../../lib/actions';
import { cx, timeAgo } from '../../lib/utils';
import { Avatar } from '../ui/Misc';
import { Drawer } from '../ui/Modal';
import { useToast } from '../ui/Toast';
import { MynagesMark } from '../Logo';

interface NavItem { to: string; label: string; icon: LucideIcon; area: Area; badge?: number; tag?: string }

function useNav() {
  const db = useDb();
  const now = new Date().toISOString();
  const newEnq = db.enquiries.filter((e) => e.status === 'new').length;
  const openTk = db.tickets.filter((t) => t.status === 'open').length;
  const due = db.privacy.filter((p) => p.status !== 'completed' && p.status !== 'rejected').length;
  const signups = db.signups.filter((s) => s.status === 'verified' || s.status === 'failed').length;
  const consent = db.grants.filter((g) => g.consent === 'pending' && !g.revokedAt && g.expiresAt > now).length;
  const groups: { group?: string; items: NavItem[] }[] = [
    { items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, area: 'dashboard' }] },
    { group: 'Tenants', items: [
      { to: '/tenants/business', label: 'Business workspaces', icon: Building2, area: 'tenants' },
      { to: '/tenants/individual', label: 'Individual workspaces', icon: Users, area: 'tenants' },
      { to: '/signups', label: 'Sign-up requests', icon: UserPlus, area: 'signups', badge: signups || undefined },
      { to: '/support-access', label: 'Support access', icon: KeyRound, area: 'support_access', badge: consent || undefined },
    ] },
    { group: 'Customers', items: [
      { to: '/enquiries', label: 'Enquiry inbox', icon: Inbox, area: 'enquiries', badge: newEnq || undefined },
      { to: '/tickets', label: 'Support tickets', icon: LifeBuoy, area: 'tickets', badge: openTk || undefined },
      { to: '/privacy', label: 'Privacy requests', icon: ShieldCheck, area: 'privacy', badge: due || undefined },
    ] },
    { group: 'Content & catalogues', items: [
      { to: '/microsite', label: 'Microsite content', icon: Globe, area: 'microsite' },
      { to: '/catalogues', label: 'Catalogues', icon: Boxes, area: 'catalogues' },
      { to: '/masters', label: 'Masters', icon: ListTree, area: 'masters' },
      { to: '/ai-capture', label: 'AI capture settings', icon: Bot, area: 'ai', tag: 'P1' },
    ] },
    { group: 'Plans & billing', items: [
      { to: '/billing/plans', label: 'Plans & entitlements', icon: Palette, area: 'plans' },
      { to: '/billing/subscriptions', label: 'Subscriptions & payments', icon: BadgeIndianRupee, area: 'billing' },
    ] },
    { group: 'Platform', items: [
      { to: '/patches', label: 'Patch catalogue', icon: Wrench, area: 'patches', tag: 'P2' },
      { to: '/admins', label: 'Platform admins', icon: UserCog, area: 'admins' },
      { to: '/audit', label: 'Platform audit log', icon: ScrollText, area: 'audit' },
    ] },
  ];
  return groups;
}

function GlobalSearch() {
  const db = useDb();
  const admin = useAdmin();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ref.current?.querySelector('input')?.focus(); } };
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, []);
  const res = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    const out: { kind: string; label: string; sub: string; to: string }[] = [];
    if (can(admin, 'tenants')) db.tenants.forEach((x) => { if ([x.name, x.slug, x.ownerName, x.ownerEmail, x.ownerMobile, x.city].join(' ').toLowerCase().includes(t)) out.push({ kind: 'Tenant', label: x.name, sub: `${x.slug} · ${x.ownerName}`, to: `/tenants/${x.id}` }); });
    if (can(admin, 'tickets')) db.tickets.forEach((x) => { if ([x.no, x.subject, x.raisedBy].join(' ').toLowerCase().includes(t)) out.push({ kind: 'Ticket', label: `${x.no} · ${x.subject}`, sub: x.raisedBy, to: `/tickets?id=${x.id}` }); });
    if (can(admin, 'enquiries')) db.enquiries.forEach((x) => { if ([x.no, x.name, x.organisation, x.email].join(' ').toLowerCase().includes(t)) out.push({ kind: 'Enquiry', label: `${x.no} · ${x.name}`, sub: x.organisation ?? x.type, to: `/enquiries?id=${x.id}` }); });
    if (can(admin, 'billing')) db.payments.forEach((x) => { if (x.no.toLowerCase().includes(t) || x.gatewayRef.toLowerCase().includes(t)) out.push({ kind: 'Payment', label: x.no, sub: db.tenants.find((y) => y.id === x.tenantId)?.name ?? '', to: `/billing/payments?q=${x.no}` }); });
    if (can(admin, 'signups')) db.signups.forEach((x) => { if ([x.name, x.email, x.organisation, x.mobile].join(' ').toLowerCase().includes(t)) out.push({ kind: 'Sign-up', label: x.organisation ?? x.name, sub: `${x.email} · ${x.status}`, to: `/signups?q=${encodeURIComponent(x.email)}` }); });
    return out.slice(0, 12);
  }, [q, db, admin]);
  return (
    <div className="gsearch" ref={ref}>
      <Search size={16} />
      <input value={q} placeholder="Search tenants, owners, tickets, payments…  (Ctrl K)" aria-label="Global search" onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={(e) => { if (e.key === 'Enter' && res[0]) { nav(res[0].to); setOpen(false); setQ(''); } if (e.key === 'Escape') setOpen(false); }} />
      {open && q.trim().length >= 2 && (
        <div className="gsearch-pop">
          {res.length ? res.map((r, i) => <button key={r.to + i} onClick={() => { nav(r.to); setOpen(false); setQ(''); }}><span className="badge tone-neutral">{r.kind}</span><span className="grow ellipsis"><b>{r.label}</b><em>{r.sub}</em></span></button>) : <p className="muted small" style={{ padding: 14 }}>No results for “{q}”.</p>}
        </div>
      )}
    </div>
  );
}

function Notices() {
  const db = useDb();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false); document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [open]);
  const unread = db.notices.filter((n) => !n.read).length;
  return (
    <div className="pop-wrap" ref={ref}>
      <button className="btn btn-ghost btn-icon top-icon" aria-label={`Notifications, ${unread} unread`} onClick={() => setOpen(!open)}><Bell size={19} />{unread > 0 && <span className="bubble">{unread}</span>}</button>
      {open && (
        <div className="popover notif-pop">
          <div className="row between" style={{ padding: '12px 14px', borderBottom: '1px solid var(--line-2)' }}><b>Notifications</b><button className="link-btn xs" disabled={!unread} onClick={() => markNotices('all')}><CheckCheck size={13} /> Mark all read</button></div>
          <div className="notif-list">
            {db.notices.length === 0 && <p className="muted small" style={{ padding: 16 }}>Nothing new.</p>}
            {db.notices.slice(0, 25).map((n) => (
              <button key={n.id} className={cx('notif', !n.read && 'unread')} onClick={() => { markNotices([n.id]); setOpen(false); if (n.link) nav(n.link); }}>
                <span className={cx('dot', !n.read && 'on')} /><span className="grow"><span className="small">{n.text}</span><em className="xs muted">{timeAgo(n.at)}</em></span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu({ onDemo }: { onDemo: () => void }) {
  const a = useAdmin()!;
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false); document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [open]);
  return (
    <div className="pop-wrap" ref={ref}>
      <button className="user-btn" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Avatar name={a.name} />
        <span className="hide-sm" style={{ textAlign: 'left', lineHeight: 1.2 }}><b className="small">{a.name}</b><em className="xs muted" style={{ display: 'block', fontStyle: 'normal' }}>{ROLE_LABEL[a.role]}</em></span>
        <ChevronDown size={15} className="hide-sm" />
      </button>
      {open && (
        <div className="popover menu-pop">
          <div style={{ padding: '10px 12px' }}><b className="small">{a.email}</b><p className="xs muted">MFA {a.mfa ? 'enabled' : 'not set up'}</p></div>
          <hr />
          <button className="menu-item" onClick={() => { const n = !dark; document.documentElement.dataset.theme = n ? 'dark' : 'light'; try { localStorage.setItem('mynages.admin.theme', n ? 'dark' : 'light'); } catch { /* ignore */ } setDark(n); setOpen(false); }}>{dark ? <Sun size={15} /> : <Moon size={15} />} {dark ? 'Light' : 'Dark'} mode</button>
          <button className="menu-item" onClick={() => { setOpen(false); onDemo(); }}><FlaskConical size={15} /> Demo controls</button>
          <hr />
          <button className="menu-item danger" onClick={() => signOut()}><LogOut size={15} /> Sign out</button>
        </div>
      )}
    </div>
  );
}

function DemoPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const db = useDb();
  const me = useAdmin();
  const toast = useToast();
  const nav = useNavigate();
  const ev = (k: Parameters<typeof simulate>[0], t: string) => { simulate(k); toast({ type: 'success', title: t }); };
  return (
    <Drawer open={open} onClose={onClose} title="Demo controls" icon={<FlaskConical size={18} />}>
      <div className="stack">
        <p className="small muted">Mynages Admin Console prototype. Sign-in OTP <b>123456</b>, authenticator code <b>246810</b>. Data stays in this browser.</p>
        <b className="small">Switch admin (role-based menus)</b>
        <div className="demo-users">
          {db.admins.filter((a) => a.status === 'active').map((a) => (
            <button key={a.id} className={cx('demo-user', me?.id === a.id && 'on')} onClick={() => { signIn(a.id); onClose(); nav('/'); toast({ type: 'success', title: `Now ${a.name}`, message: ROLE_LABEL[a.role] }); }}>
              <Avatar name={a.name} size="sm" /><span className="grow" style={{ textAlign: 'left' }}><b className="small">{a.name}</b><em className="xs muted">{ROLE_LABEL[a.role]}</em></span>
            </button>
          ))}
        </div>
        <b className="small">Simulate events</b>
        <div className="grid-2">
          <button className="btn btn-sm" onClick={() => ev('signup', 'New business sign-up arrived')}>New sign-up</button>
          <button className="btn btn-sm" onClick={() => ev('enquiry', 'New enquiry from the microsite')}>New enquiry</button>
          <button className="btn btn-sm" onClick={() => ev('ticket', 'New support ticket')}>New ticket</button>
          <button className="btn btn-sm" onClick={() => ev('payment_fail', 'Renewal payment failed (Nair Family)')}>Payment fails</button>
          <button className="btn btn-sm" onClick={() => ev('sync', 'Nightly usage sync ran')}><Activity size={13} /> Nightly sync</button>
          <button className="btn btn-sm" onClick={() => { resetSample(); onClose(); nav('/'); toast({ type: 'success', title: 'Sample data restored' }); }}><RotateCcw size={13} /> Reset data</button>
        </div>
        <b className="small">Try this</b>
        <ol className="guide">
          <li>Sign-up requests → <b>Malhotra Textiles</b> → Provision → watch the steps run → open the new tenant.</li>
          <li>Business workspaces → <b>Greenfield Agro</b> → Provisioning → Retry (resumes from the failed step).</li>
          <li>Sahyadri Hospitals → Branding → edit draft → check contrast → Publish / Lock.</li>
          <li>Support access → request access to a family → simulate Owner consent → timer → End.</li>
          <li>Catalogues → Categories & subcategories → Car → Add a detail → Review & publish v5 to all families.</li>
          <li>Plans → edit Family price / limits; Subscriptions → refund a payment, retry a failed one.</li>
          <li>Switch to <b>Kavya</b> (content) — tenants and billing disappear from the menu.</li>
        </ol>
      </div>
    </Drawer>
  );
}

export function Shell() {
  const admin = useAdmin()!;
  const groups = useNav();
  const loc = useLocation();
  const [mobile, setMobile] = useState(false);
  const [demo, setDemo] = useState(false);
  useEffect(() => { setMobile(false); }, [loc.pathname]);
  return (
    <div className={cx('app', mobile && 'nav-open')}>
      <aside className="sidebar" aria-label="Main navigation">
        <div className="side-brand">
          <MynagesMark size={32} light />
          <div className="grow" style={{ minWidth: 0 }}><b style={{ display: 'block' }}>Mynages</b><span className="xs" style={{ opacity: 0.7 }}>Admin Console · internal</span></div>
          <button className="btn btn-ghost btn-icon side-close" onClick={() => setMobile(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <nav className="side-nav">
          {groups.map((g, gi) => {
            const items = g.items.filter((i) => can(admin, i.area));
            if (!items.length) return null;
            return (
              <div key={gi} className="side-group">
                {g.group && <span className="side-group-label">{g.group}</span>}
                {items.map((i) => (
                  <NavLink key={i.to} to={i.to} end={i.to === '/'} className={({ isActive }) => cx('side-link', isActive && 'active')}>
                    <i.icon size={17} /><span className="grow">{i.label}</span>
                    {i.tag && <span className="side-tag">{i.tag}</span>}
                    {i.badge ? <span className="side-badge">{i.badge}</span> : null}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="side-foot">
          <span className="grow">One platform. Everything managed.</span>
          <button className="side-demo" onClick={() => setDemo(true)}><FlaskConical size={13} /> Demo</button>
        </div>
      </aside>
      <div className="scrim" onClick={() => setMobile(false)} />
      <div className="main">
        <header className="topbar">
          <button className="btn btn-ghost btn-icon burger" onClick={() => setMobile(true)} aria-label="Open menu"><Menu size={20} /></button>
          <GlobalSearch />
          <span className="grow" />
          <span className="env-chip hide-sm">Production · ap-south-1</span>
          <Notices />
          <UserMenu onDemo={() => setDemo(true)} />
        </header>
        <main className="content" id="main"><Outlet /></main>
      </div>
      <button className="demo-fab no-print" onClick={() => setDemo(true)}><FlaskConical size={16} /> <span>Demo</span></button>
      <DemoPanel open={demo} onClose={() => setDemo(false)} />
    </div>
  );
}

export function NoAccess() {
  return <div className="empty" style={{ paddingTop: 80 }}><span className="icon-tile"><ShieldCheck size={20} /></span><h4>Your role can’t open this page</h4><p className="small muted">Ask a Super admin if you need access.</p><Link className="btn btn-sm" to="/">Back to dashboard</Link></div>;
}
