'use client';

import { CustomerLoginDialog } from '@/components/auth/customer-login-dialog';
import { useCustomerAuth } from '@/components/customer-auth-provider';

type CheckoutLoginDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after login succeeds — start payment immediately. */
  onVerified: () => void;
};

export function CheckoutLoginDialog({
  open,
  onOpenChange,
  onVerified,
}: CheckoutLoginDialogProps) {
  const { setCustomer } = useCustomerAuth();

  return (
    <CustomerLoginDialog
      open={open}
      onOpenChange={onOpenChange}
      setCustomer={setCustomer}
      title="Login to pay"
      description="Login or create an account, then payment opens automatically."
      submitLabel="Login & pay"
      successMessage="Logged in — opening payment…"
      onVerified={onVerified}
    />
  );
}
