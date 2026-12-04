import type { AppRole, OrderStatus } from '@/types/domain';

export type PermissionCode =
  | 'dashboard.view'
  | 'orders.read'
  | 'orders.write'
  | 'orders.cancel'
  | 'kitchen.view'
  | 'waiter.view'
  | 'cashier.view'
  | 'products.read'
  | 'products.write'
  | 'inventory.read'
  | 'inventory.write'
  | 'purchases.write'
  | 'reports.read'
  | 'users.manage'
  | 'settings.manage';

const ROLE_PERMISSIONS: Record<AppRole, PermissionCode[]> = {
  ADMIN: [
    'dashboard.view',
    'orders.read',
    'orders.write',
    'orders.cancel',
    'kitchen.view',
    'waiter.view',
    'cashier.view',
    'products.read',
    'products.write',
    'inventory.read',
    'inventory.write',
    'purchases.write',
    'reports.read',
    'users.manage',
    'settings.manage',
  ],
  MANAGER: [
    'dashboard.view',
    'orders.read',
    'orders.write',
    'orders.cancel',
    'kitchen.view',
    'waiter.view',
    'cashier.view',
    'products.read',
    'products.write',
    'inventory.read',
    'inventory.write',
    'purchases.write',
    'reports.read',
  ],
  CASHIER: ['orders.read', 'orders.write', 'cashier.view', 'products.read'],
  WAITER: ['orders.read', 'orders.write', 'waiter.view', 'products.read'],
  KITCHEN: ['orders.read', 'orders.write', 'kitchen.view', 'products.read'],
};

export function hasPermission(role: AppRole | null | undefined, permission: PermissionCode): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function getAllowedNextStatuses(current: OrderStatus, role: AppRole): OrderStatus[] {
  const transitions: Record<OrderStatus, OrderStatus[]> = {
    PENDING: ['CONFIRMED', 'CANCELLED'],
    CONFIRMED: ['PREPARING', 'CANCELLED'],
    PREPARING: ['READY', 'CANCELLED'],
    READY: ['SERVED'],
    SERVED: ['COMPLETED'],
    COMPLETED: [],
    CANCELLED: [],
  };

  return transitions[current].filter((next) => {
    if (next === 'CANCELLED') {
      return hasPermission(role, 'orders.cancel');
    }
    return hasPermission(role, 'orders.write');
  });
}

export function getDefaultRouteForRole(role: AppRole): string {
  switch (role) {
    case 'ADMIN':
    case 'MANAGER':
      return '/admin';
    case 'KITCHEN':
      return '/kitchen';
    case 'WAITER':
      return '/waiter';
    case 'CASHIER':
      return '/cashier';
  }
}
