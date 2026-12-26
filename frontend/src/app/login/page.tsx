'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCustomerAuth } from '@/components/customer-auth-provider';
import { adminAuthService } from '@/services/admin.service';
import { staffHomePath } from '@/lib/staff-paths';

function LoginRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { customer, isLoading, openLogin } = useCustomerAuth();
  const nextRaw = searchParams.get('next') || '/';
  const next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/';

  useEffect(() => {
    if (isLoading) return;
    let cancelled = false;

    void adminAuthService
      .me()
      .then((result) => {
        if (!cancelled) router.replace(staffHomePath(result.admin.role));
      })
      .catch(() => {
        if (cancelled) return;
        if (customer) {
          router.replace(next);
          return;
        }
        openLogin({ next });
        router.replace(next === '/checkout' ? '/checkout' : '/');
      });

    return () => {
      cancelled = true;
    };
  }, [customer, isLoading, next, openLogin, router]);

  return (
    <div className="flex min-h-[40vh] items-center justify-center bg-cream text-sm text-brown-light">
      Opening login…
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center bg-cream text-sm text-brown-light">
          Loading…
        </div>
      }
    >
      <LoginRedirect />
    </Suspense>
  );
}
