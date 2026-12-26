import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { User } from "../types";
import { endOtherSessions, endSession, SESSION_DAYS, startSession, userForSession } from "./accounts";
import { getWebDeps } from "./deps";

/** Cookie-based sessions for the web app. Server-side only. */

export const SESSION_COOKIE = "lettie_session";

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return userForSession(getWebDeps(), token);
});

export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/app/inloggen");
  return user;
}

export async function signIn(userId: string) {
  const { token } = await startSession(getWebDeps(), userId);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 3600,
  });
}

/** Signs this person out everywhere except in the browser they are using now. */
export async function signOutElsewhere(userId: string) {
  await endOtherSessions(getWebDeps(), userId, (await cookies()).get(SESSION_COOKIE)?.value);
}

export async function signOut() {
  const jar = await cookies();
  await endSession(getWebDeps(), jar.get(SESSION_COOKIE)?.value);
  jar.delete(SESSION_COOKIE);
}
