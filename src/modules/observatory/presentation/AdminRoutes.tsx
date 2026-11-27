import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './AdminLayout';
import { AdminDashboardPage } from './AdminDashboardPage';
import { MonitoringPage } from './monitoring/MonitoringPage';
import { MeetingInvitePage } from '@modules/meetings/presentation/MeetingInvitePage';

export const AdminRoutes: React.FC = () => {
  return (
    <AdminLayout>
      <Routes>
        <Route index element={<AdminDashboardPage />} />
        <Route path="monitoring" element={<MonitoringPage />} />
        <Route path="meetings" element={<MeetingInvitePage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </AdminLayout>
  );
};

export default AdminRoutes;
