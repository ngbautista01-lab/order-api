import { APIGatewayProxyHandler } from 'aws-lambda';
import { ZodType } from 'zod';
import { AuthService } from './application/service';
import { CognitoIdentityRepository } from './infrastructure/cognito.identity';
import { InMemoryIdentityRepository } from './infrastructure/in-memory.identity';
import { getAccessToken, getClaims, getUserContext } from '../../shared/http/context';
import { toHttpError } from '../../shared/http/error-handler';
import { logError, logInfo } from '../../shared/observability/logger';
import {
  confirmRequestSchema,
  deleteUserRequestSchema,
  getUserByIdParamSchema,
  getUsersQuerySchema,
  loginRequestSchema,
  logoutRequestSchema,
  registerRequestSchema,
  updateUserRequestSchema,
} from './schema';

function createAuthService(): AuthService {
  const useInMemory = process.env.USE_IN_MEMORY_AUTH === 'true';
  const repository = useInMemory ? new InMemoryIdentityRepository() : new CognitoIdentityRepository();
  return new AuthService(repository);
}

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

function validateInput<T>(schema: ZodType<T>, payload: unknown): T {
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

function asBatch(payload: unknown): unknown[] {
  return Array.isArray(payload) ? payload : [payload];
}

function readHeader(
  event: Parameters<APIGatewayProxyHandler>[0],
  name: string
): string | undefined {
  const value = event.headers?.[name] ?? event.headers?.[name.toLowerCase()] ?? event.headers?.[name.toUpperCase()];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function getActorRoleIfPresent(event: Parameters<APIGatewayProxyHandler>[0]): string | undefined {
  const claims = getClaims(event);
  return (
    readHeader(event, 'x-user-role') ||
    (typeof claims['custom:role'] === 'string' ? claims['custom:role'] : undefined) ||
    (typeof claims.role === 'string' ? claims.role : undefined)
  );
}

export const register: APIGatewayProxyHandler = async (event) => {
  const service = createAuthService();
  try {
    logInfo('auth.register.start', { requestId: event.requestContext?.requestId });
    const payload = parseJsonBody(event);
    const actorRole = getActorRoleIfPresent(event);
    const items = asBatch(payload);
    const results = await Promise.all(
      items.map(async (item, index) => {
        try {
          const data = validateBody(registerRequestSchema, item);
          const created = await service.register(data, actorRole);
          return { index, ok: true, data: created };
        } catch (error: unknown) {
          return {
            index,
            ok: false,
            error: error instanceof Error ? error.message : 'Registration failed',
          };
        }
      })
    );

    if (!Array.isArray(payload)) {
      const first = results[0];
      if (!first.ok) {
        throw new Error(first.error);
      }
      return json(201, first.data);
    }

    const hasErrors = results.some((result) => !result.ok);
    return json(hasErrors ? 207 : 201, { results });
  } catch (err: unknown) {
    logError('auth.register.error', err, { requestId: event.requestContext?.requestId });
    const response = toHttpError(err, 'Registration failed');
    return json(response.statusCode, response.body);
  }
};

export const confirm: APIGatewayProxyHandler = async (event) => {
  const service = createAuthService();
  try {
    const payload = parseJsonBody(event);
    const data = validateBody(confirmRequestSchema, payload);
    await service.confirm(data);
    return json(200, { message: 'User confirmed successfully' });
  } catch (err: unknown) {
    const response = toHttpError(err, 'Confirmation failed');
    return json(response.statusCode, response.body);
  }
};

export const login: APIGatewayProxyHandler = async (event) => {
  const service = createAuthService();
  try {
    const payload = parseJsonBody(event);
    const data = validateBody(loginRequestSchema, payload);
    const tokens = await service.login(data);
    return json(200, tokens);
  } catch (err: unknown) {
    const response = toHttpError(err, 'Login failed');
    return json(response.statusCode, response.body);
  }
};

export const logout: APIGatewayProxyHandler = async (event) => {
  const service = createAuthService();
  try {
    const payload = parseJsonBody(event);
    const data = validateBody(logoutRequestSchema, payload);
    await service.logout(data);
    return json(200, { message: 'Logout successful' });
  } catch (err: unknown) {
    const response = toHttpError(err, 'Logout failed');
    return json(response.statusCode, response.body);
  }
};

export const updateUser: APIGatewayProxyHandler = async (event) => {
  const service = createAuthService();
  try {
    const payload = parseJsonBody(event);
    const actor = getUserContext(event);
    const accessToken = getAccessToken(event);
    const items = asBatch(payload);
    const results = await Promise.all(
      items.map(async (item, index) => {
        try {
          const data = validateBody(updateUserRequestSchema, item);
          await service.updateUser(data, actor.role, accessToken);
          return { index, ok: true, message: 'User updated successfully' };
        } catch (error: unknown) {
          return {
            index,
            ok: false,
            error: error instanceof Error ? error.message : 'User update failed',
          };
        }
      })
    );

    if (!Array.isArray(payload)) {
      const first = results[0];
      if (!first.ok) {
        throw new Error(first.error);
      }
      return json(200, { message: 'User updated successfully' });
    }

    const hasErrors = results.some((result) => !result.ok);
    return json(hasErrors ? 207 : 200, { results });
  } catch (err: unknown) {
    const response = toHttpError(err, 'User update failed');
    return json(response.statusCode, response.body);
  }
};

export const deleteUser: APIGatewayProxyHandler = async (event) => {
  const service = createAuthService();
  try {
    const payload = parseJsonBody(event);
    const actor = getUserContext(event);
    const items = asBatch(payload);
    const results = await Promise.all(
      items.map(async (item, index) => {
        try {
          const data = validateBody(deleteUserRequestSchema, item);
          await service.deleteUser(data, actor.role, actor.userId);
          return { index, ok: true, message: 'User deleted successfully' };
        } catch (error: unknown) {
          return {
            index,
            ok: false,
            error: error instanceof Error ? error.message : 'User delete failed',
          };
        }
      })
    );

    if (!Array.isArray(payload)) {
      const first = results[0];
      if (!first.ok) {
        throw new Error(first.error);
      }
      return json(200, { message: 'User deleted successfully' });
    }

    const hasErrors = results.some((result) => !result.ok);
    return json(hasErrors ? 207 : 200, { results });
  } catch (err: unknown) {
    const response = toHttpError(err, 'User delete failed');
    return json(response.statusCode, response.body);
  }
};

export const getUsers: APIGatewayProxyHandler = async (event) => {
  const service = createAuthService();
  try {
    const actor = getUserContext(event);
    const query = validateInput(getUsersQuerySchema, event.queryStringParameters ?? {});
    const users = await service.getUsers(query, actor.role, actor.branch);
    return json(200, { users, count: users.length });
  } catch (err: unknown) {
    const response = toHttpError(err, 'Get users failed');
    return json(response.statusCode, response.body);
  }
};

export const getUserById: APIGatewayProxyHandler = async (event) => {
  const service = createAuthService();
  try {
    const actor = getUserContext(event);
    const { id } = validateInput(getUserByIdParamSchema, event.pathParameters ?? {});
    const user = await service.getUserById({ id }, actor.role, actor.branch);
    return json(200, user);
  } catch (err: unknown) {
    const response = toHttpError(err, 'Get user failed');
    return json(response.statusCode, response.body);
  }
};
