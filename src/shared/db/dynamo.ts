import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

const endpoint = process.env.DYNAMODB_ENDPOINT?.trim();
const useCustomEndpoint = !!endpoint;

const baseDynamoClient = new DynamoDBClient({
  region: process.env.AWS_REGION,
  ...(endpoint ? { endpoint } : {}),
  ...(useCustomEndpoint
    ? {
        credentials: {
          accessKeyId: 'local',
          secretAccessKey: 'local',
        },
      }
    : {}),
});

export const dynamoDocumentClient = DynamoDBDocumentClient.from(baseDynamoClient, {
  marshallOptions: {
    removeUndefinedValues: true,
  },
});
