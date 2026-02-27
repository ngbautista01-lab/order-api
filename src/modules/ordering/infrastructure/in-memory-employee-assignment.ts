import { EmployeeAssignmentPort } from '../ports/employee-assignment.port';
import { AssignableEmployeeCondition, OrderBranch } from '../domain/order.types';
import { notFound } from '../../../shared/http/app-error';

const defaultPool: Array<{ employeeId: string; branch: OrderBranch }> = [
  { employeeId: 'local-emp-north-1', branch: 'NORTH' },
  { employeeId: 'local-emp-south-1', branch: 'SOUTH' },
  { employeeId: 'local-emp-east-1', branch: 'EAST' },
  { employeeId: 'local-emp-west-1', branch: 'WEST' },
  { employeeId: 'local-emp-central-1', branch: 'CENTRAL' },
];

let cursor = 0;

export class InMemoryEmployeeAssignmentRepository implements EmployeeAssignmentPort {
  async assignFromQueue(input?: { preferredBranch?: OrderBranch }): Promise<{
    employeeId: string;
    branch: OrderBranch;
    condition: AssignableEmployeeCondition;
  }> {
    const preferredBranch = input?.preferredBranch;
    const pool =
      preferredBranch && preferredBranch !== 'ALL'
        ? defaultPool.filter((item) => item.branch === preferredBranch)
        : defaultPool;

    if (pool.length === 0) {
      notFound('No employees available in local assignment pool');
    }

    const employee = pool[cursor % pool.length];
    cursor += 1;
    return {
      employeeId: employee.employeeId,
      branch: employee.branch,
      condition: AssignableEmployeeCondition.EMPLOYEE_ACTIVE,
    };
  }
}
