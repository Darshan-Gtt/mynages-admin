import type {
  Admin, AiSettings, Banner, BrandTokens, CategoryPackage, CountryPack, Db, Enquiry, Faq, FieldDef, FieldKind, Icon, Invoice, ItBlock, MasterKey, MasterRow, PackageItem, Patch, Payment, Plan,
  PrivacyRequest, ProvisioningJob, SignupRequest, StoreTxn, Subscription, SupportGrant, Tenant, ThemePreset, Ticket,
} from '../lib/types';
import { addDays, addMonths, today } from '../lib/utils';
import { ICON_SEED } from './icons';

export const DB_VERSION = 3;
const d = (n: number) => addDays(today(), n);
const ts = (n: number, h = 10, m = 15) => `${d(n)}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;

// ---------------------------------------------------------------- admins
const ADMINS: Admin[] = [
  { id: 'ad_priya', name: 'Priya Menon', email: 'priya.menon@mynages.com', role: 'super_admin', status: 'active', mfa: true, lastLoginAt: ts(-1, 18), createdAt: ts(-400) },
  { id: 'ad_rahul', name: 'Rahul Deshpande', email: 'rahul.deshpande@mynages.com', role: 'support', status: 'active', mfa: true, lastLoginAt: ts(0, 9), createdAt: ts(-300) },
  { id: 'ad_kavya', name: 'Kavya Iyer', email: 'kavya.iyer@mynages.com', role: 'content', status: 'active', mfa: true, lastLoginAt: ts(-2, 14), createdAt: ts(-220) },
  { id: 'ad_imran', name: 'Imran Shaikh', email: 'imran.shaikh@mynages.com', role: 'support', status: 'active', mfa: true, lastLoginAt: ts(-3, 11), createdAt: ts(-120) },
  { id: 'ad_neha', name: 'Neha Kapoor', email: 'neha.kapoor@mynages.com', role: 'support', status: 'disabled', mfa: false, lastLoginAt: ts(-60, 16), createdAt: ts(-350) },
];

// ---------------------------------------------------------------- plans (PRD §10.2, §10.8 — prices indicative)
const ALL_B2C = ['insurance', 'warranties', 'maintenance', 'qr', 'reports', 'health', 'savings'];
const ALL_B2B = ['assets', 'documents', 'renewals', 'tasks', 'custody', 'requests', 'maintenance', 'warranties', 'insurance', 'labels', 'compliance', 'finance', 'vendors', 'reports'];
const PLANS: Plan[] = [
  { id: 'pl_ind', code: 'in_b2c_individual', name: 'Individual', audience: 'b2c', country: 'IN', trialDays: 14, monthly: 99, yearly: 990, gstPct: 18, sort: 1, active: true, storeIds: { apple: 'com.mynages.individual.m', google: 'mynages_individual' },
    ent: { maxAssets: 100, maxMembers: 0, maxUsers: null, maxBranches: null, storageMb: 5120, aiCaptures: 10, modules: ['insurance', 'warranties', 'maintenance', 'qr', 'reports'], reminderChannels: ['push', 'whatsapp'], externalShare: 'No', reports: 'All core' } },
  { id: 'pl_fam', code: 'in_b2c_family', name: 'Family', audience: 'b2c', country: 'IN', trialDays: 14, monthly: 199, yearly: 1990, gstPct: 18, sort: 2, active: true, storeIds: { apple: 'com.mynages.family.m', google: 'mynages_family' },
    ent: { maxAssets: 300, maxMembers: 4, maxUsers: null, maxBranches: null, storageMb: 20480, aiCaptures: 30, modules: ALL_B2C.filter((m) => m !== 'savings'), reminderChannels: ['push', 'whatsapp'], externalShare: '7-day links', reports: 'All' } },
  { id: 'pl_famplus', code: 'in_b2c_family_plus', name: 'Family Plus', audience: 'b2c', country: 'IN', trialDays: 14, monthly: 349, yearly: 3490, gstPct: 18, sort: 3, active: true, storeIds: { apple: 'com.mynages.familyplus.m', google: 'mynages_family_plus' },
    ent: { maxAssets: null, maxMembers: 8, maxUsers: null, maxBranches: null, storageMb: 51200, aiCaptures: 100, modules: ALL_B2C, reminderChannels: ['push', 'whatsapp', 'email'], externalShare: 'Any expiry', reports: 'All' } },
  { id: 'pl_bstart', code: 'in_b2b_starter', name: 'Business Starter', audience: 'b2b', country: 'IN', trialDays: 30, monthly: 4999, yearly: 49990, gstPct: 18, sort: 4, active: true, storeIds: {},
    ent: { maxAssets: 500, maxMembers: null, maxUsers: 15, maxBranches: 2, storageMb: 51200, aiCaptures: 100, modules: ['assets', 'documents', 'renewals', 'tasks', 'custody', 'maintenance', 'warranties', 'insurance', 'labels', 'reports'], reminderChannels: ['email', 'push'], externalShare: '7-day links', reports: 'Standard' } },
  { id: 'pl_bgrowth', code: 'in_b2b_growth', name: 'Business Growth', audience: 'b2b', country: 'IN', trialDays: 30, monthly: 12999, yearly: 129990, gstPct: 18, sort: 5, active: true, storeIds: {},
    ent: { maxAssets: 5000, maxMembers: null, maxUsers: 75, maxBranches: 10, storageMb: 204800, aiCaptures: 500, modules: ALL_B2B, reminderChannels: ['email', 'push', 'whatsapp'], externalShare: 'Any expiry', reports: 'All + scheduled' } },
  { id: 'pl_bent', code: 'in_b2b_enterprise', name: 'Enterprise', audience: 'b2b', country: 'IN', trialDays: 30, monthly: 0, yearly: 0, gstPct: 18, sort: 6, active: true, storeIds: {},
    ent: { maxAssets: null, maxMembers: null, maxUsers: null, maxBranches: null, storageMb: 1048576, aiCaptures: 5000, modules: ALL_B2B, reminderChannels: ['email', 'push', 'whatsapp', 'sms'], externalShare: 'Any expiry', reports: 'All + API' } },
];

// ---------------------------------------------------------------- tenants
const brand = (name: string, primary: string, secondary: string, accent: string, font = 'Poppins'): BrandTokens => ({ displayName: name, primary, secondary, accent, mode: 'light', font, radius: 'rounded', loginWelcome: `Welcome to ${name}. Sign in with your work email or mobile.`, pdfFooter: `${name} · Confidential`, emailFooter: `${name} · Powered by Mynages` });

interface TSeed { id: string; type: 'individual' | 'business'; name: string; slug: string; owner: string; email: string; mobile: string; city: string; plan: string; status: Subscription['status']; channel: Subscription['channel']; cycle: 'monthly' | 'yearly'; age: number; assets: number; members: number; storage: number; ai: number; prov?: Tenant['provisioning']; life?: Tenant['lifecycle']; industry?: string; template?: string; branches?: number; brand?: [string, string, string, string?]; lastActive?: number; seats?: number }
const TS: TSeed[] = [
  // business
  { id: 't_acme', type: 'business', name: 'Acme Engineering Pvt Ltd', slug: 'acme', owner: 'Meera Joshi', email: 'meera.joshi@acme-eng.in', mobile: '9822012345', city: 'Pune', plan: 'pl_bgrowth', status: 'active', channel: 'contract', cycle: 'yearly', age: 310, assets: 47, members: 14, storage: 2380, ai: 41, industry: 'Manufacturing', template: 'in_manufacturing', branches: 4, brand: ['#1E6FD9', '#0F2D3D', '#F4C76B'], seats: 50 },
  { id: 't_secure', type: 'business', name: 'Secure Hospital Asset Management', slug: 'secure-hospital', owner: 'Dr. Ramesh Gowda', email: 'ramesh.gowda@securehospital.example', mobile: '9845001122', city: 'Mysuru', plan: 'pl_bgrowth', status: 'active', channel: 'contract', cycle: 'yearly', age: 6, assets: 161, members: 15, storage: 640, ai: 0, industry: 'Healthcare', template: 'in_healthcare', branches: 4, brand: ['#0E7C86', '#0B3B4A', '#F4C76B'], seats: 250 },
  { id: 't_sahyadri', type: 'business', name: 'Sahyadri Multispeciality Hospitals', slug: 'sahyadri-hospitals', owner: 'Dr. Anand Kulkarni', email: 'anand.k@sahyadrihospitals.in', mobile: '9890112233', city: 'Pune', plan: 'pl_bgrowth', status: 'active', channel: 'contract', cycle: 'yearly', age: 240, assets: 1284, members: 58, storage: 41200, ai: 312, industry: 'Healthcare', template: 'in_healthcare', branches: 6, brand: ['#059669', '#064E3B', '#38BDF8'], seats: 75 },
  { id: 't_vidya', type: 'business', name: 'Vidya Valley School', slug: 'vidyavalley', owner: 'Sunita Rao', email: 'admin@vidyavalley.edu.in', mobile: '9765012398', city: 'Nashik', plan: 'pl_bstart', status: 'active', channel: 'contract', cycle: 'yearly', age: 180, assets: 412, members: 11, storage: 6100, ai: 22, industry: 'Education', template: 'in_education', branches: 1, brand: ['#9F1239', '#3F0D1A', '#FBBF24'], seats: 15 },
  { id: 't_kaveri', type: 'business', name: 'Kaveri Logistics LLP', slug: 'kaveri-logistics', owner: 'Ravi Shankar', email: 'ravi@kaverilogistics.com', mobile: '9845098450', city: 'Bengaluru', plan: 'pl_bstart', status: 'trialing', channel: 'contract', cycle: 'yearly', age: 12, assets: 86, members: 6, storage: 640, ai: 9, industry: 'Logistics', template: 'in_manufacturing', branches: 2 },
  { id: 't_nimbus', type: 'business', name: 'Nimbus Software Solutions', slug: 'nimbus', owner: 'Karthik Reddy', email: 'karthik@nimbussoft.io', mobile: '9849012121', city: 'Hyderabad', plan: 'pl_bent', status: 'active', channel: 'contract', cycle: 'yearly', age: 420, assets: 2210, members: 140, storage: 88200, ai: 980, industry: 'IT services', template: 'in_it', branches: 5, brand: ['#4F46E5', '#1E1B4B', '#22C55E', 'Inter'], seats: 200 },
  { id: 't_ganesh', type: 'business', name: 'Shree Ganesh Builders', slug: 'ganeshbuilders', owner: 'Mahesh Patil', email: 'mahesh@ganeshbuilders.co.in', mobile: '9922334455', city: 'Kolhapur', plan: 'pl_bstart', status: 'past_due', channel: 'contract', cycle: 'monthly', age: 150, assets: 230, members: 9, storage: 3100, ai: 14, industry: 'Construction', template: 'in_manufacturing', branches: 2 },
  { id: 't_coastal', type: 'business', name: 'Coastal Hotels & Resorts', slug: 'coastalhotels', owner: 'Joseph Fernandes', email: 'joseph@coastalhotels.in', mobile: '9823456789', city: 'Panaji', plan: 'pl_bstart', status: 'expired', channel: 'contract', cycle: 'yearly', age: 400, assets: 318, members: 12, storage: 4300, ai: 0, life: 'suspended', industry: 'Hospitality', template: 'in_manufacturing', branches: 3, lastActive: -40 },
  { id: 't_orbit', type: 'business', name: 'Orbit Fintech Pvt Ltd', slug: 'orbitfin', owner: 'Ishita Bose', email: 'ishita@orbitfin.in', mobile: '9830012345', city: 'Kolkata', plan: 'pl_bgrowth', status: 'trialing', channel: 'contract', cycle: 'yearly', age: 0, assets: 0, members: 1, storage: 0, ai: 0, prov: 'provisioning', industry: 'Banking & Finance', template: 'in_it', branches: 0 },
  { id: 't_greenfield', type: 'business', name: 'Greenfield Agro Industries', slug: 'greenfieldagro', owner: 'Harpreet Singh', email: 'harpreet@greenfieldagro.in', mobile: '9814012345', city: 'Ludhiana', plan: 'pl_bstart', status: 'trialing', channel: 'contract', cycle: 'yearly', age: 1, assets: 0, members: 0, storage: 0, ai: 0, prov: 'failed', industry: 'Agriculture', template: 'in_manufacturing', branches: 0 },
  // individual (families)
  { id: 't_kulkarni', type: 'individual', name: 'Kulkarni Family', slug: 'fam-kulkarni', owner: 'Nitin Kulkarni', email: 'nitin.kulkarni@gmail.com', mobile: '9876543210', city: 'Pune', plan: 'pl_famplus', status: 'active', channel: 'web', cycle: 'yearly', age: 400, assets: 27, members: 4, storage: 860, ai: 18 },
  { id: 't_deshpande', type: 'individual', name: "Ananya's Family", slug: 'fam-deshpande', owner: 'Ananya Deshpande', email: 'ananya.d@outlook.com', mobile: '9123456780', city: 'Mumbai', plan: 'pl_fam', status: 'trialing', channel: 'web', cycle: 'yearly', age: 3, assets: 5, members: 1, storage: 40, ai: 2 },
  { id: 't_sharma', type: 'individual', name: 'Sharma Family', slug: 'fam-sharma', owner: 'Rohit Sharma', email: 'rohit.sharma84@gmail.com', mobile: '9811122233', city: 'Delhi', plan: 'pl_fam', status: 'active', channel: 'play_store', cycle: 'monthly', age: 210, assets: 64, members: 3, storage: 1420, ai: 22 },
  { id: 't_iyer', type: 'individual', name: 'Iyer Household', slug: 'fam-iyer', owner: 'Lakshmi Iyer', email: 'lakshmi.iyer@yahoo.in', mobile: '9840012345', city: 'Chennai', plan: 'pl_famplus', status: 'active', channel: 'app_store', cycle: 'yearly', age: 330, assets: 112, members: 6, storage: 5200, ai: 61 },
  { id: 't_patel', type: 'individual', name: 'Patel Parivar', slug: 'fam-patel', owner: 'Hiren Patel', email: 'hiren.patel@gmail.com', mobile: '9825012345', city: 'Ahmedabad', plan: 'pl_fam', status: 'active', channel: 'web', cycle: 'yearly', age: 160, assets: 88, members: 4, storage: 2100, ai: 25 },
  { id: 't_reddy', type: 'individual', name: 'Reddy Family', slug: 'fam-reddy', owner: 'Sai Reddy', email: 'sai.reddy@gmail.com', mobile: '9848012345', city: 'Hyderabad', plan: 'pl_ind', status: 'active', channel: 'play_store', cycle: 'monthly', age: 95, assets: 31, members: 0, storage: 420, ai: 6 },
  { id: 't_khan', type: 'individual', name: 'Khan Family', slug: 'fam-khan', owner: 'Ayesha Khan', email: 'ayesha.khan@gmail.com', mobile: '9819012345', city: 'Lucknow', plan: 'pl_fam', status: 'past_due', channel: 'web', cycle: 'monthly', age: 75, assets: 42, members: 2, storage: 760, ai: 11 },
  { id: 't_banerjee', type: 'individual', name: 'Banerjee Family', slug: 'fam-banerjee', owner: 'Sourav Banerjee', email: 'sourav.b@rediffmail.com', mobile: '9831012345', city: 'Kolkata', plan: 'pl_famplus', status: 'cancelled', channel: 'app_store', cycle: 'yearly', age: 350, assets: 140, members: 5, storage: 6800, ai: 40 },
  { id: 't_joshi', type: 'individual', name: 'Joshi Family', slug: 'fam-joshi', owner: 'Gauri Joshi', email: 'gauri.joshi@gmail.com', mobile: '9823012345', city: 'Nagpur', plan: 'pl_ind', status: 'trialing', channel: 'play_store', cycle: 'monthly', age: 8, assets: 12, members: 0, storage: 90, ai: 4 },
  { id: 't_nair', type: 'individual', name: 'Nair Family', slug: 'fam-nair', owner: 'Arun Nair', email: 'arun.nair@gmail.com', mobile: '9847012345', city: 'Kochi', plan: 'pl_fam', status: 'active', channel: 'web', cycle: 'yearly', age: 260, assets: 73, members: 3, storage: 1900, ai: 19 },
  { id: 't_mehta', type: 'individual', name: 'Mehta Family', slug: 'fam-mehta', owner: 'Kunal Mehta', email: 'kunal.mehta@gmail.com', mobile: '9820012345', city: 'Mumbai', plan: 'pl_fam', status: 'expired', channel: 'web', cycle: 'monthly', age: 200, assets: 56, members: 2, storage: 1300, ai: 0, lastActive: -35 },
  { id: 't_gupta', type: 'individual', name: 'Gupta Family', slug: 'fam-gupta', owner: 'Pooja Gupta', email: 'pooja.gupta@gmail.com', mobile: '9810012345', city: 'Jaipur', plan: 'pl_famplus', status: 'active', channel: 'play_store', cycle: 'yearly', age: 120, assets: 95, members: 7, storage: 4100, ai: 48 },
  { id: 't_dsouza', type: 'individual', name: "D'Souza Family", slug: 'fam-dsouza', owner: "Maria D'Souza", email: 'maria.dsouza@gmail.com', mobile: '9822098765', city: 'Mangaluru', plan: 'pl_ind', status: 'active', channel: 'web', cycle: 'yearly', age: 45, assets: 22, members: 0, storage: 300, ai: 5 },
];

const SUB_PLAN = Object.fromEntries(PLANS.map((p) => [p.id, p]));
function makeTenant(s: TSeed): Tenant {
  const created = ts(-s.age, 11);
  const hist = Array.from({ length: 8 }, (_, i) => ({ date: d(-7 * (7 - i)), assets: Math.max(0, Math.round(s.assets * (0.55 + i * 0.065))), storageMb: Math.max(0, Math.round(s.storage * (0.5 + i * 0.07))) }));
  const plan = SUB_PLAN[s.plan];
  return {
    id: s.id, type: s.type, name: s.name, slug: s.slug, ownerName: s.owner, ownerEmail: s.email, ownerMobile: s.mobile, country: 'IN', countryPackId: 'cp_in', city: s.city, currency: 'INR', timeZone: 'Asia/Kolkata', dataRegion: 'ap-south-1 (Mumbai)',
    industry: s.industry, templateCode: s.template, deployment: s.id === 't_nimbus' ? 'dedicated' : 'shared', schemaVersion: s.type === 'business' ? (s.prov ? '—' : s.age > 300 ? '2.0.3' : '2.1.0') : 'main-2.1.0', packageVersion: s.age > 200 ? 3 : 4,
    provisioning: s.prov ?? 'active', lifecycle: s.life ?? 'active', lifecycleReason: s.life === 'suspended' ? 'Contract expired; awaiting renewal PO' : undefined,
    modules: s.type === 'business' ? plan.ent.modules : plan.ent.modules,
    usage: { assets: s.assets, members: s.members, branches: s.branches, storageMb: s.storage, aiCaptures: s.ai, lastActiveAt: ts(s.lastActive ?? -(s.age % 3), 20), syncedAt: `${d(0)}T00:00:00`, syncMode: 'nightly' },
    usageHistory: hist,
    domains: s.type === 'business' ? [{ id: `dm_${s.id}`, type: 'subdomain', host: `${s.slug}.mynages.com`, verified: !s.prov, addedAt: created }, ...(s.id === 't_nimbus' ? [{ id: 'dm_nimbus2', type: 'custom' as const, host: 'assets.nimbussoft.io', verified: true, addedAt: ts(-200) }] : []), ...(s.id === 't_sahyadri' ? [{ id: 'dm_sah2', type: 'custom' as const, host: 'assets.sahyadrihospitals.in', verified: false, addedAt: ts(-2) }] : [])] : [],
    branding: s.type === 'business' ? (() => { const b = brand(s.name.replace(/ (Pvt Ltd|LLP)$/, ''), s.brand?.[0] ?? '#14B8A6', s.brand?.[1] ?? '#0F2D3D', s.brand?.[2] ?? '#F4C76B', s.brand?.[3]); return { draft: b, published: b, version: s.brand ? 3 : 1, publishedAt: s.brand ? ts(-30) : undefined, locked: false, presetCode: s.brand ? undefined : 'mynages' }; })() : undefined,
    createdAt: created,
  };
}
const TENANTS = TS.map(makeTenant);
TENANTS.find((t) => t.id === 't_sahyadri')!.branding!.draft = { ...TENANTS.find((t) => t.id === 't_sahyadri')!.branding!.published, primary: '#10B981', accent: '#FDE047', loginWelcome: 'Sahyadri Hospitals — Biomedical asset desk. Sign in to continue.' };

// ---------------------------------------------------------------- subscriptions, payments, invoices, store
const SUBS: Subscription[] = TS.map((s) => {
  const startedAt = d(-s.age);
  const periodEnd = s.status === 'trialing' ? d(SUB_PLAN[s.plan].trialDays - s.age) : s.status === 'expired' ? d(-(s.lastActive ? -s.lastActive - 5 : 10)) : s.cycle === 'yearly' ? addMonths(startedAt, 12 * Math.ceil((s.age + 1) / 365)) : addMonths(startedAt, Math.ceil((s.age + 1) / 30.4));
  return { id: `sub_${s.id}`, tenantId: s.id, planId: s.plan, cycle: s.cycle, status: s.status, channel: s.channel, startedAt, trialEndsAt: s.status === 'trialing' ? periodEnd : undefined, periodEnd: s.status === 'past_due' ? d(-3) : periodEnd, autoRenew: s.status !== 'cancelled', seats: s.seats };
});

const PAYMENTS: Payment[] = [];
const INVOICES: Invoice[] = [];
const STORE: StoreTxn[] = [];
let pn = 0, inv = 0;
for (const s of TS) {
  if (s.status === 'trialing') continue;
  const plan = SUB_PLAN[s.plan];
  const sub = SUBS.find((x) => x.tenantId === s.id)!;
  if (s.channel === 'app_store' || s.channel === 'play_store') {
    STORE.push({ id: `st_${s.id}`, tenantId: s.id, store: s.channel, productId: s.channel === 'app_store' ? plan.storeIds.apple! : plan.storeIds.google!, originalTxnId: `${s.channel === 'app_store' ? '2000000' : 'GPA.33'}${(4511 + STORE.length * 731).toString()}`, status: s.status === 'cancelled' ? 'active' : s.status === 'past_due' ? 'in_grace' : s.status === 'expired' ? 'expired' : 'active', autoRenew: s.status !== 'cancelled', expiresAt: sub.periodEnd, lastEvent: s.status === 'cancelled' ? 'DID_CHANGE_RENEWAL_STATUS (auto-renew off)' : 'DID_RENEW', at: ts(-(s.age % 30), 3) });
    continue;
  }
  const amount = s.plan === 'pl_bent' ? 1800000 : s.cycle === 'yearly' ? plan.yearly : plan.monthly;
  const periods = s.cycle === 'yearly' ? Math.max(1, Math.ceil(s.age / 365)) : Math.min(6, Math.max(1, Math.ceil(s.age / 30.4)));
  for (let i = 0; i < periods; i++) {
    const len = s.cycle === 'yearly' ? 365 : 30.4;
    const back = Math.round((s.age % len) + i * len); // each payment at the start of its billing period
    const failed = i === 0 && (s.status === 'past_due');
    const id = `pay_${++pn}`;
    const method = s.channel === 'contract' ? 'netbanking' : pn % 3 === 0 ? 'card' : 'upi_autopay';
    PAYMENTS.push({ id, no: `PAY-${String(pn).padStart(5, '0')}`, tenantId: s.id, subscriptionId: sub.id, amount: Math.round(amount * 1.18), method, status: failed ? 'failed' : 'succeeded', gatewayRef: `pay_${(91234567 + pn * 7919).toString(36).toUpperCase()}`, failureReason: failed ? (method === 'upi_autopay' ? 'UPI mandate debit declined by bank' : 'Card expired') : undefined, at: ts(-Math.max(0, Math.min(s.age, back + (failed ? 3 : 0))), 9) });
    if (!failed) INVOICES.push({ id: `inv_${++inv}`, no: `MYN/26-27/${String(1000 + inv)}`, tenantId: s.id, paymentId: id, date: d(-Math.min(s.age, back)), amount, gst: Math.round(amount * 0.18), gstin: s.type === 'business' ? `27AA${s.slug.slice(0, 3).toUpperCase()}1234F1Z5` : undefined, status: 'paid', lines: [{ text: `${plan.name} — ${s.cycle === 'yearly' ? '12 months' : '1 month'}${s.seats ? ` · ${s.seats} seats` : ''}`, amount }] });
  }
}
// one refunded payment for the demo
const refunded = PAYMENTS.find((p) => p.tenantId === 't_dsouza');
if (refunded) { refunded.status = 'refunded'; refunded.refund = { amount: refunded.amount, reason: 'Duplicate charge — customer paid twice', at: ts(-40), by: 'ad_priya' }; }

// ---------------------------------------------------------------- provisioning jobs
const STEPS: ProvisioningJob['step'][] = ['create_db', 'migrate', 'load_catalogues', 'create_owner', 'route_domain'];
const JOBS: ProvisioningJob[] = [
  ...TS.filter((s) => s.type === 'business' && !s.prov).flatMap((s) => STEPS.map((step, i) => ({ id: `job_${s.id}_${i}`, tenantId: s.id, step, status: 'succeeded' as const, attempts: 1, at: ts(-s.age, 11, 16 + i) }))),
  ...STEPS.map((step, i) => ({ id: `job_t_orbit_${i}`, tenantId: 't_orbit', step, status: (i < 2 ? 'succeeded' : i === 2 ? 'running' : 'queued') as ProvisioningJob['status'], attempts: 1, at: ts(0, 8, 40 + i) })),
  ...STEPS.map((step, i) => ({ id: `job_t_greenfield_${i}`, tenantId: 't_greenfield', step, status: (i < 1 ? 'succeeded' : i === 1 ? 'failed' : 'queued') as ProvisioningJob['status'], attempts: i === 1 ? 3 : i < 1 ? 1 : 0, error: i === 1 ? 'Migration 2.1.0_014 failed: lock timeout on table asset_ledger_entries' : undefined, at: ts(-1, 15, 2 + i) })),
];

// ---------------------------------------------------------------- sign-up requests
const SIGNUPS: SignupRequest[] = [
  { id: 'su_1', accountType: 'individual', name: 'Ananya Deshpande', email: 'ananya.d@outlook.com', mobile: '9123456780', emailVerified: true, mobileVerified: true, planId: 'pl_fam', city: 'Mumbai', captcha: 0.92, status: 'completed', tenantId: 't_deshpande', createdAt: ts(-3, 19), expiresAt: ts(-2, 19) },
  { id: 'su_2', accountType: 'business', name: 'Ishita Bose', organisation: 'Orbit Fintech Pvt Ltd', email: 'ishita@orbitfin.in', mobile: '9830012345', emailVerified: true, mobileVerified: true, industry: 'Banking & Finance', city: 'Kolkata', captcha: 0.88, status: 'provisioning', tenantId: 't_orbit', createdAt: ts(0, 8, 35), expiresAt: ts(1, 8) },
  { id: 'su_3', accountType: 'business', name: 'Harpreet Singh', organisation: 'Greenfield Agro Industries', email: 'harpreet@greenfieldagro.in', mobile: '9814012345', emailVerified: true, mobileVerified: true, industry: 'Agriculture', city: 'Ludhiana', captcha: 0.81, status: 'failed', tenantId: 't_greenfield', error: 'Provisioning failed at step migrate (3 attempts)', createdAt: ts(-1, 15), expiresAt: ts(0, 15) },
  { id: 'su_4', accountType: 'individual', name: 'Gauri Joshi', email: 'gauri.joshi@gmail.com', mobile: '9823012345', emailVerified: true, mobileVerified: true, planId: 'pl_ind', city: 'Nagpur', captcha: 0.95, status: 'completed', tenantId: 't_joshi', createdAt: ts(-8, 21), expiresAt: ts(-7, 21) },
  { id: 'su_5', accountType: 'business', name: 'Vikram Malhotra', organisation: 'Malhotra Textiles', email: 'vikram@malhotratextiles.com', mobile: '9815098150', emailVerified: true, mobileVerified: true, industry: 'Manufacturing', city: 'Surat', captcha: 0.9, status: 'verified', createdAt: ts(0, 10, 5), expiresAt: ts(1, 10) },
  { id: 'su_6', accountType: 'individual', name: 'Siddharth Rao', email: 'sid.rao@gmail.com', mobile: '9900123456', emailVerified: true, mobileVerified: false, planId: 'pl_famplus', city: 'Bengaluru', captcha: 0.74, status: 'pending', createdAt: ts(0, 11, 20), expiresAt: ts(1, 11) },
  { id: 'su_7', accountType: 'individual', name: 'Test User', email: 'asdf@mailinator.com', mobile: '9000000001', emailVerified: false, mobileVerified: false, city: '—', captcha: 0.12, status: 'expired', createdAt: ts(-6, 3), expiresAt: ts(-5, 3) },
  { id: 'su_8', accountType: 'individual', name: 'Neelam Chawla', email: 'neelam.chawla@gmail.com', mobile: '9811987654', emailVerified: true, mobileVerified: true, planId: 'pl_fam', city: 'Chandigarh', captcha: 0.9, status: 'expired', error: 'Abandoned at plan & payment step', createdAt: ts(-4, 22), expiresAt: ts(-3, 22) },
  { id: 'su_9', accountType: 'business', name: 'Farah Siddiqui', organisation: 'Crescent Diagnostics', email: 'farah@crescentdiag.in', mobile: '9839098390', emailVerified: true, mobileVerified: true, industry: 'Healthcare', city: 'Lucknow', captcha: 0.86, status: 'verified', createdAt: ts(-1, 17), expiresAt: ts(0, 17) },
];

// ---------------------------------------------------------------- support, enquiries, tickets, privacy
const GRANTS: SupportGrant[] = [
  { id: 'sg_1', tenantId: 't_sahyadri', adminId: 'ad_rahul', ticketId: 'tk_2', reason: 'Investigate depreciation run mismatch reported in TKT-0002', consent: 'given', startsAt: ts(0, 9, 30), expiresAt: ts(0, 21, 30), createdAt: ts(0, 9, 10) },
  { id: 'sg_2', tenantId: 't_kulkarni', adminId: 'ad_imran', ticketId: 'tk_4', reason: 'Owner reports reminders not arriving on WhatsApp', consent: 'pending', startsAt: ts(0, 10), expiresAt: ts(0, 14), createdAt: ts(0, 10) },
  { id: 'sg_3', tenantId: 't_acme', adminId: 'ad_rahul', ticketId: 'tk_1', reason: 'Help Owner restore previous branding version', consent: 'given', startsAt: ts(-6, 11), expiresAt: ts(-6, 15), revokedAt: ts(-6, 13), createdAt: ts(-6, 11) },
  { id: 'sg_4', tenantId: 't_patel', adminId: 'ad_imran', reason: 'Bulk import failed — check CSV mapping', consent: 'declined', startsAt: ts(-10, 12), expiresAt: ts(-10, 16), createdAt: ts(-10, 12) },
];
const msg = (n: number, by: string, text: string, h = 10, internal = false) => ({ id: `m_${Math.random().toString(36).slice(2, 8)}`, at: ts(n, h), by, text, internal });
const ENQUIRIES: Enquiry[] = [
  { id: 'eq_1', no: 'ENQ-0041', name: 'Vikram Malhotra', email: 'vikram@malhotratextiles.com', mobile: '9815098150', as: 'business', organisation: 'Malhotra Textiles', type: 'sales', message: 'We have 3 factories in Surat with about 1,800 machines. Need a demo of depreciation and audit features, and pricing for 60 users.', sourcePage: '/pricing', status: 'new', thread: [], createdAt: ts(0, 9, 12) },
  { id: 'eq_2', no: 'ENQ-0040', name: 'Dr. Meenakshi Pillai', email: 'meenakshi@lifecareclinics.in', mobile: '9847098470', as: 'business', organisation: 'Lifecare Clinics', type: 'sales', message: 'Can Mynages track calibration and AMC for biomedical equipment across 8 clinics?', sourcePage: '/business', status: 'in_progress', assigneeId: 'ad_rahul', acknowledgedAt: ts(-1, 12), thread: [msg(-1, 'ad_rahul', 'Hi Dr. Pillai, yes — calibration records and AMC renewals are built in. Shall we schedule a 30-minute demo this Thursday?', 12)], createdAt: ts(-1, 11) },
  { id: 'eq_3', no: 'ENQ-0039', name: 'Amit Verma', email: 'amit.verma@gmail.com', mobile: '9818012345', as: 'individual', type: 'support', message: 'I changed my phone number and cannot sign in. Family workspace is under my old number.', sourcePage: '/contact', status: 'in_progress', assigneeId: 'ad_imran', acknowledgedAt: ts(-2, 10), thread: [msg(-2, 'ad_imran', 'Sent the account-recovery steps (email OTP → new mobile).', 10), msg(-1, 'customer', 'I don’t have an email on the account. What else can I do?', 19)], createdAt: ts(-2, 9) },
  { id: 'eq_4', no: 'ENQ-0038', name: 'Rajesh Nambiar', email: 'rajesh@insurepoint.in', mobile: '9846012345', as: 'business', organisation: 'InsurePoint Brokers', type: 'partnership', message: 'We would like to offer Mynages to our policyholders as a co-branded app.', sourcePage: '/about', status: 'new', thread: [], createdAt: ts(-1, 16) },
  { id: 'eq_5', no: 'ENQ-0037', name: 'Snehal Gaikwad', email: 'snehal.g@gmail.com', mobile: '9850012345', as: 'individual', type: 'other', message: 'Is there a plan for students sharing a flat?', sourcePage: '/pricing', status: 'closed', assigneeId: 'ad_kavya', acknowledgedAt: ts(-5, 11), thread: [msg(-5, 'ad_kavya', 'The Individual plan suits one person; for flatmates, one person can own a Family workspace and invite others.', 11)], createdAt: ts(-5, 10) },
  { id: 'eq_6', no: 'ENQ-0036', name: 'Tanvi Shah', email: 'tanvi@shahco.in', mobile: '9825098250', as: 'business', organisation: 'Shah & Co. Chartered Accountants', type: 'sales', message: 'Do you have an API to pull the fixed-asset register into Tally?', sourcePage: '/business', status: 'new', thread: [], createdAt: ts(-3, 15) },
];
const TICKETS: Ticket[] = [
  { id: 'tk_1', no: 'TKT-0001', tenantId: 't_acme', raisedBy: 'Meera Joshi', app: 'b2b', type: 'question', subject: 'How do I restore the previous branding?', description: 'We published a new logo by mistake. Need the old one back.', priority: 'normal', status: 'resolved', assigneeId: 'ad_rahul', thread: [msg(-6, 'customer', 'We published a new logo by mistake.', 10), msg(-6, 'ad_rahul', 'Settings → Branding → History → Restore. I’ve done it for you with your consent.', 13)], createdAt: ts(-6, 10), closedAt: ts(-6, 13) },
  { id: 'tk_2', no: 'TKT-0002', tenantId: 't_sahyadri', raisedBy: 'Prakash Jadhav (Finance)', app: 'b2b', type: 'bug', subject: 'October depreciation differs from our register by ₹18,420', description: 'After posting October, the ledger shows a mismatch for the Imaging block.', priority: 'high', status: 'in_progress', assigneeId: 'ad_rahul', thread: [msg(-1, 'customer', 'Mismatch of ₹18,420 in the Imaging block after posting.', 15), msg(0, 'ad_rahul', 'Support access granted by Owner. Looking at the run now.', 9, true)], createdAt: ts(-1, 15) },
  { id: 'tk_3', no: 'TKT-0003', tenantId: 't_khan', raisedBy: 'Ayesha Khan', app: 'b2c', type: 'billing', subject: 'Payment failed but money debited', description: 'UPI autopay says failed but ₹234.82 is gone from my account.', priority: 'high', status: 'open', thread: [msg(0, 'customer', 'UPI autopay failed but money debited. Please check.', 8)], createdAt: ts(0, 8) },
  { id: 'tk_4', no: 'TKT-0004', tenantId: 't_kulkarni', raisedBy: 'Nitin Kulkarni', app: 'b2c', type: 'bug', subject: 'WhatsApp reminders not arriving', description: 'Push reminders come but WhatsApp ones stopped last week.', priority: 'normal', status: 'in_progress', assigneeId: 'ad_imran', thread: [msg(-1, 'customer', 'WhatsApp reminders stopped since last Monday.', 20)], createdAt: ts(-1, 20) },
  { id: 'tk_5', no: 'TKT-0005', tenantId: 't_iyer', raisedBy: 'Lakshmi Iyer', app: 'b2c', type: 'feedback', subject: 'Please add Tamil language', description: 'My parents would use the app if it was in Tamil.', priority: 'low', status: 'open', thread: [], createdAt: ts(-2, 18) },
  { id: 'tk_6', no: 'TKT-0006', tenantId: 't_nimbus', raisedBy: 'Karthik Reddy', app: 'b2b', type: 'question', subject: 'SSO with Azure AD?', description: 'Can our 140 users sign in with Microsoft accounts?', priority: 'normal', status: 'open', thread: [], createdAt: ts(-3, 12) },
  { id: 'tk_7', no: 'TKT-0007', tenantId: 't_gupta', raisedBy: 'Pooja Gupta', app: 'b2c', type: 'bug', subject: 'Snap a document reads wrong policy number', description: 'AI read the policy number with an extra 0.', priority: 'low', status: 'closed', assigneeId: 'ad_imran', thread: [msg(-9, 'ad_imran', 'Fixed mapping for Star Health policy layout. Thanks!', 12)], createdAt: ts(-10, 11), closedAt: ts(-9, 12) },
];
const PRIVACY: PrivacyRequest[] = [
  { id: 'pr_1', no: 'PRV-0011', tenantId: 't_mehta', requester: 'Kunal Mehta', contact: 'kunal.mehta@gmail.com', type: 'export', details: 'Need a copy of all my family data before I decide to renew.', status: 'verified', verifiedAt: ts(-2, 12), dueBy: d(5), assigneeId: 'ad_imran', createdAt: ts(-2, 11) },
  { id: 'pr_2', no: 'PRV-0010', tenantId: 't_banerjee', requester: 'Sourav Banerjee', contact: 'sourav.b@rediffmail.com', type: 'delete', details: 'Please delete my account and all data after my plan ends.', status: 'in_progress', verifiedAt: ts(-12, 10), dueBy: d(2), assigneeId: 'ad_rahul', createdAt: ts(-12, 9) },
  { id: 'pr_3', no: 'PRV-0009', requester: 'Unknown sender', contact: 'privacy-req@protonmail.com', type: 'other', details: 'What data do you hold about me?', status: 'received', dueBy: d(9), createdAt: ts(-1, 22) },
  { id: 'pr_4', no: 'PRV-0008', tenantId: 't_sharma', requester: 'Rohit Sharma', contact: 'rohit.sharma84@gmail.com', type: 'correction', details: 'My date of birth is wrong in the profile and cannot be edited.', status: 'completed', verifiedAt: ts(-20, 10), dueBy: d(-10), completedAt: ts(-18, 15), assigneeId: 'ad_imran', createdAt: ts(-20, 9) },
  { id: 'pr_5', no: 'PRV-0007', tenantId: 't_khan', requester: 'Ayesha Khan', contact: '9819012345', type: 'delete', details: 'Delete my mother-in-law’s health records.', status: 'received', dueBy: d(-1), createdAt: ts(-29, 14) },
];

// ---------------------------------------------------------------- microsite content
const BANNERS: Banner[] = [
  { id: 'bn_1', title: 'One platform. Everything managed.', subtitle: 'Your family’s assets, documents and renewals — in one app.', ctaLabel: 'Start free trial', ctaUrl: '/signup', audience: 'all', language: 'en', sort: 1, published: true, image: 'teal', updatedAt: ts(-20) },
  { id: 'bn_2', title: 'Never miss a renewal again', subtitle: 'Insurance, PUC, AMC and subscriptions — reminders on WhatsApp.', ctaLabel: 'See how it works', ctaUrl: '/personal', audience: 'individual', language: 'en', sort: 2, published: true, image: 'navy', updatedAt: ts(-12) },
  { id: 'bn_3', title: 'Audit-ready fixed asset register', subtitle: 'QR tagging, depreciation and approvals for growing companies.', ctaLabel: 'Book a demo', ctaUrl: '/contact', audience: 'business', language: 'en', sort: 3, published: true, image: 'yellow', updatedAt: ts(-8) },
  { id: 'bn_4', title: 'Diwali offer: 2 months free on yearly plans', subtitle: 'Valid till 15 November for new families.', ctaLabel: 'Claim offer', ctaUrl: '/pricing', audience: 'individual', language: 'en', sort: 4, published: false, from: d(-40), to: d(-11), image: 'yellow', updatedAt: ts(-41) },
];
const FAQS: Faq[] = [
  { id: 'fq_1', topic: 'account', question: 'Do I need a password?', answer: 'No. You sign in with a one-time password sent to your mobile, or with Google.', language: 'en', sort: 1, published: true, updatedAt: ts(-30) },
  { id: 'fq_2', topic: 'personal', question: 'Can my whole family use one subscription?', answer: 'Yes. The Owner pays; invited family members join free on Family and Family Plus plans.', language: 'en', sort: 2, published: true, updatedAt: ts(-30) },
  { id: 'fq_3', topic: 'privacy', question: 'Who can see my private items?', answer: 'Only you. Private items never appear in family lists, search, reports or totals.', language: 'en', sort: 3, published: true, updatedAt: ts(-30) },
  { id: 'fq_4', topic: 'billing', question: 'What happens if I stop paying?', answer: 'Your data stays. The app becomes view-only until you resubscribe.', language: 'en', sort: 4, published: true, updatedAt: ts(-25) },
  { id: 'fq_5', topic: 'business', question: 'Can we use our own logo and colours?', answer: 'Yes. Each company sets its logo, colours and font in Settings → Branding; it applies to the login page, PDFs and labels.', language: 'en', sort: 5, published: true, updatedAt: ts(-15) },
  { id: 'fq_6', topic: 'business', question: 'Do you support Income-tax depreciation blocks?', answer: 'Yes — both Companies Act (SLM / WDV) and Income-tax block rates.', language: 'en', sort: 6, published: false, updatedAt: ts(-2) },
];

// ---------------------------------------------------------------- catalogues
const COUNTRY: CountryPack[] = [
  { id: 'cp_in', code: 'IN', name: 'India', currency: 'INR', taxIdLabel: 'GSTIN / PAN', dateFormat: 'DD MMM YYYY', docTypes: ['Aadhaar', 'PAN', 'Passport', 'Voter ID', 'Driving licence', 'Ration card'], licenceTypes: ['Driving licence', 'Trade licence', 'FSSAI', 'Shop & Establishment', 'Fire NOC', 'Pollution consent'], financialTypes: ['FD', 'RD', 'PPF', 'NPS', 'EPF', 'Mutual fund', 'SGB', 'Shares'], active: true },
  { id: 'cp_ae', code: 'AE', name: 'United Arab Emirates', currency: 'AED', taxIdLabel: 'TRN', dateFormat: 'DD/MM/YYYY', docTypes: ['Emirates ID', 'Passport', 'Visa'], licenceTypes: ['Trade licence', 'Driving licence'], financialTypes: ['Fixed deposit', 'Gold'], active: false },
];
let itemN = 0;
const it = (category: string, subcategory: string, iconId: string, valuation: PackageItem['valuation'], depRate: number | undefined, obligationTypes: string[], assetClass: PackageItem['assetClass'] = 'physical'): PackageItem => ({ id: `pi_${++itemN}`, category, subcategory, iconId, valuation, depRate, obligationTypes, assetClass, sort: itemN });
const B2C_ITEMS: PackageItem[] = [
  it('Vehicles', 'Car', 'ic_car', 'depreciation', 15, ['insurance_premium', 'puc', 'tax']), it('Vehicles', 'Two-wheeler', 'ic_bike', 'depreciation', 15, ['insurance_premium', 'puc']), it('Vehicles', 'Bicycle', 'ic_bike', 'depreciation', 20, []),
  it('Property', 'House / flat', 'ic_home', 'manual', undefined, ['tax', 'insurance_premium', 'bill']), it('Property', 'Land / plot', 'ic_land', 'manual', undefined, ['tax']),
  it('Electronics', 'Mobile phone', 'ic_phone', 'depreciation', 30, ['warranty_expiry']), it('Electronics', 'Laptop', 'ic_laptop', 'depreciation', 30, ['warranty_expiry']), it('Electronics', 'Television', 'ic_tv', 'depreciation', 20, ['warranty_expiry']), it('Electronics', 'Camera', 'ic_camera', 'depreciation', 20, ['warranty_expiry']),
  it('Appliances', 'Air conditioner', 'ic_ac', 'depreciation', 15, ['warranty_expiry', 'amc_renewal']), it('Appliances', 'Refrigerator', 'ic_fridge', 'depreciation', 12, ['warranty_expiry']), it('Appliances', 'Washing machine', 'ic_washer', 'depreciation', 12, ['warranty_expiry']), it('Appliances', 'Water purifier', 'ic_box', 'depreciation', 20, ['amc_renewal']),
  it('Furniture', 'Sofa & seating', 'ic_sofa', 'depreciation', 10, []), it('Jewellery', 'Gold', 'ic_gold', 'manual', undefined, ['insurance_premium']), it('Jewellery', 'Watch', 'ic_watch', 'depreciation', 10, ['warranty_expiry']),
  it('Savings & investments', 'Fixed deposit', 'ic_bank', 'manual', undefined, ['maturity'], 'financial'), it('Savings & investments', 'PPF', 'ic_bank', 'manual', undefined, ['contribution', 'maturity'], 'financial'), it('Savings & investments', 'Mutual funds', 'ic_chart', 'manual', undefined, [], 'financial'), it('Savings & investments', 'Sovereign gold bond', 'ic_gold', 'manual', undefined, ['maturity'], 'financial'),
  it('Digital', 'Subscription', 'ic_cloud', 'none', undefined, ['subscription_renewal'], 'digital'), it('Digital', 'Domain / website', 'ic_cloud', 'none', undefined, ['subscription_renewal'], 'digital'), it('Other', 'Other', 'ic_box', 'manual', undefined, []),
];
const MFG_ITEMS: PackageItem[] = [
  it('Plant & Machinery', 'CNC machine', 'ic_factory', 'depreciation', 15, ['amc_renewal']), it('Plant & Machinery', 'Compressor', 'ic_factory', 'depreciation', 15, ['amc_renewal']), it('Tools & Instruments', 'Measuring instrument', 'ic_tool', 'depreciation', 15, ['custom']),
  it('IT Equipment', 'Laptop', 'ic_laptop', 'depreciation', 40, ['warranty_expiry']), it('IT Equipment', 'Server', 'ic_server', 'depreciation', 40, ['amc_renewal']), it('Vehicles', 'Commercial vehicle', 'ic_truck', 'depreciation', 30, ['insurance_premium', 'puc', 'registration']), it('Furniture & Fixtures', 'Office furniture', 'ic_sofa', 'depreciation', 10, []),
];
const HC_ITEMS: PackageItem[] = [
  it('Medical Equipment', 'Patient monitor', 'ic_steth', 'depreciation', 15, ['amc_renewal', 'custom']), it('Medical Equipment', 'Ventilator', 'ic_steth', 'depreciation', 15, ['amc_renewal']), it('Imaging', 'X-ray / CT', 'ic_steth', 'depreciation', 15, ['amc_renewal', 'registration']), it('IT Equipment', 'Desktop', 'ic_laptop', 'depreciation', 40, ['warranty_expiry']), it('Furniture & Fixtures', 'Hospital bed', 'ic_sofa', 'depreciation', 10, []),
];
const EDU_ITEMS: PackageItem[] = [it('Classroom', 'Smart board', 'ic_tv', 'depreciation', 15, ['warranty_expiry']), it('Lab Equipment', 'Science lab kit', 'ic_tool', 'depreciation', 15, []), it('Library', 'Books', 'ic_book', 'none', undefined, [], 'consumable'), it('Vehicles', 'School bus', 'ic_truck', 'depreciation', 30, ['insurance_premium', 'registration', 'puc'])];
const ver = (n: number, note: string, items: number, fields: number, ago: number) => ({ version: n, at: ts(-ago), by: 'ad_kavya', note, items, fields });
const PACKAGES: CategoryPackage[] = [
  { id: 'pk_b2c', code: 'in_b2c_base', name: 'India — family base package', audience: 'b2c', countryPackId: 'cp_in', items: B2C_ITEMS, version: 4, draftChanges: 0, active: true, versions: [ver(4, 'Added Sovereign gold bond, Domain / website', 23, 96, 25), ver(3, 'Water purifier AMC reminders', 21, 88, 120), ver(2, 'Savings & investments category', 20, 80, 230), ver(1, 'Launch package', 16, 62, 420)] },
  { id: 'pk_mfg', code: 'in_manufacturing', name: 'India — Manufacturing template', audience: 'b2b', countryPackId: 'cp_in', industry: 'Manufacturing', items: MFG_ITEMS, version: 3, draftChanges: 0, active: true, versions: [ver(3, 'Commercial vehicle registration reminder', 7, 34, 60), ver(2, 'Compressor', 6, 30, 200), ver(1, 'Launch template', 5, 24, 420)] },
  { id: 'pk_hc', code: 'in_healthcare', name: 'India — Healthcare template', audience: 'b2b', countryPackId: 'cp_in', industry: 'Healthcare', items: HC_ITEMS, version: 2, draftChanges: 1, active: true, versions: [ver(2, 'AERB registration on imaging', 5, 26, 90), ver(1, 'Launch template', 4, 20, 300)] },
  { id: 'pk_edu', code: 'in_education', name: 'India — Education template', audience: 'b2b', countryPackId: 'cp_in', industry: 'Education', items: EDU_ITEMS, version: 1, draftChanges: 0, active: true, versions: [ver(1, 'Launch template', 4, 14, 200)] },
];
let fn = 0;
const F = (pk: string, item: PackageItem, label: string, kind: FieldKind, required = false, extra: Partial<FieldDef> = {}): FieldDef => ({ id: `fd_${++fn}`, packageId: pk, itemId: item.id, key: label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''), label, kind, required, audience: pk === 'pk_b2c' ? 'b2c' : 'b2b', sort: fn, active: true, ...extra });
const byName = (items: PackageItem[], n: string) => items.find((i) => i.subcategory === n)!;
const car = byName(B2C_ITEMS, 'Car');
const FIELDS: FieldDef[] = [
  F('pk_b2c', car, 'Make', 'text', true, { section: 'Vehicle' }), F('pk_b2c', car, 'Model', 'text', true, { section: 'Vehicle' }), F('pk_b2c', car, 'Variant', 'text'), F('pk_b2c', car, 'Fuel', 'dropdown', true, { options: ['Petrol', 'Diesel', 'CNG', 'Electric', 'Hybrid'] }),
  F('pk_b2c', car, 'Registration number', 'text', true, { help: 'e.g. MH12 AB 1234' }), F('pk_b2c', car, 'Manufacturing year', 'number'), F('pk_b2c', car, 'Chassis number (last 6)', 'text'), F('pk_b2c', car, 'PUC valid till', 'date', false, { createsObligation: 'puc' }), F('pk_b2c', car, 'Odometer', 'number', false, { unit: 'km' }), F('pk_b2c', car, 'Primary driver', 'family_member'),
  ...['Two-wheeler'].flatMap((n) => { const x = byName(B2C_ITEMS, n); return [F('pk_b2c', x, 'Make', 'text', true), F('pk_b2c', x, 'Model', 'text', true), F('pk_b2c', x, 'Registration number', 'text', true), F('pk_b2c', x, 'PUC valid till', 'date', false, { createsObligation: 'puc' })]; }),
  ...['House / flat'].flatMap((n) => { const x = byName(B2C_ITEMS, n); return [F('pk_b2c', x, 'Address', 'text', true), F('pk_b2c', x, 'Carpet area', 'number', false, { unit: 'sq ft' }), F('pk_b2c', x, 'Ownership', 'dropdown', true, { options: ['Owned', 'Rented', 'Jointly owned'] }), F('pk_b2c', x, 'Property tax due', 'date', false, { createsObligation: 'tax' }), F('pk_b2c', x, 'Society contact', 'contact')]; }),
  ...['Mobile phone', 'Laptop', 'Television'].flatMap((n) => { const x = byName(B2C_ITEMS, n); return [F('pk_b2c', x, 'Brand', 'text', true), F('pk_b2c', x, 'Model', 'text'), F('pk_b2c', x, 'Warranty till', 'date', false, { createsObligation: 'warranty_expiry' })]; }),
  ...['Air conditioner'].flatMap((n) => { const x = byName(B2C_ITEMS, n); return [F('pk_b2c', x, 'Brand', 'text', true), F('pk_b2c', x, 'Tonnage', 'dropdown', false, { options: ['1', '1.5', '2'], unit: 'ton' }), F('pk_b2c', x, 'Room', 'text'), F('pk_b2c', x, 'Service interval', 'number', false, { unit: 'months' })]; }),
  ...['Gold'].flatMap((n) => { const x = byName(B2C_ITEMS, n); return [F('pk_b2c', x, 'Item type', 'text', true), F('pk_b2c', x, 'Weight', 'number', true, { unit: 'g' }), F('pk_b2c', x, 'Purity', 'dropdown', false, { options: ['24K', '22K', '18K'] }), F('pk_b2c', x, 'HUID hallmark', 'text'), F('pk_b2c', x, 'Stored at', 'dropdown', false, { options: ['Home', 'Bank locker'] })]; }),
  ...['Fixed deposit', 'PPF'].flatMap((n) => { const x = byName(B2C_ITEMS, n); return [F('pk_b2c', x, 'Institution', 'text', true), F('pk_b2c', x, 'Account reference (masked)', 'text'), F('pk_b2c', x, 'Invested amount', 'currency', true), F('pk_b2c', x, 'Interest rate', 'number', false, { unit: '%' }), F('pk_b2c', x, 'Maturity date', 'date', false, { createsObligation: 'maturity' }), F('pk_b2c', x, 'Nominee', 'text')]; }),
  ...MFG_ITEMS.flatMap((x) => [F('pk_mfg', x, 'Make', 'text', true), F('pk_mfg', x, 'Model', 'text'), F('pk_mfg', x, 'Capacity / rating', 'text'), ...(x.subcategory === 'Measuring instrument' ? [F('pk_mfg', x, 'Calibration due', 'date', true, { createsObligation: 'custom' }), F('pk_mfg', x, 'Least count', 'text')] : [])]),
  ...HC_ITEMS.flatMap((x) => [F('pk_hc', x, 'Make', 'text', true), F('pk_hc', x, 'Model', 'text', true), F('pk_hc', x, 'Department', 'dropdown', false, { options: ['ICU', 'OT', 'Radiology', 'Ward', 'OPD'] }), ...(x.subcategory === 'X-ray / CT' ? [F('pk_hc', x, 'AERB licence valid till', 'date', true, { createsObligation: 'registration' })] : [])]),
  ...EDU_ITEMS.flatMap((x) => [F('pk_edu', x, 'Room / location', 'text'), F('pk_edu', x, 'Supplier', 'contact')]),
];
const ICONS: Icon[] = ICON_SEED.map((i, k) => ({ ...i, version: k % 5 === 0 ? 2 : 1, updatedAt: ts(-(30 + k * 7)), usedBy: 0 }));
const THEMES: ThemePreset[] = [
  { id: 'th_1', code: 'mynages', name: 'Mynages default', primary: '#14B8A6', secondary: '#0F2D3D', accent: '#F4C76B', font: 'Poppins', radius: 'rounded', isDefault: true },
  { id: 'th_2', code: 'industrial', name: 'Industrial blue', industry: 'Manufacturing', primary: '#2563EB', secondary: '#1E293B', accent: '#F59E0B', font: 'Inter', radius: 'sharp' },
  { id: 'th_3', code: 'care', name: 'Healthcare green', industry: 'Healthcare', primary: '#059669', secondary: '#064E3B', accent: '#38BDF8', font: 'Nunito Sans', radius: 'rounded' },
  { id: 'th_4', code: 'campus', name: 'Campus maroon', industry: 'Education', primary: '#9F1239', secondary: '#3F0D1A', accent: '#FBBF24', font: 'Lato', radius: 'rounded' },
  { id: 'th_5', code: 'finance', name: 'Finance indigo', industry: 'Banking & Finance', primary: '#4F46E5', secondary: '#1E1B4B', accent: '#22C55E', font: 'Inter', radius: 'sharp' },
];
const IT_BLOCKS: ItBlock[] = [
  { id: 'itb_1', name: 'Building — residential', rate: 5, method: 'WDV', examples: 'Residential buildings other than hotels and boarding houses', active: true },
  { id: 'itb_2', name: 'Building — general', rate: 10, method: 'WDV', examples: 'Office, factory buildings', active: true },
  { id: 'itb_3', name: 'Furniture & fittings', rate: 10, method: 'WDV', examples: 'Furniture, electrical fittings', active: true },
  { id: 'itb_4', name: 'Plant & machinery — general', rate: 15, method: 'WDV', examples: 'Machinery not covered by other blocks', active: true },
  { id: 'itb_5', name: 'Motor cars', rate: 15, method: 'WDV', examples: 'Cars other than those used for hire', active: true },
  { id: 'itb_6', name: 'Motor vehicles — hire business', rate: 30, method: 'WDV', examples: 'Buses, lorries, taxis used in hiring business', active: true },
  { id: 'itb_7', name: 'Computers & software', rate: 40, method: 'WDV', examples: 'Computers including software, servers', active: true },
  { id: 'itb_8', name: 'Life-saving medical equipment', rate: 40, method: 'WDV', examples: 'Ventilators, ICU equipment (as per schedule)', active: true },
  { id: 'itb_9', name: 'Intangible assets', rate: 25, method: 'WDV', examples: 'Know-how, patents, copyrights, licences', active: true },
];

// ---------------------------------------------------------------- masters
let mn = 0;
const M = (name: string, extra: MasterRow['extra'] = {}, code?: string): MasterRow => ({ id: `ms_${++mn}`, name, code: code ?? name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''), active: true, sort: mn, extra });
const MASTERS: Record<MasterKey, MasterRow[]> = {
  docCategories: [
    ...['Identity & KYC', 'Civil records', 'Education', 'Achievements & memories', 'Medical', 'Tax', 'Legal & estate'].map((n, i) => M(n, { owner: 'person', expiryReminder: i === 0 ? '30, 7 days' : '' })),
    ...['Purchase', 'Ownership', 'Coverage', 'Service', 'Payments'].map((n, i) => M(n, { owner: 'asset', expiryReminder: i === 2 ? '30, 15, 7 days' : i === 1 ? '30, 7 days' : '' })),
  ],
  reminderPresets: [['At time of event', 0], ['15 minutes before', 15], ['1 hour before', 60], ['3 hours before', 180], ['1 day before, 9 AM', 1440], ['3 days before, 9 AM', 4320], ['5 days before, 9 AM', 7200], ['7 days before, 9 AM', 10080], ['15 days before, 9 AM', 21600], ['30 days before, 9 AM', 43200]].map(([n, m]) => M(String(n), { minutesBefore: Number(m), isDefault: m === 1440 })),
  statuses: [['Active / In use', 'success', 'Purchased, Received, Restored'], ['In repair', 'warning', 'Breakdown, Scheduled service, Accident'], ['In storage', 'info', 'Not needed, Seasonal, Moved house'], ['Lost / Stolen', 'danger', 'Lost, Theft'], ['Sold / Gifted / Scrapped', 'neutral', 'Sold, Gifted, End of life, Damaged beyond repair'], ['Checked out', 'info', 'Issued to employee, Field use'], ['Disposed', 'neutral', 'Auctioned, E-waste, Written off']].map(([n, t, r]) => M(n, { tone: t, reasons: r, audience: ['Checked out', 'Disposed'].includes(n) ? 'b2b' : 'both' })),
  relations: ['Self', 'Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Father-in-law', 'Mother-in-law', 'Brother', 'Sister', 'Grandparent', 'Grandchild', 'Other'].map((n) => M(n)),
  contactTypes: [['Service provider', 'both'], ['Dealer', 'both'], ['Insurance agent', 'both'], ['Doctor', 'b2c'], ['Chartered accountant', 'both'], ['Lawyer', 'both'], ['Family friend', 'b2c'], ['Vendor', 'b2b'], ['Other', 'both']].map(([n, a]) => M(n, { audience: a })),
  contactPurposes: ['Repair', 'Routine service', 'Insurance claim', 'Purchase', 'Emergency', 'Installation', 'Calibration', 'Legal / tax'].map((n) => M(n)),
  obligationTypes: [['Insurance premium', '30, 15, 7 days'], ['Warranty expiry', '15, 7 days'], ['AMC renewal', '7, 1 days'], ['Subscription renewal', '5, 1 days'], ['Tax', '30, 7 days'], ['PUC', '3, 1 days'], ['Registration', '30, 7 days'], ['Loan EMI', '3, 1 days'], ['Bill', '3, 1 days'], ['Maturity', '30, 7 days'], ['Contribution due', '7, 1 days'], ['Custom', '1 day']].map(([n, p]) => M(n, { defaultReminders: p })),
  expenseTypes: ['Fuel', 'Repair', 'Service', 'Insurance', 'Tax', 'AMC', 'Spare parts', 'Cleaning', 'Subscription', 'Bills', 'Other'].map((n) => M(n)),
  coverageTypes: [['Insurance — Motor', 'asset'], ['Insurance — Home', 'asset'], ['Insurance — Gadget', 'asset'], ['Insurance — Jewellery', 'asset'], ['Insurance — Health', 'person'], ['Insurance — Term life', 'person'], ['Insurance — Personal accident', 'person'], ['Warranty', 'asset'], ['Extended warranty', 'asset'], ['AMC', 'asset']].map(([n, l]) => M(n, { linkedTo: l })),
};

// ---------------------------------------------------------------- AI capture, patches
const AI: AiSettings = {
  provider: 'Mynages Vision (OCR + LLM extraction)', retentionDays: 30, humanReviewBelow: 0.8,
  monthlyQuota: Object.fromEntries(PLANS.map((p) => [p.id, p.ent.aiCaptures])),
  docTypes: [
    { id: 'ai_1', name: 'Motor insurance policy', enabled: true, target: 'insurance', minConfidence: 0.85, captures30d: 412, mappings: [{ from: 'Policy No.', to: 'number' }, { from: 'Insurer', to: 'provider' }, { from: 'Period of insurance — to', to: 'endDate' }, { from: 'Total premium', to: 'premium' }, { from: 'IDV', to: 'sumInsured' }] },
    { id: 'ai_2', name: 'Health insurance policy', enabled: true, target: 'insurance', minConfidence: 0.85, captures30d: 268, mappings: [{ from: 'Policy Number', to: 'number' }, { from: 'Insured persons', to: 'insured' }, { from: 'Sum insured', to: 'sumInsured' }, { from: 'Expiry date', to: 'endDate' }] },
    { id: 'ai_3', name: 'Purchase invoice', enabled: true, target: 'invoice', minConfidence: 0.8, captures30d: 690, mappings: [{ from: 'Invoice No.', to: 'invoiceNo' }, { from: 'Invoice date', to: 'purchaseDate' }, { from: 'Grand total', to: 'purchaseCost' }, { from: 'Serial / IMEI', to: 'serialNo' }] },
    { id: 'ai_4', name: 'Warranty card', enabled: true, target: 'warranty', minConfidence: 0.8, captures30d: 233, mappings: [{ from: 'Model', to: 'fields.model' }, { from: 'Warranty valid till', to: 'endDate' }] },
    { id: 'ai_5', name: 'Vehicle RC', enabled: true, target: 'rc', minConfidence: 0.9, captures30d: 151, mappings: [{ from: 'Regn. No.', to: 'fields.registration_number' }, { from: 'Maker', to: 'fields.make' }, { from: 'Fuel', to: 'fields.fuel' }] },
    { id: 'ai_6', name: 'AMC contract', enabled: false, target: 'amc', minConfidence: 0.85, captures30d: 0, mappings: [{ from: 'Contract No.', to: 'number' }, { from: 'Valid till', to: 'endDate' }] },
  ],
};
const PATCHES: Patch[] = [
  { id: 'pt_1', kb: 'KB5048685', title: '2026-11 Cumulative Update for Windows 11 24H2', vendor: 'Microsoft', product: 'Windows 11', classification: 'security', severity: 'critical', releasedAt: d(-14), approved: true },
  { id: 'pt_2', kb: 'KB5048652', title: '2026-11 Security Update for Windows Server 2022', vendor: 'Microsoft', product: 'Windows Server 2022', classification: 'security', severity: 'important', releasedAt: d(-14), approved: true },
  { id: 'pt_3', kb: 'CHR-131.0.6778', title: 'Google Chrome 131 stable', vendor: 'Google', product: 'Chrome', classification: 'security', severity: 'important', releasedAt: d(-9), approved: false },
  { id: 'pt_4', kb: 'ADB-24.005', title: 'Adobe Acrobat Reader DC update', vendor: 'Adobe', product: 'Acrobat Reader', classification: 'security', severity: 'critical', releasedAt: d(-5), approved: false },
  { id: 'pt_5', kb: 'NV-566.14', title: 'NVIDIA graphics driver', vendor: 'NVIDIA', product: 'GeForce / Quadro', classification: 'driver', severity: 'low', releasedAt: d(-20), approved: false },
  { id: 'pt_6', kb: 'KB5046617', title: '2026-10 Cumulative Update for Windows 11 24H2', vendor: 'Microsoft', product: 'Windows 11', classification: 'security', severity: 'critical', releasedAt: d(-44), approved: true, superseded: true },
];

// ---------------------------------------------------------------- audit log
const AUDIT = [
  { at: ts(0, 9, 31), adminId: 'ad_rahul', action: 'support access started', entity: 'Tenant', ref: 'Sahyadri Multispeciality Hospitals', detail: 'Owner consent given · 12 h window · TKT-0002', tenantId: 't_sahyadri' },
  { at: ts(0, 8, 41), adminId: 'system', action: 'provisioning started', entity: 'Tenant', ref: 'Orbit Fintech Pvt Ltd', detail: 'create_db → migrate → load_catalogues…', tenantId: 't_orbit' },
  { at: ts(0, 0, 2), adminId: 'system', action: 'nightly usage sync', entity: 'Platform', ref: 'All tenants', detail: `${TS.length} tenants synced` },
  { at: ts(-1, 15, 9), adminId: 'system', action: 'provisioning failed', entity: 'Tenant', ref: 'Greenfield Agro Industries', detail: 'Step migrate failed after 3 attempts', tenantId: 't_greenfield' },
  { at: ts(-2, 16, 40), adminId: 'ad_kavya', action: 'published banner', entity: 'Microsite', ref: 'Audit-ready fixed asset register', detail: 'Audience: business' },
  { at: ts(-8, 12), adminId: 'ad_priya', action: 'suspended tenant', entity: 'Tenant', ref: 'Coastal Hotels & Resorts', detail: 'Contract expired; awaiting renewal PO', tenantId: 't_coastal' },
  { at: ts(-25, 11), adminId: 'ad_kavya', action: 'published package', entity: 'Category package', ref: 'in_b2c_base v4', detail: 'Added Sovereign gold bond, Domain / website' },
  { at: ts(-40, 14), adminId: 'ad_priya', action: 'refunded payment', entity: 'Payment', ref: "D'Souza Family", detail: 'Duplicate charge — customer paid twice', tenantId: 't_dsouza' },
].map((a, i) => ({ id: `au_${i}`, ip: '10.20.4.' + (11 + i), ...a }));

export function createSampleDb(): Db {
  const used: Record<string, number> = {};
  for (const p of PACKAGES) for (const i of p.items) used[i.iconId] = (used[i.iconId] ?? 0) + 1;
  return structuredClone({
    version: DB_VERSION, admins: ADMINS, tenants: TENANTS, jobs: JOBS, signups: SIGNUPS, grants: GRANTS, enquiries: ENQUIRIES, tickets: TICKETS, privacy: PRIVACY,
    banners: BANNERS, faqs: FAQS, countryPacks: COUNTRY, packages: PACKAGES, fields: FIELDS, icons: ICONS.map((i) => ({ ...i, usedBy: (used[i.id] ?? 0) * 7 })), themes: THEMES, itBlocks: IT_BLOCKS,
    masters: MASTERS, plans: PLANS, subscriptions: SUBS, payments: PAYMENTS.sort((a, b) => b.at.localeCompare(a.at)), invoices: INVOICES.sort((a, b) => b.date.localeCompare(a.date)), store: STORE, ai: AI, patches: PATCHES,
    audit: AUDIT, notices: [
      { id: 'no_1', at: ts(0, 10, 5), text: 'New business sign-up: Malhotra Textiles (verified)', link: '/signups', read: false },
      { id: 'no_2', at: ts(0, 8), text: 'High-priority ticket TKT-0003 — payment failed but debited', link: '/tickets?id=tk_3', read: false },
      { id: 'no_3', at: ts(-1, 15, 10), text: 'Provisioning failed for Greenfield Agro Industries', link: '/tenants/t_greenfield/provisioning', read: false },
      { id: 'no_4', at: ts(-1, 9), text: 'Privacy request PRV-0007 is overdue', link: '/privacy', read: true },
    ],
    counters: { 'TKT': 7, 'ENQ': 41, 'PRV': 11, 'PAY': pn, 'INV': inv },
  });
}
