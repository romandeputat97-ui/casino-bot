import { NextResponse } from "next/server";
import {
  getActiveTelegramConfig,
  getOrCreateUserByTelegramId,
} from "@/lib/casino-engine";
import { verifyTelegramInitData } from "@/lib/telegram";
import { signToken } from "@/lib/security";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      initData?: string;
      refCode?: string;
    };
    const initData = (body.initData || "").trim();
    if (!initData) {
      return NextResponse.json(
        { error: "Отсутствует Telegram initData" },
        { status: 400 }
      );
    }

    const tgConfig = await getActiveTelegramConfig();
    const botToken = tgConfig.botToken;
    const tgUser = verifyTelegramInitData(initData, botToken);
    if (!tgUser?.id) {
      return NextResponse.json(
        { error: "Подпись Telegram Mini App не прошла проверку" },
        { status: 401 }
      );
    }

    let startParam = body.refCode || null;
    if (!startParam) {
      try {
        startParam = new URLSearchParams(initData).get("start_param");
      } catch {
        // ignore
      }
    }

    const user = await getOrCreateUserByTelegramId(String(tgUser.id), {
      username: tgUser.username || `tg_${tgUser.id}`,
      firstName: tgUser.first_name || "Telegram User",
      refCode: startParam,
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
    console.error("Telegram auth error:", error);
    return NextResponse.json(
      { error: "Ошибка авторизации Telegram" },
      { status: 500 }
    );
  }
}
