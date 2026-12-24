export function isPgUniqueViolation(error: unknown): boolean {
  const pgError = error as { code?: string; cause?: { code?: string } };
  return (pgError.code ?? pgError.cause?.code) === "23505";
}
