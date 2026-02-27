export function logInfo(message: string, context: Record<string, unknown> = {}): void {
  console.log(
    JSON.stringify({
      level: 'INFO',
      message,
      timestamp: new Date().toISOString(),
      ...context,
    })
  );
}

export function logError(message: string, error: unknown, context: Record<string, unknown> = {}): void {
  const safeError =
    error instanceof Error
      ? { name: error.name, message: error.message, stack: error.stack }
      : { value: String(error) };

  console.error(
    JSON.stringify({
      level: 'ERROR',
      message,
      timestamp: new Date().toISOString(),
      error: safeError,
      ...context,
    })
  );
}
