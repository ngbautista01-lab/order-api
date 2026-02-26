const DEFAULT_ORDER_PENDING_MAX_DAYS = 120;

export function getOrderPendingMaxDays(): number {
  const rawValue = process.env.ORDER_PENDING_MAX_DAYS;
  if (!rawValue) {
    return DEFAULT_ORDER_PENDING_MAX_DAYS;
  }

  const parsedValue = Number(rawValue);
  if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
    throw new Error('ORDER_PENDING_MAX_DAYS must be a positive number');
  }

  return parsedValue;
}
