import { NextResponse } from "next/server";
import { db } from "@/db";
import { casePromoCodes, cases } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { isAdminAuthorized } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
    }
    const rows = await db
      .select({
        id: casePromoCodes.id,
        code: casePromoCodes.code,
        caseId: casePromoCodes.caseId,
        discountPercent: casePromoCodes.discountPercent,
        maxUses: casePromoCodes.maxUses,
        usedCount: casePromoCodes.usedCount,
        targetUsername: casePromoCodes.targetUsername,
        isActive: casePromoCodes.isActive,
        createdAt: casePromoCodes.createdAt,
        caseName: cases.name,
        casePriceStars: cases.priceStars,
      })
      .from(casePromoCodes)
      .innerJoin(cases, eq(casePromoCodes.caseId, cases.id))
      .orderBy(desc(casePromoCodes.createdAt));

    return NextResponse.json({ promos: rows });
  } catch (error) {
    console.error("List promos error:", error);
    return NextResponse.json(
      { error: "Не удалось загрузить промокоды" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
    }

    const body = (await req.json()) as {
      code?: string;
      caseId?: number;
      discountPercent?: number;
      maxUses?: number;
      targetUsername?: string;
    };

    const caseId = Number(body.caseId);
    if (!caseId) {
      return NextResponse.json({ error: "Выберите кейс" }, { status: 400 });
    }

    const [targetCase] = await db
      .select()
      .from(cases)
      .where(eq(cases.id, caseId));
    if (!targetCase) {
      return NextResponse.json({ error: "Кейс не найден" }, { status: 404 });
    }

    const rawCode = (body.code || "").trim().toUpperCase();
    const generatedCode =
      rawCode ||
      `${targetCase.badge.replace(/[^A-Z0-9]/gi, "").slice(0, 4) || "STAR"}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;

    if (!/^[A-Z0-9_-]{3,24}$/.test(generatedCode)) {
      return NextResponse.json(
        { error: "Код должен содержать 3–24 символа (A-Z, 0-9, -, _)" },
        { status: 400 }
      );
    }

    const discountPercent = Math.max(
      5,
      Math.min(100, Math.round(Number(body.discountPercent ?? 100)))
    );
    const maxUses = Math.max(
      1,
      Math.min(10000, Math.round(Number(body.maxUses ?? 1)))
    );
    const targetUsername = body.targetUsername
      ? body.targetUsername.replace(/^@/, "").trim() || null
      : null;

    const [created] = await db
      .insert(casePromoCodes)
      .values({
        code: generatedCode,
        caseId: targetCase.id,
        discountPercent,
        maxUses,
        usedCount: 0,
        targetUsername,
        isActive: true,
      })
      .returning();

    return NextResponse.json({ ok: true, promo: created });
  } catch (error) {
    const msg =
      error instanceof Error && error.message.includes("unique")
        ? "Такой промокод уже существует"
        : "Не удалось создать промокод";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    if (!(await isAdminAuthorized())) {
      return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
    }
    const body = (await req.json()) as { id?: number };
    const id = Number(body.id);
    if (!id) {
      return NextResponse.json({ error: "Не указан ID" }, { status: 400 });
    }
    await db.delete(casePromoCodes).where(eq(casePromoCodes.id, id));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Ошибка удаления промокода" },
      { status: 500 }
    );
  }
}
