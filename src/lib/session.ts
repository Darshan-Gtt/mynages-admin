import { useSyncExternalStore } from 'react';
import { useDb } from './store';
import type { Admin, AdminRole } from './types';

const KEY = 'mynages.admin.session';
const listeners = new Set<() => void>();
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
let user: string | null = read();
const emit = () => listeners.forEach((l) => l());
const sub = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

export function signIn(id: string) { user = id; try { localStorage.setItem(KEY, id); } catch { /* ignore */ } emit(); }
export function signOut() { user = null; try { localStorage.removeItem(KEY); } catch { /* ignore */ } emit(); }
export const currentAdminId = () => user ?? 'system';

export function useAdmin(): Admin | null {
  const id = useSyncExternalStore(sub, () => user);
  const db = useDb();
  const a = db.admins.find((x) => x.id === id);
  return a && a.status === 'active' ? a : null;
}

/**
 * Admin areas and who may use them. The PRD names the three roles (super_admin, support, content) but not
 * their exact rights — this split is our proposal, listed in the README for confirmation.
 */
export type Area = 'dashboard' | 'tenants' | 'tenant_lifecycle' | 'purge' | 'signups' | 'support_access' | 'enquiries' | 'tickets' | 'privacy' | 'microsite' | 'catalogues' | 'masters' | 'plans' | 'billing' | 'refunds' | 'ai' | 'patches' | 'admins' | 'audit';
const RIGHTS: Record<AdminRole, Area[] | 'all'> = {
  super_admin: 'all',
  support: ['dashboard', 'tenants', 'tenant_lifecycle', 'signups', 'support_access', 'enquiries', 'tickets', 'privacy', 'billing', 'audit'],
  content: ['dashboard', 'microsite', 'catalogues', 'masters', 'ai', 'enquiries'],
};
export function can(a: Admin | null, area: Area) {
  if (!a) return false;
  const r = RIGHTS[a.role];
  return r === 'all' || r.includes(area);
}
export const ROLE_LABEL: Record<AdminRole, string> = { super_admin: 'Super admin', support: 'Support', content: 'Content' };
