const {
  CreateTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
  ResourceInUseException,
  waitUntilTableExists,
} = require("@aws-sdk/client-dynamodb");

function resolveStage() {
  return (process.env.STAGE || process.env.SLS_STAGE || "dev").trim();
}

function resolveOrdersTableName() {
  const fromEnv = process.env.ORDERS_TABLE;
  if (fromEnv && fromEnv.trim()) {
    return fromEnv.trim();
  }
  return `order-api-${resolveStage()}-orders`;
}

function resolveUsersTableName() {
  const fromEnv = process.env.USERS_TABLE;
  if (fromEnv && fromEnv.trim()) {
    return fromEnv.trim();
  }
  return `order-api-${resolveStage()}-users`;
}

function createClient() {
  const region = process.env.AWS_REGION || "us-east-1";
  const endpoint = process.env.DYNAMODB_ENDPOINT?.trim();
  const useCustomEndpoint = !!endpoint;

  return new DynamoDBClient({
    region,
    ...(endpoint ? { endpoint } : {}),
    ...(useCustomEndpoint
      ? {
          credentials: {
            accessKeyId: "local",
            secretAccessKey: "local",
          },
        }
      : {}),
  });
}

async function ensureTable(client, input) {
  try {
    await client.send(new CreateTableCommand(input));
    console.log(`Creating table "${input.TableName}"...`);
  } catch (error) {
    if (!(error instanceof ResourceInUseException)) {
      throw error;
    }
    console.log(`Table "${input.TableName}" already exists. Skipping create.`);
  }

  await waitUntilTableExists(
    { client, maxWaitTime: 120 },
    { TableName: input.TableName }
  );

  const result = await client.send(
    new DescribeTableCommand({ TableName: input.TableName })
  );
  const status = result.Table?.TableStatus ?? "UNKNOWN";
  console.log(`Table "${input.TableName}" is "${status}".`);
}

async function ensureTables() {
  const client = createClient();
  const ordersTableName = resolveOrdersTableName();
  const usersTableName = resolveUsersTableName();

  await ensureTable(client, {
    TableName: ordersTableName,
    BillingMode: "PAY_PER_REQUEST",
    AttributeDefinitions: [{ AttributeName: "id", AttributeType: "S" }],
    KeySchema: [{ AttributeName: "id", KeyType: "HASH" }],
  });

  await ensureTable(client, {
    TableName: usersTableName,
    BillingMode: "PAY_PER_REQUEST",
    AttributeDefinitions: [
      { AttributeName: "pk", AttributeType: "S" },
      { AttributeName: "sk", AttributeType: "S" },
    ],
    KeySchema: [
      { AttributeName: "pk", KeyType: "HASH" },
      { AttributeName: "sk", KeyType: "RANGE" },
    ],
  });
}

ensureTables().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Failed to ensure DynamoDB tables: ${message}`);
  process.exitCode = 1;
});
