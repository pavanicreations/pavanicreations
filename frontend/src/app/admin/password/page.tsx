'use client';

import { AdminPasswordSettings } from '@/components/admin/admin-password-settings';

export default function AdminPasswordPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#0f172a]">Change password</h1>
        <p className="mt-1 text-sm text-[#64748b]">Update the password for your signed-in account.</p>
      </div>
      <AdminPasswordSettings />
    </div>
  );
}
