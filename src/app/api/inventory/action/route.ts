import { NextResponse } from "next/server";
import { db } from "@/db";
import { gifts, starTransactions, userInventory, users } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { resolveCurrentUser } from "@/lib/request-user";
import { notifyTelegramGiftTransfer } from "@/lib/telegram";
import { getActiveTelegramConfig } from "@/lib/casino-engine";

const WITHDRAW_FEE_STARS = 25;

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const body = (await req.json()) as {
      inventoryId?: number;
      action?: "sell" | "withdraw";
      targetUsername?: string;
    };

    const inventoryId = Number(body.inventoryId);
    if (!inventoryId || !body.action) {
      return NextResponse.json({ error: "Неверный запрос" }, { status: 400 });
    }

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`);
      await tx.execute(
        sql`SELECT id FROM user_inventory WHERE id = ${inventoryId} FOR UPDATE`
      );
      const [row] = await tx
        .select({
          inv: userInventory,
          gift: gifts,
        })
        .from(userInventory)
        .innerJoin(gifts, eq(userInventory.giftId, gifts.id))
        .where(eq(userInventory.id, inventoryId));

      if (!row || row.inv.userId !== user.id) {
        throw new Error("Подарок не найден");
      }
      if (row.inv.status !== "held") {
        throw new Error("Подарок уже продан или передан");
      }

      if (body.action === "sell") {
        const sellStars = Math.max(1, Math.round(row.gift.starValue * 0.9));
        const [freshUser] = await tx
          .select()
          .from(users)
          .where(eq(users.id, user.id));
        const nextBalance = (freshUser?.starsBalance ?? 0) + sellStars;

        await tx
          .update(userInventory)
          .set({ status: "sold" })
          .where(eq(userInventory.id, row.inv.id));

        await tx
          .update(users)
          .set({ starsBalance: nextBalance })
          .where(eq(users.id, user.id));

        await tx.insert(starTransactions).values({
          userId: user.id,
          amountStars: sellStars,
          type: "sell_gift",
          status: "completed",
          invoicePayload: `sell:${row.gift.slug}`,
        });

        return {
          ok: true,
          action: "sell" as const,
          creditedStars: sellStars,
          newBalance: nextBalance,
        };
      }

      if (body.action === "withdraw") {
        const target = (body.targetUsername || user.username)
          .replace(/^@/, "")
          .trim();
        if (!target || !/^[a-zA-Z0-9_]{3,32}$/.test(target)) {
          throw new Error("Укажите корректный @username получателя в Telegram");
        }

        const [freshUser] = await tx
          .select()
          .from(users)
          .where(eq(users.id, user.id));
        if (!freshUser) {
          throw new Error("Пользователь не найден");
        }

        if (freshUser.starsBalance < WITHDRAW_FEE_STARS) {
          throw new Error(
            `Для вывода и передачи подарка нужно ${WITHDRAW_FEE_STARS} ⭐ на балансе`
          );
        }

        const nextBalance = freshUser.starsBalance - WITHDRAW_FEE_STARS;

        await tx
          .update(userInventory)
          .set({
            status: "withdrawn",
            withdrawTarget: `@${target}`,
          })
          .where(eq(userInventory.id, row.inv.id));

        await tx
          .update(users)
          .set({
            starsBalance: nextBalance,
            totalWithdrawnStars:
              freshUser.totalWithdrawnStars + row.gift.starValue,
          })
          .where(eq(users.id, user.id));

        await tx.insert(starTransactions).values({
          userId: user.id,
          amountStars: -WITHDRAW_FEE_STARS,
          type: "withdraw_fee",
          status: "completed",
          invoicePayload: `withdraw:${row.gift.slug}:@${target}`,
        });

        // Look up recipient Telegram ID if registered in DB so bot can ping them
        const [recipient] = await tx
          .select({ telegramId: users.telegramId })
          .from(users)
          .where(eq(users.username, target));

        return {
          ok: true,
          action: "withdraw" as const,
          target: `@${target}`,
          targetClean: target,
          giftName: row.gift.name,
          giftEmoji: row.gift.emoji,
          feeStars: WITHDRAW_FEE_STARS,
          newBalance: nextBalance,
          recipientTelegramId: recipient?.telegramId ?? null,
        };
      }

      throw new Error("Неизвестное действие");
    });

    const tgConfig = await getActiveTelegramConfig();
    if (result.action === "withdraw" && tgConfig.botToken) {
      const botToken = tgConfig.botToken;
      if (result.recipientTelegramId && /^\d+$/.test(result.recipientTelegramId)) {
        await notifyTelegramGiftTransfer({
          botToken,
          chatId: result.recipientTelegramId,
          giftName: result.giftName,
          giftEmoji: result.giftEmoji,
          targetUsername: result.targetClean,
          fromUsername: user.username,
        });
      }
      if (tgConfig.adminChatId) {
        await notifyTelegramGiftTransfer({
          botToken,
          chatId: tgConfig.adminChatId,
          giftName: result.giftName,
          giftEmoji: result.giftEmoji,
          targetUsername: result.targetClean,
          fromUsername: user.username,
        });
      }
    }

    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка операции с инвентарём";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
