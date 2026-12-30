import { NextResponse } from "next/server";
import { db } from "@/db";
import { starTransactions } from "@/db/schema";
import { resolveCurrentUser } from "@/lib/request-user";
import { createTelegramStarsInvoiceLink } from "@/lib/telegram";
import { getActiveTelegramConfig } from "@/lib/casino-engine";

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const body = (await req.json()) as { amountStars?: number };
    const amountStars = Math.round(Number(body.amountStars));

    if (!Number.isFinite(amountStars) || amountStars < 10 || amountStars > 100000) {
      return NextResponse.json(
        { error: "Сумма должна быть от 10 до 100 000 ⭐" },
        { status: 400 }
      );
    }

    const payload = `xtr_u${user.id}_${Date.now()}_${amountStars}`;

    const [txRecord] = await db
      .insert(starTransactions)
      .values({
        userId: user.id,
        amountStars,
        type: "deposit_xtr",
        status: "pending",
        invoicePayload: payload,
      })
      .returning();

    const tgConfig = await getActiveTelegramConfig();
    const botToken = tgConfig.botToken;

    if (botToken) {
      const tgResp = await createTelegramStarsInvoiceLink({
        botToken,
        title: `Пополнение ${amountStars} ⭐`,
        description: `Зачисление ${amountStars} Telegram Stars на баланс XENONDROP`,
        payload,
        amountStars,
      });

      if (!tgResp.ok || !tgResp.result) {
        return NextResponse.json(
          {
            error:
              tgResp.description ||
              "Telegram Bot API не смог создать XTR-счёт",
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        mode: "telegram_xtr",
        invoiceUrl: tgResp.result,
        transactionId: txRecord.id,
        amountStars,
        payload,
      });
    }

    // Sandbox/Preview mode when TELEGRAM_BOT_TOKEN is not yet configured
    return NextResponse.json({
      mode: "stars_sandbox",
      transactionId: txRecord.id,
      amountStars,
      payload,
    });
  } catch (error) {
    console.error("Create invoice error:", error);
    return NextResponse.json(
      { error: "Не удалось создать счёт Telegram Stars" },
      { status: 500 }
    );
  }
}
