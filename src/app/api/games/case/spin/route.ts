import { NextResponse } from "next/server";
import { playCaseSpin, playMultiCaseSpin } from "@/lib/casino-engine";
import { resolveCurrentUser } from "@/lib/request-user";

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const body = (await req.json()) as {
      caseId?: number;
      promoCode?: string;
      count?: number;
    };
    const caseId = Number(body.caseId);
    const count = Math.max(1, Math.min(5, Math.round(Number(body.count || 1))));

    if (!Number.isFinite(caseId) || caseId <= 0) {
      return NextResponse.json({ error: "Неверный кейс" }, { status: 400 });
    }

    if (count > 1) {
      const multi = await playMultiCaseSpin(
        user.id,
        caseId,
        count,
        body.promoCode
      );
      return NextResponse.json(multi);
    }

    const single = await playCaseSpin(user.id, caseId, body.promoCode);
    return NextResponse.json({
      ...single,
      count: 1,
      totalSpent: single.casePrice,
      results: [
        {
          isZeroDrop: single.isZeroDrop,
          gift: single.gift,
          inventoryItemId: single.inventoryItemId,
          casePrice: single.casePrice,
          isProfitWin: single.isProfitWin,
          rigApplied: single.rigApplied,
        },
      ],
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка открытия кейса";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
