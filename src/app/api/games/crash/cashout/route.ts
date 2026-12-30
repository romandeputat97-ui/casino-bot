import { NextResponse } from "next/server";
import { cashoutCrashGame } from "@/lib/casino-engine";
import { resolveCurrentUser } from "@/lib/request-user";

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const body = (await req.json()) as {
      gameId?: number;
      multiplierHundredths?: number;
    };
    const gameId = Number(body.gameId);
    const mult = Number(body.multiplierHundredths);
    if (!gameId || !mult) {
      return NextResponse.json({ error: "Неверные параметры" }, { status: 400 });
    }
    const result = await cashoutCrashGame(user.id, gameId, mult);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка вывода в Краше";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
