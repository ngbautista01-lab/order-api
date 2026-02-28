import { APIGatewayProxyEvent } from 'aws-lambda';

export type IdentityRole = 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CUSTOMER';
export type IdentityStatus = 'ACTIVE' | 'INACTIVE' | 'BLOCKED';
export type IdentityBranch = 'ALL' | 'NORTH' | 'SOUTH' | 'EAST' | 'WEST' | 'CENTRAL';

export interface UserContext {
  userId: string;
  role: IdentityRole;
  status?: IdentityStatus;
  branch?: IdentityBranch;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function header(event: APIGatewayProxyEvent, name: string): string | undefined {
  return asString(event.headers[name] ?? event.headers[name.toLowerCase()] ?? event.headers[name.toUpperCase()]);
}

export function getClaims(event: APIGatewayProxyEvent): Record<string, unknown> {
  const authorizer = event.requestContext?.authorizer as
    | { claims?: Record<string, unknown>; jwt?: { claims?: Record<string, unknown> } }
    | undefined;
  return authorizer?.claims ?? authorizer?.jwt?.claims ?? {};
}

export function getAccessToken(event: APIGatewayProxyEvent): string {
  const authorization = header(event, 'Authorization');
  const bearer = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : undefined;
  const token = bearer ?? header(event, 'x-access-token');

  if (!token) {
    throw new Error('Access token is required');
  }

  return token;
}

export function getUserContext(event: APIGatewayProxyEvent): UserContext {
  const claims = getClaims(event);

  const userId =
    asString(claims.sub) ||
    asString(claims.username) ||
    asString(claims['cognito:username']) ||
    header(event, 'x-user-id');
  const role = (asString(claims['custom:role']) || asString(claims.role) || header(event, 'x-user-role')) as
    | IdentityRole
    | undefined;
  const status = (asString(claims['custom:status']) || asString(claims.status) || header(event, 'x-user-status')) as
    | IdentityStatus
    | undefined;
  const branch = (asString(claims['custom:branch']) || asString(claims.branch) || header(event, 'x-user-branch')) as
    | IdentityBranch
    | undefined;

  if (!userId) {
    throw new Error('User id is required');
  }

  if (!role) {
    throw new Error('User role is required');
  }

  return {
    userId,
    role,
    status,
    branch,
  };
}
