import { APIGatewayProxyHandler } from 'aws-lambda';
import { ZodType } from 'zod';
import { AuthService } from './application/service';
import { CognitoIdentityRepository } from './infrastructure/cognito.identity';
import {
  confirmRequestSchema,
  loginRequestSchema,
  logoutRequestSchema,
  registerRequestSchema,
  updateUserRequestSchema,
} from './schema';

const repository = new CognitoIdentityRepository();
const service = new AuthService(repository);

function json(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function parseJsonBody(event: Parameters<APIGatewayProxyHandler>[0]): unknown {
  if (!event.body) {
    throw new Error('Body is required');
  }

  try {
    return JSON.parse(event.body);
  } catch {
    throw new Error('Body must be a valid JSON');
  }
}

function validateBody<T>(schema: ZodType<T>, payload: unknown): T {
  const result = schema.safeParse(payload);

  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    throw new Error(`Validation failed: ${JSON.stringify(details)}`);
  }

  return result.data;
}

function getCreatorRole(event: Parameters<APIGatewayProxyHandler>[0]): string {
  const claims = (event.requestContext.authorizer as { claims?: Record<string, unknown> } | undefined)?.claims;
  const claimRole =
    (typeof claims?.['custom:role'] === 'string' && claims['custom:role']) ||
    (typeof claims?.role === 'string' && claims.role);
  const headerRole = event.headers['x-user-role'] || event.headers['X-User-Role'];
  const role = claimRole || headerRole;

  if (!role) {
    throw new Error('Creator role is required');
  }

  return role;
}

function getAccessToken(event: Parameters<APIGatewayProxyHandler>[0]): string {
  const authorization = event.headers.authorization || event.headers.Authorization;
  const headerToken = event.headers['x-access-token'] || event.headers['X-Access-Token'];
  const bearerToken = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : undefined;
  const token = bearerToken || headerToken;

  if (!token) {
    throw new Error('Access token is required');
  }

  return token;
}

export const register: APIGatewayProxyHandler = async (event) => {
  try {
    const payload = parseJsonBody(event);
    const data = validateBody(registerRequestSchema, payload);
    const creatorRole = getCreatorRole(event);
    const result = await service.register(data, creatorRole);

    return json(201, result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Registration failed';
    return json(400, { error: message });
  }
};

export const confirm: APIGatewayProxyHandler = async (event) => {
  try {
    const payload = parseJsonBody(event);
    const data = validateBody(confirmRequestSchema, payload);
    await service.confirm(data);

    return json(200, { message: 'User confirmed successfully' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Confirmation failed';
    return json(400, { error: message });
  }
};

export const login: APIGatewayProxyHandler = async (event) => {
  try {
    const payload = parseJsonBody(event);
    const data = validateBody(loginRequestSchema, payload);
    const tokens = await service.login(data);

    return json(200, tokens);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Login failed';
    return json(401, { error: message });
  }
};

export const logout: APIGatewayProxyHandler = async (event) => {
  try {
    const payload = parseJsonBody(event);
    const data = validateBody(logoutRequestSchema, payload);
    await service.logout(data);

    return json(200, { message: 'Logout successful' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Logout failed';
    return json(400, { error: message });
  }
};

export const updateUser: APIGatewayProxyHandler = async (event) => {
  try {
    const payload = parseJsonBody(event);
    const data = validateBody(updateUserRequestSchema, payload);
    const actorRole = getCreatorRole(event);
    const accessToken = getAccessToken(event);
    await service.updateUser(data, actorRole, accessToken);

    return json(200, { message: 'User updated successfully' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'User update failed';
    return json(400, { error: message });
  }
};
