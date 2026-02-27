import { GetOrdersDto } from '../application/dtos';
import { OrderVisibilityScope, UserContext } from '../domain/order.rules';
import { Order } from '../domain/order.types';

export interface OrderPort {
  create(order: Order): Promise<Order>;
  update(id: string, updates: Partial<Order>): Promise<Order>;
  delete(id: string): Promise<void>;
  findById(id: string): Promise<Order | null>;
  getOrders(filters: GetOrdersDto, scope: OrderVisibilityScope, actor: UserContext): Promise<Order[]>;
  cancelExpiredPendingOrders(now?: Date): Promise<{ scanned: number; cancelled: number }>;
}
