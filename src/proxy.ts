import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { extractBearerToken, verifyAmzExtTokenSignature } from "@/lib/amazon/ext-auth";
import { extractFkBearerToken, verifyFkExtTokenSignature } from "@/lib/flipkart/ext-auth";

const AMZ_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-extension-token",
};

const FK_EXT_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-extension-token, If-None-Match",
  "Access-Control-Expose-Headers": "ETag",
};

function withAmzCors(res: NextResponse): NextResponse {
  for (const [k, v] of Object.entries(AMZ_CORS_HEADERS)) {
    res.headers.set(k, v);
  }
  return res;
}

function withFkExtCors(res: NextResponse): NextResponse {
  for (const [k, v] of Object.entries(FK_EXT_CORS_HEADERS)) {
    res.headers.set(k, v);
  }
  return res;
}

async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token || !token.includes(".")) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;

  const secret = process.env.NEXTON_AUTH_SECRET || "nexton-local-dev-secret";
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  const expectedSig = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return sig === expectedSig;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Amazon Extension CORS preflight (isolated to /api/amazon/* only)
  if (pathname.startsWith("/api/amazon/") && request.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: AMZ_CORS_HEADERS });
  }

  // Flipkart Extension CORS preflight (isolated to /api/flipkart/extension/* only)
  if (pathname.startsWith("/api/flipkart/extension/") && request.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: FK_EXT_CORS_HEADERS });
  }

  // Always allow Next.js internals, static assets, and auth APIs
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/favicon.ico" ||
    /\.(svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?)$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  // Allow Amazon Chrome Extension Bearer token on /api/amazon/* routes only
  if (pathname.startsWith("/api/amazon/")) {
    const extToken = extractBearerToken(request);
    if (extToken) {
      const verified = await verifyAmzExtTokenSignature(extToken);
      if (verified) {
        return withAmzCors(NextResponse.next());
      }
      return withAmzCors(NextResponse.json({ error: "Invalid extension token" }, { status: 401 }));
    }
  }

  // Allow Flipkart Chrome Extension Bearer token on /api/flipkart/extension/* routes only
  if (pathname.startsWith("/api/flipkart/extension/")) {
    const fkToken = extractFkBearerToken(request);
    if (fkToken) {
      const verified = await verifyFkExtTokenSignature(fkToken);
      if (verified) {
        return withFkExtCors(NextResponse.next());
      }
      return withFkExtCors(NextResponse.json({ error: "Invalid Flipkart extension sync key" }, { status: 401 }));
    }
  }

  const token = request.cookies.get("nexton_session")?.value;
  const isAuthed = await verifySessionToken(token);

  if (pathname === "/login") {
    if (isAuthed) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  if (!isAuthed) {
    if (pathname.startsWith("/api/")) {
      const res = NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      if (pathname.startsWith("/api/amazon/")) return withAmzCors(res);
      if (pathname.startsWith("/api/flipkart/extension/")) return withFkExtCors(res);
      return res;
    }
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname.startsWith("/api/amazon/")) return withAmzCors(NextResponse.next());
  if (pathname.startsWith("/api/flipkart/extension/")) return withFkExtCors(NextResponse.next());
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
