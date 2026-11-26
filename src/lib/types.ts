// Admin Console data model — PRD v2.1 §11.3, §11.4, §17.4 and Appendix A.4 / A.5 (simplified for a browser demo).

export type ID = string;

export interface BrandTokens {
  displayName: string;
  logo?: string;
  logoDark?: string;
  icon?: string;
  primary: string;
  secondary: string;
  accent: string;
  mode: 'light' | 'dark' | 'auto';
  font: string;
  radius: 'rounded' | 'sharp';
  loginWelcome: string;
  pdfFooter: string;
  emailFooter: string;
}

// ---------------------------------------------------------------- admins
export type AdminRole = 'super_admin' | 'support' | 'content';
export interface Admin { id: ID; name: string; email: string; role: AdminRole; status: 'active' | 'disabled'; mfa: boolean; lastLoginAt?: string; createdAt: string }

// ---------------------------------------------------------------- tenants
export type TenantType = 'individual' | 'business';
export type ProvisioningState = 'pending' | 'provisioning' | 'active' | 'failed';
export type LifecycleState = 'active' | 'suspended' | 'cancelled' | 'archived' | 'purged';
export type SubStatus = 'trialing' | 'active' | 'past_due' | 'cancelled' | 'expired';
export type Channel = 'app_store' | 'play_store' | 'web' | 'contract';

export interface Usage { assets: number; members: number; branches?: number; storageMb: number; aiCaptures: number; lastActiveAt: string; syncedAt: string; syncMode: 'nightly' | 'manual' }
export interface Domain { id: ID; type: 'subdomain' | 'custom'; host: string; verified: boolean; addedAt: string }
export interface Branding { draft: BrandTokens; published: BrandTokens; version: number; publishedAt?: string; locked: boolean; overriddenBy?: ID; presetCode?: string }

export interface Tenant {
  id: ID;
  type: TenantType;
  name: string;
  slug: string;
  ownerName: string;
  ownerEmail: string;
  ownerMobile: string;
  country: string;
  countryPackId: ID;
  city: string;
  currency: string;
  timeZone: string;
  dataRegion: string;
  industry?: string;
  templateCode?: string;
  deployment: 'shared' | 'dedicated';
  schemaVersion: string;
  packageVersion: number;
  provisioning: ProvisioningState;
  lifecycle: LifecycleState;
  lifecycleReason?: string;
  modules: string[];
  usage: Usage;
  usageHistory: { date: string; assets: number; storageMb: number }[];
  domains: Domain[];
  branding?: Branding;
  createdAt: string;
  notes?: string;
}

export interface ProvisioningJob { id: ID; tenantId: ID; step: 'create_db' | 'migrate' | 'load_catalogues' | 'create_owner' | 'route_domain'; status: 'queued' | 'running' | 'succeeded' | 'failed'; attempts: number; error?: string; at: string }

export interface SignupRequest {
  id: ID;
  accountType: TenantType;
  name: string;
  organisation?: string;
  email: string;
  mobile: string;
  emailVerified: boolean;
  mobileVerified: boolean;
  planId?: ID;
  industry?: string;
  city: string;
  captcha: number;
  status: 'pending' | 'verified' | 'provisioning' | 'completed' | 'failed' | 'expired';
  tenantId?: ID;
  error?: string;
  createdAt: string;
  expiresAt: string;
}

// ---------------------------------------------------------------- support
export interface SupportGrant { id: ID; tenantId: ID; adminId: ID; ticketId?: ID; reason: string; consent: 'pending' | 'given' | 'declined' | 'not_required'; startsAt: string; expiresAt: string; revokedAt?: string; createdAt: string }

export interface Message { id: ID; at: string; by: 'customer' | ID; text: string; internal?: boolean }

export interface Enquiry { id: ID; no: string; name: string; email: string; mobile: string; as: TenantType; organisation?: string; type: 'sales' | 'support' | 'partnership' | 'other'; message: string; sourcePage: string; status: 'new' | 'in_progress' | 'closed'; assigneeId?: ID; acknowledgedAt?: string; thread: Message[]; createdAt: string }

export interface Ticket { id: ID; no: string; tenantId: ID; raisedBy: string; type: 'feedback' | 'bug' | 'question' | 'billing'; subject: string; description: string; priority: 'low' | 'normal' | 'high'; status: 'open' | 'in_progress' | 'resolved' | 'closed'; assigneeId?: ID; thread: Message[]; createdAt: string; closedAt?: string; app: 'b2c' | 'b2b' }

export interface PrivacyRequest { id: ID; no: string; tenantId?: ID; requester: string; contact: string; type: 'export' | 'delete' | 'correction' | 'other'; details: string; status: 'received' | 'verified' | 'in_progress' | 'completed' | 'rejected'; verifiedAt?: string; dueBy: string; completedAt?: string; assigneeId?: ID; note?: string; createdAt: string }

// ---------------------------------------------------------------- microsite
export interface Banner { id: ID; title: string; subtitle: string; ctaLabel: string; ctaUrl: string; audience: 'all' | 'individual' | 'business'; language: string; sort: number; published: boolean; from?: string; to?: string; image: string; updatedAt: string }
export interface Faq { id: ID; topic: 'account' | 'privacy' | 'personal' | 'business' | 'billing'; question: string; answer: string; language: string; sort: number; published: boolean; updatedAt: string }

// ---------------------------------------------------------------- catalogues
export interface CountryPack { id: ID; code: string; name: string; currency: string; taxIdLabel: string; dateFormat: string; docTypes: string[]; licenceTypes: string[]; financialTypes: string[]; active: boolean }

export type Valuation = 'manual' | 'depreciation' | 'none';
export interface PackageItem { id: ID; category: string; subcategory: string; iconId: ID; assetClass: 'physical' | 'digital' | 'financial' | 'intangible' | 'consumable'; valuation: Valuation; depRate?: number; obligationTypes: string[]; sort: number }
export interface PackageVersion { version: number; at: string; by: ID; note: string; items: number; fields: number }
export interface CategoryPackage { id: ID; code: string; name: string; audience: 'b2c' | 'b2b'; countryPackId: ID; industry?: string; items: PackageItem[]; version: number; draftChanges: number; versions: PackageVersion[]; active: boolean }

export type FieldKind = 'text' | 'number' | 'currency' | 'date' | 'dropdown' | 'multi_select' | 'boolean' | 'contact' | 'family_member' | 'property' | 'file';
export interface FieldDef { id: ID; packageId: ID; itemId: ID; key: string; label: string; kind: FieldKind; required: boolean; options?: string[]; unit?: string; section?: string; help?: string; audience: 'b2c' | 'b2b' | 'both'; createsObligation?: string; sort: number; active: boolean }

export interface Icon { id: ID; name: string; tags: string[]; svg: string; version: number; updatedAt: string; usedBy: number }
export interface ThemePreset { id: ID; code: string; name: string; industry?: string; primary: string; secondary: string; accent: string; font: string; radius: 'rounded' | 'sharp'; isDefault?: boolean }
export interface ItBlock { id: ID; name: string; rate: number; method: 'WDV' | 'SLM'; examples: string; active: boolean }

// ---------------------------------------------------------------- masters (generic)
export interface MasterRow { id: ID; name: string; code: string; active: boolean; sort: number; extra: Record<string, string | number | boolean | string[]> }
export type MasterKey = 'docCategories' | 'reminderPresets' | 'statuses' | 'relations' | 'contactTypes' | 'contactPurposes' | 'obligationTypes' | 'expenseTypes' | 'coverageTypes';

// ---------------------------------------------------------------- plans & billing
export interface Entitlements { maxAssets: number | null; maxMembers: number | null; maxUsers: number | null; maxBranches: number | null; storageMb: number; aiCaptures: number; modules: string[]; reminderChannels: string[]; externalShare: string; reports: string }
export interface Plan { id: ID; code: string; name: string; audience: 'b2c' | 'b2b'; country: string; trialDays: number; monthly: number; yearly: number; gstPct: number; ent: Entitlements; storeIds: { apple?: string; google?: string }; active: boolean; sort: number }
export interface Subscription { id: ID; tenantId: ID; planId: ID; cycle: 'monthly' | 'yearly'; status: SubStatus; channel: Channel; startedAt: string; trialEndsAt?: string; periodEnd: string; autoRenew: boolean; pendingPlanId?: ID; seats?: number }
export interface Payment { id: ID; no: string; tenantId: ID; subscriptionId: ID; amount: number; method: 'card' | 'upi_autopay' | 'netbanking'; status: 'pending' | 'succeeded' | 'failed' | 'refunded'; gatewayRef: string; failureReason?: string; refund?: { amount: number; reason: string; at: string; by: ID }; at: string }
export interface Invoice { id: ID; no: string; tenantId: ID; paymentId?: ID; date: string; amount: number; gst: number; gstin?: string; status: 'paid' | 'void' | 'credit_note'; lines: { text: string; amount: number }[] }
export interface StoreTxn { id: ID; tenantId: ID; store: 'app_store' | 'play_store'; productId: string; originalTxnId: string; status: 'active' | 'expired' | 'refunded' | 'revoked' | 'in_grace'; autoRenew: boolean; expiresAt: string; lastEvent: string; at: string }

// ---------------------------------------------------------------- AI capture & patches
export interface AiDocType { id: ID; name: string; enabled: boolean; target: 'insurance' | 'warranty' | 'invoice' | 'rc' | 'identity' | 'amc'; mappings: { from: string; to: string }[]; minConfidence: number; captures30d: number }
export interface AiSettings { provider: string; monthlyQuota: Record<string, number>; docTypes: AiDocType[]; retentionDays: number; humanReviewBelow: number }
export interface Patch { id: ID; kb: string; title: string; vendor: string; product: string; classification: 'security' | 'critical' | 'feature' | 'driver'; severity: 'critical' | 'important' | 'moderate' | 'low'; releasedAt: string; approved: boolean; superseded?: boolean }

// ---------------------------------------------------------------- audit & notifications
export interface AuditEntry { id: ID; at: string; adminId: ID; action: string; entity: string; ref: string; detail: string; tenantId?: ID; ip: string }
export interface AdminNotice { id: ID; at: string; text: string; link?: string; read: boolean }

export interface Db {
  version: number;
  admins: Admin[];
  tenants: Tenant[];
  jobs: ProvisioningJob[];
  signups: SignupRequest[];
  grants: SupportGrant[];
  enquiries: Enquiry[];
  tickets: Ticket[];
  privacy: PrivacyRequest[];
  banners: Banner[];
  faqs: Faq[];
  countryPacks: CountryPack[];
  packages: CategoryPackage[];
  fields: FieldDef[];
  icons: Icon[];
  themes: ThemePreset[];
  itBlocks: ItBlock[];
  masters: Record<MasterKey, MasterRow[]>;
  plans: Plan[];
  subscriptions: Subscription[];
  payments: Payment[];
  invoices: Invoice[];
  store: StoreTxn[];
  ai: AiSettings;
  patches: Patch[];
  audit: AuditEntry[];
  notices: AdminNotice[];
  counters: Record<string, number>;
}
