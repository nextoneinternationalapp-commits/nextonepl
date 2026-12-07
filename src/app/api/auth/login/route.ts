import { NextResponse } from "next/server";
import { createHmac } from "crypto";

function signToken(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const loginId = String(body.loginId ?? "").trim();
    const password = String(body.password ?? "");

    const expectedId = (process.env.NEXTON_LOGIN_ID || "nexton.admin").toLowerCase();
    const expectedPass = process.env.NEXTON_LOGIN_PASSWORD || "Nexton@2026";
    const secret = process.env.NEXTON_AUTH_SECRET || "nexton-local-dev-secret";

    if (loginId.toLowerCase() !== expectedId || password !== expectedPass) {
      return NextResponse.json(
        { error: "Invalid User ID or Password" },
        { status: 401 }
      );
    }

    const payload = Buffer.from(
      JSON.stringify({ id: loginId, iat: Date.now() })
    ).toString("base64url");
    const sig = signToken(payload, secret);
    const token = `${payload}.${sig}`;

    const isHttps =
      req.headers.get("x-forwarded-proto") === "https" ||
      new URL(req.url).protocol === "https:";

    const res = NextResponse.json({ ok: true, id: loginId });
    res.cookies.set("nexton_session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 365, // Persistent 1 year until user logs out
    });

    return res;
  } catch {
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
