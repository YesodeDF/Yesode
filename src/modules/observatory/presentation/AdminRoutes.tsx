import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './AdminLayout';
import { AdminDashboardPage } from './AdminDashboardPage';
import { MonitoringPage } from './monitoring/MonitoringPage';
import { MeetingInvitePage } from '@modules/meetings/presentation/MeetingInvitePage';

export interface AdminRoutesProps {
  basePath?: '' | '/admin';
}

export const AdminRoutes: React.FC<AdminRoutesProps> = ({ basePath = '/admin' }) => {
  const defaultTarget = basePath === '' ? '/monitoring' : '/admin';
  return (
    <AdminLayout basePath={basePath}>
      <Routes>
        <Route
          index
          element={
            basePath === '' ? <Navigate to="/monitoring" replace /> : <AdminDashboardPage />
          }
        />
        <Route path="monitoring" element={<MonitoringPage />} />
        <Route path="meetings" element={<MeetingInvitePage />} />
        <Route path="*" element={<Navigate to={defaultTarget} replace />} />
      </Routes>
    </AdminLayout>
  );
};

export default AdminRoutes;
