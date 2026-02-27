import { AppError } from './app-error';

function inferStatusFromMessage(message: string): number {
  const normalized = message.toLowerCase();
  if (normalized.includes('forbidden') || normalized.includes('not allowed')) {
    return 403;
  }
  if (normalized.includes('not found')) {
    return 404;
  }
  if (
    normalized.includes('invalid email or password') ||
    normalized.includes('access token is required') ||
    normalized.includes('user id is required')
  ) {
    return 401;
  }
  return 400;
}

export function toHttpError(err: unknown, fallbackMessage: string): { statusCode: number; body: { error: string; code?: string } } {
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      body: { error: err.message, code: err.code },
    };
  }

  if (err instanceof Error) {
    return {
      statusCode: inferStatusFromMessage(err.message),
      body: { error: err.message },
    };
  }

  return {
    statusCode: 500,
    body: { error: fallbackMessage, code: 'INTERNAL_ERROR' },
  };
}
