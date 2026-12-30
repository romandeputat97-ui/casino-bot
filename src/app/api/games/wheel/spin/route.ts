import { NextResponse } from "next/server";
import { playWheel1in3 } from "@/lib/casino-engine";
import { resolveCurrentUser } from "@/lib/request-user";

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const body = (await req.json()) as {
      wagerStars?: number;
      chosenSector?: number;
    };

    const wagerStars = Math.round(Number(body.wagerStars));
    const chosenSector = Number(body.chosenSector);

    const result = await playWheel1in3(user.id, wagerStars, chosenSector);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка игры 1 к 3";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
