
export type OrderStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED';
export type OrderBranch = 'ALL' | 'NORTH' | 'SOUTH' | 'EAST' | 'WEST' | 'CENTRAL';

export enum AssignableEmployeeCondition {
  EMPLOYEE_ACTIVE = 'EMPLOYEE_ACTIVE',
}

export const ASSIGNABLE_EMPLOYEE_CONDITION_RULES: Record<
  AssignableEmployeeCondition,
  { role: 'EMPLOYEE'; status: 'ACTIVE' }
> = {
  [AssignableEmployeeCondition.EMPLOYEE_ACTIVE]: {
    role: 'EMPLOYEE',
    status: 'ACTIVE',
  },
};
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
  employeeBranch: OrderBranch;
  updatedAt?: string;
}

