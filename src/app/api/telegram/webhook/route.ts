import { NextResponse } from "next/server";
import { db } from "@/db";
import { starTransactions, users } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  answerPreCheckoutQuery,
  sendTelegramWebAppWelcome,
} from "@/lib/telegram";
import {
  creditReferralBonusForDeposit,
  getActiveTelegramConfig,
  getOrCreateUserByTelegramId,
} from "@/lib/casino-engine";

interface TelegramUpdate {
  pre_checkout_query?: {
    id: string;
    from: { id: number; username?: string; first_name?: string };
    currency: string;
    total_amount: number;
    invoice_payload: string;
  };
  message?: {
    chat: { id: number };
    from?: { id: number; username?: string; first_name?: string };
    text?: string;
    successful_payment?: {
      currency: string;
      total_amount: number;
      invoice_payload: string;
      telegram_payment_charge_id: string;
    };
  };
}

export async function POST(req: Request) {
  try {
    const tgConfig = await getActiveTelegramConfig();
    const webhookSecret = tgConfig.webhookSecret;
    if (webhookSecret) {
      const incomingSecret = req.headers.get("x-telegram-bot-api-secret-token");
      if (incomingSecret !== webhookSecret) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const botToken = tgConfig.botToken;
    const update = (await req.json()) as TelegramUpdate;

    // 1. Pre-checkout validation for Telegram Stars (XTR)
    if (update.pre_checkout_query && botToken) {
      const q = update.pre_checkout_query;
      const isXtr = q.currency === "XTR" && q.total_amount > 0;
      await answerPreCheckoutQuery(
        botToken,
        q.id,
        isXtr,
        isXtr ? undefined : "Принимается оплата только в Telegram Stars (XTR)"
      );
      return NextResponse.json({ ok: true });
    }

    // 2. Successful Telegram Stars payment
    if (update.message?.successful_payment) {
      const payment = update.message.successful_payment;
      if (payment.currency === "XTR") {
        const tgUser = update.message.from;
        await db.transaction(async (tx) => {
          const [existingTx] = await tx
            .select()
            .from(starTransactions)
            .where(eq(starTransactions.invoicePayload, payment.invoice_payload));

          if (existingTx && existingTx.status === "pending") {
            const [u] = await tx
              .select()
              .from(users)
              .where(eq(users.id, existingTx.userId));
            if (u) {
              await tx
                .update(starTransactions)
                .set({
                  status: "completed",
                  telegramChargeId: payment.telegram_payment_charge_id,
                })
                .where(eq(starTransactions.id, existingTx.id));
              await tx
                .update(users)
                .set({
                  starsBalance: u.starsBalance + payment.total_amount,
                  totalDepositedStars:
                    u.totalDepositedStars + payment.total_amount,
                })
                .where(eq(users.id, u.id));
              await creditReferralBonusForDeposit(tx, u, payment.total_amount);
            }
          } else if (!existingTx && tgUser?.id) {
            const u = await getOrCreateUserByTelegramId(String(tgUser.id), {
              username: tgUser.username,
              firstName: tgUser.first_name,
            });
            await tx.insert(starTransactions).values({
              userId: u.id,
              amountStars: payment.total_amount,
              type: "deposit_xtr",
              status: "completed",
              telegramChargeId: payment.telegram_payment_charge_id,
              invoicePayload: payment.invoice_payload,
            });
            await tx
              .update(users)
              .set({
                starsBalance: u.starsBalance + payment.total_amount,
                totalDepositedStars:
                  u.totalDepositedStars + payment.total_amount,
              })
              .where(eq(users.id, u.id));
            await creditReferralBonusForDeposit(tx, u, payment.total_amount);
          }
        });
      }
      return NextResponse.json({ ok: true });
    }

    // 3. /start command -> capture optional referral code + send WebApp launch button
    if (update.message?.text?.startsWith("/start") && botToken) {
      const from = update.message.from;
      const startParam = update.message.text.split(/\s+/)[1] || null;
      if (from?.id) {
        await getOrCreateUserByTelegramId(String(from.id), {
          username: from.username,
          firstName: from.first_name,
          refCode: startParam,
        });
      }
      const origin =
        process.env.NEXT_PUBLIC_APP_URL ||
        req.headers.get("origin") ||
        `https://${req.headers.get("host") || "localhost:3000"}`;
      await sendTelegramWebAppWelcome(
        botToken,
        update.message.chat.id,
        origin
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Telegram webhook error:", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
