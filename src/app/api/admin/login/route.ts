import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { getGlobalSettings } from "@/lib/casino-engine";
import {
  checkAdminLoginRateLimit,
  clearAdminLoginFailures,
  recordAdminLoginFailure,
  safeEqualString,
  signToken,
} from "@/lib/security";

export async function POST(req: Request) {
  try {
    const hdrs = await headers();
    const ip =
      hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      hdrs.get("x-real-ip") ||
      "local";

    const limit = checkAdminLoginRateLimit(ip);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Слишком много попыток входа. Повторите через ${limit.retryAfterSec} сек.`,
        },
        { status: 429 }
      );
    }

    const body = (await req.json()) as { pin?: string };
    const settings = await getGlobalSettings();
    const pin = (body.pin || "").trim();

    if (!pin || !safeEqualString(pin, settings.adminPin)) {
      recordAdminLoginFailure(ip);
      return NextResponse.json(
        { error: "Неверный PIN-код администратора" },
        { status: 401 }
      );
    }

    clearAdminLoginFailures(ip);
    const token = signToken(
      { role: "admin", pinVer: settings.adminPin },
      60 * 60 * 24 * 7
    );

    const isHttps =
      hdrs.get("x-forwarded-proto") === "https" ||
      req.url.startsWith("https://");

    const res = NextResponse.json({ ok: true, token });
    res.cookies.set("casino_admin_session", token, {
      path: "/",
      httpOnly: true,
      sameSite: isHttps ? "none" : "lax",
      secure: isHttps,
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Ошибка входа" }, { status: 500 });
  }
}
