import { NextResponse } from "next/server";
import { revealMinesCell } from "@/lib/casino-engine";
import { resolveCurrentUser } from "@/lib/request-user";

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const body = (await req.json()) as {
      gameId?: number;
      cellIndex?: number;
    };
    const gameId = Number(body.gameId);
    const cellIndex = Number(body.cellIndex);
    if (!gameId || !Number.isFinite(cellIndex)) {
      return NextResponse.json({ error: "Неверные параметры" }, { status: 400 });
    }
    const result = await revealMinesCell(user.id, gameId, cellIndex);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка открытия клетки";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
