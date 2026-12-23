// User-scoped keys must include the userId so cached data never leaks across users.
export const redisKeys = {
  user: (userId: string) => `user:${userId}`,
  userDashboard: (userId: string) => `user:${userId}:dashboard`,
  session: (sessionId: string) => `session:${sessionId}`,
} as const;
