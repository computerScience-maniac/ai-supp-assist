"use server";

import { cookies } from "next/headers";
import {
  accessToken,
  isCorrectPassword,
  UPLOAD_COOKIE,
  UPLOAD_COOKIE_MAX_AGE,
} from "@/lib/upload-auth";

export type LoginState = { error?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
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
