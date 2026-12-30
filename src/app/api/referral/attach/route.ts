import { NextResponse } from "next/server";
import {
  attachReferralByCode,
  getUserReferralStats,
} from "@/lib/casino-engine";
import { resolveCurrentUser } from "@/lib/request-user";

export async function POST(req: Request) {
  try {
    const user = await resolveCurrentUser();
    const body = (await req.json()) as { refCode?: string };
    const linked = await attachReferralByCode(user.id, body.refCode);
    const stats = await getUserReferralStats(user.id);
    return NextResponse.json({ ok: true, linked, referral: stats });
  } catch {
    return NextResponse.json(
      { error: "Не удалось привязать реферальный код" },
      { status: 400 }
    );
  }
}
