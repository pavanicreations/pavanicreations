'use client';

import {
  FormEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button';
import { customerAuthService } from '@/services/customer-auth.service';
import type { StoreCustomer } from '@/services/customer-auth.service';
import { adminAuthService } from '@/services/admin.service';
import { getApiErrorMessage } from '@/lib/api-error';
import { reconnectRealtimeSocket } from '@/lib/socket-client';
import { staffHomePath } from '@/lib/staff-paths';
import { parseLoginIdentifier } from '@/lib/login-identifier';
import { cn } from '@/lib/utils';

type Mode = 'login' | 'register' | 'forgot';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOGIN_ANCHOR_ID = 'customer-login-anchor';
const DROPDOWN_WIDTH = 360;

export type CustomerLoginDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  setCustomer: (customer: StoreCustomer | null) => void;
  title?: string;
  description?: string;
  /** Label for the email/password login button. */
  submitLabel?: string;
  successMessage?: string;
  /** Called after a successful login/registration (and dialog closes). */
  onVerified?: () => void;
  /**
   * On laptop/desktop, pin the panel under `#customer-login-anchor` (navbar Sign in).
   * Mobile stays centered. Set false for forced center (e.g. checkout).
   */
  dropdownOnDesktop?: boolean;
};

export function CustomerLoginDialog({
  open,
  onOpenChange,
  setCustomer,
  title,
  description,
  submitLabel = 'Login',
  successMessage = 'Logged in',
  onVerified,
  dropdownOnDesktop = true,
}: CustomerLoginDialogProps) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  /** Lift dialog toward top on mobile when the soft keyboard is open. */
  const [keyboardLifted, setKeyboardLifted] = useState(false);
  const [dropdownStyle, setDropdownStyle] = useState<CSSProperties | undefined>();
  const [isDropdown, setIsDropdown] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const reset = useCallback(() => {
    setMode('login');
    setName('');
    setEmail('');
    setIdentifier('');
    setPassword('');
    setShowPassword(false);
    setSubmitting(false);
    setKeyboardLifted(false);
    setDropdownStyle(undefined);
    setIsDropdown(false);
    inFlight.current = false;
  }, []);

  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  useLayoutEffect(() => {
    if (!open || !dropdownOnDesktop) {
      setDropdownStyle(undefined);
      setIsDropdown(false);
      return;
    }

    const place = () => {
      const desktop = window.matchMedia('(min-width: 640px)').matches;
      const anchor = document.getElementById(LOGIN_ANCHOR_ID);
      if (!desktop || !anchor) {
        setDropdownStyle(undefined);
        setIsDropdown(false);
        return;
      }

      const rect = anchor.getBoundingClientRect();
      const width = Math.min(DROPDOWN_WIDTH, window.innerWidth - 24);
      let left = rect.right - width;
      left = Math.max(12, Math.min(left, window.innerWidth - width - 12));
      const maxHeight = window.innerHeight - 24;
      const measured = panelRef.current?.scrollHeight ?? 440;
      const panelHeight = Math.min(measured, maxHeight);
      let top = rect.bottom + 10;
      if (top + panelHeight > window.innerHeight - 12) {
        top = Math.max(12, window.innerHeight - panelHeight - 12);
      }

      setIsDropdown(true);
      setDropdownStyle((prev) => {
        const next: CSSProperties = {
          top,
          left,
          width,
          maxWidth: `min(${DROPDOWN_WIDTH}px, calc(100vw - 1.5rem))`,
          maxHeight,
          overflowX: 'hidden',
          overflowY: 'hidden',
          transform: 'none',
        };
        if (
          prev &&
          prev.top === next.top &&
          prev.left === next.left &&
          prev.width === next.width &&
          prev.maxHeight === next.maxHeight &&
          prev.overflowY === next.overflowY
        ) {
          return prev;
        }
        return next;
      });
    };

    place();
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => place());
    if (panelRef.current) observer?.observe(panelRef.current);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, dropdownOnDesktop, mode]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [mode, open]);

  useEffect(() => {
    if (!open) return;

    const syncKeyboard = () => {
      if (typeof window === 'undefined') return;
      const vv = window.visualViewport;
      // Soft keyboard typically shrinks the visual viewport vs the layout height.
      const covered = vv ? window.innerHeight - vv.height > 100 : false;
      setKeyboardLifted(covered);
    };

    syncKeyboard();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncKeyboard);
    vv?.addEventListener('scroll', syncKeyboard);
    window.addEventListener('resize', syncKeyboard);
    return () => {
      vv?.removeEventListener('resize', syncKeyboard);
      vv?.removeEventListener('scroll', syncKeyboard);
      window.removeEventListener('resize', syncKeyboard);
    };
  }, [open]);

  const onFieldFocus = () => {
    // Immediate lift on focus — visualViewport can lag a frame behind the keypad.
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches) {
      setKeyboardLifted(true);
    }
  };

  const onFieldBlur = () => {
    window.setTimeout(() => {
      const vv = window.visualViewport;
      const covered = vv ? window.innerHeight - vv.height > 100 : false;
      if (!covered) setKeyboardLifted(false);
    }, 150);
  };

  const finish = useCallback(
    (customer: StoreCustomer, message: string) => {
      setCustomer(customer);
      onOpenChange(false);
      toast.success(message);
      onVerified?.();
    },
    [onOpenChange, onVerified, setCustomer],
  );

  const run = useCallback(
    async (action: () => Promise<StoreCustomer>, message: string, errorFallback: string) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setSubmitting(true);
      try {
        finish(await action(), message);
      } catch (error) {
        toast.error(getApiErrorMessage(error, errorFallback));
      } finally {
        inFlight.current = false;
        setSubmitting(false);
      }
    },
    [finish],
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    if (mode === 'register') {
      if (!EMAIL_PATTERN.test(cleanEmail)) {
        toast.error('Enter a valid email address');
        return;
      }
      const cleanName = name.trim();
      if (cleanName.length < 2) {
        toast.error('Enter your name');
        return;
      }
      if (password.length < 8) {
        toast.error('Password must be at least 8 characters');
        return;
      }
      await run(
        async () =>
          (await customerAuthService.register({ name: cleanName, email: cleanEmail, password }))
            .customer,
        'Account created',
        'Could not create your account',
      );
      return;
    }

    if (mode === 'forgot') {
      if (!EMAIL_PATTERN.test(cleanEmail)) {
        toast.error('Enter a valid email address');
        return;
      }
      if (inFlight.current) return;
      inFlight.current = true;
      setSubmitting(true);
      try {
        const result = await adminAuthService.forgotPassword(cleanEmail);
        toast.success(result.message);
        if (result.resetUrl) {
          onOpenChange(false);
          router.push(result.resetUrl.replace(/^https?:\/\/[^/]+/, ''));
        } else {
          setMode('login');
        }
      } catch (error) {
        toast.error(getApiErrorMessage(error, 'Could not send a reset link'));
      } finally {
        inFlight.current = false;
        setSubmitting(false);
      }
      return;
    }

    const parsed = parseLoginIdentifier(identifier);
    if (!parsed) {
      toast.error('Enter a valid email or 10-digit mobile number');
      return;
    }
    if (!password) {
      toast.error('Enter your password');
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    try {
      try {
        const customer = (await customerAuthService.login({ identifier: parsed.value, password }))
          .customer;
        finish(customer, successMessage);
        return;
      } catch (customerError) {
        const customerRejected =
          axios.isAxiosError(customerError) && customerError.response?.status === 401;
        if (!customerRejected) throw customerError;
      }

      const staff = await adminAuthService.login(parsed.value, password);
      onOpenChange(false);
      reconnectRealtimeSocket();
      toast.success('Welcome back!');
      router.push(staffHomePath(staff.admin.role));
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Could not log in'));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const handleGoogle = (credential: string) => {
    void run(
      async () => (await customerAuthService.google(credential)).customer,
      successMessage,
      'Could not sign in with Google',
    );
  };

  const isRegister = mode === 'register';
  const isForgot = mode === 'forgot';
  const heading = title ?? (isForgot ? 'Forgot password' : isRegister ? 'Register' : 'Login');
  const subheading =
    description ??
    (isForgot
      ? 'Enter your email and we will send a reset link.'
      : isRegister
        ? 'Create an account to track orders and check out faster.'
        : '');

  const switchMode = (next: Mode) => {
    setMode(next);
    setPassword('');
    setShowPassword(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={panelRef}
        overlayClassName={isDropdown ? 'bg-black/20 backdrop-blur-[1px]' : undefined}
        style={isDropdown ? dropdownStyle : undefined}
        className={cn(
          'flex max-h-[min(92dvh,720px)] max-w-md flex-col gap-3 overflow-hidden border-beige bg-cream p-4 transition-[top,left,transform] duration-200 sm:rounded-xl sm:p-5',
          keyboardLifted && !isDropdown && 'max-sm:!top-[38%] max-sm:!-translate-y-1/2',
          isDropdown &&
            '!translate-x-0 !translate-y-0 rounded-xl shadow-2xl data-[state=open]:slide-in-from-top-2',
        )}
      >
        <div ref={bodyRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto overflow-x-hidden pb-1">
        <DialogHeader className="space-y-1">
          <DialogTitle className="font-serif text-xl text-charcoal sm:text-2xl">{heading}</DialogTitle>
          {subheading ? (
            <DialogDescription className="text-xs leading-snug text-brown-light sm:text-sm">{subheading}</DialogDescription>
          ) : (
            <DialogDescription className="sr-only">{heading}</DialogDescription>
          )}
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-2" noValidate>
          {isForgot ? (
            <>
              <div>
                <Label htmlFor="customer-auth-email">Email</Label>
                <Input
                  id="customer-auth-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onFocus={onFieldFocus}
                  onBlur={onFieldBlur}
                  className="mt-1 h-10"
                  maxLength={254}
                  disabled={submitting}
                  autoFocus
                />
              </div>
              <Button type="submit" variant="gold" className="h-10 w-full" disabled={submitting}>
                {submitting ? 'Sending…' : 'Send reset link'}
              </Button>
            </>
          ) : null}
          {!isForgot && isRegister ? (
            <div>
              <Label htmlFor="customer-auth-name">Full name</Label>
              <Input
                id="customer-auth-name"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onFocus={onFieldFocus}
                onBlur={onFieldBlur}
                className="mt-1 h-10"
                maxLength={80}
                disabled={submitting}
              />
            </div>
          ) : null}

          {!isForgot ? (
          <>
          {isRegister ? (
          <div>
            <Label htmlFor="customer-auth-email">Email</Label>
            <Input
              id="customer-auth-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onFocus={onFieldFocus}
              onBlur={onFieldBlur}
              className="mt-1 h-10"
              maxLength={254}
              disabled={submitting}
              autoFocus
            />
          </div>
          ) : (
          <div>
            <Label htmlFor="customer-auth-identifier">Email or mobile number</Label>
            <Input
              id="customer-auth-identifier"
              type="text"
              inputMode="email"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              onFocus={onFieldFocus}
              onBlur={onFieldBlur}
              className="mt-1 h-10"
              maxLength={254}
              disabled={submitting}
              autoFocus
            />
          </div>
          )}

          <div>
            <Label htmlFor="customer-auth-password">Password</Label>
            <div className="relative mt-1">
              <Input
                id="customer-auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onFocus={onFieldFocus}
                onBlur={onFieldBlur}
                className="h-10 pr-10"
                maxLength={72}
                disabled={submitting}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-brown-light hover:text-charcoal"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {!isRegister ? (
              <div className="mt-1.5 flex justify-end">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => switchMode('forgot')}
                  className="text-sm font-medium text-gold-dark underline-offset-2 hover:underline"
                >
                  Forgot password
                </button>
              </div>
            ) : null}
          </div>

          <Button type="submit" variant="gold" className="h-10 w-full" disabled={submitting}>
            {submitting
              ? isRegister
                ? 'Creating account…'
                : 'Logging in…'
              : isRegister
                ? 'Register'
                : submitLabel}
          </Button>
          </>
          ) : null}
        </form>

        {!isForgot ? (
        <>
        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-beige" />
          or
          <span className="h-px flex-1 bg-beige" />
        </div>

        <GoogleSignInButton
          onCredential={handleGoogle}
          text={isRegister ? 'signup_with' : 'signin_with'}
          disabled={submitting}
        />
        </>
        ) : null}
        </div>

        <p className="relative z-20 shrink-0 bg-cream py-1 text-center text-sm text-muted">
          {isForgot ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => switchMode('login')}
              className="font-medium text-gold-dark underline-offset-2 hover:underline"
            >
              Back to sign in
            </button>
          ) : isRegister ? (
            <>
              Already have an account?{' '}
              <button
                type="button"
                disabled={submitting}
                onClick={() => switchMode('login')}
                className="font-medium text-gold-dark underline-offset-2 hover:underline"
              >
                Login
              </button>
            </>
          ) : (
            <>
              New user?{' '}
              <button
                type="button"
                disabled={submitting}
                onClick={() => switchMode('register')}
                className="font-medium text-gold-dark underline-offset-2 hover:underline"
              >
                Register
              </button>
            </>
          )}
        </p>
      </DialogContent>
    </Dialog>
  );
}
