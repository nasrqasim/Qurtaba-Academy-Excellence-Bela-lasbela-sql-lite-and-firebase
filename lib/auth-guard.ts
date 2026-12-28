import { NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth';

export type UserRole = 'Super Admin' | 'Admin' | 'Teacher' | 'Staff' | 'Student';

export interface AuthUser {
  id: string;
  role: UserRole;
  name?: string;
  email?: string;
}

export function getAuthUser(request: Request): AuthUser | null {
  const authHeader = request.headers.get('Authorization') || request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const decoded = verifyToken(token) as AuthUser | null;
  if (!decoded || !decoded.id || !decoded.role) return null;
  return decoded;
}

export function requireAuth(
  request: Request,
  allowedRoles?: UserRole[]
): { user: AuthUser; error?: never } | { user?: never; error: NextResponse } {
  const user = getAuthUser(request);
  if (!user) {
    return {
      error: NextResponse.json({ message: 'Unauthorized: valid authentication token required' }, { status: 401 }),
    };
  }
  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return {
      error: NextResponse.json(
        { message: `Forbidden: requires one of [${allowedRoles.join(', ')}]` },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export function getRequestIp(request: Request): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'local'
  );
}
