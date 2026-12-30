import { NextResponse } from "next/server";
import { startCrashGame } from "@/lib/casino-engine";
import { resolveCurrentUser } from "@/lib/request-user";

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const body = (await req.json()) as { wagerStars?: number };
    const wagerStars = Math.round(Number(body.wagerStars));
    const result = await startCrashGame(user.id, wagerStars);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка запуска Ракеты";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
