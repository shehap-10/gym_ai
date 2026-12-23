import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

describe("security configuration", () => {
  it("binds local services to loopback and requires strong credentials", () => {
    const compose = readFileSync("compose.yaml", "utf8");
    const envExample = readFileSync(".env.example", "utf8");

    expect(compose).toContain("127.0.0.1:5432:5432");
    expect(compose).toContain("127.0.0.1:6379:6379");
    expect(compose).toContain(
      "POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD}",
    );
    expect(compose).toContain(
      "REDIS_PASSWORD:?Set REDIS_PASSWORD",
    );
    expect(compose).toContain(
      "APP_DATABASE_PASSWORD: ${APP_DATABASE_PASSWORD:?Set APP_DATABASE_PASSWORD}",
    );
    expect(compose).toContain("--requirepass");
    expect(compose).toContain(
      "./docker/postgres/init:/docker-entrypoint-initdb.d:ro",
    );
    expect(envExample).not.toContain("postgresql://gym:gym");
    expect(envExample).toContain("postgresql://gym_app:");
    expect(envExample).not.toContain("redis://localhost");
  });

  it("adds browser security headers to every route", async () => {
    const routes = await nextConfig.headers?.();
    const headers = routes?.flatMap((route) => route.headers) ?? [];
    const values = new Map(headers.map((header) => [header.key, header.value]));

    expect(values.get("Content-Security-Policy")).toContain(
      "frame-ancestors 'none'",
    );
    expect(values.get("Content-Security-Policy")).toContain(
      "object-src 'none'",
    );
    expect(values.get("Strict-Transport-Security")).toContain("max-age=");
    expect(values.get("Permissions-Policy")).toContain("camera=(self)");
    expect(values.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
  });
});
