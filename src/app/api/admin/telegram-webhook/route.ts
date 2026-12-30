import { NextResponse } from "next/server";
import { isAdminAuthorized } from "@/lib/admin-auth";
import { getActiveTelegramConfig } from "@/lib/casino-engine";
import { setTelegramWebhook } from "@/lib/telegram";

export async function POST(req: Request) {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
    }

    const tgConfig = await getActiveTelegramConfig();
    if (!tgConfig.botToken) {
      return NextResponse.json(
        {
          error:
            "Сначала вставьте токен бота от @BotFather и нажмите «Подключить в 1 клик»",
        },
        { status: 400 }
      );
    }

    const body = (await req.json()) as { webhookUrl?: string };
    const webhookUrl = (body.webhookUrl || "").trim();
    if (!webhookUrl.startsWith("https://")) {
      return NextResponse.json(
        { error: "Webhook URL должен начинаться с https://" },
        { status: 400 }
      );
    }

    const result = await setTelegramWebhook(
      tgConfig.botToken,
      webhookUrl,
      tgConfig.webhookSecret
    );
    return NextResponse.json(result);
  } catch (error) {
    console.error("Webhook setup error:", error);
    return NextResponse.json(
      { error: "Не удалось установить Telegram Webhook" },
      { status: 500 }
    );
  }
}
