import { NextResponse } from "next/server";
import {
  getActiveTelegramConfig,
  getOrCreateUserByTelegramId,
} from "@/lib/casino-engine";
import { signToken } from "@/lib/security";

export async function POST(req: Request) {
  try {
    const tgConfig = await getActiveTelegramConfig();
    if (tgConfig.isLive) {
      return NextResponse.json(
        {
          error:
            "Переключение аккаунтов отключено в боевом режиме Telegram Mini App",
        },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      telegramId?: string;
      username?: string;
      firstName?: string;
    };

    const tgId = (body.telegramId || "").trim();
    if (!tgId || !/^\d{3,20}$/.test(tgId)) {
      return NextResponse.json(
        { error: "Неверный формат Telegram ID" },
        { status: 400 }
      );
    }

    const user = await getOrCreateUserByTelegramId(tgId, {
      username: body.username?.replace(/^@/, ""),
      firstName: body.firstName,
    });

    const token = signToken({ tgId: user.telegramId }, 60 * 60 * 24 * 30);
    const isHttps =
      req.headers.get("x-forwarded-proto") === "https" ||
      req.url.startsWith("https://");

    const res = NextResponse.json({ ok: true, user, sessionToken: token });
    res.cookies.set("tg_session", token, {
      path: "/",
      httpOnly: true,
      sameSite: isHttps ? "none" : "lax",
      secure: isHttps,
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (error) {
    console.error("Switch user error:", error);
    return NextResponse.json(
      { error: "Ошибка переключения аккаунта" },
      { status: 500 }
    );
  }
}
