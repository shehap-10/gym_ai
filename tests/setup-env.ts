// Test-only fallbacks. CI provides real DATABASE_URL, REDIS_URL and SESSION_SECRET.
process.env.DATABASE_URL ??= "postgresql://gym:gym@localhost:5432/gym";
process.env.REDIS_URL ??= "redis://localhost:6379";
process.env.SESSION_SECRET ??= "test-session-secret-at-least-32-characters";
