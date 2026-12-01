import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Boxes, Edit3, Eye, EyeOff, History, Plus, Rocket, Search, Upload } from 'lucide-react';
import { getDb, setDb, useDb } from '../lib/store';
import { can, useAdmin } from '../lib/session';
import { ActionError, audited, deleteRow, markPackageDirty, publishPackage, replaceIcon, upsertRow } from '../lib/actions';
import { contrast, inkOn } from '../lib/branding';
import { cx, fmtDate, fmtDateTime, timeAgo, uid } from '../lib/utils';
import { Badge, KV, PageHeader, RouteTabs, SectionCard } from '../components/ui/Misc';
import { DataTable } from '../components/ui/DataTable';
import { FormDrawer, type FieldSpec } from '../components/ui/EntityForm';
import { Modal } from '../components/ui/Modal';
import { Field, Input, Select, Textarea } from '../components/ui/Form';
import { useToast } from '../components/ui/Toast';
import { CrudPage, StatusBadge, label } from '../components/common';
import { IconSvg } from '../components/Logo';
import type { CategoryPackage, CountryPack, FieldDef, FieldKind, ItBlock, PackageItem, ThemePreset } from '../lib/types';

type V = Record<string, unknown>;
const OBL = ['insurance_premium', 'warranty_expiry', 'amc_renewal', 'subscription_renewal', 'tax', 'puc', 'registration', 'loan_emi', 'bill', 'maturity', 'contribution', 'custom'];
const KINDS: FieldKind[] = ['text', 'number', 'currency', 'date', 'dropdown', 'multi_select', 'boolean', 'contact', 'family_member', 'property', 'file'];

export function CataloguesPage() {
  const { tab = 'packages', id } = useParams();
  const db = useDb();
  if (id) return <PackageDetail id={id} />;
  const tabs = ['country-packs', 'packages', 'fields', 'icons', 'themes', 'it-blocks'];
  if (!tabs.includes(tab)) return <Navigate to="/catalogues" replace />;
  return (
    <>
      <PageHeader icon={<Boxes size={20} />} title="Catalogues" subtitle="What every new workspace starts with. Package changes are versioned: new workspaces get the latest; existing ones get additions without losing what their Owner customised." />
      <RouteTabs tabs={[
        { to: '/catalogues/country-packs', label: 'Country packs', count: db.countryPacks.length }, { to: '/catalogues', label: 'Category packages', count: db.packages.length },
        { to: '/catalogues/fields', label: 'Field designer' }, { to: '/catalogues/icons', label: 'Icon library', count: db.icons.length },
        { to: '/catalogues/themes', label: 'Theme presets', count: db.themes.length }, { to: '/catalogues/it-blocks', label: 'Income-tax blocks', count: db.itBlocks.length },
      ]} />
      {tab === 'country-packs' && <CountryPacks />}
      {tab === 'packages' && <Packages />}
      {tab === 'fields' && <FieldDesigner />}
      {tab === 'icons' && <Icons />}
      {tab === 'themes' && <Themes />}
      {tab === 'it-blocks' && <ItBlocks />}
    </>
  );
}

// ---------------------------------------------------------------- country packs
function CountryPacks() {
  const db = useDb();
  const admin = useAdmin();
  const list = (v: unknown) => String(v ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  return (
    <CrudPage<CountryPack, V> header={false} title="Country packs" entity="Country pack" canEdit={can(admin, 'catalogues')} rows={db.countryPacks} search={(c) => `${c.name} ${c.code}`}
      columns={[
        { key: 'name', header: 'Country', render: (c) => <div><div className="cell-main">{c.name}</div><div className="cell-sub">{c.code} · {c.currency} · {c.dateFormat}</div></div> },
        { key: 'tax', header: 'Tax id label', render: (c) => c.taxIdLabel },
        { key: 'docs', header: 'Document / licence / financial types', render: (c) => <span className="xs">{c.docTypes.length} · {c.licenceTypes.length} · {c.financialTypes.length}</span> },
        { key: 'used', header: 'Workspaces', className: 'num', render: (c) => db.tenants.filter((t) => t.countryPackId === c.id).length },
        { key: 'active', header: 'Status', render: (c) => <StatusBadge s={c.active ? 'active' : 'draft'} text={c.active ? 'Live' : 'Not launched'} /> },
      ]}
      fields={[
        { key: 'name', label: 'Country', type: 'text', required: true }, { key: 'code', label: 'ISO code', type: 'text', required: true, validate: (x) => (/^[A-Z]{2}$/.test(String(x)) ? undefined : 'Two capital letters, e.g. IN') },
        { key: 'currency', label: 'Currency', type: 'text', required: true, validate: (x) => (/^[A-Z]{3}$/.test(String(x)) ? undefined : 'Three letters, e.g. INR') }, { key: 'taxIdLabel', label: 'Tax id label', type: 'text', required: true },
        { key: 'dateFormat', label: 'Date format', type: 'select', required: true, options: ['DD MMM YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'].map((x) => ({ value: x, label: x })) },
        { key: 'docTypes', label: 'Identity document types (comma separated)', type: 'textarea' }, { key: 'licenceTypes', label: 'Licence types', type: 'textarea' }, { key: 'financialTypes', label: 'Financial instrument types', type: 'textarea' },
        { key: 'active', label: 'Live', type: 'checkbox', hint: 'Available for new sign-ups' },
      ]}
      toForm={(c) => ({ ...c, docTypes: c.docTypes.join(', '), licenceTypes: c.licenceTypes.join(', '), financialTypes: c.financialTypes.join(', ') })} blank={() => ({ dateFormat: 'DD/MM/YYYY', active: false })}
      save={(v, c) => { if (getDb().countryPacks.some((x) => x.id !== c?.id && x.code === v.code)) throw new ActionError('This country already has a pack'); upsertRow('countryPacks', { id: c?.id ?? uid('cp'), name: String(v.name), code: String(v.code), currency: String(v.currency), taxIdLabel: String(v.taxIdLabel), dateFormat: String(v.dateFormat), docTypes: list(v.docTypes), licenceTypes: list(v.licenceTypes), financialTypes: list(v.financialTypes), active: !!v.active }, 'Country pack', String(v.name)); }}
      remove={(c) => (db.tenants.some((t) => t.countryPackId === c.id) ? 'Workspaces use this pack — make it not-live instead' : deleteRow('countryPacks', c.id, 'Country pack', c.name))} />
  );
}

// ---------------------------------------------------------------- packages
function Packages() {
  const db = useDb();
  const nav = useNavigate();
  const admin = useAdmin();
  const toast = useToast();
  const [add, setAdd] = useState(false);
  return (
    <>
      <div className="row between" style={{ marginBottom: 10 }}><p className="small muted">B2C base package per country and B2B industry templates.</p>{can(admin, 'catalogues') && <button className="btn btn-primary btn-sm" onClick={() => setAdd(true)}><Plus size={14} /> New package</button>}</div>
      <div className="pkg-grid">
        {db.packages.map((p) => {
          const fields = db.fields.filter((f) => f.packageId === p.id && f.active).length;
          const users = db.tenants.filter((t) => (p.audience === 'b2c' ? t.type === 'individual' : t.templateCode === p.code)).length;
          return (
            <button key={p.id} className="card pkg-card" onClick={() => nav(`/catalogues/packages/${p.id}`)}>
              <div className="row between"><Badge tone={p.audience === 'b2c' ? 'brand' : 'info'}>{p.audience === 'b2c' ? 'Family base' : `Industry · ${p.industry}`}</Badge><span className="small"><b>v{p.version}</b></span></div>
              <b>{p.name}</b><code className="xs">{p.code}</code>
              <span className="xs muted">{p.items.length} subcategories · {new Set(p.items.map((i) => i.category)).size} categories · {fields} fields · {users} workspaces</span>
              {p.draftChanges > 0 ? <Badge tone="warning">{p.draftChanges} unpublished change{p.draftChanges > 1 ? 's' : ''}</Badge> : <span className="xs muted">Published {timeAgo(p.versions[0]?.at ?? '')}</span>}
            </button>
          );
        })}
      </div>
      <FormDrawer<V> open={add} onClose={() => setAdd(false)} title="New category package"
        fields={[
          { key: 'name', label: 'Name', type: 'text', required: true, full: true, placeholder: 'India — Hospitality template' }, { key: 'code', label: 'Code', type: 'text', required: true, validate: (x) => (/^[a-z0-9_]+$/.test(String(x)) ? (getDb().packages.some((p) => p.code === x) ? 'Code already used' : undefined) : 'Lower-case letters, digits and _') },
          { key: 'audience', label: 'Audience', type: 'select', required: true, options: [{ value: 'b2b', label: 'Business (industry template)' }, { value: 'b2c', label: 'Family (base package)' }] },
          { key: 'industry', label: 'Industry', type: 'text', required: (v) => v.audience === 'b2b', showIf: (v) => v.audience === 'b2b' }, { key: 'countryPackId', label: 'Country pack', type: 'select', required: true, options: db.countryPacks.map((c) => ({ value: c.id, label: c.name })) },
        ]}
        initial={{ audience: 'b2b', countryPackId: 'cp_in' }}
        onSubmit={(v) => { const id = uid('pk'); upsertRow('packages', { id, code: String(v.code), name: String(v.name), audience: v.audience as 'b2b', countryPackId: String(v.countryPackId), industry: (v.industry as string) || undefined, items: [], version: 0, draftChanges: 1, versions: [], active: true } as CategoryPackage, 'Category package', String(v.code)); toast({ type: 'success', title: 'Package created', message: 'Add subcategories, then publish v1' }); setAdd(false); nav(`/catalogues/packages/${id}`); }} />
    </>
  );
}

function PackageDetail({ id }: { id: string }) {
  const db = useDb();
  const admin = useAdmin();
  const toast = useToast();
  const p = db.packages.find((x) => x.id === id);
  const [edit, setEdit] = useState<PackageItem | 'new' | null>(null);
  const [pub, setPub] = useState(false);
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string>();
  if (!p) return <div className="empty"><h4>Package not found</h4><Link className="btn btn-sm" to="/catalogues">Back</Link></div>;
  const editable = can(admin, 'catalogues');
  const affected = db.tenants.filter((t) => (p.audience === 'b2c' ? t.type === 'individual' : t.templateCode === p.code) && t.lifecycle === 'active').length;
  const icon = (iid: string) => db.icons.find((i) => i.id === iid);
  const saveItem = (v: V) => setDb((d) => {
    const pk = d.packages.find((x) => x.id === id)!;
    const sub = String(v.subcategory).trim();
    if (pk.items.some((x) => x.id !== (edit !== 'new' ? edit?.id : '') && x.subcategory.toLowerCase() === sub.toLowerCase() && x.category === v.category)) throw new ActionError('This subcategory already exists in the category');
    const item: PackageItem = { id: edit !== 'new' && edit ? edit.id : uid('pi'), category: String(v.category).trim(), subcategory: sub, iconId: String(v.iconId), assetClass: v.assetClass as PackageItem['assetClass'], valuation: v.valuation as PackageItem['valuation'], depRate: v.valuation === 'depreciation' ? Number(v.depRate) : undefined, obligationTypes: (v.obligationTypes as string[]) ?? [], sort: edit !== 'new' && edit ? edit.sort : pk.items.length + 1 };
    const next = { ...d, packages: d.packages.map((x) => (x.id === id ? { ...x, items: edit !== 'new' && edit ? x.items.map((i) => (i.id === item.id ? item : i)) : [...x.items, item] } : x)) };
    return audited(markPackageDirty(next, id), edit !== 'new' ? 'edited package item' : 'added package item', 'Category package', `${pk.code}: ${item.category} › ${item.subcategory}`);
  });
  return (
    <>
      <div className="crumbs small"><Link to="/catalogues">Category packages</Link> / {p.name}</div>
      <PageHeader icon={<Boxes size={20} />} title={p.name} subtitle={<><code>{p.code}</code> · published v{p.version} · {affected} active workspaces {p.draftChanges > 0 && <Badge tone="warning">{p.draftChanges} unpublished</Badge>}</>}
        actions={editable && <><Link className="btn btn-sm" to={`/catalogues/fields?pkg=${p.id}`}>Field designer</Link><button className="btn btn-sm" onClick={() => setEdit('new')}><Plus size={14} /> Subcategory</button><button className="btn btn-primary btn-sm" disabled={!p.draftChanges} onClick={() => { setNote(''); setErr(undefined); setPub(true); }}><Rocket size={14} /> Publish v{p.version + 1}</button></>} />
      <div className="a-cols">
        <SectionCard title="Categories & subcategories" count={p.items.length}>
          {p.items.length === 0 && <p className="small muted">Empty package — add the first subcategory.</p>}
          {[...new Set(p.items.map((i) => i.category))].map((cat) => (
            <div key={cat} style={{ marginBottom: 14 }}>
              <b className="small">{cat}</b>
              {p.items.filter((i) => i.category === cat).map((i) => (
                <div key={i.id} className="list-row">
                  <span className="icon-tile sm">{icon(i.iconId) && <IconSvg path={icon(i.iconId)!.svg} size={16} />}</span>
                  <div className="meta"><b>{i.subcategory}</b><span>{i.assetClass} · {i.valuation === 'depreciation' ? `depreciates ${i.depRate}%/yr` : i.valuation === 'manual' ? 'manual value' : 'no value'} · {db.fields.filter((f) => f.itemId === i.id && f.active).length} fields{i.obligationTypes.length ? ` · reminders: ${i.obligationTypes.map(label).join(', ')}` : ''}</span></div>
                  {editable && <button className="btn btn-ghost btn-xs btn-icon" aria-label={`Edit ${i.subcategory}`} onClick={() => setEdit(i)}><Edit3 size={13} /></button>}
                </div>
              ))}
            </div>
          ))}
        </SectionCard>
        <SectionCard title="Versions" icon={<History size={16} />}>
          {p.versions.length === 0 && <p className="small muted">Never published.</p>}
          <ol className="timeline">{p.versions.map((v) => <li key={v.version}><span className="tl-dot" /><div><b className="small">v{v.version} — {v.note}</b><span className="xs muted">{fmtDateTime(v.at)} · {db.admins.find((a) => a.id === v.by)?.name ?? 'System'} · {v.items} subcategories · {v.fields} fields</span></div></li>)}</ol>
          <p className="xs muted">Existing workspaces receive additions only. Anything the Owner renamed, hid or added is kept.</p>
        </SectionCard>
      </div>
      <FormDrawer<V> open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Add subcategory' : `Edit ${edit?.subcategory}`}
        fields={[
          { key: 'category', label: 'Category', type: 'text', required: true, hint: `Existing: ${[...new Set(p.items.map((i) => i.category))].join(', ') || '—'}` }, { key: 'subcategory', label: 'Subcategory', type: 'text', required: true },
          { key: 'iconId', label: 'Icon', type: 'select', required: true, options: db.icons.map((i) => ({ value: i.id, label: i.name })) }, { key: 'assetClass', label: 'Asset class', type: 'select', required: true, options: ['physical', 'digital', 'financial', 'intangible', 'consumable'].map((x) => ({ value: x, label: label(x) })) },
          { key: 'valuation', label: 'Value method', type: 'select', required: true, options: [{ value: 'manual', label: 'Manual value' }, { value: 'depreciation', label: 'Depreciation' }, { value: 'none', label: 'Not tracked' }] },
          { key: 'depRate', label: 'Depreciation % / year', type: 'number', min: 1, required: (v) => v.valuation === 'depreciation', showIf: (v) => v.valuation === 'depreciation', validate: (x) => (Number(x) > 100 ? 'Max 100%' : undefined) },
          { key: 'obligationTypes', label: 'Suggested reminders', type: 'multiselect', options: OBL.map((o) => ({ value: o, label: label(o) })) },
        ]}
        initial={edit && edit !== 'new' ? { ...edit } : { assetClass: 'physical', valuation: 'depreciation', depRate: 15, obligationTypes: [], iconId: 'ic_box' }}
        onSubmit={(v) => { saveItem(v); toast({ type: 'success', title: 'Saved as draft', message: 'Publish to push it to workspaces' }); setEdit(null); }} />
      <Modal open={pub} onClose={() => setPub(false)} title={`Publish ${p.code} v${p.version + 1}?`} subtitle={`${affected} active workspaces get the additions; new workspaces start with this version.`}
        footer={<><button className="btn" onClick={() => setPub(false)}>Cancel</button><button className="btn btn-primary" onClick={() => { try { publishPackage(p.id, note); toast({ type: 'success', title: `v${p.version + 1} published`, message: `Pushed to ${affected} workspaces` }); setPub(false); } catch (e) { setErr((e as Error).message); } }}><Rocket size={14} /> Publish</button></>}>
        <Field label="Release notes" error={err}><Textarea value={note} maxLength={1000} invalid={!!err} onChange={(e) => { setNote(e.target.value); setErr(undefined); }} placeholder="What changed in this version?" /></Field>
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- field designer (PRD §6.5)
function FieldDesigner() {
  const db = useDb();
  const admin = useAdmin();
  const toast = useToast();
  const params = new URLSearchParams(window.location.search);
  const [pkgId, setPkg] = useState(params.get('pkg') ?? db.packages[0].id);
  const pkg = db.packages.find((p) => p.id === pkgId)!;
  const [itemId, setItem] = useState<string | undefined>(pkg.items.find((i) => db.fields.some((f) => f.itemId === i.id))?.id ?? pkg.items[0]?.id);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<FieldDef | 'new' | null>(null);
  const item = pkg.items.find((i) => i.id === itemId);
  const fields = useMemo(() => db.fields.filter((f) => f.itemId === itemId).sort((a, b) => a.sort - b.sort), [db.fields, itemId]);
  const editable = can(admin, 'catalogues');
  const change = (fn: (fs: FieldDef[]) => FieldDef[], what: string) => setDb((d) => audited(markPackageDirty({ ...d, fields: [...d.fields.filter((f) => f.itemId !== itemId), ...fn(d.fields.filter((f) => f.itemId === itemId))] }, pkgId), what, 'Field designer', `${pkg.code}: ${item?.subcategory}`));
  const move = (f: FieldDef, dir: -1 | 1) => change((fs) => { const s = [...fs].sort((a, b) => a.sort - b.sort); const i = s.findIndex((x) => x.id === f.id); const j = i + dir; if (j < 0 || j >= s.length) return fs; [s[i], s[j]] = [s[j], s[i]]; return s.map((x, k) => ({ ...x, sort: k + 1 })); }, 'reordered fields');
  const specs: FieldSpec<V>[] = [
    { key: 'label', label: 'Label', type: 'text', required: true, full: true }, { key: 'kind', label: 'Type', type: 'select', required: true, options: KINDS.map((k) => ({ value: k, label: label(k) })) },
    { key: 'options', label: 'Options (comma separated)', type: 'text', full: true, required: (v) => v.kind === 'dropdown' || v.kind === 'multi_select', showIf: (v) => v.kind === 'dropdown' || v.kind === 'multi_select' },
    { key: 'unit', label: 'Unit', type: 'text', showIf: (v) => v.kind === 'number' || v.kind === 'dropdown', placeholder: 'km, g, ton…' }, { key: 'section', label: 'Section', type: 'text' },
    { key: 'help', label: 'Help text', type: 'text', full: true }, { key: 'audience', label: 'Shown in', type: 'select', required: true, options: [{ value: 'both', label: 'Both apps' }, { value: 'b2c', label: 'Family app' }, { value: 'b2b', label: 'Business app' }] },
    { key: 'createsObligation', label: 'Creates a reminder of type', type: 'select', showIf: (v) => v.kind === 'date', options: OBL.map((o) => ({ value: o, label: label(o) })), emptyLabel: 'No reminder' },
    { key: 'required', label: 'Required', type: 'checkbox', hint: 'Required when adding an asset' },
  ];
  return (
    <div className="designer">
      <div className="card">
        <div className="card-head"><h3>Package & subcategory</h3></div>
        <div style={{ padding: 10 }}><Select value={pkgId} onChange={(e) => { setPkg(e.target.value); setItem(db.packages.find((p) => p.id === e.target.value)?.items[0]?.id); }} aria-label="Package">{db.packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
          <div className="dt-search" style={{ marginTop: 8, maxWidth: 'none' }}><Search size={14} /><input className="input" placeholder="Filter subcategories" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
        <div className="designer-list">
          {pkg.items.filter((i) => `${i.category} ${i.subcategory}`.toLowerCase().includes(q.toLowerCase())).map((i) => <button key={i.id} className={cx('designer-item', i.id === itemId && 'on')} onClick={() => setItem(i.id)}><span className="grow"><b className="small" style={{ display: 'block' }}>{i.subcategory}</b><span className="xs muted">{i.category}</span></span><span className="badge tone-neutral">{db.fields.filter((f) => f.itemId === i.id && f.active).length}</span></button>)}
        </div>
      </div>
      <div className="card">
        <div className="card-head"><h3>Fields{item ? ` — ${item.subcategory}` : ''}</h3>{editable && item && <button className="btn btn-primary btn-xs" onClick={() => setEdit('new')}><Plus size={12} /> Field</button>}</div>
        <div className="designer-list">
          {!item && <p className="small muted">Pick a subcategory.</p>}
          {item && fields.length === 0 && <p className="small muted" style={{ padding: 8 }}>Only base fields (name, owner, purchase, serial). Add the first custom field.</p>}
          {fields.map((f) => (
            <div key={f.id} className={cx('field-item', !f.active && 'off')}>
              <div className="grow" style={{ minWidth: 0 }}><b className="small">{f.label}{f.required && <span className="text-danger"> *</span>}</b><span className="xs muted" style={{ display: 'block' }}>{label(f.kind)}{f.unit ? ` · ${f.unit}` : ''}{f.createsObligation ? ` · → ${label(f.createsObligation)} reminder` : ''}{!f.active ? ' · hidden' : ''}</span></div>
              {editable && <>
                <button className="btn btn-ghost btn-xs btn-icon" aria-label="Move up" onClick={() => move(f, -1)}><ArrowUp size={12} /></button>
                <button className="btn btn-ghost btn-xs btn-icon" aria-label="Move down" onClick={() => move(f, 1)}><ArrowDown size={12} /></button>
                <button className="btn btn-ghost btn-xs btn-icon" aria-label={f.active ? 'Hide field' : 'Show field'} onClick={() => change((fs) => fs.map((x) => (x.id === f.id ? { ...x, active: !x.active } : x)), f.active ? 'hid field' : 'restored field')}>{f.active ? <EyeOff size={12} /> : <Eye size={12} />}</button>
                <button className="btn btn-ghost btn-xs btn-icon" aria-label="Edit field" onClick={() => setEdit(f)}><Edit3 size={12} /></button>
              </>}
            </div>
          ))}
        </div>
        {pkg.draftChanges > 0 && <div className="card-foot row between"><span className="xs">{pkg.draftChanges} unpublished change(s)</span><Link className="btn btn-xs btn-primary" to={`/catalogues/packages/${pkg.id}`}>Review & publish</Link></div>}
      </div>
      <div className="card">
        <div className="card-head"><h3>Form preview</h3><span className="xs muted">as users see “Add {item?.subcategory ?? 'asset'}”</span></div>
        <div className="card-body">
          <div className="form-grid">
            <Field label="Name" required><Input disabled placeholder={`e.g. ${item?.subcategory ?? ''}`} /></Field>
            <Field label="Owner" required><Select disabled><option>Owner</option></Select></Field>
            {fields.filter((f) => f.active).map((f) => (
              <Field key={f.id} label={`${f.label}${f.unit ? ` (${f.unit})` : ''}`} required={f.required} hint={f.help} className={f.kind === 'multi_select' ? 'full' : undefined}>
                {f.kind === 'dropdown' ? <Select disabled><option>Select…</option>{f.options?.map((o) => <option key={o}>{o}</option>)}</Select>
                  : f.kind === 'multi_select' ? <div className="chips">{f.options?.map((o) => <span key={o} className="chip-toggle">{o}</span>)}</div>
                  : f.kind === 'boolean' ? <label className="check"><input type="checkbox" disabled /> Yes</label>
                  : <Input disabled type={f.kind === 'date' ? 'date' : 'text'} placeholder={f.kind === 'currency' ? '₹' : f.kind === 'contact' ? 'Pick a contact' : f.kind === 'family_member' ? 'Pick a family member' : f.kind === 'property' ? 'Pick a property' : f.kind === 'file' ? 'Upload…' : ''} />}
              </Field>
            ))}
            <Field label="Purchase date"><Input disabled type="date" /></Field><Field label="Purchase cost"><Input disabled placeholder="₹" /></Field>
          </div>
        </div>
      </div>
      <FormDrawer<V> open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? `New field — ${item?.subcategory}` : `Edit ${edit?.label}`} fields={specs}
        initial={edit && edit !== 'new' ? { ...edit, options: edit.options?.join(', ') } : { kind: 'text', audience: pkg.audience, required: false }}
        before={() => edit !== 'new' && edit ? <p className="xs muted" style={{ marginBottom: 12 }}>Key <code>{edit.key}</code> can’t change — existing asset data uses it.</p> : null}
        onSubmit={(v) => {
          const key = edit !== 'new' && edit ? edit.key : String(v.label).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
          if (fields.some((f) => f.key === key && (edit === 'new' || f.id !== edit?.id))) throw new ActionError(`A field with key “${key}” already exists here`);
          const row: FieldDef = { id: edit !== 'new' && edit ? edit.id : uid('fd'), packageId: pkgId, itemId: itemId!, key, label: String(v.label), kind: v.kind as FieldKind, required: !!v.required, options: v.options ? String(v.options).split(',').map((x) => x.trim()).filter(Boolean) : undefined, unit: (v.unit as string) || undefined, section: (v.section as string) || undefined, help: (v.help as string) || undefined, audience: v.audience as 'both', createsObligation: v.kind === 'date' ? (v.createsObligation as string) || undefined : undefined, sort: edit !== 'new' && edit ? edit.sort : fields.length + 1, active: edit !== 'new' && edit ? edit.active : true };
          change((fs) => (edit !== 'new' ? fs.map((x) => (x.id === row.id ? row : x)) : [...fs, row]), edit === 'new' ? `added field ${row.label}` : `edited field ${row.label}`);
          toast({ type: 'success', title: 'Field saved (draft)', message: 'Publish the package to push it' }); setEdit(null);
        }} />
    </div>
  );
}

// ---------------------------------------------------------------- icon library
function parseSvg(text: string) {
  const ds = [...text.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]);
  if (/<script|on\w+=|javascript:/i.test(text)) throw new ActionError('SVG contains scripts or event handlers — rejected by the sanitiser');
  if (!ds.length) throw new ActionError('No <path d="…"> found in the SVG');
  return ds.join(' ');
}
function Icons() {
  const db = useDb();
  const admin = useAdmin();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [add, setAdd] = useState(false);
  const [name, setName] = useState('');
  const [tags, setTags] = useState('');
  const [svg, setSvg] = useState<string>();
  const [err, setErr] = useState<string>();
  const pick = (onDone: (path: string, file: string) => void) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.svg,image/svg+xml';
    inp.onchange = async () => { const f = inp.files?.[0]; if (!f) return; if (f.size > 1_048_576) { toast({ type: 'error', title: 'Max 1 MB' }); return; } try { onDone(parseSvg(await f.text()), f.name); } catch (e) { toast({ type: 'error', title: (e as Error).message }); } };
    inp.click();
  };
  const shown = db.icons.filter((i) => `${i.name} ${i.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="row between" style={{ marginBottom: 12 }}>
        <div className="dt-search" style={{ maxWidth: 320 }}><Search size={14} /><input className="input" placeholder="Search icons or tags" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {can(admin, 'catalogues') && <button className="btn btn-primary btn-sm" onClick={() => { setAdd(true); setName(''); setTags(''); setSvg(undefined); setErr(undefined); }}><Upload size={14} /> Upload icon</button>}
      </div>
      <div className="icon-grid">
        {shown.map((i) => (
          <div key={i.id} className="icon-card card">
            <span className="icon-big"><IconSvg path={i.svg} size={30} /></span>
            <b className="small">{i.name}</b>
            <span className="xs muted">{i.tags.join(' · ')}</span>
            <span className="xs muted">v{i.version} · used by {i.usedBy} items</span>
            {can(admin, 'catalogues') && <button className="btn btn-xs" onClick={() => pick((p, f) => { replaceIcon(i.id, p, f); toast({ type: 'success', title: `${i.name} replaced`, message: 'Propagates to every workspace' }); })}><Upload size={12} /> Replace</button>}
          </div>
        ))}
      </div>
      <Modal open={add} onClose={() => setAdd(false)} title="Upload icon" subtitle="SVG, 24×24 stroke style, up to 1 MB. SVGs are sanitised." size="sm"
        footer={<><button className="btn" onClick={() => setAdd(false)}>Cancel</button><button className="btn btn-primary" onClick={() => { if (name.trim().length < 2) { setErr('Name the icon (at least 2 characters)'); return; } if (!/^[\p{L}\d][\p{L}\d -]*$/u.test(name.trim())) { setErr('Icon name: letters, numbers, spaces and - only'); return; } if (tags.split(',').some((x) => x.trim().length > 24)) { setErr('Keep each tag under 24 characters'); return; } if (!svg) { setErr('Choose an SVG file'); return; } upsertRow('icons', { id: uid('ic'), name: name.trim(), tags: tags.split(',').map((x) => x.trim()).filter(Boolean), svg, version: 1, updatedAt: new Date().toISOString(), usedBy: 0 }, 'Icon', name); toast({ type: 'success', title: 'Icon added' }); setAdd(false); }}>Add icon</button></>}>
        <div className="stack-sm">
          <Field label="Name" error={err && !name.trim() ? err : undefined}><Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Tags (comma separated)"><Input value={tags} maxLength={200} onChange={(e) => setTags(e.target.value)} /></Field>
          <div className="row"><button className="btn btn-sm" onClick={() => pick((p) => { setSvg(p); setErr(undefined); })}><Upload size={14} /> Choose SVG</button>{svg && <span className="icon-big sm"><IconSvg path={svg} /></span>}<button className="link-btn xs" onClick={() => setSvg('M4 4h16v16H4z M4 12h16 M12 4v16')}>use a sample</button></div>
          {err && name.trim() && <p className="xs text-danger">{err}</p>}
        </div>
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- theme presets
function Themes() {
  const db = useDb();
  const admin = useAdmin();
  const hex = (x: unknown) => (/^#[0-9a-f]{6}$/i.test(String(x)) ? undefined : 'Use #RRGGBB');
  return (
    <CrudPage<ThemePreset, V> header={false} title="Theme presets" entity="Theme preset" canEdit={can(admin, 'catalogues')} rows={db.themes} search={(t) => `${t.name} ${t.industry ?? ''}`}
      columns={[
        { key: 'sw', header: 'Colours', render: (t) => <span className="row" style={{ gap: 4 }}>{[t.primary, t.secondary, t.accent].map((c) => <span key={c} className="swatch-sm" style={{ background: c }} title={c} />)}</span> },
        { key: 'name', header: 'Preset', render: (t) => <div><div className="cell-main">{t.name}{t.isDefault && ' · default'}</div><div className="cell-sub"><code>{t.code}</code> · {t.font} · {t.radius}</div></div> },
        { key: 'ind', header: 'Industry', render: (t) => t.industry ?? 'All' },
        { key: 'aa', header: 'Contrast', render: (t) => { const s = contrast(t.secondary, '#FFFFFF'); return <span className="row" style={{ gap: 6 }}><span className="aa-chip" style={{ background: t.primary, color: inkOn(t.primary) }}>Button</span><Badge tone={s >= 4.5 ? 'success' : 'danger'}>Menu {s.toFixed(1)}:1</Badge></span>; } },
        { key: 'used', header: 'Workspaces', className: 'num', render: (t) => db.tenants.filter((x) => x.branding?.presetCode === t.code).length },
      ]}
      fields={[
        { key: 'name', label: 'Name', type: 'text', required: true }, { key: 'code', label: 'Code', type: 'text', required: true, validate: (x) => (/^[a-z0-9_]+$/.test(String(x)) ? undefined : 'lower-case, digits, _') },
        { key: 'industry', label: 'Default for industry', type: 'text' },
        { key: 'primary', label: 'Primary', type: 'color', required: true, validate: hex }, { key: 'secondary', label: 'Secondary (sidebar)', type: 'color', required: true, validate: (x) => hex(x) ?? (contrast(String(x), '#FFFFFF') < 4.5 ? `White menu text is ${contrast(String(x), '#FFFFFF').toFixed(1)}:1 — needs 4.5:1 (WCAG AA)` : undefined) },
        { key: 'accent', label: 'Accent', type: 'color', required: true, validate: hex },
        { key: 'font', label: 'Font', type: 'select', required: true, options: ['Poppins', 'Inter', 'Roboto', 'Open Sans', 'Lato', 'Nunito Sans'].map((f) => ({ value: f, label: f })) },
        { key: 'radius', label: 'Corners', type: 'select', required: true, options: [{ value: 'rounded', label: 'Rounded' }, { value: 'sharp', label: 'Sharp' }] },
      ]}
      afterForm={(v) => <div className="theme-prev" style={{ marginTop: 14 }}><span style={{ background: String(v.secondary ?? '#0F2D3D'), color: '#fff' }}>Menu</span><span style={{ background: String(v.primary ?? '#14B8A6'), color: inkOn(String(v.primary ?? '#14B8A6')) }}>Primary button</span><span style={{ background: String(v.accent ?? '#F4C76B'), color: inkOn(String(v.accent ?? '#F4C76B')) }}>Accent</span></div>}
      toForm={(t) => ({ ...t })} blank={() => ({ primary: '#14B8A6', secondary: '#0F2D3D', accent: '#F4C76B', font: 'Poppins', radius: 'rounded' })}
      save={(v, t) => { if (getDb().themes.some((x) => x.id !== t?.id && x.code === v.code)) throw new ActionError('Code already used'); upsertRow('themes', { id: t?.id ?? uid('th'), code: String(v.code), name: String(v.name), industry: (v.industry as string) || undefined, primary: String(v.primary), secondary: String(v.secondary), accent: String(v.accent), font: String(v.font), radius: v.radius as 'rounded', isDefault: t?.isDefault }, 'Theme preset', String(v.name)); }}
      remove={(t) => (t.isDefault ? 'The platform default preset can’t be deleted' : db.tenants.some((x) => x.branding?.presetCode === t.code) ? 'Workspaces use this preset' : deleteRow('themes', t.id, 'Theme preset', t.name))} />
  );
}

// ---------------------------------------------------------------- income-tax blocks
function ItBlocks() {
  const db = useDb();
  const admin = useAdmin();
  return (
    <>
      <CrudPage<ItBlock, V> header={false} title="Income-tax blocks" entity="Block" canEdit={can(admin, 'catalogues')} rows={db.itBlocks} search={(b) => `${b.name} ${b.examples}`} exportName="it-blocks"
        columns={[
          { key: 'name', header: 'Block', sort: (b) => b.name, exportValue: (b) => b.name, render: (b) => <div><div className="cell-main">{b.name}</div><div className="cell-sub">{b.examples}</div></div> },
          { key: 'rate', header: 'Rate', className: 'num', sort: (b) => b.rate, exportValue: (b) => b.rate, render: (b) => <b>{b.rate}%</b> },
          { key: 'method', header: 'Method', exportValue: (b) => b.method, render: (b) => b.method },
          { key: 'active', header: 'Status', render: (b) => <StatusBadge s={b.active ? 'active' : 'disabled'} text={b.active ? 'Active' : 'Inactive'} /> },
        ]}
        fields={[{ key: 'name', label: 'Block name', type: 'text', required: true, full: true }, { key: 'rate', label: 'Rate %', type: 'number', required: true, min: 0, validate: (x) => (Number(x) > 100 ? 'Max 100' : undefined) }, { key: 'method', label: 'Method', type: 'select', required: true, options: [{ value: 'WDV', label: 'WDV' }, { value: 'SLM', label: 'SLM' }] }, { key: 'examples', label: 'Examples', type: 'textarea' }, { key: 'active', label: 'Active', type: 'checkbox', hint: 'Active' }]}
        toForm={(b) => ({ ...b })} blank={() => ({ method: 'WDV', active: true })}
        save={(v, b) => upsertRow('itBlocks', { id: b?.id ?? uid('itb'), name: String(v.name), rate: Number(v.rate), method: v.method as 'WDV', examples: String(v.examples ?? ''), active: !!v.active }, 'Income-tax block', `${v.name} ${v.rate}%`)}
        remove={(b) => deleteRow('itBlocks', b.id, 'Income-tax block', b.name)} />
      <p className="xs muted" style={{ marginTop: 8 }}>Rates are illustrative — confirm against the current Income-tax Rules before launch. Companies use these for tax depreciation alongside Companies Act rates.</p>
    </>
  );
}

