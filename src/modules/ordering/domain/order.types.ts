
export type OrderStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED';
export type OrderBranch = 'ALL' | 'NORTH' | 'SOUTH' | 'EAST' | 'WEST' | 'CENTRAL';

export interface OrderItem {
  productId: string;
  quantity: number;
  price: number;
}


export interface OrderBase {
  id: string; 
  customerName: string;
  items: OrderItem[];
  totalAmount: number;
  status: OrderStatus;
  createdAt: string; 
}

export type OrderBae = OrderBase;

export interface Order extends OrderBase {
  customerId: string;
  assignedEmployeeId?: string;
  emploeeBranch: OrderBranch;
  createdByUserId: string;
  updatedAt: string;
}
