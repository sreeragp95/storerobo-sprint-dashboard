// Google sign-in limited to ALLOWED_EMAIL_DOMAINS (domains or exact addresses). See docs/BUILD_SPEC.md section 8.
// Docs: https://authjs.dev/getting-started/providers/google
import { io } from "next/cache";
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { emailAllowed } from "@/lib/allowed-email";

/**
 * Local development without Google OAuth keys skips sign-in. Never in production:
 * a production build without AUTH_GOOGLE_ID refuses every request instead.
 */
export const authDisabled = process.env.NODE_ENV !== "production" && !process.env.AUTH_GOOGLE_ID;

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  callbacks: {
    signIn({ account, profile }) {
      if (account?.provider !== "google") return false;
      return profile?.email_verified === true && emailAllowed(profile.email, process.env.ALLOWED_EMAIL_DOMAINS);
    },
  },
});

export type User = { email: string; name: string | null };

/** The signed-in user, or null. Check this close to every data read and write. */
export async function getUser(): Promise<User | null> {
  if (authDisabled) return { email: "local-dev", name: "Local development (sign-in off)" };
  // Auth.js re-signs the session cookie with crypto.getRandomValues(). With Cache Components on,
  // that must be marked as request-time work first (node_modules/next/dist/docs/.../io.md).
  await io();
  const session = await auth();
  const email = session?.user?.email;
  if (!email || !emailAllowed(email, process.env.ALLOWED_EMAIL_DOMAINS)) return null;
  return { email, name: session.user?.name ?? null };
}
