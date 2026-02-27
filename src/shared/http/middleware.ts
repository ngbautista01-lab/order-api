import { APIGatewayProxyEvent } from 'aws-lambda';
import { getUserContext, IdentityRole, UserContext } from './context';

export function requireUserContext(event: APIGatewayProxyEvent): UserContext {
  return getUserContext(event);
}

export function requireActiveUserContext(event: APIGatewayProxyEvent): UserContext {
  const context = getUserContext(event);
  if (context.status && context.status !== 'ACTIVE') {
    throw new Error('User is not active');
  }
  return context;
}

export function requireRole(event: APIGatewayProxyEvent, roles: IdentityRole[]): UserContext {
  const context = getUserContext(event);
  if (!roles.includes(context.role)) {
    throw new Error('User role is not allowed');
  }
  return context;
}
