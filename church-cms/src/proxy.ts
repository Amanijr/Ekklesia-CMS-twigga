import { NextResponse, type NextRequest } from 'next/server';
import {
  classifyAppPlane,
  defaultPathForPlane,
  isAuthOrPublicPath,
  planeAllowsPagePath,
  type AppPlane,
} from '@/platform/auth/app-plane';

function hostnameOf(request: NextRequest): string {
  const host = request.headers.get('host') ?? '';
  return host.split(':')[0]?.toLowerCase() ?? '';
}

function accessDeniedUrl(request: NextRequest, reason: string): URL {
  const dest = request.nextUrl.clone();
  dest.pathname = '/access-denied';
  dest.search = `?reason=${encodeURIComponent(reason)}`;
  return dest;
}

function rewriteTo(request: NextRequest, pathname: string): NextResponse {
  const dest = request.nextUrl.clone();
  dest.pathname = pathname;
  return NextResponse.rewrite(dest);
}

function enforcePlane(request: NextRequest, plane: AppPlane): NextResponse | null {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/_next') || pathname.startsWith('/api/')) {
    return null;
  }
  if (isAuthOrPublicPath(pathname)) return null;

  if (pathname === '/' || pathname === '') {
    if (plane === 'platform' || plane === 'church_admin') {
      return rewriteTo(request, defaultPathForPlane(plane));
    }
    return null;
  }

  if (!planeAllowsPagePath(plane, pathname)) {
    return NextResponse.rewrite(accessDeniedUrl(request, 'plane'));
  }
  return null;
}

export function proxy(request: NextRequest) {
  const plane = classifyAppPlane(hostnameOf(request));
  const enforced = enforcePlane(request, plane);
  if (enforced) return enforced;
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
