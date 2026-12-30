import { NextResponse } from "next/server";
import { db } from "@/db";
import { globalSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { isAdminAuthorized } from "@/lib/admin-auth";

export async function POST(req: Request) {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
    }

    const body = (await req.json()) as {
      houseEdgePercent?: number;
      baseNftDropChance?: number;
      wheel1in3Chance?: number;
      wheel1in3Multiplier?: number;
      upgradeHouseEdge?: number;
      chickenHouseEdge?: number;
      crashHouseEdge?: number;
      minesHouseEdge?: number;
      winEveryNTurns?: number;
      maxCashoutPercentOfDeposit?: number;
      strictProfitGuard?: boolean;
      botUsername?: string;
      newAdminPin?: string;
    };

    const updatePayload: Partial<typeof globalSettings.$inferInsert> = {};

    if (body.houseEdgePercent !== undefined) {
      updatePayload.houseEdgePercent = Math.max(
        5,
        Math.min(90, Math.round(body.houseEdgePercent))
      );
    }
    if (body.baseNftDropChance !== undefined) {
      updatePayload.baseNftDropChance = Math.max(
        1,
        Math.min(50, Math.round(body.baseNftDropChance))
      );
    }
    if (body.wheel1in3Chance !== undefined) {
      updatePayload.wheel1in3Chance = Math.max(
        1,
        Math.min(32, Math.round(body.wheel1in3Chance))
      );
    }
    if (body.wheel1in3Multiplier !== undefined) {
      updatePayload.wheel1in3Multiplier = Math.max(
        120,
        Math.min(300, Math.round(body.wheel1in3Multiplier))
      );
    }
    if (body.upgradeHouseEdge !== undefined) {
      updatePayload.upgradeHouseEdge = Math.max(
        5,
        Math.min(85, Math.round(body.upgradeHouseEdge))
      );
    }
    if (body.chickenHouseEdge !== undefined) {
      updatePayload.chickenHouseEdge = Math.max(
        10,
        Math.min(85, Math.round(body.chickenHouseEdge))
      );
    }
    if (body.crashHouseEdge !== undefined) {
      updatePayload.crashHouseEdge = Math.max(
        10,
        Math.min(85, Math.round(body.crashHouseEdge))
      );
    }
    if (body.minesHouseEdge !== undefined) {
      updatePayload.minesHouseEdge = Math.max(
        10,
        Math.min(85, Math.round(body.minesHouseEdge))
      );
    }
    if (body.winEveryNTurns !== undefined) {
      updatePayload.winEveryNTurns = Math.max(
        0,
        Math.min(20, Math.round(body.winEveryNTurns))
      );
    }
    if (body.maxCashoutPercentOfDeposit !== undefined) {
      updatePayload.maxCashoutPercentOfDeposit = Math.max(
        0,
        Math.min(200, Math.round(body.maxCashoutPercentOfDeposit))
      );
    }
    if (body.strictProfitGuard !== undefined) {
      updatePayload.strictProfitGuard = Boolean(body.strictProfitGuard);
    }
    if (body.botUsername) {
      updatePayload.botUsername = body.botUsername.replace(/^@/, "").trim();
    }
    if (body.newAdminPin && body.newAdminPin.trim().length >= 4) {
      updatePayload.adminPin = body.newAdminPin.trim();
    }

    const [updated] = await db
      .update(globalSettings)
      .set(updatePayload)
      .where(eq(globalSettings.id, 1))
      .returning();

    let newToken: string | undefined;
    if (updatePayload.adminPin) {
      const { signToken } = await import("@/lib/security");
      newToken = signToken(
        { role: "admin", pinVer: updatePayload.adminPin },
        60 * 60 * 24 * 7
      );
    }

    const res = NextResponse.json({
      ok: true,
      settings: updated,
      ...(newToken ? { token: newToken } : {}),
    });
    if (newToken) {
      const isHttps =
        req.headers.get("x-forwarded-proto") === "https" ||
        req.url.startsWith("https://");
      res.cookies.set("casino_admin_session", newToken, {
        path: "/",
        httpOnly: true,
        sameSite: isHttps ? "none" : "lax",
        secure: isHttps,
        maxAge: 60 * 60 * 24 * 7,
      });
    }
    return res;
  } catch (error) {
    console.error("Update settings error:", error);
    return NextResponse.json(
      { error: "Не удалось сохранить настройки" },
      { status: 500 }
    );
  }
}
