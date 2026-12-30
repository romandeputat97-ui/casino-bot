import { NextResponse } from "next/server";
import { db } from "@/db";
import { starTransactions, users } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { resolveCurrentUser } from "@/lib/request-user";
import {
  creditReferralBonusForDeposit,
  getActiveTelegramConfig,
} from "@/lib/casino-engine";

export async function POST(req: Request) {
  try {
    const tgConfig = await getActiveTelegramConfig();
    if (tgConfig.isLive) {
      return NextResponse.json(
        {
          error:
            "В боевом режиме пополнение подтверждается только через Telegram Stars webhook",
        },
        { status: 403 }
      );
    }

    const user = await resolveCurrentUser();
    const body = (await req.json()) as { transactionId?: number };
    const transactionId = Number(body.transactionId);

    if (!transactionId) {
      return NextResponse.json(
        { error: "Не указан ID транзакции" },
        { status: 400 }
      );
    }

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`);
      await tx.execute(
        sql`SELECT id FROM star_transactions WHERE id = ${transactionId} FOR UPDATE`
      );
      const [txRow] = await tx
        .select()
        .from(starTransactions)
        .where(eq(starTransactions.id, transactionId));

      if (!txRow || txRow.userId !== user.id) {
        throw new Error("Счёт не найден");
      }
      if (txRow.status !== "pending") {
        throw new Error("Счёт уже оплачен или отменён");
      }

      const [freshUser] = await tx
        .select()
        .from(users)
        .where(eq(users.id, user.id));

      const nextBalance = (freshUser?.starsBalance ?? 0) + txRow.amountStars;
      const nextDeposited =
        (freshUser?.totalDepositedStars ?? 0) + txRow.amountStars;

      await tx
        .update(starTransactions)
        .set({
          status: "completed",
          telegramChargeId: `xtr_sandbox_${txRow.id}`,
        })
        .where(eq(starTransactions.id, txRow.id));

      await tx
        .update(users)
        .set({
          starsBalance: nextBalance,
          totalDepositedStars: nextDeposited,
        })
        .where(eq(users.id, user.id));

      if (freshUser) {
        await creditReferralBonusForDeposit(tx, freshUser, txRow.amountStars);
      }

      return {
        ok: true,
        amountStars: txRow.amountStars,
        newBalance: nextBalance,
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка подтверждения Stars";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
