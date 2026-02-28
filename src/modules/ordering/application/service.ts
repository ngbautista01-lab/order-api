import { OrderPort } from "../ports/order.port";
import { CreateOrderDto,GetOrdersDto, UpdateOrderDto, } from "./dtos";
import { UserContext, OrderVisibilityScope} from "../domain/order.rules";
import { OrderEntity } from '../domain/order.entity';
import { OrderBranch } from '../domain/order.types';
import { EmployeeAssignmentPort } from "../ports/employee-assignment.port";
import { cancelOrderByMaxDay } from '../domain/order.rules';
import { forbidden, notFound } from '../../../shared/http/app-error';

import { randomUUID } from 'crypto';


export class OrderService {
    private static readonly UNASSIGNED_EMPLOYEE_ID = 'EMPLOYEE_UNASSIGNED';
    private static readonly UNASSIGNED_BRANCH: OrderBranch = 'ALL';

    constructor(
        private readonly orderRepository: OrderPort,
        private readonly employeeAssignment: EmployeeAssignmentPort
    ) {
    }

    async createOrder(dto: CreateOrderDto, actor: UserContext) {
        const customerId = actor.role === 'CUSTOMER' ? actor.userid : dto.customerId;

        let assignedEmployeeId = dto.assignedEmployeeId;
        let employeeBranch: OrderBranch | undefined = dto.employeeBranch

        if (actor.role === 'CUSTOMER' || actor.role === 'ADMIN' || actor.role === 'MANAGER') {
            try {
                const assignment = await this.employeeAssignment.assignFromQueue({
                    preferredBranch: dto.employeeBranch
                });
                assignedEmployeeId = assignment.employeeId;
                employeeBranch = assignment.branch;
            } catch (error) {
                const message = error instanceof Error ? error.message : 'Employee assignment failed';
                const canFallback =
                    message.includes('No employees available in queue') ||
                    message.includes('No employees available for branch');

                if (!canFallback) {
                    throw error;
                }

                if (actor.role === 'CUSTOMER' || !assignedEmployeeId) {
                    assignedEmployeeId = OrderService.UNASSIGNED_EMPLOYEE_ID;
                }
                employeeBranch = dto.employeeBranch ?? actor.branch ?? OrderService.UNASSIGNED_BRANCH;
            }
        } else {
            employeeBranch = actor.branch;
            if (actor.role === 'EMPLOYEE') {
                assignedEmployeeId = actor.userid;
            } else {
                assignedEmployeeId = assignedEmployeeId ?? OrderService.UNASSIGNED_EMPLOYEE_ID;
                employeeBranch = dto.employeeBranch ?? employeeBranch ?? OrderService.UNASSIGNED_BRANCH;
            }
        }

        if (!assignedEmployeeId) {
            throw new Error('Assigned employee is required');
        }

        if (!employeeBranch) {
            throw new Error('Employee branch is required');
        }

        const now = new Date().toISOString();
        const totalAmount = dto.items.reduce((sum, item) => sum + item.quantity * item.price, 0);

        const order = new OrderEntity(
            randomUUID(),
            dto.customerName,
            dto.items,
            totalAmount,
            'PENDING',
            now,
            customerId,
            assignedEmployeeId,
            employeeBranch,
            actor.userid,
            now
        );

        return this.orderRepository.create(order);
    }

    async getOrders(filters: GetOrdersDto, scope: OrderVisibilityScope, actor: UserContext) {
        if(!scope.allowedRoles.includes(actor.role)){
            forbidden('Forbidden')
        }
        return this.orderRepository.getOrders(filters, scope, actor);
    }

    async getOrderById(id: string, scope: OrderVisibilityScope, actor: UserContext) {
        if (!scope.allowedRoles.includes(actor.role)) {
            forbidden('Forbidden');
        }

        const order = await this.orderRepository.findById(id);
        if (!order) {
            notFound('Order not found');
        }

        switch (scope.mode) {
            case 'BRANCH':
                if (actor.branch !== 'ALL' && order.employeeBranch !== actor.branch) {
                    forbidden('Forbidden');
                }
                break;
            case 'ASSIGNED': {
                const employeeId = scope.employeeId ?? actor.userid;
                if (order.assignedEmployeeId !== employeeId) {
                    forbidden('Forbidden');
                }
                break;
            }
            case 'PERSONAL': {
                const customerId = scope.customerId ?? actor.userid;
                if (order.customerId !== customerId) {
                    forbidden('Forbidden');
                }
                break;
            }
            case 'GLOBAL':
            default:
                break;
        }

        const nextStatus = cancelOrderByMaxDay(order);
        if (nextStatus !== order.status) {
            return this.orderRepository.update(order.id, { status: nextStatus });
        }

        return order;
    }

    async updateOrder(id: string, updates: Partial<UpdateOrderDto>, scope: OrderVisibilityScope, actor: UserContext) {
        await this.getOrderById(id, scope, actor);

        const payload: Partial<UpdateOrderDto> & { totalAmount?: number } = {
            customerName: updates.customerName,
            items: updates.items,
            employeeBranch: updates.employeeBranch,
            assignedEmployeeId: updates.assignedEmployeeId,
            status: updates.status,
        };

        if (updates.items) {
            payload.totalAmount = updates.items.reduce((sum, item) => sum + item.quantity * item.price, 0);
        }

        return this.orderRepository.update(id, payload);
    }

    async deleteOrder(id: string, scope: OrderVisibilityScope, actor: UserContext) {
        await this.getOrderById(id, scope, actor);
        await this.orderRepository.delete(id);
    }

    async cancelExpiredPendingOrders(now: Date = new Date()) {
        return this.orderRepository.cancelExpiredPendingOrders(now);
    }
}

