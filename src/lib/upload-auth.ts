import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Simple password protection for the upload page.
 *
 * After a correct password, we store a signed token (not the password itself)
 * in an httpOnly cookie. Changing UPLOAD_PASSWORD invalidates every old cookie.
 */

export const UPLOAD_COOKIE = "upload_access";
export const UPLOAD_COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function getPassword(): string {
  const password = process.env.UPLOAD_PASSWORD;
  if (!password) throw new Error("Missing UPLOAD_PASSWORD environment variable.");
  return password;
}

/** The cookie value that proves the visitor knew the password. */
export function accessToken(): string {
  return createHmac("sha256", getPassword()).update("upload-access").digest("hex");
}

/** Constant-time comparison, so response timing reveals nothing about the secret. */
function safeEqual(a: string, b: string): boolean {
  const hashA = createHmac("sha256", "compare").update(a).digest();
  const hashB = createHmac("sha256", "compare").update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

export function isCorrectPassword(input: string): boolean {
  return safeEqual(input, getPassword());
}

export async function isUploadAuthorized(): Promise<boolean> {
  const token = (await cookies()).get(UPLOAD_COOKIE)?.value;
  return token !== undefined && safeEqual(token, accessToken());
}
