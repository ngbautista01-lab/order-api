import { GetOrdersDto } from '../application/dtos';
import { OrderPort } from '../ports/order.port';
import { OrderVisibilityScope, UserContext } from '../domain/order.rules';
import { Order } from '../domain/order.types';
import { notFound } from '../../../shared/http/app-error';

const orders = new Map<string, Order>();

export class InMemoryOrderRepository implements OrderPort {
  async create(order: Order): Promise<Order> {
    orders.set(order.id, order);
    return order;
  }

  async update(id: string, updates: Partial<Order>): Promise<Order> {
    const current = orders.get(id);
    if (!current) {
      notFound('Order not found');
    }
    const next = { ...current, ...updates, id };
    orders.set(id, next);
    return next;
  }

  async delete(id: string): Promise<void> {
    if (!orders.has(id)) {
      notFound('Order not found');
    }
    orders.delete(id);
  }

  async findById(id: string): Promise<Order | null> {
    return orders.get(id) ?? null;
  }

  async getOrders(filters: GetOrdersDto, scope: OrderVisibilityScope, actor: UserContext): Promise<Order[]> {
    const list = Array.from(orders.values());
    return list.filter((order) => {
      if (filters.status && order.status !== filters.status) return false;
      if (filters.employeeBranch && order.employeeBranch !== filters.employeeBranch) return false;
      if (filters.customerId && order.customerId !== filters.customerId) return false;
      if (filters.employeeId && order.assignedEmployeeId !== filters.employeeId) return false;

      switch (scope.mode) {
        case 'BRANCH':
          return actor.branch === 'ALL' || order.employeeBranch === actor.branch;
        case 'ASSIGNED':
          return order.assignedEmployeeId === (scope.employeeId ?? actor.userid);
        case 'PERSONAL':
          return order.customerId === (scope.customerId ?? actor.userid);
        case 'GLOBAL':
        default:
          return true;
      }
    });
  }

  async cancelExpiredPendingOrders(): Promise<{ scanned: number; cancelled: number }> {
    return { scanned: 0, cancelled: 0 };
  }
}
