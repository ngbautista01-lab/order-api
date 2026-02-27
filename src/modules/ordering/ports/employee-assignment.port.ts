import { AssignableEmployeeCondition, OrderBranch } from '../domain/order.types';

export interface AssignEmployeeInput {
  preferredBranch?: OrderBranch;
}

export interface AssignedEmployee {
  employeeId: string;
  branch: OrderBranch;
  condition: AssignableEmployeeCondition;
}

export interface EmployeeAssignmentPort {
  assignFromQueue(input?: AssignEmployeeInput): Promise<AssignedEmployee>;
}
