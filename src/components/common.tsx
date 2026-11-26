import { useState, type ReactNode } from 'react';
import { Copy, Edit3, Plus, Trash2 } from 'lucide-react';
import { Badge, PageHeader, RowMenu, type MenuItem, type Tone } from './ui/Misc';
import { DataTable, type Column, type Filter } from './ui/DataTable';
import { FormDrawer, type FieldSpec } from './ui/EntityForm';
import { ConfirmDialog } from './ui/Modal';
import { useToast } from './ui/Toast';
import { daysUntil } from '../lib/utils';
import type { LifecycleState, ProvisioningState, SubStatus } from '../lib/types';

const TONES: Record<string, Tone> = {
  active: 'success', trialing: 'info', past_due: 'warning', cancelled: 'neutral', expired: 'danger', suspended: 'warning', archived: 'neutral', purged: 'danger',
  pending: 'warning', provisioning: 'info', failed: 'danger', succeeded: 'success', running: 'info', queued: 'neutral', verified: 'info', completed: 'success',
  new: 'brand', in_progress: 'info', open: 'warning', resolved: 'success', closed: 'neutral', received: 'warning', rejected: 'danger',
  paid: 'success', refunded: 'neutral', void: 'neutral', credit_note: 'info', in_grace: 'warning', revoked: 'danger', given: 'success', declined: 'danger', disabled: 'neutral',
  high: 'danger', normal: 'info', low: 'neutral', published: 'success', draft: 'neutral',
};
export const label = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
export function StatusBadge({ s, text }: { s: string; text?: string }) {
  return <Badge tone={TONES[s] ?? 'neutral'}>{text ?? label(s)}</Badge>;
}
export const SubBadge = ({ s }: { s: SubStatus }) => <StatusBadge s={s} />;
export const LifeBadge = ({ s }: { s: LifecycleState }) => <StatusBadge s={s} />;
export const ProvBadge = ({ s }: { s: ProvisioningState }) => <StatusBadge s={s} text={s === 'active' ? 'Live' : undefined} />;

export function DueBadge({ due, done }: { due: string; done?: boolean }) {
  if (done) return <Badge tone="success">Done</Badge>;
  const n = daysUntil(due);
  return <Badge tone={n < 0 ? 'danger' : n <= 3 ? 'warning' : 'info'}>{n < 0 ? `Overdue ${-n}d` : n === 0 ? 'Due today' : `${n}d left`}</Badge>;
}

export function Usage({ used, max, unit = '' }: { used: number; max: number | null; unit?: string }) {
  if (max === null) return <span className="small">{used.toLocaleString('en-IN')}{unit} <span className="muted xs">/ unlimited</span></span>;
  const pct = Math.min(100, max ? (used / max) * 100 : 0);
  return (
    <div style={{ minWidth: 120 }}>
      <div className="row between xs"><span>{used.toLocaleString('en-IN')}{unit}</span><span className="muted">/ {max.toLocaleString('en-IN')}{unit}</span></div>
      <div className={`progress ${pct >= 100 ? 'danger' : pct >= 80 ? 'warn' : ''}`}><span style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

/**
 * Generic list + drawer editor used by masters, microsite content, theme presets, IT blocks, admins…
 * Validation errors thrown from `save` show inside the form.
 */
export function CrudPage<T extends { id: string }, V extends Record<string, unknown>>({
  title, subtitle, icon, rows, columns, fields, toForm, blank, save, remove, search, filters, entity, canEdit = true, extraActions, header = true, toolbar, initialSort, exportName, afterForm,
}: {
  title: string; subtitle?: ReactNode; icon?: ReactNode; rows: T[]; columns: Column<T>[]; fields: FieldSpec<V>[] | ((row?: T) => FieldSpec<V>[]);
  toForm: (row: T) => V; blank: () => V; save: (v: V, row?: T) => void; remove?: (row: T) => void | string; search?: (r: T) => string; filters?: Filter<T>[];
  entity: string; canEdit?: boolean; extraActions?: (row: T) => MenuItem[]; header?: boolean; toolbar?: ReactNode; initialSort?: { key: string; dir: 'asc' | 'desc' }; exportName?: string;
  afterForm?: (v: V, row?: T) => ReactNode;
}) {
  const toast = useToast();
  const [edit, setEdit] = useState<{ row?: T; copy?: boolean } | null>(null);
  const [del, setDel] = useState<T | null>(null);
  const fs = (r?: T) => (typeof fields === 'function' ? fields(r) : fields);
  return (
    <>
      {header && <PageHeader title={title} subtitle={subtitle} icon={icon} actions={canEdit && <button className="btn btn-primary btn-sm" onClick={() => setEdit({})}><Plus size={15} /> Add {entity.toLowerCase()}</button>} />}
      <DataTable<T>
        rows={rows} rowKey={(r) => r.id} search={search} filters={filters} initialSort={initialSort} exportName={exportName}
        toolbar={<>{toolbar}{!header && canEdit && <button className="btn btn-primary btn-sm" onClick={() => setEdit({})}><Plus size={15} /> Add {entity.toLowerCase()}</button>}</>}
        onRowClick={canEdit ? (r) => setEdit({ row: r }) : undefined}
        columns={[...columns, ...(canEdit ? [{ key: '_m', header: '', className: 'actions', render: (r: T) => <RowMenu items={[
          { label: 'Edit', icon: <Edit3 size={14} />, onClick: () => setEdit({ row: r }) },
          { label: 'Duplicate', icon: <Copy size={14} />, onClick: () => setEdit({ row: r, copy: true }) },
          ...(extraActions?.(r) ?? []),
          ...(remove ? [{ label: 'Delete', icon: <Trash2 size={14} />, danger: true, divider: true, onClick: () => setDel(r) }] : []),
        ]} /> }] : [])]}
      />
      <FormDrawer<V>
        open={!!edit} onClose={() => setEdit(null)} title={edit?.row && !edit.copy ? `Edit ${entity.toLowerCase()}` : `New ${entity.toLowerCase()}`}
        fields={fs(edit?.row)} initial={edit?.row ? toForm(edit.row) : blank()}
        after={afterForm ? (v) => afterForm(v, edit?.copy ? undefined : edit?.row) : undefined}
        onSubmit={(v) => { save(v, edit?.copy ? undefined : edit?.row); toast({ type: 'success', title: `${entity} ${edit?.row && !edit.copy ? 'updated' : 'added'}` }); setEdit(null); }}
      />
      <ConfirmDialog open={!!del} title={`Delete ${entity.toLowerCase()}?`} message="This is written to the platform audit log. Workspaces already using it keep their copy." onClose={() => setDel(null)}
        onConfirm={() => { if (!del || !remove) return; const r = remove(del); if (typeof r === 'string') toast({ type: 'error', title: 'Can’t delete', message: r }); else toast({ type: 'success', title: `${entity} deleted` }); }} />
    </>
  );
}
