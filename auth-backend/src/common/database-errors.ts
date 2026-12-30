import { QueryFailedError } from 'typeorm';

/** True for a unique-constraint violation (MySQL, or SQLite in tests). */
export function isUniqueViolation(err: unknown): boolean {
  if (!(err instanceof QueryFailedError)) return false;
  const driverError = err.driverError as { code?: string; message?: string };
  return (
    driverError?.code === 'ER_DUP_ENTRY' ||
    /UNIQUE constraint failed/i.test(driverError?.message ?? err.message)
  );
}
