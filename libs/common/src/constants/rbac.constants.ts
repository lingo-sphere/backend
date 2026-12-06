// Hằng số và hàm chuẩn hóa phân quyền RBAC theo Role dùng chung giữa các microservice.

export const SYSTEM_ROLE_NAMES = new Set<string>(['ADMIN', 'INSTRUCTOR', 'STUDENT']);

export const NON_STAFF_ROLE_NAMES = new Set<string>(['STUDENT', 'GUEST']);

export const ADMIN_ONLY_API_KEYS = new Set<string>([
  'POST:/auth/admin/users',
  'POST:/auth/admin/users/:userId/update',
  'GET:/roles',
  'POST:/roles',
  'GET:/roles/:id',
  'PUT:/roles/:id',
  'DELETE:/roles/:id',
  'POST:/roles/assign/:userId',
  'POST:/roles/seed-default',
  'GET:/permissions',
  'POST:/permissions/sync',
  'GET:/permissions/:id',
  'PUT:/permissions/:id',
  'DELETE:/permissions/:id',
  'GET:/ai/admin/usage-logs',
  'GET:/ai/admin/azure-speech/usage-logs',
  'GET:/ai/admin/performance-logs',
  'POST:/ai/admin/performance-logs/:executionId/review',
  'POST:/ai/generate',
  'GET:/ai/models',
  'POST:/ai/models',
  'GET:/ai/prompts',
  'POST:/ai/prompts',
  'GET:/ai/admin/config/provider',
  'PUT:/ai/admin/config/provider',
  'GET:/ai/admin/config/free-limits',
  'PUT:/ai/admin/config/free-limits',
  'GET:/ai/admin/users/:userId/quota',
  'PUT:/ai/admin/users/:userId/quota',
  'POST:/ai/admin/users/:userId/quota/reset',
  'POST:/ai/admin/quotas/reset-all',
  'PATCH:/community/room/title',
  'POST:/community/moderators',
  'DELETE:/community/moderators/:userId',
  'PATCH:/courses/:id/approval-status',
  'POST:/media/cleanup-temp',
  'GET:/media/storage/usage',
  'GET:/media/storage-usage',
  'POST:/notifications/templates',
  'GET:/notifications/templates',
  'POST:/notifications/campaigns',
  'POST:/notifications/cron/run-daily-reminders',
  'POST:/practice/admin/submission-requests/:skill/:id/retry',
  'POST:/progress/measurement-profiles',
  'GET:/progress/monitoring/betterstack',
  'GET:/progress/analytics/posthog',
  'POST:/users/achievements',
  'POST:/users/subscriptions/plans',
  'PUT:/users/subscriptions/plans/:id',
  'GET:/users/subscriptions/orders',
  'POST:/users/subscriptions/orders/:orderCode/simulate',
  'POST:/users/subscriptions/subscribe',
  'POST:/users/admin/:userId/reset-data',
  'PATCH:/users/admin/:userId/subscription',
]);

export const ESSENTIAL_ADMIN_API_KEYS = new Set<string>([
  'GET:/roles',
  'POST:/roles',
  'GET:/roles/:id',
  'PUT:/roles/:id',
  'DELETE:/roles/:id',
  'POST:/roles/assign/:userId',
  'GET:/permissions',
  'POST:/permissions/sync',
  'GET:/permissions/:id',
  'PUT:/permissions/:id',
  'DELETE:/permissions/:id',
  'POST:/auth/admin/users',
  'POST:/auth/admin/users/:userId/update',
]);

export interface UserRoleState {
  role: string;
  role_id?: string;
  status?: string;
  updated_at: number;
}

export function isStaffRole(role?: string | null): boolean {
  const normalized = (typeof role === 'string' ? role : '').trim().toUpperCase();
  return Boolean(normalized && !NON_STAFF_ROLE_NAMES.has(normalized));
}

export function isAdminOnlyApi(method?: string, apiPath?: string): boolean {
  if (!method || !apiPath) return false;
  return ADMIN_ONLY_API_KEYS.has(`${method.trim().toUpperCase()}:${apiPath.trim()}`);
}

export function isEssentialAdminApi(method?: string, apiPath?: string): boolean {
  if (!method || !apiPath) return false;
  return ESSENTIAL_ADMIN_API_KEYS.has(`${method.trim().toUpperCase()}:${apiPath.trim()}`);
}

export function buildUserRoleStateKey(userId: string): string {
  return `user:role_state:${userId}`;
}
