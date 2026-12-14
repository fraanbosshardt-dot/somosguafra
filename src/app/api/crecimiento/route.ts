import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { GROWTH_COOKIE, GROWTH_CONSENT, CAMPAIGN_PREFIX, campaignSchema } from "@/lib/growth";
import { readAttribution, signAttribution } from "@/server/growth";
import { reserveSecurityAttempt } from "@/server/security-limits";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("campana");
  if (!code || !/^[a-z0-9][a-z0-9-]{2,47}$/.test(code)) return new NextResponse(null, { status: 404 });
  const stored = await getDb().appSetting.findUnique({ where: { key: `${CAMPAIGN_PREFIX}${code}` } });
  return new NextResponse(null, { status: campaignSchema.safeParse(stored?.value).success ? 204 : 404, headers: { "Cache-Control": "public, max-age=60", "X-Robots-Tag": "noindex" } });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const allowedOrigin = new URL(process.env.APP_URL || request.url).origin;
  if (origin !== allowedOrigin || !request.headers.get("content-type")?.startsWith("application/json")) return new NextResponse(null, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 1024) return new NextResponse(null, { status: 413 });
  const body = await request.text();
  if (body.length > 1024) return new NextResponse(null, { status: 413 });
  let value: { consent?: unknown; campaign?: unknown };
  try { value = JSON.parse(body); } catch { return new NextResponse(null, { status: 400 }); }
  if (!value || typeof value !== "object" || typeof value.consent !== "boolean") return new NextResponse(null, { status: 400 });
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  const options = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: 30 * 86400 };
  response.cookies.set(GROWTH_CONSENT, value.consent ? "yes" : "no", { ...options, httpOnly: false });
  if (!value.consent) { response.cookies.delete(GROWTH_COOKIE); return response; }
  if (typeof value.campaign !== "string" || !/^[a-z0-9][a-z0-9-]{2,47}$/.test(value.campaign)) return new NextResponse(null, { status: 400 });
  // Primera campaña aceptada durante 30 días. No sobreescribir por cada navegación.
  if (readAttribution(request.cookies.get(GROWTH_COOKIE)?.value)) return response;
  const db = getDb();
  const stored = await db.appSetting.findUnique({ where: { key: `${CAMPAIGN_PREFIX}${value.campaign}` } });
  if (!campaignSchema.safeParse(stored?.value).success) return new NextResponse(null, { status: 404 });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  if (!await reserveSecurityAttempt(db, "growth", [{ key: ip, limit: 20, windowMs: 3600_000 }, { key: "global", limit: 2000, windowMs: 3600_000 }])) return new NextResponse(null, { status: 429 });
  const raw = signAttribution(value.campaign), attribution = readAttribution(raw)!;
  await db.auditLog.create({ data: { action: "growth.visit", entity: value.campaign, entityId: attribution.visitor, meta: { consent: "growth-v1" } } });
  response.cookies.set(GROWTH_COOKIE, raw, options);
  return response;
}
