const {
  CreateTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
  ResourceInUseException,
  waitUntilTableExists,
} = require("@aws-sdk/client-dynamodb");

function resolveTableName() {
  const fromEnv = process.env.ORDERS_TABLE;
  if (fromEnv && fromEnv.trim()) {
    return fromEnv.trim();
  }

  const stage = (process.env.STAGE || process.env.SLS_STAGE || "dev").trim();
  return `order-api-${stage}-orders`;
}

async function ensureOrdersTable() {
  const region = process.env.AWS_REGION || "us-east-1";
  const tableName = resolveTableName();
  const client = new DynamoDBClient({ region });

  try {
    await client.send(
      new CreateTableCommand({
        TableName: tableName,
        BillingMode: "PAY_PER_REQUEST",
        AttributeDefinitions: [{ AttributeName: "id", AttributeType: "S" }],
        KeySchema: [{ AttributeName: "id", KeyType: "HASH" }],
      })
    );
    console.log(`Creating table "${tableName}" in region "${region}"...`);
  } catch (error) {
    if (!(error instanceof ResourceInUseException)) {
      throw error;
    }
    console.log(`Table "${tableName}" already exists. Skipping create.`);
  }

  await waitUntilTableExists(
    { client, maxWaitTime: 120 },
    { TableName: tableName }
  );

  const result = await client.send(
    new DescribeTableCommand({ TableName: tableName })
  );
  const status = result.Table?.TableStatus ?? "UNKNOWN";
  console.log(`Table "${tableName}" is "${status}".`);
}

ensureOrdersTable().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Failed to ensure ORDERS_TABLE: ${message}`);
  process.exitCode = 1;
});
