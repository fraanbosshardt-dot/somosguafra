import { NextRequest, NextResponse } from "next/server";
import { FEATURE_COOKIE, featureIntent } from "@/lib/feature-intent";
import { getSession } from "@/lib/auth/session";
import { SITE } from "@/lib/seo";
export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("funcion");
  const intent = featureIntent(key);
  if (!intent) return NextResponse.redirect(new URL("/herramientas", SITE.url), 303);
  const session = await getSession();
  const authenticated = session && (!session.user.totpEnabledAt || session.twoFactorVerified);
  const workspace = session?.user.memberships.find(m=>m.workspaceId===session.user.activeWorkspaceId)?.workspace ?? session?.user.memberships.find(m=>m.role==="OWNER")?.workspace ?? session?.user.memberships[0]?.workspace;
  const destination = authenticated ? workspace?.onboardedAt ? intent.path : "/bienvenida" : session ? "/verificar" : "/registro";
  const response = NextResponse.redirect(new URL(destination, SITE.url), 303);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  if (authenticated && workspace?.onboardedAt) response.cookies.delete(FEATURE_COOKIE);
  else response.cookies.set(FEATURE_COOKIE, key!, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 3600 });
  return response;
}
