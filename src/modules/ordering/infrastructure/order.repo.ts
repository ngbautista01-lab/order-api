import { OrderVisibilityScope, UserContext } from '../domain/order.rules';
import { Order } from '../domain/order.types';
import { GetOrdersDto } from '../application/dtos';
import { OrderPort } from '../ports/order.port';

export class DynamoOrderRepository implements OrderPort {
  async create(order: Order): Promise<Order> {
    throw new Error('Not implemented');
  }

  async update(id: string, updates: Partial<Order>): Promise<Order> {
    throw new Error('Not implemented');
  }

  async delete(id: string): Promise<void> {
    throw new Error('Not implemented');
  }

  async findById(id: string): Promise<Order | null> {
    throw new Error('Not implemented');
  }

  async getOrders(filters: GetOrdersDto, scope: OrderVisibilityScope, actor: UserContext): Promise<Order[]> {
    throw new Error('Not implemented');
  }
}
