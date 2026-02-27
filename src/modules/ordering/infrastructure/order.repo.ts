import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { GetOrdersDto } from '../application/dtos';
import { OrderVisibilityScope, shouldAutoCancelPendingOrder, UserContext } from '../domain/order.rules';
import { Order } from '../domain/order.types';
import { OrderPort } from '../ports/order.port';
import { dynamoDocumentClient } from '../../../shared/db/dynamo';

export class DynamoOrderRepository implements OrderPort {
  private readonly dynamo: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(
    dynamo = dynamoDocumentClient,
    tableName = process.env.ORDERS_TABLE
  ) {
    if (!tableName) {
      throw new Error('ORDERS_TABLE is not configured');
    }

    this.dynamo = dynamo;
    this.tableName = tableName;
  }

  async create(order: Order): Promise<Order> {
    await this.dynamo.send(
      new PutCommand({
        TableName: this.tableName,
        Item: order,
        ConditionExpression: 'attribute_not_exists(id)',
      })
    );

    return order;
  }

  async update(id: string, updates: Partial<Order>): Promise<Order> {
    const sanitizedUpdates = Object.entries(updates).filter(
      ([key, value]) => key !== 'id' && value !== undefined
    );

    if (sanitizedUpdates.length === 0) {
      const existing = await this.findById(id);
      if (!existing) {
        throw new Error('Order not found');
      }
      return existing;
    }

    const expressionAttributeNames: Record<string, string> = {};
    const expressionAttributeValues: Record<string, unknown> = {};
    const setClauses: string[] = [];

    sanitizedUpdates.forEach(([key, value], index) => {
      const nameKey = `#u${index}`;
      const valueKey = `:u${index}`;
      expressionAttributeNames[nameKey] = key;
      expressionAttributeValues[valueKey] = value;
      setClauses.push(`${nameKey} = ${valueKey}`);
    });

    const updatedAt = new Date().toISOString();
    expressionAttributeNames['#updatedAt'] = 'updatedAt';
    expressionAttributeValues[':updatedAt'] = updatedAt;
    setClauses.push('#updatedAt = :updatedAt');

    try {
      const { Attributes } = await this.dynamo.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { id },
          UpdateExpression: `SET ${setClauses.join(', ')}`,
          ExpressionAttributeNames: expressionAttributeNames,
          ExpressionAttributeValues: expressionAttributeValues,
          ConditionExpression: 'attribute_exists(id)',
          ReturnValues: 'ALL_NEW',
        })
      );

      if (!Attributes) {
        throw new Error('Order not found');
      }

      return Attributes as Order;
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) {
        throw new Error('Order not found');
      }
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await this.dynamo.send(
        new DeleteCommand({
          TableName: this.tableName,
          Key: { id },
          ConditionExpression: 'attribute_exists(id)',
        })
      );
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) {
        throw new Error('Order not found');
      }
      throw error;
    }
  }

  async findById(id: string): Promise<Order | null> {
    const { Item } = await this.dynamo.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { id },
      })
    );

    return (Item as Order | undefined) ?? null;
  }

  async getOrders(filters: GetOrdersDto, scope: OrderVisibilityScope, actor: UserContext): Promise<Order[]> {
    if (!scope.allowedRoles.includes(actor.role)) {
      return [];
    }

    const expressionAttributeNames: Record<string, string> = {};
    const expressionAttributeValues: Record<string, unknown> = {};
    const filterClauses: string[] = [];
    let tokenIndex = 0;

    const addFilter = (attributeName: string, value: unknown) => {
      if (value === undefined || value === null) {
        return;
      }

      const nameToken = `#f${tokenIndex}`;
      const valueToken = `:f${tokenIndex}`;
      tokenIndex += 1;

      expressionAttributeNames[nameToken] = attributeName;
      expressionAttributeValues[valueToken] = value;
      filterClauses.push(`${nameToken} = ${valueToken}`);
    };

    switch (scope.mode) {
      case 'BRANCH':
        if (actor.branch !== 'ALL') {
          addFilter('employeeBranch', actor.branch);
        }
        break;
      case 'ASSIGNED':
        addFilter('assignedEmployeeId', scope.employeeId ?? actor.userid);
        break;
      case 'PERSONAL':
        addFilter('customerId', scope.customerId ?? actor.userid);
        break;
      case 'GLOBAL':
      default:
        break;
    }

    addFilter('status', filters.status);
    addFilter('employeeBranch', filters.employeeBranch);
    addFilter('customerId', filters.customerId);
    addFilter('assignedEmployeeId', filters.employeeId);

    const orders: Order[] = [];
    let lastEvaluatedKey: Record<string, unknown> | undefined;

    do {
      const result = await this.dynamo.send(
        new ScanCommand({
          TableName: this.tableName,
          FilterExpression: filterClauses.length > 0 ? filterClauses.join(' AND ') : undefined,
          ExpressionAttributeNames:
            Object.keys(expressionAttributeNames).length > 0 ? expressionAttributeNames : undefined,
          ExpressionAttributeValues:
            Object.keys(expressionAttributeValues).length > 0 ? expressionAttributeValues : undefined,
          ExclusiveStartKey: lastEvaluatedKey,
        })
      );

      if (result.Items) {
        orders.push(...(result.Items as Order[]));
      }

      lastEvaluatedKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastEvaluatedKey);

    return orders;
  }

  async cancelExpiredPendingOrders(now: Date = new Date()): Promise<{ scanned: number; cancelled: number }> {
    const pendingOrders: Order[] = [];
    let lastEvaluatedKey: Record<string, unknown> | undefined;

    do {
      const result = await this.dynamo.send(
        new ScanCommand({
          TableName: this.tableName,
          FilterExpression: '#status = :pending',
          ExpressionAttributeNames: {
            '#status': 'status',
          },
          ExpressionAttributeValues: {
            ':pending': 'PENDING',
          },
          ExclusiveStartKey: lastEvaluatedKey,
        })
      );

      if (result.Items) {
        pendingOrders.push(...(result.Items as Order[]));
      }

      lastEvaluatedKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastEvaluatedKey);

    let cancelled = 0;

    for (const order of pendingOrders) {
      if (!shouldAutoCancelPendingOrder(order, now)) {
        continue;
      }

      try {
        await this.dynamo.send(
          new UpdateCommand({
            TableName: this.tableName,
            Key: { id: order.id },
            UpdateExpression: 'SET #status = :cancelled, #updatedAt = :updatedAt',
            ConditionExpression: '#status = :pending',
            ExpressionAttributeNames: {
              '#status': 'status',
              '#updatedAt': 'updatedAt',
            },
            ExpressionAttributeValues: {
              ':cancelled': 'CANCELLED',
              ':updatedAt': now.toISOString(),
              ':pending': 'PENDING',
            },
          })
        );
        cancelled += 1;
      } catch (error) {
        if (!(error instanceof ConditionalCheckFailedException)) {
          throw error;
        }
      }
    }

    return {
      scanned: pendingOrders.length,
      cancelled,
    };
  }
}

