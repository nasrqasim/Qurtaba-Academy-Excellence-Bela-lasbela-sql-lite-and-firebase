import { verifyToken } from '@/lib/auth';

export function getSuperAdminFromRequest(request: Request) {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return { error: 'Unauthorized', status: 401 as const };
  }

  const token = authHeader.split(' ')[1];
  const decoded = verifyToken(token) as { role?: string } | null;
  if (!decoded || decoded.role !== 'Super Admin') {
    return { error: 'Only Super Admin can access contact messages', status: 403 as const };
  }

  return { decoded };
}
