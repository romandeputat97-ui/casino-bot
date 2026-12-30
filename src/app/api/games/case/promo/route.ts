import { NextResponse } from "next/server";
import { validateCasePromoCode } from "@/lib/casino-engine";
import { resolveCurrentUser } from "@/lib/request-user";

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const body = (await req.json()) as { caseId?: number; code?: string };
    const caseId = Number(body.caseId);
    const code = (body.code || "").trim();

    if (!caseId || !code) {
      return NextResponse.json(
        { error: "Укажите кейс и промокод" },
        { status: 400 }
      );
    }

    const result = await validateCasePromoCode(user.id, caseId, code);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Недействительный промокод";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
