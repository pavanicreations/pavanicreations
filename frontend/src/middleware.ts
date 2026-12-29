import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/** iOS forces Google redirect mode and may POST the credential to the current page. */
export function middleware(request: NextRequest) {
  if (request.method !== 'POST') return NextResponse.next();
  if (request.nextUrl.pathname.startsWith('/api/')) return NextResponse.next();
  if (request.nextUrl.pathname === '/auth/google/callback') return NextResponse.next();

  const contentType = request.headers.get('content-type') || '';
  if (!contentType.includes('application/x-www-form-urlencoded')) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = '/auth/google/callback';
  url.search = '';
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|uploads/).*)'],
};
