import type { AdminUser, SkuItem } from '../types/damage';

export const DEFAULT_SKUS: SkuItem[] = [];

export const DEFAULT_ADMIN_PIN = '1234';

export const DEFAULT_ADMIN_USERS: AdminUser[] = [
  {
    username: 'superadmin',
    role: 'Super Admin',
    pin: '1234',
    status: 'Active',
    createdAt: '2026-01-01 00:00:00',
    syncStatus: 'synced',
  },
  {
    username: 'admin',
    role: 'Admin',
    pin: '1234',
    status: 'Active',
    createdAt: '2026-01-01 00:00:00',
    syncStatus: 'synced',
  },
];
