import { NextResponse } from "next/server";
import { startMinesGame } from "@/lib/casino-engine";
import { resolveCurrentUser } from "@/lib/request-user";

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const body = (await req.json()) as {
      wagerStars?: number;
      minesCount?: number;
    };
    const wagerStars = Math.round(Number(body.wagerStars));
    const minesCount = Math.round(Number(body.minesCount || 5));
    const game = await startMinesGame(user.id, wagerStars, minesCount);
    return NextResponse.json({ game });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка запуска Сапёра";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
