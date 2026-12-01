/**
 * Dev check: run every sample record of the admin console through the field rules its forms use.
 * Run: npx esbuild scripts/check-seed-rules.ts --bundle --platform=node --outfile=<tmp>.cjs && node <tmp>.cjs
 */
import { createSampleDb } from '../src/data/seed';
import { checkValue, type RuleFieldType } from '../src/lib/rules';

// key → [label, type, min] as the admin forms define them
const SPEC: Record<string, [string, RuleFieldType, number?]> = {
  name: ['Name', 'text'], code: ['Code', 'text'], title: ['Title', 'text'], subtitle: ['Subtitle', 'text'], question: ['Question', 'text'], answer: ['Answer', 'textarea'],
  ctaLabel: ['Button text', 'text'], ctaUrl: ['Button link', 'text'], email: ['Work email', 'email'], monthly: ['Price / month (₹, ex-GST)', 'currency', 0],
  yearly: ['Price / year (₹, ex-GST)', 'currency', 0], trialDays: ['Trial days', 'number', 0], gstPct: ['GST %', 'number', 0], maxAssets: ['Max assets', 'number', 0],
  maxUsers: ['Max users (B2B)', 'number', 0], maxBranches: ['Max branches (B2B)', 'number', 0], maxMembers: ['Max joined members (B2C)', 'number', 0], storageGb: ['Storage (GB)', 'number', 0],
  aiCaptures: ['AI captures / month', 'number', 0], depRate: ['Depreciation % / year', 'number', 0], rate: ['Rate %', 'number', 0], unit: ['Unit', 'text'], section: ['Section', 'text'],
  label: ['Label', 'text'], help: ['Help text', 'text'], industry: ['Industry', 'text'], taxIdLabel: ['Tax id label', 'text'], minutesBefore: ['Minutes before', 'number', 0], seats: ['Contracted seats', 'number', 0],
};
const problems: string[] = [];
const db = createSampleDb() as unknown as Record<string, unknown>;
for (const [coll, rows] of Object.entries(db)) {
  if (!Array.isArray(rows)) continue;
  for (const r of rows as Record<string, unknown>[]) {
    if (!r || typeof r !== 'object') continue;
    for (const [key, [label, type, min]] of Object.entries(SPEC)) {
      const v = r[key];
      if (v === undefined || v === null || v === '' || typeof v === 'object') continue;
      if (key === 'code' && /^[A-Z]{2}$/.test(String(v))) continue; // country ISO codes use the "ISO code" field
      const e = checkValue(key, label, type, typeof v === 'string' ? v.trim() : v, min);
      if (e) problems.push(`${coll} ${String(r.id ?? '')} · ${label} = "${String(v)}" → ${e}`);
    }
  }
}
console.log(problems.length ? problems.join('\n') : 'All admin sample records pass the form rules');
console.log(`${problems.length} problem(s)`);
