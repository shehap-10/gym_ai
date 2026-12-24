import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { assertSameOrigin } from "@/server/auth/csrf";
import {
  hashPassword,
  verifyPassword,
} from "@/server/auth/password";
import { ROLE, type Role } from "@/server/auth/roles";
import {
  AuthError,
  createSessionForUser,
  getSession,
  requireRole,
  sessionCookieOptions,
  validateSessionToken,
} from "@/server/auth/session";
import { login, logout } from "@/server/auth/service";
import { closeDb, getDb } from "@/server/db";
import { sessions, users } from "@/server/db/schema";
import { createTestUser, resetDb, TEST_PASSWORD } from "./helpers/db";

vi.mock("next/headers", async () => {
  const { cookieJar } = await import("./helpers/cookie-jar");
  return {
    cookies: async () => ({
      get: (name: string) =>
        name === "gym_session" && cookieJar.value
          ? { name, value: cookieJar.value }
          : undefined,
      set: (
        name: string,
        value: string,
        options?: Record<string, unknown>,
      ) => cookieJar.set(name, value, options),
    }),
  };
});

import { cookieJar } from "./helpers/cookie-jar";

async function loginAs(email: string, role: Role = ROLE.MEMBER) {
  const user = await createTestUser({ email, role });
  const session = await login({ email, password: TEST_PASSWORD });
  return { user, session };
}

describe("password hashing", () => {
  it("hashes with argon2id and verifies without storing plaintext", async () => {
    const password = "a-strong-password-for-tests";
    const passwordHash = await hashPassword(password);

    expect(passwordHash).not.toContain(password);
    expect(passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(passwordHash, password)).toBe(true);
    expect(await verifyPassword(passwordHash, "wrong-password")).toBe(false);
    expect(await verifyPassword("not-a-valid-hash", password)).toBe(false);
  });
});

describe("session cookie options", () => {
  it("uses HttpOnly, SameSite and environment-appropriate Secure flags", () => {
    const expires = new Date(Date.now() + 60 * 60 * 1000);
    const production = sessionCookieOptions(expires, true);
    expect(production).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      expires,
    });
    expect(production.maxAge).toBeGreaterThan(3500);
    expect(production.maxAge).toBeLessThanOrEqual(3600);

    expect(sessionCookieOptions(expires, false).secure).toBe(false);

    vi.stubEnv("NODE_ENV", "production");
    try {
      expect(sessionCookieOptions(expires).secure).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }

    const cleared = sessionCookieOptions(new Date(0), true);
    expect(cleared.maxAge).toBe(0);
    expect(cleared.httpOnly).toBe(true);
  });
});

describe("authentication", () => {
  beforeEach(async () => {
    await resetDb();
    cookieJar.reset();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("logs in with valid credentials, sets a secure cookie and stores only a token hash", async () => {
    const user = await createTestUser({ email: "member@example.com" });
    const session = await login({
      email: "  MEMBER@Example.com ",
      password: TEST_PASSWORD,
    });

    expect(session).toEqual({ userId: user.id, role: ROLE.MEMBER });
    expect(session).not.toHaveProperty("passwordHash");
    expect(session).not.toHaveProperty("token");
    expect(cookieJar.sets).toHaveLength(1);

    const setCookie = cookieJar.sets[0];
    expect(setCookie.name).toBe("gym_session");
    expect(setCookie.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(setCookie.options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: false,
    });
    expect(setCookie.options?.expires).toBeInstanceOf(Date);
    expect(Number(setCookie.options?.maxAge)).toBeGreaterThan(0);

    const storedSessions = await getDb()
      .select()
      .from(sessions)
      .where(eq(sessions.userId, user.id));
    expect(storedSessions).toHaveLength(1);
    expect(storedSessions[0].tokenHash).not.toBe(setCookie.value);
    expect(storedSessions[0].tokenHash).toHaveLength(64);
    expect(storedSessions[0].revokedAt).toBeNull();
    expect(storedSessions[0].expiresAt.getTime()).toBeGreaterThan(Date.now());

    await expect(getSession()).resolves.toEqual({
      userId: user.id,
      role: ROLE.MEMBER,
    });
  });

  it("rejects invalid credentials and malformed login input without creating sessions", async () => {
    await createTestUser({ email: "member@example.com" });

    for (const input of [
      { email: "member@example.com", password: "wrong-password" },
      { email: "missing@example.com", password: TEST_PASSWORD },
      { email: "not-an-email", password: TEST_PASSWORD },
      { email: "member@example.com" },
      null,
    ]) {
      await expect(login(input)).rejects.toMatchObject({
        status: 401,
        message: "Invalid email or password",
      });
    }

    expect(await getDb().select().from(sessions)).toHaveLength(0);
    expect(cookieJar.sets).toHaveLength(0);
  });

  it("validates sessions server-side and rejects tampered or missing tokens", async () => {
    const { user } = await loginAs("member@example.com");
    const validToken = cookieJar.value;
    expect(validToken).toBeDefined();

    cookieJar.value = `${validToken}tampered`;
    await expect(getSession()).resolves.toBeNull();
    await expect(validateSessionToken("not-a-token")).resolves.toBeNull();

    cookieJar.value = undefined;
    await expect(getSession()).resolves.toBeNull();

    cookieJar.value = validToken;
    await expect(getSession()).resolves.toEqual({
      userId: user.id,
      role: ROLE.MEMBER,
    });

    await getDb()
      .update(users)
      .set({ role: ROLE.STAFF })
      .where(eq(users.id, user.id));
    await expect(getSession()).resolves.toEqual({
      userId: user.id,
      role: ROLE.STAFF,
    });
  });

  it("rejects expired sessions", async () => {
    const { user } = await loginAs("member@example.com");
    const token = cookieJar.value;
    expect(token).toBeDefined();

    await getDb()
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.userId, user.id));

    await expect(getSession()).resolves.toBeNull();
    await expect(validateSessionToken(token!)).resolves.toBeNull();
  });

  it("invalidates the session on logout and clears the cookie", async () => {
    const { user } = await loginAs("member@example.com");
    const oldToken = cookieJar.value;
    expect(oldToken).toBeDefined();

    await logout();

    await expect(getSession()).resolves.toBeNull();
    await expect(validateSessionToken(oldToken!)).resolves.toBeNull();

    const [stored] = await getDb()
      .select()
      .from(sessions)
      .where(eq(sessions.userId, user.id));
    expect(stored.revokedAt).toBeInstanceOf(Date);

    const cleared = cookieJar.sets.at(-1);
    expect(cleared).toBeDefined();
    expect(cleared?.value).toBe("");
    expect(cleared?.options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    expect(cookieJar.value).toBeUndefined();

    await expect(logout()).resolves.toBeUndefined();
  });

  it("creates independent sessions and enforces role gates", async () => {
    const { user } = await loginAs("admin@example.com", ROLE.ADMIN);
    const firstToken = cookieJar.value!;

    await expect(requireRole(ROLE.ADMIN)).resolves.toEqual({
      userId: user.id,
      role: ROLE.ADMIN,
    });
    await expect(requireRole(ROLE.STAFF)).rejects.toMatchObject({
      status: 403,
    });
    await expect(requireRole(ROLE.ADMIN, ROLE.STAFF)).resolves.toEqual({
      userId: user.id,
      role: ROLE.ADMIN,
    });

    cookieJar.value = undefined;
    await expect(requireRole(ROLE.ADMIN)).rejects.toMatchObject({
      status: 401,
    });
    await expect(requireRole()).rejects.toThrow(
      "requireRole requires at least one allowed role",
    );

    const second = await createSessionForUser(user.id);
    await expect(validateSessionToken(second.token)).resolves.toEqual({
      userId: user.id,
      role: ROLE.ADMIN,
    });
    expect(second.token).not.toBe(firstToken);
  });

  it("rejects cross-site state-changing requests via origin checks", () => {
    const sameOrigin = new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { origin: "http://localhost" },
    });
    expect(() => assertSameOrigin(sameOrigin)).not.toThrow();

    const crossOrigin = new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { origin: "http://evil.example" },
    });
    expect(() => assertSameOrigin(crossOrigin)).toThrow(AuthError);

    const missingOrigin = new Request("http://localhost/api/auth/login", {
      method: "POST",
    });
    expect(() => assertSameOrigin(missingOrigin)).toThrow(AuthError);

    let caught: unknown;
    try {
      assertSameOrigin(crossOrigin);
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({ status: 403 });
  });

  it("login route returns safe data, status codes and CSRF protection", async () => {
    const user = await createTestUser({ email: "member@example.com" });

    const success = await loginPost(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: {
          origin: "http://localhost",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          email: user.email,
          password: TEST_PASSWORD,
        }),
      }),
    );
    expect(success.status).toBe(200);
    const successBody = await success.json();
    expect(successBody).toEqual({
      user: { id: user.id, role: ROLE.MEMBER },
    });
    const rawBody = JSON.stringify(successBody);
    expect(rawBody).not.toContain(user.passwordHash);
    expect(rawBody).not.toContain(cookieJar.value!);

    cookieJar.reset();
    const invalid = await loginPost(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: {
          origin: "http://localhost",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          email: user.email,
          password: "wrong-password",
        }),
      }),
    );
    expect(invalid.status).toBe(401);
    expect(await invalid.json()).toEqual({
      error: "Invalid email or password",
    });
    expect(cookieJar.sets).toHaveLength(0);

    const malformed = await loginPost(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: {
          origin: "http://localhost",
          "content-type": "application/json",
        },
        body: "{not-json",
      }),
    );
    expect(malformed.status).toBe(400);

    const crossSite = await loginPost(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: {
          origin: "http://evil.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          email: user.email,
          password: TEST_PASSWORD,
        }),
      }),
    );
    expect(crossSite.status).toBe(403);
    expect(cookieJar.sets).toHaveLength(0);
  });

  it("logout route invalidates sessions and rejects cross-site requests", async () => {
    const { user } = await loginAs("member@example.com");
    const token = cookieJar.value!;

    const crossSite = await logoutPost(
      new Request("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { origin: "http://evil.example" },
      }),
    );
    expect(crossSite.status).toBe(403);
    await expect(getSession()).resolves.not.toBeNull();

    const response = await logoutPost(
      new Request("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { origin: "http://localhost" },
      }),
    );
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    await expect(validateSessionToken(token)).resolves.toBeNull();
    const [stored] = await getDb()
      .select()
      .from(sessions)
      .where(eq(sessions.userId, user.id));
    expect(stored.revokedAt).not.toBeNull();
  });
});
