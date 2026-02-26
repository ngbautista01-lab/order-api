import { OrderBranch, OrderItem, OrderStatus } from '../domain/order.types';

export interface CreateOrderDto {
  customerId: string;
  customerName: string;
  items: OrderItem[];
  emploeeBranch?: OrderBranch;
  assignedEmployeeId?: string;
}

export interface GetOrdersDto {
  status?: OrderStatus;
  emploeeBranch?: OrderBranch;
  customerId?: string;
  employeeId?: string;
}

export interface UpdateOrderDto {
  id: string;
  customerName?: string;
  items?: OrderItem[];
  emploeeBranch?: OrderBranch;
  assignedEmployeeId?: string;
  status?: OrderStatus;
}

export interface DeleteOrderDto {
  id: string;
}

export interface FindOrderByIdDto {
  id: string;
}
