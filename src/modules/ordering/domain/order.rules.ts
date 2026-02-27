import { Order } from './order.types';
import { getOrderPendingMaxDays } from '../../../shared/config/env';

export interface UserContext {
  userid: string;
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CUSTOMER';
  status: 'ACTIVE' | 'INACTIVE' | 'BLOCKED';
  branch: 'ALL' | 'NORTH' | 'SOUTH' | 'EAST' | 'WEST' | 'CENTRAL';
}

export interface OrderVisibilityScope {
  mode: 'GLOBAL' | 'BRANCH' | 'ASSIGNED' | 'PERSONAL';
  allowedRoles: UserContext['role'][];
  customerId?: UserContext['userid'];
  employeeId?: UserContext['userid'];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function shouldAutoCancelPendingOrder(
  order: Pick<Order, 'status' | 'createdAt'>,
  now: Date = new Date()
): boolean {
  if (order.status !== 'PENDING') {
    return false;
  }

  const createdAt = new Date(order.createdAt);
  if (Number.isNaN(createdAt.getTime())) {
    throw new Error('Invalid createdAt in order');
  }

  const ageInDays = (now.getTime() - createdAt.getTime()) / MS_PER_DAY;
  return ageInDays > getOrderPendingMaxDays();
}

export function cancelOrderByMaxDay(
  order: Pick<Order, 'status' | 'createdAt'>,
  now: Date = new Date()
): Order['status'] {
  const newStatus = shouldAutoCancelPendingOrder(order, now) ? 'CANCELLED' : order.status;
  return newStatus
}

