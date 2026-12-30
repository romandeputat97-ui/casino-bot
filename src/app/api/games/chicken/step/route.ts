import { NextResponse } from "next/server";
import { stepChickenGame } from "@/lib/casino-engine";
import { resolveCurrentUser } from "@/lib/request-user";

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const body = (await req.json()) as { gameId?: number };
    const gameId = Number(body.gameId);

    if (!gameId) {
      return NextResponse.json({ error: "Не указан ID игры" }, { status: 400 });
    }

    const result = await stepChickenGame(user.id, gameId);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка прыжка на полосу";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
