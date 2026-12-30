import { NextResponse } from "next/server";
import { playGiftUpgrade } from "@/lib/casino-engine";
import { resolveCurrentUser } from "@/lib/request-user";

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const body = (await req.json()) as {
      inventoryId?: number;
      stakeStars?: number;
      targetGiftId?: number;
    };

    const targetGiftId = Number(body.targetGiftId);
    const inventoryId = body.inventoryId ? Number(body.inventoryId) : undefined;
    const stakeStars = body.stakeStars ? Number(body.stakeStars) : undefined;

    if (!targetGiftId || (!inventoryId && !stakeStars)) {
      return NextResponse.json(
        { error: "Выберите подарок или сумму звёзд и целевой подарок" },
        { status: 400 }
      );
    }

    const result = await playGiftUpgrade({
      userId: user.id,
      targetGiftId,
      inventoryId,
      stakeStars,
    });
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка апгрейда";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
