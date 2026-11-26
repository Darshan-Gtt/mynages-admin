import { useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { can, useAdmin, type Area } from './lib/session';
import { NoAccess, Shell } from './components/layout/Shell';
import { LoginPage } from './pages/Login';
import { DashboardPage } from './pages/Dashboard';
import { TenantPage, TenantsPage } from './pages/Tenants';
import { EnquiriesPage, PrivacyPage, SignupsPage, SupportAccessPage, TicketsPage } from './pages/Support';
import { AdminsPage, AiCapturePage, AuditPage, MastersPage, MicrositePage, PatchesPage } from './pages/Content';
import { CataloguesPage } from './pages/Catalogues';
import { BillingPage, PlansPage } from './pages/Billing';

function Guard({ area, children }: { area: Area; children: ReactNode }) {
  const a = useAdmin();
  return can(a, area) ? <>{children}</> : <NoAccess />;
}
function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  const admin = useAdmin();
  useEffect(() => { try { document.documentElement.dataset.theme = localStorage.getItem('mynages.admin.theme') ?? 'light'; } catch { /* ignore */ } }, []);
  if (!admin) return <LoginPage />;
  return (
    <>
      <ScrollTop />
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<DashboardPage />} />
          <Route path="tenants" element={<Navigate to="/tenants/business" replace />} />
          <Route path="tenants/business" element={<Guard area="tenants"><TenantsPage type="business" /></Guard>} />
          <Route path="tenants/individual" element={<Guard area="tenants"><TenantsPage type="individual" /></Guard>} />
          <Route path="tenants/:id" element={<Guard area="tenants"><TenantPage /></Guard>} />
          <Route path="tenants/:id/:tab" element={<Guard area="tenants"><TenantPage /></Guard>} />
          <Route path="signups" element={<Guard area="signups"><SignupsPage /></Guard>} />
          <Route path="support-access" element={<Guard area="support_access"><SupportAccessPage /></Guard>} />
          <Route path="enquiries" element={<Guard area="enquiries"><EnquiriesPage /></Guard>} />
          <Route path="tickets" element={<Guard area="tickets"><TicketsPage /></Guard>} />
          <Route path="privacy" element={<Guard area="privacy"><PrivacyPage /></Guard>} />
          <Route path="microsite" element={<Guard area="microsite"><MicrositePage /></Guard>} />
          <Route path="microsite/:tab" element={<Guard area="microsite"><MicrositePage /></Guard>} />
          <Route path="catalogues" element={<Guard area="catalogues"><CataloguesPage /></Guard>} />
          <Route path="catalogues/packages/:id" element={<Guard area="catalogues"><CataloguesPage /></Guard>} />
          <Route path="catalogues/:tab" element={<Guard area="catalogues"><CataloguesPage /></Guard>} />
          <Route path="masters" element={<Guard area="masters"><MastersPage /></Guard>} />
          <Route path="masters/:kind" element={<Guard area="masters"><MastersPage /></Guard>} />
          <Route path="billing/plans" element={<Guard area="plans"><PlansPage /></Guard>} />
          <Route path="billing" element={<Navigate to="/billing/subscriptions" replace />} />
          <Route path="billing/:tab" element={<Guard area="billing"><BillingPage /></Guard>} />
          <Route path="ai-capture" element={<Guard area="ai"><AiCapturePage /></Guard>} />
          <Route path="patches" element={<Guard area="patches"><PatchesPage /></Guard>} />
          <Route path="admins" element={<Guard area="admins"><AdminsPage /></Guard>} />
          <Route path="audit" element={<Guard area="audit"><AuditPage /></Guard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </>
  );
}
