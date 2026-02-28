FROM node:20-bookworm-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci \
  && npm install --no-save serverless@3.40.0 serverless-offline@13.9.0

COPY . .

EXPOSE 3000 3002

CMD ["sh", "-c", "npm run build && until AWS_REGION=us-east-1 DYNAMODB_ENDPOINT=http://dynamodb-local:8000 node scripts/create-orders-table.js; do echo 'Waiting for DynamoDB Local...'; sleep 2; done; ./node_modules/.bin/serverless offline start --host 0.0.0.0 --stage dev --httpPort 3000 --lambdaPort 3002 --ignoreJWTSignature --noAuth --noTimeout"]
