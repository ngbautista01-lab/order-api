import { APIGatewayProxyHandler } from "aws-lambda";
import { ZodType } from "zod";
import { getUserContext } from "../../shared/http/context";
import { OrderService } from "./application/service";
import { DynamoOrderRepository } from "./infrastructure/order.repo";
import { SQSEmployeeAssignmentRepository } from "./infrastructure/sqs-employee-assignment";
import { InMemoryOrderRepository } from "./infrastructure/in-memory-order.repo";
import { InMemoryEmployeeAssignmentRepository } from "./infrastructure/in-memory-employee-assignment";
import {
  createOrderRequestSchema,
  getOrdersQuerySchema,
  orderIdParamSchema,
  updateOrderRequestSchema,
} from "./schema";
import { OrderVisibilityScope, UserContext } from "./domain/order.rules";
import { toHttpError } from "../../shared/http/error-handler";
import { logError, logInfo } from "../../shared/observability/logger";

function createService(): OrderService {
  const useInMemory = process.env.USE_IN_MEMORY_ORDERING === "true";
  return new OrderService(
    useInMemory ? new InMemoryOrderRepository() : new DynamoOrderRepository(),
    useInMemory ? new InMemoryEmployeeAssignmentRepository() : new SQSEmployeeAssignmentRepository(),
  );
}

function json(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

function parseJsonBody(event: Parameters<APIGatewayProxyHandler>[0]): unknown {
  if (!event.body) throw new Error("Body is required");
  try {
    return JSON.parse(event.body);
  } catch {
    throw new Error("Body must be valid JSON");
  }
}

function validate<T>(schema: ZodType<T>, payload: unknown): T {
  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new Error(
      result.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join(", "),
    );
  }
  return result.data;
}

function toOrderActor(
  event: Parameters<APIGatewayProxyHandler>[0],
): UserContext {
  const actor = getUserContext(event);
  return {
    userid: actor.userId,
    role: actor.role,
    status: actor.status ?? "ACTIVE",
    branch: actor.branch ?? "ALL",
  };
}

function resolveScope(actor: UserContext): OrderVisibilityScope {
  switch (actor.role) {
    case "ADMIN":
      return { mode: "GLOBAL", allowedRoles: ["ADMIN"] };
    case "MANAGER":
      return { mode: "BRANCH", allowedRoles: ["MANAGER"] };
    case "EMPLOYEE":
      return {
        mode: "ASSIGNED",
        allowedRoles: ["EMPLOYEE"],
        employeeId: actor.userid,
      };
    case "CUSTOMER":
      return {
        mode: "PERSONAL",
        allowedRoles: ["CUSTOMER"],
        customerId: actor.userid,
      };
  }
}

export const createOrder: APIGatewayProxyHandler = async (event) => {
  try {
    logInfo("ordering.createOrder.start", { requestId: event.requestContext?.requestId });
    const service = createService();
    const actor = toOrderActor(event);
    const payload = validate(createOrderRequestSchema, parseJsonBody(event));
    const result = await service.createOrder(payload, actor);
    return json(201, result);
  } catch (err) {
    logError("ordering.createOrder.error", err, { requestId: event.requestContext?.requestId });
    const response = toHttpError(err, "Create order failed");
    return json(response.statusCode, response.body);
  }
};

export const getOrders: APIGatewayProxyHandler = async (event) => {
  try {
    const service = createService();
    const actor = toOrderActor(event);
    const scope = resolveScope(actor);
    const filters = validate(
      getOrdersQuerySchema,
      event.queryStringParameters ?? {},
    );
    const result = await service.getOrders(filters, scope, actor);
    return json(200, result);
  } catch (err) {
    const response = toHttpError(err, "Get orders failed");
    return json(response.statusCode, response.body);
  }
};

export const getOrderById: APIGatewayProxyHandler = async (event) => {
  try {
    const service = createService();
    const actor = toOrderActor(event);
    const scope = resolveScope(actor);
    const { id } = validate(orderIdParamSchema, event.pathParameters ?? {});
    const result = await service.getOrderById(id, scope, actor);
    return json(200, result);
  } catch (err) {
    const response = toHttpError(err, "Get order failed");
    return json(response.statusCode, response.body);
  }
};

export const updateOrder: APIGatewayProxyHandler = async (event) => {
  try {
    const service = createService();
    const actor = toOrderActor(event);
    const scope = resolveScope(actor);
    const { id } = validate(orderIdParamSchema, event.pathParameters ?? {});
    const payload = validate(updateOrderRequestSchema, parseJsonBody(event));
    const result = await service.updateOrder(id, payload, scope, actor);
    return json(200, result);
  } catch (err) {
    const response = toHttpError(err, "Update order failed");
    return json(response.statusCode, response.body);
  }
};

export const deleteOrder: APIGatewayProxyHandler = async (event) => {
  try {
    const service = createService();
    const actor = toOrderActor(event);
    const scope = resolveScope(actor);
    const { id } = validate(orderIdParamSchema, event.pathParameters ?? {});
    await service.deleteOrder(id, scope, actor);
    return { statusCode: 204, headers: {} as Record<string, string>, body: "" };
  } catch (err) {
    const response = toHttpError(err, "Delete order failed");
    return json(response.statusCode, response.body);
  }
};
