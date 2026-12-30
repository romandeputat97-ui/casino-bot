import { NextResponse } from "next/server";
import { isAdminAuthorized } from "@/lib/admin-auth";
import { resolveNftDeposit } from "@/lib/casino-engine";

export async function POST(req: Request) {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
    }

    const body = (await req.json()) as {
      depositId?: number;
      action?: "approve" | "reject";
    };

    const depositId = Number(body.depositId);
    const action = body.action;
    if (!depositId || (action !== "approve" && action !== "reject")) {
      return NextResponse.json({ error: "Неверные параметры" }, { status: 400 });
    }

    const result = await resolveNftDeposit(depositId, action);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ошибка обработки NFT депозита";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
