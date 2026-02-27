import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

const baseDynamoClient = new DynamoDBClient({
  region: process.env.AWS_REGION,
});

export const dynamoDocumentClient = DynamoDBDocumentClient.from(baseDynamoClient, {
  marshallOptions: {
    removeUndefinedValues: true,
  },
});
