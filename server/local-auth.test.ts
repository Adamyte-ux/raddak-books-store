import { describe, expect, it } from "vitest";
import { hashPassword, localOpenId, verifyPassword } from "./db";
import { ENV } from "./_core/env";

describe("local password authentication", () => {
  it("hashes and verifies passwords without storing the original value", () => {
    const stored = hashPassword("admin");
    expect(stored).not.toBe("admin");
    expect(stored.split(":")).toHaveLength(2);
    expect(verifyPassword("admin", stored)).toBe(true);
    expect(verifyPassword("wrong", stored)).toBe(false);
  });

  it("creates a stable local identity from a normalized email", () => {
    expect(localOpenId(" ADMIN ")).toBe(localOpenId("admin"));
    expect(localOpenId("admin")).toMatch(/^local-[a-f0-9]{48}$/);
  });

  it("loads the configured admin email for owner role mapping", () => {
    expect(ENV.adminEmail.toLowerCase()).toBe("adam4rell@gmail.com");
  });
});
