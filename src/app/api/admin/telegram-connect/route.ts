import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { globalSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { isAdminAuthorized } from "@/lib/admin-auth";
import { getActiveTelegramConfig } from "@/lib/casino-engine";
import {
  getTelegramBotInfo,
  getTelegramWebhookInfo,
  setTelegramChatMenuButton,
  setTelegramWebhook,
} from "@/lib/telegram";

function upsertEnvKeys(updates: Record<string, string>) {
  try {
    const envPath = path.join(process.cwd(), ".env");
    let content = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
    const lines = content ? content.split(/\r?\n/) : [];

    for (const [k, v] of Object.entries(updates)) {
      const idx = lines.findIndex((l) => l.startsWith(`${k}=`));
      if (idx >= 0) {
        lines[idx] = `${k}=${v}`;
      } else {
        lines.push(`${k}=${v}`);
      }
      process.env[k] = v;
    }
    fs.writeFileSync(envPath, lines.filter(Boolean).join("\n") + "\n", "utf8");
  } catch {
    // Non-fatal on read-only serverless filesystems; DB still holds config
  }
}

export async function POST(req: Request) {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
    }

    const body = (await req.json()) as {
      action?: "connect" | "disconnect" | "check";
      botToken?: string;
      adminTelegramId?: string;
      webAppUrl?: string;
    };

    const action = body.action || "connect";
    const currentConfig = await getActiveTelegramConfig();

    if (action === "disconnect") {
      await db
        .update(globalSettings)
        .set({ botToken: null })
        .where(eq(globalSettings.id, 1));
      return NextResponse.json({ ok: true, disconnected: true });
    }

    if (action === "check") {
      if (!currentConfig.botToken) {
        return NextResponse.json({ connected: false });
      }
      const [me, wh] = await Promise.all([
        getTelegramBotInfo(currentConfig.botToken),
        getTelegramWebhookInfo(currentConfig.botToken),
      ]);
      return NextResponse.json({
        connected: Boolean(me.ok),
        botUsername: me.result?.username || currentConfig.botUsername,
        webhook: wh.result || null,
      });
    }

    const token = (body.botToken || currentConfig.botToken || "").trim();
    if (!token || !token.includes(":")) {
      return NextResponse.json(
        {
          error:
            "Вставьте корректный токен бота от @BotFather (формат: 123456:ABC...)",
        },
        { status: 400 }
      );
    }

    // 1. Verify bot token with Telegram API getMe
    const me = await getTelegramBotInfo(token);
    if (!me.ok || !me.result?.username) {
      return NextResponse.json(
        {
          error:
            me.description ||
            "Telegram отклонил этот токен. Проверьте, что скопировали токен целиком из @BotFather.",
        },
        { status: 400 }
      );
    }

    const detectedUsername = me.result.username;
    const webhookSecret =
      currentConfig.webhookSecret || crypto.randomBytes(24).toString("hex");
    const adminTelegramId =
      body.adminTelegramId !== undefined
        ? body.adminTelegramId.trim() || null
        : currentConfig.adminChatId || null;

    // 2. Save botToken, username, webhookSecret, adminTelegramId in PostgreSQL & .env
    await db
      .update(globalSettings)
      .set({
        botToken: token,
        botUsername: detectedUsername,
        webhookSecret,
        adminTelegramId,
      })
      .where(eq(globalSettings.id, 1));

    upsertEnvKeys({
      TELEGRAM_BOT_TOKEN: token,
      TELEGRAM_WEBHOOK_SECRET: webhookSecret,
      ...(adminTelegramId ? { TELEGRAM_ADMIN_CHAT_ID: adminTelegramId } : {}),
    });

    // 3. Determine HTTPS URL and automatically configure Telegram Menu Button + Webhook
    const rawOrigin =
      (body.webAppUrl || "").trim() ||
      process.env.NEXT_PUBLIC_APP_URL ||
      req.headers.get("origin") ||
      `https://${req.headers.get("host") || ""}`;

    let menuButtonOk = false;
    let webhookOk = false;
    let telegramNote = "";

    if (rawOrigin.startsWith("https://")) {
      const cleanOrigin = rawOrigin.replace(/\/+$/, "");
      upsertEnvKeys({ NEXT_PUBLIC_APP_URL: cleanOrigin });

      const [menuRes, whRes] = await Promise.all([
        setTelegramChatMenuButton(token, cleanOrigin, "💎 Открыть XENONDROP"),
        setTelegramWebhook(
          token,
          `${cleanOrigin}/api/telegram/webhook`,
          webhookSecret
        ),
      ]);
      menuButtonOk = Boolean(menuRes?.ok);
      webhookOk = Boolean(whRes?.ok);
      if (!whRes?.ok) {
        telegramNote = whRes?.description || "";
      }
    } else {
      telegramNote =
        "Бот сохранён! Для кнопки меню и Webhook откройте сайт по https:// адресу.";
    }

    return NextResponse.json({
      ok: true,
      botUsername: detectedUsername,
      menuButtonOk,
      webhookOk,
      webAppUrl: rawOrigin,
      note: telegramNote,
    });
  } catch (error) {
    console.error("Telegram 1-click connect error:", error);
    return NextResponse.json(
      { error: "Ошибка подключения Telegram-бота" },
      { status: 500 }
    );
  }
}
