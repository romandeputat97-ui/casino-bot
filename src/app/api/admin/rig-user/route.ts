import { NextResponse } from "next/server";
import { db } from "@/db";
import { starTransactions, users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { isAdminAuthorized } from "@/lib/admin-auth";

export async function POST(req: Request) {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
    }

    const body = (await req.json()) as {
      userId: number;
      rigMode?: "default" | "always_lose" | "always_win" | "custom_chance";
      customWinChance?: number | null;
      forcedGiftId?: number | null;
      forcedSpinsLeft?: number;
      grantStarsDelta?: number;
    };

    const userId = Number(body.userId);
    if (!userId) {
      return NextResponse.json({ error: "Не указан пользователь" }, { status: 400 });
    }

    const [existing] = await db.select().from(users).where(eq(users.id, userId));
    if (!existing) {
      return NextResponse.json({ error: "Пользователь не найден" }, { status: 404 });
    }

    const grantDelta = Math.round(Number(body.grantStarsDelta || 0));
    const nextBalance = Math.max(0, existing.starsBalance + grantDelta);

    const [updated] = await db
      .update(users)
      .set({
        rigMode: body.rigMode ?? existing.rigMode,
        customWinChance:
          body.customWinChance !== undefined
            ? body.customWinChance
            : existing.customWinChance,
        forcedGiftId:
          body.forcedGiftId !== undefined
            ? body.forcedGiftId
            : existing.forcedGiftId,
        forcedSpinsLeft:
          body.forcedSpinsLeft !== undefined
            ? Math.max(0, Math.round(body.forcedSpinsLeft))
            : existing.forcedSpinsLeft,
        starsBalance: nextBalance,
      })
      .where(eq(users.id, userId))
      .returning();

    if (grantDelta !== 0) {
      await db.insert(starTransactions).values({
        userId: existing.id,
        amountStars: grantDelta,
        type: "admin_grant",
        status: "completed",
        invoicePayload: `admin_grant:${grantDelta}`,
      });
    }

    return NextResponse.json({ ok: true, user: updated });
  } catch (error) {
    console.error("Rig user error:", error);
    return NextResponse.json(
      { error: "Не удалось обновить настройки игрока" },
      { status: 500 }
    );
  }
}
