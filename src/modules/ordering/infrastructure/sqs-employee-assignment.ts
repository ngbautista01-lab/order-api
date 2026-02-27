import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { EmployeeAssignmentPort } from '../ports/employee-assignment.port';
import { AssignableEmployeeCondition, OrderBranch } from '../domain/order.types';

interface QueueEmployeeMessage {
  employeeId: string;
  branch: OrderBranch;
}

function parseQueueMessage(body: string | undefined): QueueEmployeeMessage {
  if (!body) {
    throw new Error('Employee queue message is empty');
  }

  const parsed = JSON.parse(body) as Partial<QueueEmployeeMessage>;
  if (!parsed.employeeId || !parsed.branch) {
    throw new Error('Employee queue message is invalid');
  }

  return {
    employeeId: parsed.employeeId,
    branch: parsed.branch,
  };
}

export class SQSEmployeeAssignmentRepository implements EmployeeAssignmentPort {
  private readonly queueUrl: string;
  private readonly client: SQSClient;

  constructor() {
    this.queueUrl = process.env.ORDER_EMPLOYEE_QUEUE_URL || '';
    if (!this.queueUrl) {
      throw new Error('ORDER_EMPLOYEE_QUEUE_URL is not defined');
    }

    this.client = new SQSClient({ region: process.env.AWS_REGION });
  }

  async assignFromQueue(
    input?: { preferredBranch?: OrderBranch }
  ): Promise<{ employeeId: string; branch: OrderBranch; condition: AssignableEmployeeCondition }> {
    const message = await this.client.send(
      new ReceiveMessageCommand({
        QueueUrl: this.queueUrl,
        MaxNumberOfMessages: 10,
        WaitTimeSeconds: 2,
        VisibilityTimeout: 10,
      })
    );

    const items = message.Messages ?? [];
    if (items.length === 0) {
      throw new Error('No employees available in queue');
    }

    const preferredBranch = input?.preferredBranch;
    const requiresBranchMatch = !!preferredBranch && preferredBranch !== 'ALL';

    const validCandidates: Array<{ payload: QueueEmployeeMessage; receiptHandle?: string }> = [];
    for (const item of items) {
      try {
        const payload = parseQueueMessage(item.Body);
        validCandidates.push({ payload, receiptHandle: item.ReceiptHandle });
      } catch {
        if (item.ReceiptHandle) {
          await this.client.send(
            new DeleteMessageCommand({
              QueueUrl: this.queueUrl,
              ReceiptHandle: item.ReceiptHandle,
            })
          );
        }
      }
    }

    if (validCandidates.length === 0) {
      throw new Error('No valid employees available in queue');
    }

    const selected =
      validCandidates.find((candidate) => !requiresBranchMatch || candidate.payload.branch === preferredBranch) ?? null;

    if (!selected) {
      for (const candidate of validCandidates) {
        await this.client.send(
          new SendMessageCommand({
            QueueUrl: this.queueUrl,
            MessageBody: JSON.stringify(candidate.payload),
          })
        );
        if (candidate.receiptHandle) {
          await this.client.send(
            new DeleteMessageCommand({
              QueueUrl: this.queueUrl,
              ReceiptHandle: candidate.receiptHandle,
            })
          );
        }
      }
      throw new Error(`No employees available for branch ${preferredBranch}`);
    }

    for (const candidate of validCandidates) {
      const isSelected = candidate.payload.employeeId === selected.payload.employeeId;
      if (!isSelected) {
        await this.client.send(
          new SendMessageCommand({
            QueueUrl: this.queueUrl,
            MessageBody: JSON.stringify(candidate.payload),
          })
        );
      }

      if (candidate.receiptHandle) {
        await this.client.send(
          new DeleteMessageCommand({
            QueueUrl: this.queueUrl,
            ReceiptHandle: candidate.receiptHandle,
          })
        );
      }
    }

    await this.client.send(
      new SendMessageCommand({
        QueueUrl: this.queueUrl,
        MessageBody: JSON.stringify(selected.payload),
      })
    );

    return { ...selected.payload, condition: AssignableEmployeeCondition.EMPLOYEE_ACTIVE };
  }
}
