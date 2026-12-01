import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Bot, Eye, EyeOff, Globe, KeyRound, ListTree, Plus, ScrollText, ShieldOff, Trash2, UserCog, Wrench } from 'lucide-react';
import { setDb, useDb } from '../lib/store';
import { can, ROLE_LABEL, useAdmin } from '../lib/session';
import { ActionError, audited, deleteRow, resetMfa, saveAdmin, upsertRow } from '../lib/actions';
import { cx, fmtDate, fmtDateTime, timeAgo, uid } from '../lib/utils';
import { Badge, KV, PageHeader, RouteTabs, SectionCard } from '../components/ui/Misc';
import { DataTable } from '../components/ui/DataTable';
import { Field, Input, Select, Switch } from '../components/ui/Form';
import { useToast } from '../components/ui/Toast';
import { CrudPage, StatusBadge, label } from '../components/common';
import type { FieldSpec } from '../components/ui/EntityForm';
import type { Admin, Banner, Faq, MasterKey, MasterRow, Patch } from '../lib/types';

type V = Record<string, unknown>;
const now = () => new Date().toISOString();

// ---------------------------------------------------------------- microsite content (ADM-09)
const BANNER_BG: Record<string, string> = { teal: 'linear-gradient(135deg,#14B8A6,#0E9384)', navy: 'linear-gradient(135deg,#0F2D3D,#1B3B4C)', yellow: 'linear-gradient(135deg,#F4C76B,#E8A93A)' };
export function MicrositePage() {
  const { tab = 'banners' } = useParams();
  const db = useDb();
  const admin = useAdmin();
  const toast = useToast();
  const [lang, setLang] = useState('en');
  if (!['banners', 'faqs'].includes(tab)) return <Navigate to="/microsite" replace />;
  const move = (key: 'banners' | 'faqs', id: string, dir: -1 | 1) => setDb((d) => {
    const list = [...(d[key] as (Banner | Faq)[])].sort((a, b) => a.sort - b.sort);
    const i = list.findIndex((x) => x.id === id); const j = i + dir;
    if (j < 0 || j >= list.length) return d;
    [list[i], list[j]] = [list[j], list[i]];
    return audited({ ...d, [key]: list.map((x, k) => ({ ...x, sort: k + 1 })) }, 'reordered', key === 'banners' ? 'Banner' : 'FAQ', list[j].id);
  });
  const toggle = (key: 'banners' | 'faqs', row: Banner | Faq) => { setDb((d) => audited({ ...d, [key]: (d[key] as (Banner | Faq)[]).map((x) => (x.id === row.id ? { ...x, published: !x.published, updatedAt: now() } : x)) }, row.published ? 'unpublished' : 'published', key === 'banners' ? 'Banner' : 'FAQ', 'title' in row ? row.title : row.question)); toast({ type: 'success', title: row.published ? 'Unpublished' : 'Published — live on the microsite' }); };
  const live = db.banners.filter((b) => b.published && b.language === lang && (!b.to || b.to >= now().slice(0, 10)) && (!b.from || b.from <= now().slice(0, 10))).sort((a, b) => a.sort - b.sort);
  return (
    <>
      <PageHeader icon={<Globe size={20} />} title="Microsite content" subtitle="Home-page banners and FAQs on mynages.com. Changes go live on publish." />
      <RouteTabs tabs={[{ to: '/microsite', label: 'Banners', count: db.banners.length }, { to: '/microsite/faqs', label: 'FAQs', count: db.faqs.length }]} />
      {tab === 'banners' ? (
        <div className="stack">
          <SectionCard title="Live preview" actions={<Select style={{ width: 'auto', height: 32 }} value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language"><option value="en">English</option><option value="mr">मराठी</option><option value="hi">हिन्दी</option></Select>}>
            {live.length === 0 ? <p className="small muted">No published banner in this language — the microsite shows the default hero.</p> : (
              <div className="banner-strip">{live.map((b) => <div key={b.id} className="mbanner" style={{ background: BANNER_BG[b.image] ?? BANNER_BG.teal, color: b.image === 'yellow' ? '#0F2D3D' : '#fff' }}><b>{b.title}</b><span className="small">{b.subtitle}</span><span className="mbanner-cta">{b.ctaLabel} →</span><em className="xs">Audience: {b.audience}</em></div>)}</div>
            )}
          </SectionCard>
          <CrudPage<Banner, V> header={false} title="Banners" entity="Banner" canEdit={can(admin, 'microsite')} rows={[...db.banners].sort((a, b) => a.sort - b.sort)} search={(b) => `${b.title} ${b.subtitle}`}
            filters={[{ key: 'aud', label: 'Audience', options: ['all', 'individual', 'business'].map((x) => ({ value: x, label: label(x) })), test: (b, v) => b.audience === v }]}
            columns={[
              { key: 'sort', header: '#', render: (b) => <span className="row" style={{ gap: 2 }}><button className="btn btn-ghost btn-xs btn-icon" aria-label="Move up" onClick={(e) => { e.stopPropagation(); move('banners', b.id, -1); }}><ArrowUp size={12} /></button><button className="btn btn-ghost btn-xs btn-icon" aria-label="Move down" onClick={(e) => { e.stopPropagation(); move('banners', b.id, 1); }}><ArrowDown size={12} /></button></span> },
              { key: 'title', header: 'Banner', render: (b) => <div className="row"><span className="swatch-sm" style={{ background: BANNER_BG[b.image] }} /><div><div className="cell-main">{b.title}</div><div className="cell-sub">{b.subtitle}</div></div></div> },
              { key: 'cta', header: 'Button', render: (b) => <span className="small">{b.ctaLabel} → <code>{b.ctaUrl}</code></span> },
              { key: 'aud', header: 'Audience', render: (b) => <Badge>{b.audience}</Badge> },
              { key: 'when', header: 'Schedule', render: (b) => <span className="xs">{b.from || b.to ? `${b.from ? fmtDate(b.from) : '…'} – ${b.to ? fmtDate(b.to) : '…'}` : 'Always'}</span> },
              { key: 'pub', header: 'Status', render: (b) => <StatusBadge s={b.published ? (b.to && b.to < now().slice(0, 10) ? 'expired' : 'published') : 'draft'} /> },
            ]}
            extraActions={(b) => [{ label: b.published ? 'Unpublish' : 'Publish', icon: b.published ? <EyeOff size={14} /> : <Eye size={14} />, onClick: () => toggle('banners', b) }]}
            fields={[
              { key: 'title', label: 'Title', type: 'text', required: true, full: true, validate: (x) => (String(x).length > 60 ? 'Keep it under 60 characters' : undefined) },
              { key: 'subtitle', label: 'Subtitle', type: 'text', required: true, full: true },
              { key: 'ctaLabel', label: 'Button text', type: 'text', required: true },
              { key: 'ctaUrl', label: 'Button link', type: 'text', required: true, validate: (x) => (/^(\/|https:\/\/)/.test(String(x)) ? undefined : 'Start with / or https://') },
              { key: 'audience', label: 'Audience', type: 'select', required: true, options: ['all', 'individual', 'business'].map((x) => ({ value: x, label: label(x) })) },
              { key: 'language', label: 'Language', type: 'select', required: true, options: [{ value: 'en', label: 'English' }, { value: 'mr', label: 'Marathi' }, { value: 'hi', label: 'Hindi' }] },
              { key: 'image', label: 'Background', type: 'select', required: true, options: [{ value: 'teal', label: 'Teal' }, { value: 'navy', label: 'Deep navy' }, { value: 'yellow', label: 'Warm yellow' }] },
              { key: 'from', label: 'Show from', type: 'date' },
              { key: 'to', label: 'Show until', type: 'date', validate: (x, v) => (x && v.from && String(x) < String(v.from) ? 'Must be after “Show from”' : undefined) },
              { key: 'published', label: 'Published', type: 'checkbox', hint: 'Publish now' },
            ]}
            toForm={(b) => ({ ...b })} blank={() => ({ audience: 'all', language: 'en', image: 'teal', published: false })}
            save={(v, b) => upsertRow('banners', { ...(b ?? {}), id: b?.id ?? uid('bn'), title: String(v.title), subtitle: String(v.subtitle), ctaLabel: String(v.ctaLabel), ctaUrl: String(v.ctaUrl), audience: v.audience as 'all', language: String(v.language), image: String(v.image), from: (v.from as string) || undefined, to: (v.to as string) || undefined, published: !!v.published, sort: b?.sort ?? db.banners.length + 1, updatedAt: now() } as Banner, 'Banner', String(v.title))}
            remove={(b) => deleteRow('banners', b.id, 'Banner', b.title)} />
        </div>
      ) : (
        <CrudPage<Faq, V> header={false} title="FAQs" entity="FAQ" canEdit={can(admin, 'microsite')} rows={[...db.faqs].sort((a, b) => a.sort - b.sort)} search={(f) => `${f.question} ${f.answer}`}
          filters={[{ key: 'topic', label: 'Topic', options: ['account', 'privacy', 'personal', 'business', 'billing'].map((x) => ({ value: x, label: label(x) })), test: (f, v) => f.topic === v }]}
          columns={[
            { key: 'sort', header: '#', render: (f) => <span className="row" style={{ gap: 2 }}><button className="btn btn-ghost btn-xs btn-icon" aria-label="Move up" onClick={(e) => { e.stopPropagation(); move('faqs', f.id, -1); }}><ArrowUp size={12} /></button><button className="btn btn-ghost btn-xs btn-icon" aria-label="Move down" onClick={(e) => { e.stopPropagation(); move('faqs', f.id, 1); }}><ArrowDown size={12} /></button></span> },
            { key: 'q', header: 'Question', render: (f) => <div><div className="cell-main">{f.question}</div><div className="cell-sub clamp2">{f.answer}</div></div> },
            { key: 'topic', header: 'Topic', render: (f) => <Badge>{f.topic}</Badge> },
            { key: 'lang', header: 'Lang', render: (f) => f.language.toUpperCase() },
            { key: 'pub', header: 'Status', render: (f) => <StatusBadge s={f.published ? 'published' : 'draft'} /> },
            { key: 'upd', header: 'Updated', render: (f) => <span className="small">{timeAgo(f.updatedAt)}</span> },
          ]}
          extraActions={(f) => [{ label: f.published ? 'Unpublish' : 'Publish', icon: f.published ? <EyeOff size={14} /> : <Eye size={14} />, onClick: () => toggle('faqs', f) }]}
          fields={[
            { key: 'question', label: 'Question', type: 'text', required: true, full: true },
            { key: 'answer', label: 'Answer', type: 'textarea', required: true, validate: (x) => (String(x).length < 20 ? 'Write a fuller answer (20+ characters)' : undefined) },
            { key: 'topic', label: 'Topic', type: 'select', required: true, options: ['account', 'privacy', 'personal', 'business', 'billing'].map((x) => ({ value: x, label: label(x) })) },
            { key: 'language', label: 'Language', type: 'select', required: true, options: [{ value: 'en', label: 'English' }, { value: 'mr', label: 'Marathi' }, { value: 'hi', label: 'Hindi' }] },
            { key: 'published', label: 'Published', type: 'checkbox', hint: 'Publish now' },
          ]}
          toForm={(f) => ({ ...f })} blank={() => ({ topic: 'account', language: 'en', published: false })}
          save={(v, f) => upsertRow('faqs', { id: f?.id ?? uid('fq'), question: String(v.question), answer: String(v.answer), topic: v.topic as Faq['topic'], language: String(v.language), published: !!v.published, sort: f?.sort ?? db.faqs.length + 1, updatedAt: now() }, 'FAQ', String(v.question))}
          remove={(f) => deleteRow('faqs', f.id, 'FAQ', f.question)} />
      )}
    </>
  );
}

// ---------------------------------------------------------------- masters (generic)
interface MasterCfg { key: MasterKey; title: string; sub: string; extra: FieldSpec<V>[]; cols: { k: string; h: string }[] }
const AUD = [{ value: 'both', label: 'Both apps' }, { value: 'b2c', label: 'Family app' }, { value: 'b2b', label: 'Business app' }];
export const MASTERS: MasterCfg[] = [
  { key: 'docCategories', title: 'Document categories', sub: 'Base categories and default expiry reminders (PRD §9.1, §9.5)', extra: [{ key: 'owner', label: 'Belongs to', type: 'select', required: true, options: [{ value: 'person', label: 'Person' }, { value: 'asset', label: 'Asset' }] }, { key: 'expiryReminder', label: 'Default expiry reminders', type: 'text', placeholder: 'e.g. 30, 7 days' }], cols: [{ k: 'owner', h: 'Belongs to' }, { k: 'expiryReminder', h: 'Expiry reminders' }] },
  { key: 'reminderPresets', title: 'Reminder presets', sub: 'Preset list used by every reminder (PRD §8.3)', extra: [{ key: 'minutesBefore', label: 'Minutes before', type: 'number', required: true, min: 0 }, { key: 'isDefault', label: 'Default', type: 'checkbox', hint: 'Default preset for new reminders' }], cols: [{ k: 'minutesBefore', h: 'Minutes before' }, { k: 'isDefault', h: 'Default' }] },
  { key: 'statuses', title: 'Asset statuses & reasons', sub: 'Status master and reason list per status (PRD §6.7)', extra: [{ key: 'tone', label: 'Colour', type: 'select', required: true, options: ['success', 'info', 'warning', 'danger', 'neutral'].map((x) => ({ value: x, label: label(x) })) }, { key: 'reasons', label: 'Reasons (comma separated)', type: 'text', required: true, full: true }, { key: 'audience', label: 'Used by', type: 'select', required: true, options: AUD }], cols: [{ k: 'tone', h: 'Colour' }, { k: 'reasons', h: 'Reasons' }, { k: 'audience', h: 'Used by' }] },
  { key: 'relations', title: 'Relation types', sub: 'Family relations shown with assignees (B2C)', extra: [], cols: [] },
  { key: 'contactTypes', title: 'Contact types', sub: 'Who a contact is', extra: [{ key: 'audience', label: 'Used by', type: 'select', required: true, options: AUD }], cols: [{ k: 'audience', h: 'Used by' }] },
  { key: 'contactPurposes', title: 'Contact purposes', sub: 'Why a contact is mapped to an asset', extra: [], cols: [] },
  { key: 'obligationTypes', title: 'Obligation types', sub: 'Renewal / due types with default reminders (PRD §8.2)', extra: [{ key: 'defaultReminders', label: 'Default reminders', type: 'text', required: true, placeholder: 'e.g. 30, 15, 7 days' }], cols: [{ k: 'defaultReminders', h: 'Default reminders' }] },
  { key: 'expenseTypes', title: 'Expense types', sub: 'Expense heads for lifecycle cost', extra: [], cols: [] },
  { key: 'coverageTypes', title: 'Coverage types', sub: 'Insurance, warranty and AMC types (PRD §6.2)', extra: [{ key: 'linkedTo', label: 'Linked to', type: 'select', required: true, options: [{ value: 'asset', label: 'Asset' }, { value: 'person', label: 'Family members' }] }], cols: [{ k: 'linkedTo', h: 'Linked to' }] },
];
export function MastersPage() {
  const { kind } = useParams();
  const db = useDb();
  const admin = useAdmin();
  const cfg = MASTERS.find((m) => m.key === kind) ?? MASTERS[0];
  if (!kind) return <Navigate to={`/masters/${MASTERS[0].key}`} replace />;
  const rows = [...db.masters[cfg.key]].sort((a, b) => a.sort - b.sort);
  const show = (v: unknown) => (typeof v === 'boolean' ? (v ? 'Yes' : '—') : String(v ?? '—'));
  const save = (v: V, r?: MasterRow) => {
    const name = String(v.name).trim();
    if (db.masters[cfg.key].some((x) => x.id !== r?.id && x.name.toLowerCase() === name.toLowerCase())) throw new ActionError(`“${name}” already exists`);
    const extra = Object.fromEntries(cfg.extra.map((f) => [f.key, f.type === 'number' ? Number(v[f.key]) : f.type === 'checkbox' ? !!v[f.key] : String(v[f.key] ?? '')]));
    setDb((d) => {
      let list = d.masters[cfg.key];
      if (cfg.key === 'reminderPresets' && extra.isDefault) list = list.map((x) => ({ ...x, extra: { ...x.extra, isDefault: false } }));
      const row: MasterRow = { id: r?.id ?? uid('ms'), name, code: String(v.code || name.toLowerCase().replace(/[^a-z0-9]+/g, '_')), active: v.active !== false, sort: r?.sort ?? list.length + 1, extra };
      return audited({ ...d, masters: { ...d.masters, [cfg.key]: r ? list.map((x) => (x.id === r.id ? row : x)) : [...list, row] } }, r ? 'updated' : 'created', cfg.title, name, 'New workspaces get it; existing ones receive it as an addition');
    });
  };
  return (
    <>
      <PageHeader icon={<ListTree size={20} />} title="Masters" subtitle="Platform lists copied into every new workspace. Owners can add their own on top." />
      <div className="master-layout">
        <nav className="card master-nav" aria-label="Masters">{MASTERS.map((m) => <Link key={m.key} to={`/masters/${m.key}`} className={cx('designer-item', m.key === cfg.key && 'on')}><span className="grow">{m.title}</span><span className="badge tone-neutral">{db.masters[m.key].length}</span></Link>)}</nav>
        <div className="stack" style={{ minWidth: 0 }}>
          <div><h2 style={{ fontSize: '1.1rem' }}>{cfg.title}</h2><p className="small muted">{cfg.sub}</p></div>
          <CrudPage<MasterRow, V> key={cfg.key} header={false} title={cfg.title} entity="Item" canEdit={can(admin, 'masters')} rows={rows} search={(r) => `${r.name} ${r.code}`} exportName={`master-${cfg.key}`}
            columns={[
              { key: 'name', header: 'Name', sort: (r) => r.name, exportValue: (r) => r.name, render: (r) => <div><div className="cell-main">{r.name}</div><div className="cell-sub"><code>{r.code}</code></div></div> },
              ...cfg.cols.map((c) => ({ key: c.k, header: c.h, exportValue: (r: MasterRow) => show(r.extra[c.k]), render: (r: MasterRow) => c.k === 'tone' ? <Badge tone={r.extra.tone as 'success'}>{show(r.extra.tone)}</Badge> : <span className="small">{show(r.extra[c.k])}</span> })),
              { key: 'active', header: 'Active', exportValue: (r) => (r.active ? 'yes' : 'no'), render: (r) => <StatusBadge s={r.active ? 'active' : 'disabled'} text={r.active ? 'Active' : 'Inactive'} /> },
            ]}
            fields={[{ key: 'name', label: 'Name', type: 'text', required: true, full: true }, { key: 'code', label: 'Code', type: 'text', hint: 'Auto from name if empty; never reuse codes' }, ...cfg.extra, { key: 'active', label: 'Active', type: 'checkbox', hint: 'Active (inactive items are hidden in new forms)' }]}
            toForm={(r) => ({ name: r.name, code: r.code, active: r.active, ...r.extra })} blank={() => ({ active: true })} save={save}
            remove={(r) => { setDb((d) => audited({ ...d, masters: { ...d.masters, [cfg.key]: d.masters[cfg.key].map((x) => (x.id === r.id ? { ...x, active: false } : x)) } }, 'deactivated', cfg.title, r.name, 'Soft delete — workspaces keep existing data')); }} />
          <p className="xs muted">Delete deactivates the item (soft delete) so workspaces that already use it are not broken.</p>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- AI capture settings (P1)
export function AiCapturePage() {
  const db = useDb();
  const toast = useToast();
  const ai = db.ai;
  const [open, setOpen] = useState<string | null>(ai.docTypes[0]?.id ?? null);
  const set = (p: Partial<typeof ai>, what: string) => setDb((d) => audited({ ...d, ai: { ...d.ai, ...p } }, 'updated AI capture settings', 'AI capture', what));
  const dt = ai.docTypes.find((x) => x.id === open);
  return (
    <>
      <PageHeader icon={<Bot size={20} />} title="AI capture settings" subtitle="Document types the “Snap a document” feature reads, how fields map, and monthly quotas per plan (P1)." />
      <div className="grid-2">
        <SectionCard title="Document types">
          {ai.docTypes.map((x) => (
            <div key={x.id} className={cx('list-row', open === x.id && 'sel-row')} onClick={() => setOpen(x.id)} style={{ cursor: 'pointer' }}>
              <div className="meta"><b>{x.name}</b><span>{x.mappings.length} field mappings · min confidence {Math.round(x.minConfidence * 100)}% · {x.captures30d} captures in 30 days</span></div>
              <Switch checked={x.enabled} label={x.name} onChange={(v) => { set({ docTypes: ai.docTypes.map((y) => (y.id === x.id ? { ...y, enabled: v } : y)) }, `${x.name} ${v ? 'enabled' : 'disabled'}`); toast({ type: 'success', title: `${x.name} ${v ? 'enabled' : 'disabled'}` }); }} />
            </div>
          ))}
        </SectionCard>
        {dt && (
          <SectionCard title={`Field mapping — ${dt.name}`}>
            <table className="table compact"><thead><tr><th>Text on document</th><th>Mynages field</th><th /></tr></thead><tbody>
              {dt.mappings.map((m, i) => <tr key={i}><td>{m.from}</td><td><code>{m.to}</code></td><td className="actions"><button className="btn btn-ghost btn-xs btn-icon" aria-label="Remove mapping" onClick={() => set({ docTypes: ai.docTypes.map((y) => (y.id === dt.id ? { ...y, mappings: y.mappings.filter((_, k) => k !== i) } : y)) }, `${dt.name}: removed mapping`)}><Trash2 size={13} /></button></td></tr>)}
            </tbody></table>
            <MappingForm onAdd={(from, to) => { set({ docTypes: ai.docTypes.map((y) => (y.id === dt.id ? { ...y, mappings: [...y.mappings, { from, to }] } : y)) }, `${dt.name}: added ${from} → ${to}`); toast({ type: 'success', title: 'Mapping added' }); }} />
            <Field label={`Minimum confidence: ${Math.round(dt.minConfidence * 100)}%`}><input type="range" min={50} max={99} value={Math.round(dt.minConfidence * 100)} onChange={(e) => set({ docTypes: ai.docTypes.map((y) => (y.id === dt.id ? { ...y, minConfidence: Number(e.target.value) / 100 } : y)) }, `${dt.name}: confidence ${e.target.value}%`)} /></Field>
          </SectionCard>
        )}
        <SectionCard title="Monthly quotas per plan">
          {db.plans.map((p) => (
            <div key={p.id} className="list-row"><div className="meta"><b>{p.name}</b><span>{p.audience.toUpperCase()}</span></div>
              <Input type="number" style={{ width: 110 }} value={ai.monthlyQuota[p.id] ?? 0} min={0} aria-label={`${p.name} quota`} onChange={(e) => set({ monthlyQuota: { ...ai.monthlyQuota, [p.id]: Math.min(100_000, Math.max(0, Math.round(Number(e.target.value) || 0))) } }, `${p.name} quota ${e.target.value}`)} /><span className="xs muted">/ month</span></div>
          ))}
        </SectionCard>
        <SectionCard title="Processing">
          <KV rows={[['Provider', ai.provider], ['Image retention', `${ai.retentionDays} days, then deleted`], ['Human review below', `${Math.round(ai.humanReviewBelow * 100)}% confidence`]]} />
          <p className="xs muted" style={{ marginTop: 10 }}>The user always reviews extracted values before saving. Provider keys are stored in the secret store, never here.</p>
        </SectionCard>
      </div>
    </>
  );
}
function MappingForm({ onAdd }: { onAdd: (from: string, to: string) => void }) {
  const [from, setFrom] = useState('');
  const [mErr, setMErr] = useState<string>();
  const [to, setTo] = useState('');
  return (
    <form className="row" style={{ margin: '10px 0', flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); if (!from.trim() || !to.trim()) { setMErr('Fill both the text on the document and the Mynages field'); return; } if (!/^[a-z][A-Za-z0-9_.]*$/.test(to.trim())) { setMErr('Mynages field must be a field key like endDate or policy.number'); return; } setMErr(undefined); onAdd(from.trim(), to.trim()); setFrom(''); setTo(''); }}>
      <Input placeholder="Text on document" maxLength={60} value={from} onChange={(e) => { setFrom(e.target.value); setMErr(undefined); }} aria-label="Text on document" />
      <Input placeholder="field, e.g. endDate" maxLength={40} value={to} invalid={!!mErr} onChange={(e) => { setTo(e.target.value.replace(/\s/g, '')); setMErr(undefined); }} aria-label="Mynages field" />
      <button className="btn btn-sm" type="submit" disabled={!from.trim() || !to.trim()}><Plus size={14} /> Add</button>
      {mErr && <span className="field-error" role="alert" style={{ flexBasis: '100%' }}>{mErr}</span>}
    </form>
  );
}

// ---------------------------------------------------------------- patch catalogue (P2)
export function PatchesPage() {
  const db = useDb();
  const toast = useToast();
  return (
    <>
      <PageHeader icon={<Wrench size={20} />} title="Patch catalogue" subtitle="Global patch list used by the endpoint agent (P2 — preview). Companies approve patches for their own endpoints." />
      <DataTable<Patch> rows={db.patches} rowKey={(p) => p.id} exportName="patch-catalogue" search={(p) => `${p.kb} ${p.title} ${p.product}`} initialSort={{ key: 'rel', dir: 'desc' }}
        filters={[{ key: 'sev', label: 'Severity', options: ['critical', 'important', 'moderate', 'low'].map((x) => ({ value: x, label: label(x) })), test: (p, v) => p.severity === v }, { key: 'cls', label: 'Class', options: ['security', 'critical', 'feature', 'driver'].map((x) => ({ value: x, label: label(x) })), test: (p, v) => p.classification === v }]}
        columns={[
          { key: 'kb', header: 'ID', exportValue: (p) => p.kb, render: (p) => <code>{p.kb}</code> },
          { key: 'title', header: 'Title', exportValue: (p) => p.title, render: (p) => <div><div className="cell-main">{p.title}</div><div className="cell-sub">{p.vendor} · {p.product}{p.superseded ? ' · superseded' : ''}</div></div> },
          { key: 'cls', header: 'Class', exportValue: (p) => p.classification, render: (p) => <Badge>{p.classification}</Badge> },
          { key: 'sev', header: 'Severity', exportValue: (p) => p.severity, render: (p) => <Badge tone={p.severity === 'critical' ? 'danger' : p.severity === 'important' ? 'warning' : 'neutral'}>{p.severity}</Badge> },
          { key: 'rel', header: 'Released', sort: (p) => p.releasedAt, exportValue: (p) => p.releasedAt, render: (p) => fmtDate(p.releasedAt) },
          { key: 'ok', header: 'Catalogue', render: (p) => <button className={cx('btn btn-xs', p.approved && 'btn-primary')} disabled={p.superseded} onClick={() => { setDb((d) => audited({ ...d, patches: d.patches.map((x) => (x.id === p.id ? { ...x, approved: !x.approved } : x)) }, p.approved ? 'withdrew patch' : 'approved patch', 'Patch', p.kb)); toast({ type: 'success', title: p.approved ? 'Withdrawn from catalogue' : 'Approved for companies' }); }}>{p.approved ? 'Approved' : 'Approve'}</button> },
        ]} />
    </>
  );
}

// ---------------------------------------------------------------- platform admins
export function AdminsPage() {
  const db = useDb();
  const me = useAdmin();
  const toast = useToast();
  return (
    <>
      <CrudPage<Admin, V> title="Platform admins" subtitle="Internal team. Separate sign-in with email OTP and mandatory MFA." icon={<UserCog size={20} />} entity="Admin" canEdit={can(me, 'admins')}
        rows={db.admins} search={(a) => `${a.name} ${a.email}`} filters={[{ key: 'role', label: 'Role', options: Object.entries(ROLE_LABEL).map(([value, l]) => ({ value, label: l })), test: (a, v) => a.role === v }]}
        columns={[
          { key: 'name', header: 'Admin', sort: (a) => a.name, render: (a) => <div><div className="cell-main">{a.name}{a.id === me?.id && ' (you)'}</div><div className="cell-sub">{a.email}</div></div> },
          { key: 'role', header: 'Role', render: (a) => <Badge tone={a.role === 'super_admin' ? 'brand' : 'neutral'}>{ROLE_LABEL[a.role]}</Badge> },
          { key: 'mfa', header: 'MFA', render: (a) => (a.mfa ? <Badge tone="success">Enrolled</Badge> : <Badge tone="warning">Not set up</Badge>) },
          { key: 'last', header: 'Last sign-in', sort: (a) => a.lastLoginAt ?? '', render: (a) => <span className="small">{a.lastLoginAt ? timeAgo(a.lastLoginAt) : 'Never'}</span> },
          { key: 'status', header: 'Status', render: (a) => <StatusBadge s={a.status} /> },
        ]}
        extraActions={(a) => [{ label: 'Reset MFA', icon: <KeyRound size={14} />, hidden: !a.mfa, onClick: () => { resetMfa(a.id); toast({ type: 'success', title: 'MFA reset', message: `${a.name} enrols again at next sign-in` }); } }, { label: a.status === 'active' ? 'Disable' : 'Enable', icon: <ShieldOff size={14} />, onClick: () => { try { saveAdmin({ ...a, status: a.status === 'active' ? 'disabled' : 'active' }); toast({ type: 'success', title: a.status === 'active' ? 'Disabled' : 'Enabled' }); } catch (e) { toast({ type: 'error', title: (e as Error).message }); } } }]}
        fields={[
          { key: 'name', label: 'Full name', type: 'text', required: true, full: true },
          { key: 'email', label: 'Work email', type: 'email', required: true, full: true, hint: '@mynages.com only' },
          { key: 'role', label: 'Role', type: 'select', required: true, options: Object.entries(ROLE_LABEL).map(([value, l]) => ({ value, label: l })) },
          { key: 'status', label: 'Status', type: 'select', required: true, options: [{ value: 'active', label: 'Active' }, { value: 'disabled', label: 'Disabled' }] },
        ]}
        afterForm={() => <div className="card card-pad xs" style={{ marginTop: 14 }}><b>What each role can do (proposed)</b><ul style={{ margin: '6px 0 0', paddingLeft: 18 }}><li><b>Super admin</b> — everything, incl. plans, refunds, purge and admins.</li><li><b>Support</b> — tenants, sign-ups, support access, enquiries, tickets, privacy, view billing.</li><li><b>Content</b> — microsite, catalogues, masters, AI capture, enquiries.</li></ul></div>}
        toForm={(a) => ({ ...a })} blank={() => ({ role: 'support', status: 'active' })}
        save={(v, a) => saveAdmin({ ...(a ?? { mfa: false, createdAt: now() }), id: a?.id ?? uid('ad'), name: String(v.name), email: String(v.email).toLowerCase(), role: v.role as Admin['role'], status: v.status as Admin['status'] } as Admin)} />
      <p className="xs muted" style={{ marginTop: 8 }}>Admins are never deleted — disable instead, so the audit log keeps the name.</p>
    </>
  );
}

// ---------------------------------------------------------------- platform audit log
export function AuditPage() {
  const db = useDb();
  const name = (id: string) => db.admins.find((a) => a.id === id)?.name ?? 'System';
  const entities = [...new Set(db.audit.map((a) => a.entity))].sort();
  return (
    <>
      <PageHeader icon={<ScrollText size={20} />} title="Platform audit log" subtitle="Insert-only record of every admin and system action. Exportable for compliance." />
      <DataTable rows={db.audit} rowKey={(a) => a.id} exportName="platform-audit-log" pageSize={25} initialSort={{ key: 'at', dir: 'desc' }} search={(a) => `${a.action} ${a.ref} ${a.detail} ${name(a.adminId)}`}
        filters={[
          { key: 'admin', label: 'Admin', options: [{ value: 'system', label: 'System' }, ...db.admins.map((a) => ({ value: a.id, label: a.name }))], test: (a, v) => a.adminId === v },
          { key: 'entity', label: 'Area', options: entities.map((e) => ({ value: e, label: e })), test: (a, v) => a.entity === v },
        ]}
        columns={[
          { key: 'at', header: 'When', sort: (a) => a.at, exportValue: (a) => a.at, render: (a) => <span className="small nowrap">{fmtDateTime(a.at)}</span> },
          { key: 'who', header: 'Admin', sort: (a) => name(a.adminId), exportValue: (a) => name(a.adminId), render: (a) => name(a.adminId) },
          { key: 'action', header: 'Action', exportValue: (a) => a.action, render: (a) => <b className="small">{a.action}</b> },
          { key: 'entity', header: 'Area', exportValue: (a) => a.entity, render: (a) => <Badge>{a.entity}</Badge> },
          { key: 'ref', header: 'Record', exportValue: (a) => a.ref, render: (a) => <span className="small">{a.ref}</span> },
          { key: 'detail', header: 'Detail', exportValue: (a) => a.detail, render: (a) => <span className="small muted">{a.detail}</span> },
          { key: 'ip', header: 'IP', exportValue: (a) => a.ip, render: (a) => <code className="xs">{a.ip}</code> },
        ]} />
    </>
  );
}
