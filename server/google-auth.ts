import { createRemoteJWKSet, jwtVerify } from "jose";
import { ENV } from "./_core/env";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export async function verifyGoogleCredential(credential: string) {
  if (!ENV.googleClientId) throw new Error("Google Login is not configured");
  const { payload } = await jwtVerify(credential, googleKeys, { issuer: ["https://accounts.google.com", "accounts.google.com"], audience: ENV.googleClientId });
  const email = typeof payload.email === "string" ? payload.email : "";
  if (!payload.sub || !email || payload.email_verified !== true) throw new Error("Google account is not verified");
  return { openId: `google:${payload.sub}`, email, name: typeof payload.name === "string" ? payload.name : email.split("@")[0] };
}
