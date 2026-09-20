import { describe, expect, it } from "vitest";
import { ENV } from "./_core/env";

describe("Google Login configuration", () => {
  it("loads a Google OAuth client id and reaches the Google OIDC discovery endpoint", async () => {
    expect(ENV.googleClientId).toMatch(/\.apps\.googleusercontent\.com$/);
    const response = await fetch("https://accounts.google.com/.well-known/openid-configuration");
    expect(response.ok).toBe(true);
    const discovery = await response.json() as { issuer?: string; jwks_uri?: string };
    expect(discovery.issuer).toBe("https://accounts.google.com");
    expect(discovery.jwks_uri).toContain("googleapis.com");
  }, 15_000);
});
