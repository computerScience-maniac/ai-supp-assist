"use server";

import { cookies, headers } from "next/headers";
import { checkRateLimit, LOGIN_LIMITS, rateLimitMessage, visitorId } from "@/lib/rate-limit";
import {
  accessToken,
  isCorrectPassword,
  UPLOAD_COOKIE,
  UPLOAD_COOKIE_MAX_AGE,
} from "@/lib/upload-auth";

export type LoginState = { error?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  // A few attempts per visitor every 15 minutes, so the password can't be guessed by brute force.
  const limit = await checkRateLimit(visitorId(await headers()), LOGIN_LIMITS);
  if (!limit.ok) return { error: rateLimitMessage(limit) };

  const password = String(formData.get("password") ?? "");

  if (!isCorrectPassword(password)) {
    return { error: "Wrong password." };
  }

  // Setting a cookie re-renders the page, which then shows the upload panel.
  (await cookies()).set(UPLOAD_COOKIE, accessToken(), {
    httpOnly: true, // not readable by JavaScript in the browser
    secure: process.env.NODE_ENV === "production", // HTTPS only on the live site
    sameSite: "strict",
    path: "/",
    maxAge: UPLOAD_COOKIE_MAX_AGE,
  });
  return {};
}

export async function logout() {
  (await cookies()).delete(UPLOAD_COOKIE);
}
