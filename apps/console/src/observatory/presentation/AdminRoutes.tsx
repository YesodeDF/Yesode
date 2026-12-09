import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './AdminLayout';
import { AdminDashboardPage } from './AdminDashboardPage';
import { MonitoringPage } from './monitoring/MonitoringPage';
import { OverviewPage } from '@/overview/OverviewPage';
import { CrmPage } from '@/crm/CrmPage';
import { ActiveClientProvider } from '@/clients/ActiveClientContext';
import { ClientsPage } from '@/clients/ClientsPage';
import { ClientWorkspacePage } from '@/clients/ClientWorkspacePage';
import { ProjectsPage } from '@/projects/ProjectsPage';
import { MeetingsPage } from '@/meetings/presentation/MeetingsPage';
import { FinancePage } from '@/finance/FinancePage';
import { SettingsPage } from '@/settings/SettingsPage';
import { SeoRoutes } from '@/seo/presentation/SeoRoutes';

export interface AdminRoutesProps {
  basePath?: '' | '/admin';
}

export const AdminRoutes: React.FC<AdminRoutesProps> = ({ basePath = '/admin' }) => {
  const defaultTarget = basePath === '' ? '/' : '/admin';
  return (
    <ActiveClientProvider>
      <AdminLayout basePath={basePath}>
        <Routes>
          <Route
            index
            element={basePath === '' ? <OverviewPage /> : <AdminDashboardPage />}
          />
          <Route path="monitoring" element={<MonitoringPage />} />
          <Route path="crm" element={<CrmPage />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="clients/:clientId" element={<ClientWorkspacePage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="meetings" element={<MeetingsPage />} />
          <Route path="finance" element={<FinancePage />} />
          <Route path="portal" element={<Navigate to="/clients?tab=portal" replace />} />
          <Route path="seo/*" element={<SeoRoutes />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to={defaultTarget} replace />} />
        </Routes>
      </AdminLayout>
    </ActiveClientProvider>
  );
};

export default AdminRoutes;
