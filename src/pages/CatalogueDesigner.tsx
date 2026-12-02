import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlignLeft, ArrowDown, ArrowUp, BellRing, Building2, CalendarDays, Check, CheckSquare, ChevronRight, CircleDot, Edit3, Eye, EyeOff, FileUp, FolderOpen, Hash, Home, IndianRupee,
  Info, Layers, Lightbulb, ListChecks, Plus, Rocket, Search, Settings2, Sparkles, ToggleLeft, Trash2, Type as TypeIcon, UserRound, Users, X,
} from 'lucide-react';
import { setDb, useDb } from '../lib/store';
import { can, useAdmin } from '../lib/session';
import { audited, markPackageDirty } from '../lib/actions';
import { cx, uid } from '../lib/utils';
import { Drawer, Modal } from '../components/ui/Modal';
import { Checkbox, Field, Input, Select, Textarea } from '../components/ui/Form';
import { Badge, Segmented } from '../components/ui/Misc';
import { useToast } from '../components/ui/Toast';
import { IconSvg } from '../components/Logo';
import { label } from '../components/common';
import type { CategoryPackage, FieldDef, FieldKind, PackageItem } from '../lib/types';

/**
 * Template designer — the admin-console version of the plain-language Categories → Subcategories → Details editor.
 * Works on a category package (template): edits are drafts until published to workspaces.
 */
type Aud = 'b2c' | 'b2b' | 'both';
const OBL = ['insurance_premium', 'warranty_expiry', 'amc_renewal', 'subscription_renewal', 'tax', 'puc', 'registration', 'loan_emi', 'bill', 'maturity', 'contribution', 'custom'];
const oblName = (o: string) => (o === 'amc_renewal' ? 'AMC renewal' : o === 'puc' ? 'PUC' : o === 'loan_emi' ? 'Loan EMI' : label(o));

const KINDS: { kind: FieldKind; name: string; example: string; icon: ReactNode; placeholder: string; only?: 'b2c' | 'b2b' }[] = [
  { kind: 'text', name: 'Short text', example: 'Brand, model, colour', icon: <TypeIcon size={18} />, placeholder: 'e.g. Brand' },
  { kind: 'number', name: 'Number', example: 'Weight, capacity, ports', icon: <Hash size={18} />, placeholder: 'e.g. Weight' },
  { kind: 'currency', name: 'Amount (₹)', example: 'Resale value, deposit', icon: <IndianRupee size={18} />, placeholder: 'e.g. Deposit paid' },
  { kind: 'date', name: 'Date', example: 'Expiry, installed on', icon: <CalendarDays size={18} />, placeholder: 'e.g. Licence expiry' },
  { kind: 'dropdown', name: 'Choose one', example: 'Fuel: Petrol / Diesel / EV', icon: <CircleDot size={18} />, placeholder: 'e.g. Fuel type' },
  { kind: 'multi_select', name: 'Choose many', example: 'Accessories included', icon: <CheckSquare size={18} />, placeholder: 'e.g. Accessories' },
  { kind: 'boolean', name: 'Yes / No', example: 'Under AMC? Has UPS?', icon: <ToggleLeft size={18} />, placeholder: 'e.g. Has UPS backup' },
  { kind: 'contact', name: 'A contact', example: 'Agent, technician, dealer', icon: <UserRound size={18} />, placeholder: 'e.g. Service technician' },
  { kind: 'family_member', name: 'A family member', example: 'Nominee, who uses it', icon: <Users size={18} />, placeholder: 'e.g. Nominee', only: 'b2c' },
  { kind: 'property', name: 'A property / site', example: 'Where it is kept', icon: <Home size={18} />, placeholder: 'e.g. Kept at' },
  { kind: 'file', name: 'A file', example: 'Photo of the bill, manual', icon: <FileUp size={18} />, placeholder: 'e.g. Bill photo' },
];
const kindOf = (k: FieldKind) => KINDS.find((x) => x.kind === k) ?? KINDS[0];
const keyOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const RESERVED = ['name', 'owner', 'serial_no', 'serial_number', 'purchase_date', 'purchase_cost', 'notes', 'tags', 'code'];
const ASSET_CLASSES: { v: PackageItem['assetClass']; name: string; ex: string }[] = [
  { v: 'physical', name: 'Physical item', ex: 'Car, laptop, furniture' }, { v: 'digital', name: 'Digital', ex: 'Domain, software licence' },
  { v: 'financial', name: 'Financial', ex: 'FD, mutual fund, policy' }, { v: 'intangible', name: 'Rights & IP', ex: 'Trademark, membership' },
  { v: 'consumable', name: 'Consumable', ex: 'Spares, stock' },
];
const AUD_LABEL: Record<Aud, string> = { both: 'Both apps', b2c: 'Family app only', b2b: 'Business app only' };

function suggestionsFor(item: PackageItem, have: Set<string>, pkgAud: 'b2c' | 'b2b'): { label: string; kind: FieldKind; options?: string[]; unit?: string; reminder?: string }[] {
  const n = `${item.category} ${item.subcategory}`.toLowerCase();
  const all: { label: string; kind: FieldKind; options?: string[]; unit?: string; reminder?: string; when?: RegExp; aud?: 'b2c' | 'b2b' }[] = [
    { label: 'Brand', kind: 'text' }, { label: 'Model', kind: 'text' }, { label: 'Colour', kind: 'text' },
    { label: 'Warranty card no.', kind: 'text' }, { label: 'Year of manufacture', kind: 'number' }, { label: 'Bill photo', kind: 'file' },
    { label: 'Kept at', kind: 'property' }, { label: 'Service technician', kind: 'contact' },
    { label: 'Nominee', kind: 'family_member', when: /fd|deposit|fund|policy|insurance|saving|invest|gold|bond|ppf|nps/, aud: 'b2c' },
    { label: 'Maturity date', kind: 'date', reminder: 'maturity', when: /fd|deposit|bond|ppf|policy/ },
    { label: 'Registration number', kind: 'text', when: /car|vehicle|truck|bike|scooter|two.?wheeler/ },
    { label: 'Fuel', kind: 'dropdown', options: ['Petrol', 'Diesel', 'CNG', 'Electric'], when: /car|vehicle|truck|bike|scooter|wheeler|dg/ },
    { label: 'PUC expiry', kind: 'date', reminder: 'puc', when: /car|vehicle|bike|scooter|wheeler/ },
    { label: 'Weight', kind: 'number', unit: 'g', when: /gold|jewel|silver/ }, { label: 'Purity', kind: 'dropdown', options: ['24K', '22K', '18K'], when: /gold|jewel/ },
    { label: 'IP address', kind: 'text', when: /server|printer|switch|router|camera|network|computer|laptop/ },
    { label: 'Condition', kind: 'dropdown', options: ['New', 'Good', 'Fair', 'Needs repair'] },
  ];
  return all.filter((s) => (!s.when || s.when.test(n)) && (!s.aud || s.aud === pkgAud) && !have.has(keyOf(s.label))).slice(0, 7);
}

// ---------------------------------------------------------------- designer
export function CatalogueDesigner() {
  const db = useDb();
  const admin = useAdmin();
  const toast = useToast();
  const editable = can(admin, 'catalogues');
  const params = new URLSearchParams(window.location.search);
  const [pkgId, setPkgId] = useState(params.get('pkg') ?? db.packages[0]?.id);
  const pkg = db.packages.find((p) => p.id === pkgId) ?? db.packages[0];
  const cats = useMemo(() => [...new Set(pkg?.items.map((i) => i.category) ?? [])], [pkg]);
  const [cat, setCat] = useState<string | undefined>(cats[0]);
  const [itemId, setItemId] = useState<string | undefined>();
  const [q, setQ] = useState('');
  const [view, setView] = useState<'b2c' | 'b2b'>(pkg?.audience ?? 'b2c');
  const [itemEdit, setItemEdit] = useState<PackageItem | 'new' | null>(null);
  const [fieldEdit, setFieldEdit] = useState<FieldDef | 'new' | null>(null);
  const [newCat, setNewCat] = useState(false);
  const [ask, setAsk] = useState<null | { title: string; message: string; label: string; run: () => void }>(null);
  const [intro, setIntro] = useState(() => { try { return localStorage.getItem('mynages.admin.designerIntro') !== 'hidden'; } catch { return true; } });
  if (!pkg) return <div className="card card-pad">No templates yet.</div>;
  const curCat = cat && cats.includes(cat) ? cat : cats[0];
  const items = pkg.items.filter((i) => i.category === curCat).sort((a, b) => a.sort - b.sort);
  const item = pkg.items.find((i) => i.id === itemId && i.category === curCat);
  const fieldsOf = (iid: string) => db.fields.filter((f) => f.itemId === iid).sort((a, b) => a.sort - b.sort);
  const fields = item ? fieldsOf(item.id) : [];
  const icon = (iid: string) => db.icons.find((i) => i.id === iid);
  const workspaces = db.tenants.filter((t) => (pkg.audience === 'b2c' ? t.type === 'individual' : t.templateCode === pkg.code) && t.lifecycle === 'active').length;
  const shownCats = cats.filter((c) => !q || c.toLowerCase().includes(q.toLowerCase()) || pkg.items.some((i) => i.category === c && i.subcategory.toLowerCase().includes(q.toLowerCase())));

  const changeFields = (fn: (fs: FieldDef[]) => FieldDef[], what: string) => item && setDb((d) => audited(markPackageDirty({ ...d, fields: [...d.fields.filter((f) => f.itemId !== item.id), ...fn(d.fields.filter((f) => f.itemId === item.id))] }, pkg.id), what, 'Template designer', `${pkg.code}: ${item.subcategory}`));
  const move = (f: FieldDef, dir: -1 | 1) => changeFields((fs) => { const s = [...fs].sort((a, b) => a.sort - b.sort); const i = s.findIndex((x) => x.id === f.id); const j = i + dir; if (j < 0 || j >= s.length) return fs; [s[i], s[j]] = [s[j], s[i]]; return s.map((x, k) => ({ ...x, sort: k + 1 })); }, 'reordered details');
  const saveField = (f: FieldDef, isNew: boolean) => { changeFields((fs) => (isNew ? [...fs, f] : fs.map((x) => (x.id === f.id ? f : x))), `${isNew ? 'added' : 'edited'} detail ${f.label}`); toast({ type: 'success', title: isNew ? `“${f.label}” added (draft)` : 'Detail updated (draft)', message: 'Publish the template to send it to workspaces' }); };
  const quickAdd = (s: ReturnType<typeof suggestionsFor>[number]) => item && saveField({ id: uid('fd'), packageId: pkg.id, itemId: item.id, key: keyOf(s.label), label: s.label, kind: s.kind, required: false, options: s.options, unit: s.unit, audience: 'both', createsObligation: s.reminder, sort: fields.length + 1, active: true }, true);
  const pick = (iid: string) => { setItemId(iid); setTimeout(() => document.getElementById('at-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };

  return (
    <div className="at">
      {/* template bar */}
      <div className="card at-pkgbar">
        <span className="icon-tile"><Layers size={18} /></span>
        <div className="grow" style={{ minWidth: 0 }}>
          <span className="xs muted">Template</span>
          <Select aria-label="Template" value={pkg.id} onChange={(e) => { const p = db.packages.find((x) => x.id === e.target.value)!; setPkgId(p.id); setCat([...new Set(p.items.map((i) => i.category))][0]); setItemId(undefined); setView(p.audience); }} style={{ maxWidth: 360 }}>
            {db.packages.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.audience === 'b2c' ? 'Family' : 'Business'})</option>)}
          </Select>
        </div>
        <span className="small muted hide-sm">Published v{pkg.version} · {workspaces} active workspace{workspaces === 1 ? '' : 's'}</span>
        {pkg.draftChanges > 0 ? <Badge tone="warning">{pkg.draftChanges} unpublished change{pkg.draftChanges > 1 ? 's' : ''}</Badge> : <Badge tone="success">Up to date</Badge>}
        {editable && <Link className={cx('btn btn-sm', pkg.draftChanges ? 'btn-primary' : '')} to={`/catalogues/packages/${pkg.id}`}><Rocket size={14} /> {pkg.draftChanges ? `Review & publish v${pkg.version + 1}` : 'Versions'}</Link>}
      </div>

      {intro && (
        <div className="at-intro card">
          <div className="at-steps">
            <div><span className="at-step-n">1</span><b>Category</b><span className="xs muted">A group — e.g. <i>Vehicles</i>, <i>Jewellery</i></span></div>
            <ChevronRight size={16} className="muted hide-sm" />
            <div><span className="at-step-n">2</span><b>Subcategory</b><span className="xs muted">A kind of item — e.g. <i>Car</i>, <i>Gold</i></span></div>
            <ChevronRight size={16} className="muted hide-sm" />
            <div><span className="at-step-n">3</span><b>Details</b><span className="xs muted">What its Add-asset form asks</span></div>
            <ChevronRight size={16} className="muted hide-sm" />
            <div><span className="at-step-n">4</span><b>Publish</b><span className="xs muted">Changes stay a draft until published to workspaces</span></div>
          </div>
          <button className="btn btn-ghost btn-sm btn-icon" aria-label="Hide this guide" onClick={() => { setIntro(false); try { localStorage.setItem('mynages.admin.designerIntro', 'hidden'); } catch { /* ignore */ } }}><X size={15} /></button>
        </div>
      )}

      <div className="at-grid">
        <aside className="card at-rail">
          <div className="at-rail-head"><b className="small">Categories</b>{!intro && <button className="btn btn-ghost btn-xs btn-icon" aria-label="Show the guide" onClick={() => setIntro(true)}><Info size={14} /></button>}</div>
          <div className="dt-search at-search"><Search size={14} /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a category or subcategory" aria-label="Find a category or subcategory" /></div>
          <div className="at-rail-list">
            {shownCats.map((c) => {
              const xs = pkg.items.filter((i) => i.category === c);
              const ic = icon(xs[0]?.iconId ?? '');
              return (
                <button key={c} className={cx('at-cat', c === curCat && 'on')} onClick={() => { setCat(c); setItemId(undefined); }}>
                  <span className="icon-tile sm">{ic ? <IconSvg path={ic.svg} size={15} /> : <FolderOpen size={15} />}</span>
                  <span className="grow"><b className="small">{c}</b><span className="xs muted" style={{ display: 'block' }}>{xs.length} subcategor{xs.length === 1 ? 'y' : 'ies'} · {xs.reduce((s, i) => s + db.fields.filter((f) => f.itemId === i.id && f.active).length, 0)} details</span></span>
                  <ChevronRight size={14} className="muted" />
                </button>
              );
            })}
            {!shownCats.length && <p className="xs muted" style={{ padding: 8 }}>{q ? `Nothing matches “${q}”.` : 'Empty template.'}</p>}
          </div>
          {editable && <button className="btn btn-sm at-rail-add" onClick={() => setNewCat(true)}><Plus size={14} /> New category</button>}
        </aside>

        <section className="stack">
          {!curCat ? (
            <div className="card card-pad stack-sm" style={{ alignItems: 'center', textAlign: 'center' }}><Layers size={22} /><b>This template is empty</b><span className="small muted">Start with a category and its first subcategory.</span>{editable && <button className="btn btn-primary btn-sm" onClick={() => setNewCat(true)}><Plus size={14} /> New category</button>}</div>
          ) : (
            <>
              <div className="card at-cathead">
                <span className="icon-tile lg">{icon(items[0]?.iconId ?? '') ? <IconSvg path={icon(items[0].iconId)!.svg} size={26} /> : <FolderOpen size={24} />}</span>
                <div className="grow" style={{ minWidth: 0 }}><h3 style={{ margin: 0 }}>{curCat}</h3><span className="small muted">{items.length} subcategor{items.length === 1 ? 'y' : 'ies'} in “{pkg.name}”</span></div>
                {editable && <button className="btn btn-sm" onClick={() => { const n = window.prompt('Rename category', curCat)?.trim(); if (!n || n === curCat) return; if (n.length < 2 || !/\p{L}/u.test(n)) { toast({ type: 'error', title: 'Enter a category name (at least 2 letters)' }); return; } if (cats.some((c) => c.toLowerCase() === n.toLowerCase())) { toast({ type: 'error', title: 'That category already exists' }); return; } setDb((d) => audited(markPackageDirty({ ...d, packages: d.packages.map((p) => (p.id === pkg.id ? { ...p, items: p.items.map((i) => (i.category === curCat ? { ...i, category: n } : i)) } : p)) }, pkg.id), 'renamed category', 'Template designer', `${pkg.code}: ${curCat} → ${n}`)); setCat(n); toast({ type: 'success', title: 'Category renamed (draft)' }); }}><Edit3 size={14} /> Rename</button>}
              </div>

              <div className="at-types">
                {items.map((i) => {
                  const fs = fieldsOf(i.id).filter((f) => f.active);
                  const ic = icon(i.iconId);
                  return (
                    <button key={i.id} className={cx('card at-type', i.id === itemId && 'on')} onClick={() => pick(i.id)}>
                      <span className="row" style={{ gap: 8 }}><span className="icon-tile sm">{ic && <IconSvg path={ic.svg} size={15} />}</span><b>{i.subcategory}</b></span>
                      <span className="xs muted">{fs.length} detail{fs.length === 1 ? '' : 's'} · {ASSET_CLASSES.find((a) => a.v === i.assetClass)?.name}</span>
                      <span className="row-wrap" style={{ gap: 4, marginTop: 6 }}>
                        {i.valuation === 'depreciation' && <Badge>Loses {i.depRate}%/yr</Badge>}
                        {i.obligationTypes.length > 0 && <Badge tone="info">{i.obligationTypes.length} reminder{i.obligationTypes.length > 1 ? 's' : ''}</Badge>}
                      </span>
                      <span className="at-type-cta xs">{i.id === itemId ? 'Editing below ↓' : 'Edit form'} <ChevronRight size={12} /></span>
                    </button>
                  );
                })}
                {editable && <button className="card at-type at-type-add" onClick={() => setItemEdit('new')}><Plus size={18} /><b className="small">New subcategory</b><span className="xs muted">in {curCat}</span></button>}
              </div>
              {!item && <p className="xs muted"><Lightbulb size={12} style={{ display: 'inline', verticalAlign: -2 }} /> Pick a subcategory to see and change the questions its Add-asset form asks.</p>}

              {item && (
                <div className="at-editor" id="at-editor">
                  <div className="card">
                    <div className="card-head">
                      <h3>Details asked for {item.subcategory}</h3>
                      {editable && <button className="btn btn-sm" onClick={() => setItemEdit(item)}><Settings2 size={14} /> Subcategory settings</button>}
                      {editable && <button className="btn btn-primary btn-sm" onClick={() => setFieldEdit('new')}><Plus size={14} /> Add a detail</button>}
                    </div>
                    <div className="card-body stack-sm">
                      <details className="at-base"><summary className="xs">Always asked for every asset — you don’t need to add these</summary><div className="row-wrap" style={{ gap: 4, marginTop: 6 }}>{['Name', 'Owner', 'Serial number', 'Purchase date & cost', 'Notes & tags'].map((b) => <span key={b} className="chip-static xs">{b}</span>)}</div></details>
                      {fields.length === 0 && <p className="small muted">No extra details yet — add one or pick a suggestion below.</p>}
                      {fields.map((f, i) => {
                        const k = kindOf(f.kind);
                        return (
                          <div key={f.id} className={cx('at-field', !f.active && 'off')}>
                            <span className="at-field-kind" title={k.name}>{k.icon}</span>
                            <span className="grow" style={{ minWidth: 0 }}>
                              <b className="small">{f.label}{f.unit ? ` (${f.unit})` : ''}</b>
                              <span className="xs muted" style={{ display: 'block' }}>{k.name}{f.options?.length ? ` · ${f.options.slice(0, 3).join(', ')}${f.options.length > 3 ? '…' : ''}` : ''}{f.createsObligation ? ` · reminds: ${oblName(f.createsObligation)}` : ''}{!f.active ? ' · hidden' : ''}</span>
                            </span>
                            {f.audience !== 'both' && <Badge tone="info">{f.audience === 'b2c' ? 'Family' : 'Business'}</Badge>}
                            {f.required ? <Badge tone="warning">Required</Badge> : <span className="xs muted hide-sm">Optional</span>}
                            {editable && (
                              <span className="row" style={{ gap: 0 }}>
                                <button className="btn btn-ghost btn-xs btn-icon" aria-label={`Move ${f.label} up`} disabled={i === 0} onClick={() => move(f, -1)}><ArrowUp size={13} /></button>
                                <button className="btn btn-ghost btn-xs btn-icon" aria-label={`Move ${f.label} down`} disabled={i === fields.length - 1} onClick={() => move(f, 1)}><ArrowDown size={13} /></button>
                                <button className="btn btn-ghost btn-xs btn-icon" aria-label={`Edit ${f.label}`} onClick={() => setFieldEdit(f)}><Edit3 size={13} /></button>
                                <button className="btn btn-ghost btn-xs btn-icon" aria-label={f.active ? `Hide ${f.label}` : `Show ${f.label}`} title={f.active ? 'Hide from the form' : 'Show again'}
                                  onClick={() => (f.active ? setAsk({ title: `Hide “${f.label}”?`, label: 'Hide', message: `After you publish, new and existing workspaces stop asking for it. Values already saved in workspaces are kept — you can show it again any time.`, run: () => changeFields((fs) => fs.map((x) => (x.id === f.id ? { ...x, active: false } : x)), `hid detail ${f.label}`) }) : changeFields((fs) => fs.map((x) => (x.id === f.id ? { ...x, active: true } : x)), `restored detail ${f.label}`))}>
                                  {f.active ? <EyeOff size={13} /> : <Eye size={13} />}
                                </button>
                              </span>
                            )}
                          </div>
                        );
                      })}
                      {editable && suggestionsFor(item, new Set(fields.map((f) => f.key)), pkg.audience).length > 0 && (
                        <div className="at-suggest">
                          <span className="xs muted"><Sparkles size={12} style={{ display: 'inline', verticalAlign: -2 }} /> Suggested — click to add:</span>
                          <div className="row-wrap" style={{ gap: 6 }}>{suggestionsFor(item, new Set(fields.map((f) => f.key)), pkg.audience).map((s) => <button key={s.label} className="chip-toggle" onClick={() => quickAdd(s)}><Plus size={12} /> {s.label}</button>)}</div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="card at-preview">
                    <div className="card-head"><Eye size={15} /><h3>Preview</h3><Segmented label="App" value={view} onChange={setView} options={[{ value: 'b2c', label: 'Family app' }, { value: 'b2b', label: 'Business app' }]} /></div>
                    <div className="card-body stack-sm">
                      <span className="xs muted">What people see when adding a {item.subcategory}</span>
                      <div className="at-preview-base xs muted">Name · Owner · Serial number · Purchase…</div>
                      {fields.filter((f) => f.active && (f.audience === 'both' || f.audience === view)).map((f) => (
                        <div key={f.id} className="field" style={{ marginBottom: 2 }}>
                          {f.kind !== 'boolean' && <span className="field-label">{f.label}{f.unit ? ` (${f.unit})` : ''}{f.required && <span className="req">*</span>}</span>}
                          <PreviewInput f={f} />
                          {f.help && <span className="field-hint">{f.help}</span>}
                          {f.createsObligation && <span className="xs muted"><BellRing size={11} style={{ display: 'inline', verticalAlign: -1 }} /> Sets a {oblName(f.createsObligation)} reminder</span>}
                        </div>
                      ))}
                      {!fields.some((f) => f.active && (f.audience === 'both' || f.audience === view)) && <p className="xs muted">No extra details in the {view === 'b2c' ? 'family' : 'business'} app — only the standard questions.</p>}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {newCat && <NewCategoryDrawer pkg={pkg} onClose={() => setNewCat(false)} onSaved={(c, iid) => { setCat(c); pick(iid); }} />}
      {itemEdit && curCat && <SubcategoryDrawer pkg={pkg} item={itemEdit === 'new' ? undefined : itemEdit} category={curCat} onClose={() => setItemEdit(null)} onSaved={(iid) => pick(iid)} />}
      {fieldEdit && item && <DetailDrawer pkgAud={pkg.audience} item={item} existing={fields} field={fieldEdit === 'new' ? undefined : fieldEdit} onClose={() => setFieldEdit(null)} onSave={(f, isNew) => saveField({ ...f, packageId: pkg.id, itemId: item.id, sort: isNew ? fields.length + 1 : f.sort }, isNew)} />}
      <Modal open={!!ask} onClose={() => setAsk(null)} title={ask?.title} size="sm" footer={<><button className="btn" onClick={() => setAsk(null)}>Cancel</button><button className="btn btn-primary" onClick={() => { ask?.run(); setAsk(null); toast({ type: 'success', title: 'Saved as draft', message: 'Publish to apply it' }); }}>{ask?.label}</button></>}><p className="small">{ask?.message}</p></Modal>
    </div>
  );
}

function PreviewInput({ f }: { f: Pick<FieldDef, 'kind' | 'label' | 'options' | 'unit'> }) {
  if (f.kind === 'boolean') return <label className="check"><input type="checkbox" disabled /> <span>{f.label}</span></label>;
  if (f.kind === 'dropdown') return <select className="select" disabled><option>{f.options?.length ? `Choose — ${f.options.slice(0, 3).join(' / ')}` : 'Choose…'}</option></select>;
  if (f.kind === 'multi_select') return <div className="row-wrap" style={{ gap: 4 }}>{(f.options ?? ['Option']).slice(0, 4).map((o) => <span key={o} className="chip-static xs">{o}</span>)}</div>;
  if (f.kind === 'currency') return <div className="input-group"><span className="addon">₹</span><input className="input" disabled placeholder="0" /></div>;
  const ph = f.kind === 'contact' ? 'Pick a contact' : f.kind === 'family_member' ? 'Pick a family member' : f.kind === 'property' ? 'Pick a property / site' : f.kind === 'file' ? 'Upload a file…' : f.unit ?? '';
  return <input className="input" disabled type={f.kind === 'date' ? 'date' : 'text'} placeholder={ph} />;
}

// ---------------------------------------------------------------- add / edit a detail
function DetailDrawer({ pkgAud, item, existing, field, onClose, onSave }: { pkgAud: 'b2c' | 'b2b'; item: PackageItem; existing: FieldDef[]; field?: FieldDef; onClose: () => void; onSave: (f: FieldDef, isNew: boolean) => void }) {
  const kinds = KINDS.filter((k) => !k.only || k.only === pkgAud || field?.kind === k.kind);
  const [kind, setKind] = useState<FieldKind>(field?.kind ?? 'text');
  const [lab, setLab] = useState(field?.label ?? '');
  const [help, setHelp] = useState(field?.help ?? '');
  const [unit, setUnit] = useState(field?.unit ?? '');
  const [opts, setOpts] = useState<string[]>(field?.options ?? []);
  const [optIn, setOptIn] = useState('');
  const [required, setRequired] = useState(field?.required ?? false);
  const [aud, setAud] = useState<Aud>(field?.audience ?? 'both');
  const [rem, setRem] = useState(field?.createsObligation ?? '');
  const [section, setSection] = useState(field?.section ?? '');
  const [err, setErr] = useState<Record<string, string | undefined>>({});
  const needsOpts = kind === 'dropdown' || kind === 'multi_select';
  const key = field?.key ?? keyOf(lab);
  const addOpt = () => {
    const o = optIn.trim();
    if (!o) return;
    if (opts.some((x) => x.toLowerCase() === o.toLowerCase())) { setErr({ ...err, opts: `“${o}” is already in the list` }); return; }
    setOpts([...opts, o.slice(0, 40)]); setOptIn(''); setErr({ ...err, opts: undefined });
  };
  const save = () => {
    const e: Record<string, string | undefined> = {};
    const l = lab.trim();
    if (l.length < 2) e.lab = 'Give the detail a name (at least 2 characters)';
    else if (!/\p{L}/u.test(l)) e.lab = 'Use letters in the name';
    else if (!field && RESERVED.includes(keyOf(l))) e.lab = 'Every asset already asks for this — no need to add it';
    else if (existing.some((f) => f.id !== field?.id && (f.key === keyOf(l) || f.label.toLowerCase() === l.toLowerCase()))) e.lab = `${item.subcategory} already has a detail with this name`;
    if (needsOpts && opts.length < 2) e.opts = 'Add at least 2 choices';
    if (unit.length > 12) e.unit = 'Keep the unit short, e.g. g, kVA, km';
    setErr(e);
    if (Object.values(e).some(Boolean)) return;
    onSave({ ...(field ?? { active: true, sort: 0 } as FieldDef), id: field?.id ?? uid('fd'), key, label: l, kind, required, options: needsOpts ? opts : undefined, unit: (kind === 'number' || kind === 'dropdown') && unit.trim() ? unit.trim() : undefined, section: section.trim() || undefined, help: help.trim() || undefined, audience: aud, createsObligation: kind === 'date' && rem ? rem : undefined }, !field);
    onClose();
  };
  return (
    <Drawer open onClose={onClose} title={field ? `Edit “${field.label}”` : `Add a detail to ${item.subcategory}`} icon={<span className="icon-tile sm"><ListChecks size={17} /></span>}>
      <div className="stack">
        <div className="stack-sm">
          <b className="small">1. What kind of answer?</b>
          <div className="at-kinds" role="radiogroup" aria-label="Kind of answer">
            {kinds.map((k) => (
              <button key={k.kind} type="button" role="radio" aria-checked={kind === k.kind} className={cx('at-kind', kind === k.kind && 'on')} onClick={() => setKind(k.kind)}>
                <span className="at-kind-icon">{k.icon}</span><b className="small">{k.name}</b><span className="xs muted">{k.example}</span>{kind === k.kind && <Check size={14} className="at-kind-check" />}
              </button>
            ))}
          </div>
        </div>
        <div className="stack-sm">
          <b className="small">2. What should the form ask?</b>
          <Field label="Question / detail name" required error={err.lab}><Input autoFocus value={lab} maxLength={50} invalid={!!err.lab} placeholder={kindOf(kind).placeholder} onChange={(e) => { setLab(e.target.value); setErr({ ...err, lab: undefined }); }} /></Field>
          {needsOpts && (
            <Field label="Choices people can pick" required error={err.opts} hint="Type a choice and press Enter">
              <div className="stack-sm">
                <div className="row-wrap" style={{ gap: 6 }}>{opts.map((o, i) => <span key={o} className="chip-static xs at-opt">{o}<button type="button" aria-label={`Remove ${o}`} onClick={() => setOpts(opts.filter((_, j) => j !== i))}><X size={11} /></button></span>)}{!opts.length && <span className="xs muted">No choices yet</span>}</div>
                <div className="row" style={{ gap: 6 }}><Input value={optIn} maxLength={40} placeholder="e.g. Diesel" aria-label="New choice" onChange={(e) => setOptIn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOpt(); } }} /><button type="button" className="btn btn-sm" onClick={addOpt}><Plus size={14} /> Add</button></div>
              </div>
            </Field>
          )}
          {(kind === 'number' || kind === 'dropdown') && <Field label="Unit (optional)" error={err.unit} hint="Shown next to the answer, e.g. g, kVA, km"><Input value={unit} maxLength={12} onChange={(e) => setUnit(e.target.value)} placeholder="e.g. g" /></Field>}
          {kind === 'date' && (
            <Field label="Remind before this date?" hint="Workspaces get an automatic reminder of this kind">
              <Select value={rem} onChange={(e) => setRem(e.target.value)}><option value="">No reminder</option>{OBL.map((o) => <option key={o} value={o}>{oblName(o)}</option>)}</Select>
            </Field>
          )}
          <Field label="Tip under the field (optional)" hint="Helps people fill it correctly"><Textarea value={help} maxLength={140} rows={2} onChange={(e) => setHelp(e.target.value)} placeholder="e.g. Printed on the RC book" /></Field>
        </div>
        <div className="stack-sm">
          <b className="small">3. Who sees it & rules</b>
          <Segmented<Aud> label="Shown in" value={aud} onChange={setAud} options={[{ value: 'both', label: 'Both apps' }, { value: 'b2c', label: 'Family app' }, { value: 'b2b', label: 'Business app' }]} />
          <span className="xs muted">{AUD_LABEL[aud]} — {aud === 'both' ? 'families and businesses both see it' : aud === 'b2c' ? 'hidden in business workspaces' : 'hidden in family workspaces'}</span>
          <Checkbox checked={required} onChange={setRequired}><b>Required</b> — people must fill this before saving</Checkbox>
        </div>
        <details className="at-adv">
          <summary className="small">Advanced</summary>
          <div className="stack-sm" style={{ marginTop: 8 }}>
            <Field label="Group heading on the form (optional)" hint="Details with the same heading appear together"><Input value={section} maxLength={30} onChange={(e) => setSection(e.target.value)} placeholder="e.g. Registration" /></Field>
            <p className="xs muted">Data name used in exports and imports: <code>{key || '—'}</code>{field ? ' (fixed — workspaces already store data under it)' : ''}</p>
          </div>
        </details>
        <div className="card card-pad at-mini">
          <span className="xs muted" style={{ display: 'block', marginBottom: 6 }}><Eye size={12} style={{ display: 'inline', verticalAlign: -2 }} /> How it will look</span>
          <div className="field">
            {kind !== 'boolean' && <span className="field-label">{lab || kindOf(kind).placeholder.replace('e.g. ', '')}{unit && (kind === 'number' || kind === 'dropdown') ? ` (${unit})` : ''}{required && <span className="req">*</span>}</span>}
            <PreviewInput f={{ kind, label: lab || kindOf(kind).placeholder.replace('e.g. ', ''), options: opts.length ? opts : undefined, unit: unit || undefined }} />
            {help && <span className="field-hint">{help}</span>}
          </div>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>{field ? 'Save changes' : 'Add detail'}</button></div>
      </div>
    </Drawer>
  );
}

// ---------------------------------------------------------------- subcategory (package item)
function SubcategoryFields({ db, sub, setSub, iconId, setIconId, cls, setCls, val, setVal, rate, setRate, rems, setRems, err }: {
  db: ReturnType<typeof useDb>; sub: string; setSub: (s: string) => void; iconId: string; setIconId: (s: string) => void; cls: PackageItem['assetClass']; setCls: (c: PackageItem['assetClass']) => void;
  val: PackageItem['valuation']; setVal: (v: PackageItem['valuation']) => void; rate: string; setRate: (s: string) => void; rems: string[]; setRems: (r: string[]) => void; err: Record<string, string | undefined>;
}) {
  const [iq, setIq] = useState('');
  return (
    <>
      <Field label="Subcategory name" required error={err.sub}><Input value={sub} maxLength={40} invalid={!!err.sub} onChange={(e) => setSub(e.target.value)} placeholder="e.g. Electric scooter" /></Field>
      <div className="field">
        <span className="field-label">Icon</span>
        <div className="dt-search at-search" style={{ marginBottom: 6 }}><Search size={14} /><input className="input" value={iq} onChange={(e) => setIq(e.target.value)} placeholder="Search icons, e.g. car, gold" aria-label="Search icons" /></div>
        <div className="at-icons">{db.icons.filter((i) => !iq || `${i.name} ${i.tags.join(' ')}`.toLowerCase().includes(iq.toLowerCase())).map((i) => <button key={i.id} type="button" title={i.name} aria-label={i.name} aria-pressed={iconId === i.id} className={cx('at-icon', iconId === i.id && 'on')} onClick={() => setIconId(i.id)}><IconSvg path={i.svg} size={18} /></button>)}</div>
      </div>
      <div className="field">
        <span className="field-label">What kind of asset is it?</span>
        <div className="at-kinds">{ASSET_CLASSES.map((a) => <button key={a.v} type="button" aria-pressed={cls === a.v} className={cx('at-kind', cls === a.v && 'on')} onClick={() => setCls(a.v)}><span className="at-kind-icon"><Building2 size={16} /></span><b className="small">{a.name}</b><span className="xs muted">{a.ex}</span></button>)}</div>
      </div>
      <Field label="How is its value tracked?">
        <Select value={val} onChange={(e) => setVal(e.target.value as PackageItem['valuation'])}>
          <option value="depreciation">It loses value every year</option><option value="manual">The owner enters the value</option><option value="none">Value isn’t tracked</option>
        </Select>
      </Field>
      {val === 'depreciation' && <Field label="Loses how much per year (%)" error={err.rate}><Input value={rate} inputMode="decimal" maxLength={5} style={{ width: 110 }} onChange={(e) => setRate(e.target.value.replace(/[^\d.]/g, ''))} /></Field>}
      <Field label="Reminders to suggest when someone adds one" hint="e.g. a car suggests Insurance premium and PUC">
        <div className="row-wrap" style={{ gap: 6 }}>{OBL.map((o) => <button key={o} type="button" className="chip-toggle" aria-pressed={rems.includes(o)} onClick={() => setRems(rems.includes(o) ? rems.filter((x) => x !== o) : [...rems, o])}>{oblName(o)}</button>)}</div>
      </Field>
    </>
  );
}

function useItemState(item?: PackageItem) {
  const [sub, setSub] = useState(item?.subcategory ?? '');
  const [iconId, setIconId] = useState(item?.iconId ?? 'ic_box');
  const [cls, setCls] = useState<PackageItem['assetClass']>(item?.assetClass ?? 'physical');
  const [val, setVal] = useState<PackageItem['valuation']>(item?.valuation ?? 'depreciation');
  const [rate, setRate] = useState(String(item?.depRate ?? 15));
  const [rems, setRems] = useState<string[]>(item?.obligationTypes ?? []);
  return { sub, setSub, iconId, setIconId, cls, setCls, val, setVal, rate, setRate, rems, setRems };
}
function checkItem(pkg: CategoryPackage, category: string, s: ReturnType<typeof useItemState>, selfId?: string) {
  const e: Record<string, string | undefined> = {};
  const n = s.sub.trim();
  if (n.length < 2 || !/\p{L}/u.test(n)) e.sub = 'Enter a subcategory name (at least 2 letters)';
  else if (pkg.items.some((i) => i.id !== selfId && i.category === category && i.subcategory.toLowerCase() === n.toLowerCase())) e.sub = `${category} already has this subcategory`;
  if (s.val === 'depreciation' && !(Number(s.rate) > 0 && Number(s.rate) <= 100)) e.rate = 'Between 1 and 100%';
  return e;
}
function writeItem(pkg: CategoryPackage, category: string, s: ReturnType<typeof useItemState>, item?: PackageItem): PackageItem {
  const row: PackageItem = { id: item?.id ?? uid('pi'), category, subcategory: s.sub.trim(), iconId: s.iconId, assetClass: s.cls, valuation: s.val, depRate: s.val === 'depreciation' ? Number(s.rate) : undefined, obligationTypes: s.rems, sort: item?.sort ?? pkg.items.length + 1 };
  setDb((d) => audited(markPackageDirty({ ...d, packages: d.packages.map((p) => (p.id === pkg.id ? { ...p, items: item ? p.items.map((i) => (i.id === row.id ? row : i)) : [...p.items, row] } : p)) }, pkg.id), item ? 'edited subcategory' : 'added subcategory', 'Template designer', `${pkg.code}: ${category} › ${row.subcategory}`));
  return row;
}

function SubcategoryDrawer({ pkg, item, category, onClose, onSaved }: { pkg: CategoryPackage; item?: PackageItem; category: string; onClose: () => void; onSaved: (id: string) => void }) {
  const db = useDb();
  const toast = useToast();
  const s = useItemState(item);
  const [err, setErr] = useState<Record<string, string | undefined>>({});
  const [del, setDel] = useState(false);
  const save = () => {
    const e = checkItem(pkg, category, s, item?.id);
    setErr(e);
    if (Object.values(e).some(Boolean)) return;
    const row = writeItem(pkg, category, s, item);
    toast({ type: 'success', title: item ? 'Subcategory updated (draft)' : `“${row.subcategory}” added (draft)`, message: item ? 'Publish to apply it' : 'Next: add the details its form should ask' });
    onSaved(row.id); onClose();
  };
  return (
    <Drawer open onClose={onClose} title={item ? `${item.subcategory} — settings` : `New subcategory in ${category}`} icon={<span className="icon-tile sm"><Settings2 size={17} /></span>}>
      <div className="stack">
        <SubcategoryFields db={db} {...s} err={err} />
        <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
          {item ? <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setDel(true)}><Trash2 size={14} /> Remove from template</button> : <span />}
          <span className="row" style={{ gap: 8 }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>{item ? 'Save changes' : 'Add subcategory'}</button></span>
        </div>
      </div>
      <Modal open={del} onClose={() => setDel(false)} title={`Remove “${item?.subcategory}” from the template?`} size="sm"
        footer={<><button className="btn" onClick={() => setDel(false)}>Cancel</button><button className="btn btn-danger" onClick={() => {
          if (!item) return;
          setDb((d) => audited(markPackageDirty({ ...d, packages: d.packages.map((p) => (p.id === pkg.id ? { ...p, items: p.items.filter((i) => i.id !== item.id) } : p)), fields: d.fields.filter((f) => f.itemId !== item.id) }, pkg.id), 'removed subcategory', 'Template designer', `${pkg.code}: ${item.category} › ${item.subcategory}`));
          toast({ type: 'success', title: 'Removed (draft)', message: 'New workspaces won’t get it after you publish' }); setDel(false); onClose();
        }}>Remove</button></>}>
        <p className="small">After you publish, <b>new</b> workspaces won’t get this subcategory. Workspaces that already have it keep it and all their assets — nothing is deleted there.</p>
      </Modal>
    </Drawer>
  );
}

function NewCategoryDrawer({ pkg, onClose, onSaved }: { pkg: CategoryPackage; onClose: () => void; onSaved: (cat: string, itemId: string) => void }) {
  const db = useDb();
  const toast = useToast();
  const [name, setName] = useState('');
  const s = useItemState();
  const [err, setErr] = useState<Record<string, string | undefined>>({});
  const save = () => {
    const n = name.trim();
    const e: Record<string, string | undefined> = { ...checkItem(pkg, n, s) };
    if (n.length < 2 || !/\p{L}/u.test(n)) e.name = 'Enter a category name (at least 2 letters)';
    else if (pkg.items.some((i) => i.category.toLowerCase() === n.toLowerCase())) e.name = 'This category already exists in the template';
    setErr(e);
    if (Object.values(e).some(Boolean)) return;
    const row = writeItem(pkg, n, s);
    toast({ type: 'success', title: `Category “${n}” added (draft)`, message: 'Next: add the details its form should ask' });
    onSaved(n, row.id); onClose();
  };
  return (
    <Drawer open onClose={onClose} title={`New category in ${pkg.name}`} icon={<span className="icon-tile sm"><Layers size={17} /></span>}>
      <div className="stack">
        <Field label="Category name" required error={err.name} hint="A group of similar assets, e.g. Kitchen equipment, Pets"><Input autoFocus value={name} maxLength={40} invalid={!!err.name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kitchen equipment" /></Field>
        <p className="small muted" style={{ margin: 0 }}>Every category needs at least one subcategory — add the first one:</p>
        <SubcategoryFields db={db} {...s} err={err} />
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>Create category</button></div>
      </div>
    </Drawer>
  );
}
