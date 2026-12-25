'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || '';

const GSI_SRC = 'https://accounts.google.com/gsi/client';

type GoogleCredentialResponse = { credential?: string };

type GoogleIdApi = {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    ux_mode?: 'popup' | 'redirect';
    auto_select?: boolean;
    use_fedcm_for_prompt?: boolean;
  }) => void;
  prompt: (momentListener?: (notification: { isNotDisplayed: () => boolean; isSkippedMoment: () => boolean; getNotDisplayedReason?: () => string }) => void) => void;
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

type GoogleSignInButtonProps = {
  onCredential: (credential: string) => void;
  text?: 'signin_with' | 'signup_with' | 'continue_with';
  disabled?: boolean;
};

export function GoogleSignInButton({
  onCredential,
  text = 'continue_with',
  disabled = false,
}: GoogleSignInButtonProps) {
  const onCredentialRef = useRef(onCredential);
  onCredentialRef.current = onCredential;
  const readyRef = useRef(false);
  const [booting, setBooting] = useState(Boolean(GOOGLE_CLIENT_ID));

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) {
      readyRef.current = false;
      setBooting(false);
      return;
    }

    let cancelled = false;
    setBooting(true);

    void loadGoogleScript()
      .then(() => {
        if (cancelled) return;
        const googleId = getGoogleId();
        if (!googleId) throw new Error('Google API missing');

        googleId.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response) => {
            if (response.credential) onCredentialRef.current(response.credential);
          },
          use_fedcm_for_prompt: true,
        });
        readyRef.current = true;
      })
      .catch(() => {
        readyRef.current = false;
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });

    return () => {
      cancelled = true;
      try {
        getGoogleId()?.cancel();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const label =
    text === 'signup_with'
      ? 'Sign up with Google'
      : text === 'signin_with'
        ? 'Sign in with Google'
        : 'Continue with Google';

  const handleClick = () => {
    if (!GOOGLE_CLIENT_ID) {
      toast.error(
        'Add NEXT_PUBLIC_GOOGLE_CLIENT_ID in frontend/.env (and GOOGLE_CLIENT_ID in backend) to enable Google login.',
      );
      return;
    }

    const googleId = getGoogleId();
    if (!readyRef.current || !googleId) {
      toast.error('Google Sign-In is unavailable right now. Please use email.');
      return;
    }

    googleId.prompt((notification) => {
      if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
        toast.error('Google Sign-In was blocked or closed. Please try again.');
      }
    });
  };

  return (
    <button
      type="button"
      disabled={disabled || booting}
      onClick={handleClick}
      className={cn(
        'flex h-10 w-full items-center justify-center gap-3 rounded-md border border-[#dadce0] bg-white px-4 text-sm font-medium text-[#3c4043] shadow-sm transition-colors',
        'hover:bg-[#f8f9fa] hover:shadow',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4285f4]/35',
        'disabled:cursor-not-allowed disabled:opacity-60',
      )}
    >
      <GoogleLogo className="h-5 w-5 shrink-0" />
      <span>{booting ? 'Loading Google…' : label}</span>
    </button>
  );
}
