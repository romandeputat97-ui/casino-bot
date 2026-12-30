import { NextResponse } from "next/server";
import { startChickenGame } from "@/lib/casino-engine";
import { resolveCurrentUser } from "@/lib/request-user";

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const body = (await req.json()) as {
      wagerStars?: number;
      difficulty?: "easy" | "medium" | "hard";
    };
    const wagerStars = Math.round(Number(body.wagerStars));
    const difficulty = body.difficulty || "medium";

    const game = await startChickenGame(user.id, wagerStars, difficulty);
    return NextResponse.json({ game });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка старта игры Цыплёнок";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
