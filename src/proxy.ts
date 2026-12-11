// Sends signed-out visitors to Google sign-in. Pages and API routes also check the session
// themselves (getUser), so this is not the only guard.
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { auth, authDisabled } from "@/auth";

const guarded = auth((req) => {
  if (req.auth?.user) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
  const signIn = new URL("/api/auth/signin", req.nextUrl.origin);
  signIn.searchParams.set("callbackUrl", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(signIn);
});

export default function proxy(req: NextRequest, event: NextFetchEvent) {
  if (authDisabled) return NextResponse.next();
  // @ts-expect-error Auth.js's wrapped handler accepts (req, ctx); the event is passed through.
  return guarded(req, event);
}

export const config = {
  // Everything except Auth.js's own routes, the cron route (uses CRON_SECRET) and static files.
  matcher: ["/((?!api/auth|api/cron|_next/static|_next/image|favicon.ico).*)"],
};
