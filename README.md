# Mynages Admin Console — Interactive Prototype (Phase 4)

**Live demo:** https://darshan-gtt.github.io/mynages-admin/ (deployed automatically by GitHub Actions on every push to `main`)

A demo-ready prototype of the internal admin console, based on PRD v2.1 sections 10, 11.3, 11.4 and 17.4, and Appendix A.4 / A.5.

- **Who uses it:** the internal Mynages team. It has a separate URL and sign-in.
- **Sample data:** 9 business workspaces (Acme Engineering, Sahyadri Hospitals, Nimbus Software…) and 13 families (Kulkarni, Iyer, Patel…), with their sign-ups, tickets, payments and catalogues.
- **No backend:** all data is stored in the browser (localStorage).

## Run locally

```bash
cd prototypes/admin
npm install
npm run dev                         # http://localhost:5104
# or
npm run build && npm run preview    # http://localhost:5104
```

## Demo cheat-sheet

- **Sign-in:** email OTP **123456**, then authenticator code **246810** (MFA is mandatory). Only `@mynages.com` emails are accepted.
- **Demo controls:** the "Demo" button in the sidebar footer.
  - Switch admin: the menus change by role.
  - Simulate a new sign-up, enquiry, ticket, failed payment or the nightly sync.
  - Reset the sample data.

| Admin | Role | Sees |
|---|---|---|
| Priya Menon | Super admin | Everything |
| Rahul Deshpande / Imran Shaikh | Support | Tenants, sign-ups, support access, enquiries, tickets, privacy, billing (view only) |
| Kavya Iyer | Content | Microsite, catalogues, masters, AI capture, enquiries |

| Show this | How |
|---|---|
| Provisioning | Sign-up requests → Malhotra Textiles → Provision → the 5 steps run live → the tenant becomes Live |
| Retry after failure | Business workspaces → Greenfield Agro → Provisioning → Retry (resumes from the failed step) |
| Branding override | Sahyadri Hospitals → Branding: edit the draft, see the live preview and WCAG contrast check, then Publish, Lock, reset to a preset, or add / verify a custom domain |
| Support access | Support access → Request (reason, ≤ 24 h) → simulate Owner consent → time left shown → End |
| Lifecycle | Any tenant → Lifecycle: suspend, cancel, archive, purge (purge needs the exact name typed), export |
| Catalogues | Field designer → Car → add a field → live form preview → Category packages → Publish v5 (pushed to every family as an addition) |
| Plans | Edit prices, limits, modules and store ids. Example: a yearly price higher than 12 × monthly is refused |
| Billing | Payments → Refund (creates a credit note) / Retry a failed charge; Invoices → download |
| Customers | Enquiry inbox and Tickets: conversation, reply templates, internal notes, assignee, status. Privacy requests move step by step against their due date |

## Modules (PRD §17.4 sitemap)

| Area | What works |
|---|---|
| Sign-in | Email OTP + MFA (with first-time enrolment), domain restriction, no account enumeration |
| Dashboard (P1) | KPIs (workspaces, families, MRR/ARR, sign-ups, enquiries, tickets, privacy due), needs-attention list, revenue trend, plan mix, subscription states |
| Tenants | Business / individual lists with search, filters, sort, export. Detail tabs: Overview (modules override), Provisioning, Usage (Sync now), Branding, Plan & billing (assign plan / contract seats, extend trial, reactivate), Support, Lifecycle, Audit |
| Sign-up requests | Verification status, captcha score, provision, resend OTP, reject |
| Support access | Time-boxed grants, Owner consent, countdown, end / withdraw |
| Enquiry inbox, Support tickets (P1), Privacy requests (P1) | Full workflows as listed above |
| Microsite content | Banners (schedule, audience, language, reorder, publish, live preview) and FAQs |
| Catalogues | Country packs, category packages with versioned publish and history, field designer (11 field types, reorder, hide, creates-reminder), icon library (SVG upload with sanitising, replace propagates), theme presets with contrast check, income-tax blocks |
| Masters | 9 lists: document categories, reminder presets, statuses & reasons, relations, contact types, contact purposes, obligation types, expense types, coverage types. Duplicates are refused; delete is a soft delete |
| Plans & billing | Plans & entitlements; subscriptions, payments & refunds, invoices / credit notes, store transactions |
| AI capture settings (P1) | Document types on/off, field mappings, confidence threshold, quotas per plan |
| Patch catalogue (P2) | Preview list with approve / withdraw |
| Platform admins | Add / edit, role, disable / enable, reset MFA. At least one Super admin is always kept, and you can't disable yourself |
| Platform audit log | Every action, with filters and CSV export |

## Simulated (no real service behind it)

- Email OTP, authenticator app, emails to customers
- Database provisioning and DNS / SSL checks
- Payment gateway refunds and retries, App Store / Play notifications
- Owner consent, nightly usage sync
- File exports (the demo downloads a small JSON or TXT file)

## Assumptions & items to confirm (PRD gaps)

1. **Admin role rights:** the PRD names the roles `super_admin`, `support` and `content` but not their exact rights. The split above is our proposal.
2. **Prices:**
   - B2C prices are the indicative ones from the earlier phases.
   - The B2B plan names and prices (Business Starter / Growth / Enterprise) are placeholders. PRD §10.8 only says B2B plans are assigned by contract.
3. **Lifecycle order:** active → suspended / cancelled → archived → purged. Only a Super admin can purge. The retention period is not built in (PRD says 12 months, to be confirmed).
4. **Privacy requests:** each request's due date comes from its record. The statutory period is a legal open point.
5. **Refunds:** full or partial refund with a GST credit note. The refund policy is an open point (PRD §10.7).
6. **Income-tax block rates** are illustrative.
7. **Not built:** the AI capture provider settings themselves (the keys live in a secret store), multi-country launches, and the store-transaction actions (refunds happen in the stores).

## Tech

Same stack as the B2B app: Vite 5, React 18, TypeScript and react-router 6.

- Business rules and the audit trail live in `src/lib/actions.ts`.
- Role rights live in `src/lib/session.ts`.
