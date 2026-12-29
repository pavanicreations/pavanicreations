import { timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { API_BASE_URL, SITE_URL } from '@/lib/api-origin';

const RETURN_COOKIE = 'pavani_google_return';

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function safeReturnPath(raw: string | undefined): string {
  if (!raw) return '/';
  try {
    const decoded = decodeURIComponent(raw);
    if (!decoded.startsWith('/') || decoded.startsWith('//')) return '/';
    return decoded;
  } catch {
    return '/';
  }
}

function publicOrigin(request: Request): string {
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || request.headers.get('host')?.trim();
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
  if (host && !/^localhost(?::\d+)?$/i.test(host) && !/^127\.0\.0\.1(?::\d+)?$/.test(host)) {
    return `${proto}://${host}`;
  }
  try {
    return new URL(SITE_URL).origin;
  } catch {
    return 'https://pavanicreations.com';
  }
}

function appendSetCookie(response: NextResponse, cookie: string) {
  response.headers.append('Set-Cookie', cookie);
}

function clearReturnCookie(response: NextResponse) {
  appendSetCookie(response, `${RETURN_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`);
}

function failRedirect(request: Request, path: string) {
  const url = new URL(path, publicOrigin(request));
  url.searchParams.set('google_error', '1');
  const response = NextResponse.redirect(url, 303);
  clearReturnCookie(response);
  return response;
}

function readSetCookies(headers: Headers): string[] {
  if (typeof headers.getSetCookie === 'function') return headers.getSetCookie();
  const single = headers.get('set-cookie');
  return single ? [single] : [];
}

function withSharedCookieDomain(cookie: string): string {
  if (/;\s*domain=/i.test(cookie)) return cookie;
  try {
    const host = new URL(SITE_URL).hostname.replace(/^www\./, '');
    if (!host || host === 'localhost' || host === '127.0.0.1') return cookie;
    if (process.env.NODE_ENV !== 'production') return cookie;
    return `${cookie}; Domain=${host}`;
  } catch {
    return cookie;
  }
}

export async function POST(request: Request) {
  const returnPath = safeReturnPath(
    request.headers
      .get('cookie')
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${RETURN_COOKIE}=`))
      ?.slice(RETURN_COOKIE.length + 1),
  );

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return failRedirect(request, returnPath);
  }

  const credential = String(form.get('credential') || '').trim();
  const csrfBody = String(form.get('g_csrf_token') || '').trim();
  const csrfCookie =
    request.headers
      .get('cookie')
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith('g_csrf_token='))
      ?.slice('g_csrf_token='.length) || '';

  if (!credential || !csrfBody || !csrfCookie || !safeEqual(csrfBody, csrfCookie)) {
    return failRedirect(request, returnPath);
  }

  try {
    const apiRes = await fetch(`${API_BASE_URL}/customer-auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential }),
      cache: 'no-store',
    });

    if (!apiRes.ok) {
      return failRedirect(request, returnPath);
    }

    const response = NextResponse.redirect(new URL(returnPath, publicOrigin(request)), 303);
    for (const cookie of readSetCookies(apiRes.headers)) {
      appendSetCookie(response, withSharedCookieDomain(cookie));
    }
    clearReturnCookie(response);
    return response;
  } catch {
    return failRedirect(request, returnPath);
  }
}

export async function GET(request: Request) {
  return NextResponse.redirect(new URL('/', publicOrigin(request)), 303);
}
