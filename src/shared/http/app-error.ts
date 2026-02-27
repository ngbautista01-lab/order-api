export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code?: string
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function badRequest(message: string, code = 'BAD_REQUEST'): never {
  throw new AppError(400, message, code);
}

export function unauthorized(message: string, code = 'UNAUTHORIZED'): never {
  throw new AppError(401, message, code);
}

export function forbidden(message: string, code = 'FORBIDDEN'): never {
  throw new AppError(403, message, code);
}

export function notFound(message: string, code = 'NOT_FOUND'): never {
  throw new AppError(404, message, code);
}

export function conflict(message: string, code = 'CONFLICT'): never {
  throw new AppError(409, message, code);
}
