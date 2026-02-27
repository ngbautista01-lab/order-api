const { OrderService } = require('../../src/modules/ordering/application/service.ts');

function createActor(overrides) {
  return Object.assign(
    {
      userid: 'user-1',
      role: 'CUSTOMER',
      status: 'ACTIVE',
      branch: 'NORTH',
    },
    overrides || {}
  );
}

function createMocks() {
  return {
    orderRepository: {
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findById: jest.fn(),
      getOrders: jest.fn(),
      cancelExpiredPendingOrders: jest.fn(),
    },
    employeeAssignment: {
      assignFromQueue: jest.fn(),
    },
  };
}

describe('ordering service unit', () => {
  test('createOrder assigns employee from queue for CUSTOMER', async () => {
    const mocks = createMocks();
    mocks.employeeAssignment.assignFromQueue.mockResolvedValue({
      employeeId: 'emp-1',
      branch: 'NORTH',
      condition: 'EMPLOYEE_ACTIVE',
    });
    mocks.orderRepository.create.mockImplementation(async (order) => order);

    const service = new OrderService(mocks.orderRepository, mocks.employeeAssignment);
    const actor = createActor({ role: 'CUSTOMER', userid: 'cust-1', branch: 'ALL' });
    const dto = {
      customerId: 'cust-1',
      customerName: 'Customer One',
      employeeBranch: 'NORTH',
      items: [
        { productId: 'p1', quantity: 2, price: 10 },
        { productId: 'p2', quantity: 1, price: 20 },
      ],
    };

    const created = await service.createOrder(dto, actor);

    expect(mocks.employeeAssignment.assignFromQueue).toHaveBeenCalledWith({ preferredBranch: 'NORTH' });
    expect(created.assignedEmployeeId).toBe('emp-1');
    expect(created.employeeBranch).toBe('NORTH');
    expect(created.totalAmount).toBe(40);
  });

  test('createOrder falls back to unassigned when queue fails for CUSTOMER', async () => {
    const mocks = createMocks();
    mocks.employeeAssignment.assignFromQueue.mockRejectedValue(new Error('queue empty'));
    mocks.orderRepository.create.mockImplementation(async (order) => order);

    const service = new OrderService(mocks.orderRepository, mocks.employeeAssignment);
    const actor = createActor({ role: 'CUSTOMER', userid: 'cust-2', branch: 'ALL' });
    const dto = {
      customerId: 'cust-2',
      customerName: 'Customer Two',
      items: [{ productId: 'p1', quantity: 1, price: 15 }],
    };

    const created = await service.createOrder(dto, actor);

    expect(created.assignedEmployeeId).toBe('EMPLOYEE_UNASSIGNED');
    expect(created.employeeBranch).toBe('ALL');
  });

  test('createOrder forces assigned employee for EMPLOYEE actor', async () => {
    const mocks = createMocks();
    mocks.orderRepository.create.mockImplementation(async (order) => order);

    const service = new OrderService(mocks.orderRepository, mocks.employeeAssignment);
    const actor = createActor({ role: 'EMPLOYEE', userid: 'emp-22', branch: 'WEST' });
    const dto = {
      customerId: 'cust-3',
      customerName: 'Customer Three',
      items: [{ productId: 'p1', quantity: 3, price: 5 }],
    };

    const created = await service.createOrder(dto, actor);

    expect(created.assignedEmployeeId).toBe('emp-22');
    expect(created.employeeBranch).toBe('WEST');
  });

  test('createOrder assigns employee from queue for ADMIN', async () => {
    const mocks = createMocks();
    mocks.employeeAssignment.assignFromQueue.mockResolvedValue({
      employeeId: 'emp-admin-1',
      branch: 'NORTH',
      condition: 'EMPLOYEE_ACTIVE',
    });
    mocks.orderRepository.create.mockImplementation(async (order) => order);

    const service = new OrderService(mocks.orderRepository, mocks.employeeAssignment);
    const actor = createActor({ role: 'ADMIN', userid: 'admin-1', branch: 'ALL' });
    const dto = {
      customerId: 'cust-4',
      customerName: 'Customer Four',
      employeeBranch: 'NORTH',
      items: [{ productId: 'p1', quantity: 1, price: 50 }],
    };

    const created = await service.createOrder(dto, actor);

    expect(mocks.employeeAssignment.assignFromQueue).toHaveBeenCalledWith({ preferredBranch: 'NORTH' });
    expect(created.assignedEmployeeId).toBe('emp-admin-1');
    expect(created.employeeBranch).toBe('NORTH');
  });

  test('getOrders throws Forbidden when role is outside scope', async () => {
    const mocks = createMocks();
    const service = new OrderService(mocks.orderRepository, mocks.employeeAssignment);
    const actor = createActor({ role: 'CUSTOMER' });
    const scope = { mode: 'GLOBAL', allowedRoles: ['ADMIN'] };

    await expect(service.getOrders({}, scope, actor)).rejects.toThrow('Forbidden');
    expect(mocks.orderRepository.getOrders).not.toHaveBeenCalled();
  });

  test('getOrderById throws Forbidden for personal scope mismatch', async () => {
    const mocks = createMocks();
    mocks.orderRepository.findById.mockResolvedValue({
      id: 'o-1',
      customerId: 'cust-a',
      customerName: 'Name',
      items: [{ productId: 'p1', quantity: 1, price: 9 }],
      totalAmount: 9,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      employeeBranch: 'NORTH',
      assignedEmployeeId: 'emp-1',
    });

    const service = new OrderService(mocks.orderRepository, mocks.employeeAssignment);
    const actor = createActor({ role: 'CUSTOMER', userid: 'cust-b' });
    const scope = { mode: 'PERSONAL', allowedRoles: ['CUSTOMER'], customerId: 'cust-b' };

    await expect(service.getOrderById('o-1', scope, actor)).rejects.toThrow('Forbidden');
  });
});
