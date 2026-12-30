import { NextResponse } from "next/server";
import {
  createNftDepositRequest,
  getActiveTelegramConfig,
  getGlobalSettings,
  resolveNftDeposit,
} from "@/lib/casino-engine";
import { resolveCurrentUser } from "@/lib/request-user";
import { db } from "@/db";
import { gifts, nftDeposits } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

export async function GET() {
  try {
    const user = await resolveCurrentUser();
    const rows = await db
      .select({
        deposit: nftDeposits,
        gift: gifts,
      })
      .from(nftDeposits)
      .innerJoin(gifts, eq(nftDeposits.giftId, gifts.id))
      .where(eq(nftDeposits.userId, user.id))
      .orderBy(desc(nftDeposits.createdAt))
      .limit(10);

    return NextResponse.json({
      deposits: rows.map((r) => ({
        ...r.deposit,
        gift: r.gift,
      })),
    });
  } catch (error) {
    console.error("Get NFT deposits error:", error);
    return NextResponse.json(
      { error: "Не удалось загрузить историю NFT депозитов" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const settings = await getGlobalSettings();
    const tgConfig = await getActiveTelegramConfig();
    const body = (await req.json()) as {
      action?: "create" | "confirm_sandbox";
      giftId?: number;
      giftNumber?: string;
      senderUsername?: string;
      creditMode?: "stars" | "inventory";
      depositId?: number;
    };

    if (body.action === "confirm_sandbox") {
      if (tgConfig.isLive) {
        return NextResponse.json(
          {
            error:
              "В боевом режиме NFT-пополнение подтверждается администратором или ботом после получения подарка",
          },
          { status: 403 }
        );
      }
      const depositId = Number(body.depositId);
      if (!depositId) {
        return NextResponse.json({ error: "Не указан ID заявки" }, { status: 400 });
      }
      const [dep] = await db
        .select()
        .from(nftDeposits)
        .where(eq(nftDeposits.id, depositId));
      if (!dep || dep.userId !== user.id) {
        return NextResponse.json({ error: "Заявка не найдена" }, { status: 404 });
      }
      const res = await resolveNftDeposit(depositId, "approve");
      return NextResponse.json(res);
    }

    const giftId = Number(body.giftId);
    const senderUsername = (body.senderUsername || user.username).trim();
    const creditMode =
      body.creditMode === "inventory" ? "inventory" : "stars";

    if (!giftId || !senderUsername) {
      return NextResponse.json(
        { error: "Выберите NFT-подарок и укажите ваш @username" },
        { status: 400 }
      );
    }

    const created = await createNftDepositRequest({
      userId: user.id,
      giftId,
      giftNumber: body.giftNumber,
      senderUsername,
      creditMode,
    });

    return NextResponse.json({
      ok: true,
      deposit: created.deposit,
      gift: created.gift,
      receiverBot: settings.botUsername,
      sandboxMode: !tgConfig.isLive,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка пополнения NFT";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
