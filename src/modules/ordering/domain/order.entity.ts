import {Order, OrderBranch, OrderItem, OrderStatus} from './order.types'

export class OrderEntity implements Order {


  constructor(
   public id: string,
   public customerName: string,
   public items: OrderItem[],
   public totalAmount: number,
   public status: OrderStatus,
   public createdAt: string, 
   public customerId: string,
   public assignedEmployeeId: string,
   public employeeBranch: OrderBranch,
   public createdByUserId: string,
   public updatedAt: string,
  ) {}

  markAsPending() {
    this.status = 'PENDING';
  }

  markAsComplite() {
    this.status = 'COMPLETED';
  }
  
  markAsCancel() {
    this.status = 'CANCELLED';
  }
  
  setUpdatedDate(){
    this.updatedAt = new Date().toISOString();
  }
}

