'use client';

import { useState } from 'react';
import { useForm, type UseFormRegisterReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import axios from 'axios';
import { Eye, EyeOff } from 'lucide-react';
import { adminAuthService } from '@/services/admin.service';
import { getApiErrorMessage, getConnectionErrorMessage, isConnectionError } from '@/lib/api-error';
import { reconnectRealtimeSocket } from '@/lib/socket-client';
import { STORE_MANAGER_ROLE } from '@/lib/use-admin-me';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z
  .object({
    email: z.string().email(),
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(1, 'New password is required'),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New password and confirmation do not match',
    path: ['confirmPassword'],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from the current password',
    path: ['newPassword'],
  });

type LoginForm = z.infer<typeof loginSchema>;
type ChangePasswordForm = z.infer<typeof changePasswordSchema>;

function PasswordInput({
  id,
  label,
  autoComplete,
  show,
  onToggle,
  error,
  registerProps,
}: {
  id: string;
  label: string;
  autoComplete: string;
  show: boolean;
  onToggle: () => void;
  error?: string;
  registerProps: UseFormRegisterReturn;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-xs font-semibold uppercase tracking-wider text-gold-dark">
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          {...registerProps}
          placeholder="••••••••"
          className="h-11 w-full rounded-lg border border-beige bg-ivory px-4 pr-11 text-sm focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/10 transition-all"
        />
        <button
          type="button"
          onClick={onToggle}
          className="absolute inset-y-0 right-0 flex items-center px-3 text-muted hover:text-gold-dark transition-colors"
          aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

export default function AdminLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'signin' | 'password'>('signin');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);

  const loginForm = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });
  const passwordForm = useForm<ChangePasswordForm>({
    resolver: zodResolver(changePasswordSchema),
  });

  const handleAuthError = (err: unknown) => {
    if (isConnectionError(err)) {
      toast.error(getConnectionErrorMessage());
    } else if (axios.isAxiosError(err) && err.response?.status === 429) {
      toast.error('Too many requests. Wait a moment and try again.');
    } else if (axios.isAxiosError(err) && err.response?.status === 401) {
      toast.error('Invalid credentials');
    } else {
      toast.error(getApiErrorMessage(err));
    }
  };

  const onSignIn = async (data: LoginForm) => {
    setIsLoading(true);
    try {
      const result = await adminAuthService.login(data.email.trim().toLowerCase(), data.password);
      reconnectRealtimeSocket();
      toast.success('Welcome back!');
      router.push(result.admin.role === STORE_MANAGER_ROLE ? '/admin/orders' : '/admin');
    } catch (err) {
      handleAuthError(err);
    } finally {
      setIsLoading(false);
    }
  };

  const onChangePassword = async (data: ChangePasswordForm) => {
    setIsLoading(true);
    try {
      const result = await adminAuthService.changePasswordFromLogin({
        email: data.email.trim().toLowerCase(),
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
        confirmPassword: data.confirmPassword,
      });
      toast.success(
        result.emailSent
          ? `Password updated. Check ${result.email} for the confirmation.`
          : 'Password updated. Sign in with your new password.',
      );
      passwordForm.reset();
      setMode('signin');
    } catch (err) {
      handleAuthError(err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream pattern-mandala px-4 relative overflow-hidden">
      <div className="absolute -top-40 -left-40 h-80 w-80 rounded-full bg-gold/5 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 h-80 w-80 rounded-full bg-gold/10 blur-3xl pointer-events-none" />

      <div className="w-full max-w-md rounded-2xl border border-gold/10 bg-white/95 backdrop-blur-sm p-8 shadow-xl relative z-10 hover:border-gold/20 transition-all duration-300">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gold-dark border-2 border-gold text-xl font-serif font-semibold text-gold shadow-md shadow-gold/20">
            SS
          </div>
          <h1 className="mt-5 text-2xl font-serif font-semibold text-gold-dark tracking-wide">Pavani Creations</h1>
          <p className="mt-1 text-sm text-muted font-medium">
            {mode === 'signin' ? 'Sign in to continue' : 'Change your password'}
          </p>
        </div>

        {mode === 'signin' ? (
          <form onSubmit={loginForm.handleSubmit(onSignIn)} className="mt-8 space-y-6">
            <div>
              <label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider text-gold-dark">
                Email Address
              </label>
              <input
                id="email"
                type="email"
                {...loginForm.register('email')}
                placeholder="you@example.com"
                className="mt-1.5 h-11 w-full rounded-lg border border-beige bg-ivory px-4 text-sm focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/10 transition-all"
              />
              {loginForm.formState.errors.email && (
                <p className="mt-1 text-xs text-red-600">{loginForm.formState.errors.email.message as string}</p>
              )}
            </div>
            <PasswordInput
              id="password"
              label="Password"
              autoComplete="current-password"
              show={showPassword}
              onToggle={() => setShowPassword((v) => !v)}
              error={loginForm.formState.errors.password?.message as string | undefined}
              registerProps={loginForm.register('password')}
            />
            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 h-11 w-full rounded-lg bg-gold-dark text-sm font-serif font-semibold tracking-wider text-white transition-all duration-300 hover:bg-ink hover:shadow-lg hover:shadow-gold/20 active:scale-[0.99] disabled:opacity-60 disabled:pointer-events-none"
            >
              {isLoading ? 'Signing in...' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => setMode('password')}
              className="w-full text-center text-sm font-medium text-gold-dark hover:underline"
            >
              Change password
            </button>
          </form>
        ) : (
          <form onSubmit={passwordForm.handleSubmit(onChangePassword)} className="mt-8 space-y-5">
            <div>
              <label htmlFor="change-email" className="text-xs font-semibold uppercase tracking-wider text-gold-dark">
                Email Address
              </label>
              <input
                id="change-email"
                type="email"
                {...passwordForm.register('email')}
                placeholder="you@example.com"
                className="mt-1.5 h-11 w-full rounded-lg border border-beige bg-ivory px-4 text-sm focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/10 transition-all"
              />
              {passwordForm.formState.errors.email && (
                <p className="mt-1 text-xs text-red-600">{passwordForm.formState.errors.email.message as string}</p>
              )}
            </div>
            <PasswordInput
              id="currentPassword"
              label="Current password"
              autoComplete="current-password"
              show={showCurrentPassword}
              onToggle={() => setShowCurrentPassword((v) => !v)}
              error={passwordForm.formState.errors.currentPassword?.message as string | undefined}
              registerProps={passwordForm.register('currentPassword')}
            />
            <PasswordInput
              id="newPassword"
              label="New password"
              autoComplete="new-password"
              show={showNewPassword}
              onToggle={() => setShowNewPassword((v) => !v)}
              error={passwordForm.formState.errors.newPassword?.message as string | undefined}
              registerProps={passwordForm.register('newPassword')}
            />
            <PasswordInput
              id="confirmPassword"
              label="Confirm new password"
              autoComplete="new-password"
              show={showNewPassword}
              onToggle={() => setShowNewPassword((v) => !v)}
              error={passwordForm.formState.errors.confirmPassword?.message as string | undefined}
              registerProps={passwordForm.register('confirmPassword')}
            />
            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 h-11 w-full rounded-lg bg-gold-dark text-sm font-serif font-semibold tracking-wider text-white transition-all duration-300 hover:bg-ink hover:shadow-lg hover:shadow-gold/20 active:scale-[0.99] disabled:opacity-60 disabled:pointer-events-none"
            >
              {isLoading ? 'Updating...' : 'Update password'}
            </button>
            <button
              type="button"
              onClick={() => setMode('signin')}
              className="w-full text-center text-sm font-medium text-gold-dark hover:underline"
            >
              Back to sign in
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
