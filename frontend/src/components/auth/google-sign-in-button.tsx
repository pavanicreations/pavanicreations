'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || '';

const GSI_SRC = 'https://accounts.google.com/gsi/client';

type GoogleCredentialResponse = { credential?: string };

type GoogleButtonText = 'signin_with' | 'signup_with' | 'continue_with';

type GoogleIdApi = {
  initialize: (config: {
    client_id: string;
    callback?: (response: GoogleCredentialResponse) => void;
    ux_mode?: 'popup' | 'redirect';
    login_uri?: string;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: GoogleButtonText | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number;
    },
  ) => void;
  cancel: () => void;
};

function getGoogleId(): GoogleIdApi | null {
  const google = (window as unknown as { google?: { accounts?: { id?: GoogleIdApi } } }).google;
  return google?.accounts?.id ?? null;
}

let scriptPromise: Promise<void> | null = null;

function loadGoogleScript(): Promise<void> {
  if (getGoogleId()) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GSI_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      script.remove();
      reject(new Error('Could not load Google Sign-In'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/** Official multicolor Google "G" mark */
function GoogleLogo({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden>
      <path
        fill="#FFC107"
        d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
      />
      <path
        fill="#FF3D00"
        d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
      />
    </svg>
  );
}

function buttonWidth(parent: HTMLElement) {
  return Math.min(400, Math.max(240, Math.round(parent.getBoundingClientRect().width) || 320));
}

const GOOGLE_RETURN_COOKIE = 'pavani_google_return';

/** iOS requires redirect mode; mobile popup often closes after account selection. */
function needsGoogleRedirectUx() {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true;
  return window.matchMedia('(max-width: 639px) and (pointer: coarse)').matches;
}

function rememberGoogleReturnPath() {
  const path = `${window.location.pathname}${window.location.search}` || '/';
  document.cookie = `${GOOGLE_RETURN_COOKIE}=${encodeURIComponent(path)}; Path=/; SameSite=Lax; Max-Age=600`;
}

type GoogleSignInButtonProps = {
  onCredential: (credential: string) => void;
  text?: GoogleButtonText;
  disabled?: boolean;
};

export function GoogleSignInButton({
  onCredential,
  text = 'continue_with',
  disabled = false,
}: GoogleSignInButtonProps) {
  const onCredentialRef = useRef(onCredential);
  onCredentialRef.current = onCredential;
  const containerRef = useRef<HTMLDivElement>(null);
  const [booting, setBooting] = useState(Boolean(GOOGLE_CLIENT_ID));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) {
      setBooting(false);
      setReady(false);
      return;
    }

    let cancelled = false;
    let observer: ResizeObserver | null = null;
    setBooting(true);
    setReady(false);

    const render = () => {
      const googleId = getGoogleId();
      const parent = containerRef.current;
      if (!googleId || !parent) return false;

      const redirectUx = needsGoogleRedirectUx();
      rememberGoogleReturnPath();
      googleId.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: redirectUx
          ? undefined
          : (response) => {
              if (response.credential) onCredentialRef.current(response.credential);
            },
        ux_mode: redirectUx ? 'redirect' : 'popup',
        login_uri: redirectUx ? window.location.origin : undefined,
        auto_select: false,
        cancel_on_tap_outside: true,
      });

      parent.replaceChildren();
      googleId.renderButton(parent, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text,
        shape: 'rectangular',
        logo_alignment: 'center',
        width: buttonWidth(parent),
      });
      return true;
    };

    void loadGoogleScript()
      .then(() => {
        if (cancelled) return;
        if (!render()) throw new Error('Google API missing');
        setReady(true);

        const parent = containerRef.current;
        if (!parent || typeof ResizeObserver === 'undefined') return;
        let lastWidth = buttonWidth(parent);
        observer = new ResizeObserver(() => {
          if (cancelled || !containerRef.current) return;
          const nextWidth = buttonWidth(containerRef.current);
          if (Math.abs(nextWidth - lastWidth) < 2) return;
          lastWidth = nextWidth;
          render();
        });
        observer.observe(parent);
      })
      .catch(() => {
        if (!cancelled) setReady(false);
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });

    return () => {
      cancelled = true;
      observer?.disconnect();
      try {
        getGoogleId()?.cancel();
      } catch {
        /* ignore */
      }
    };
  }, [text]);

  const label =
    text === 'signup_with'
      ? 'Sign up with Google'
      : text === 'signin_with'
        ? 'Sign in with Google'
        : 'Continue with Google';

  const handleFallbackClick = () => {
    if (!GOOGLE_CLIENT_ID) {
      toast.error(
        'Add NEXT_PUBLIC_GOOGLE_CLIENT_ID in frontend/.env (and GOOGLE_CLIENT_ID in backend) to enable Google login.',
      );
      return;
    }
    toast.error('Google Sign-In is unavailable right now. Please use email.');
  };

  return (
    <div
      className={cn(
        'relative isolate z-0 min-h-12 w-full pb-1',
        disabled && 'pointer-events-none opacity-60',
      )}
    >
      <div
        ref={containerRef}
        className="flex min-h-11 w-full items-center justify-center [&>div]:w-full"
      />
      {!ready ? (
        <button
          type="button"
          disabled={disabled || booting}
          onClick={handleFallbackClick}
          className={cn(
            'absolute inset-0 flex h-10 w-full items-center justify-center gap-3 rounded border border-[#747775] bg-white px-3 text-sm font-medium text-[#1f1f1f]',
            'hover:bg-[#f8f9fa]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4285f4]/35',
            'disabled:cursor-not-allowed disabled:opacity-60',
          )}
        >
          <GoogleLogo className="h-[18px] w-[18px] shrink-0" />
          <span>{label}</span>
        </button>
      ) : null}
    </div>
  );
}
