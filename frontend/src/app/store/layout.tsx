import { Suspense } from 'react';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { AdminShell } from '@/components/admin/admin-shell';
import '../admin/admin.css';

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <NuqsAdapter>
      <div className="admin-root">
        <Suspense fallback={null}>
          <AdminShell>{children}</AdminShell>
        </Suspense>
      </div>
    </NuqsAdapter>
  );
}
