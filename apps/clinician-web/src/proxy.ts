import { type NextRequest, NextResponse } from 'next/server';
import { apiUrl } from '@/lib/api-url';

/** Forwards API calls, so the browser only talks to this site and the session cookie stays first-party. */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  return NextResponse.rewrite(new URL(`${pathname}${search}`, apiUrl()));
}

export const config = { matcher: '/api/v1/:path*' };
