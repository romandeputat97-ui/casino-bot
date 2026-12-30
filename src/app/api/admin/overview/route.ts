import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  casePromoCodes,
  cases,
  gameLogs,
  gifts,
  nftDeposits,
  userInventory,
  users,
} from "@/db/schema";
import { asc, desc, eq } from "drizzle-orm";
import { isAdminAuthorized } from "@/lib/admin-auth";
import {
  getActiveTelegramConfig,
  getGlobalSettings,
  getHouseProfitStats,
} from "@/lib/casino-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const authorized = await isAdminAuthorized();
    if (!authorized) {
      return NextResponse.json({ authorized: false }, { status: 401 });
    }

    const settings = await getGlobalSettings();
    const houseStats = await getHouseProfitStats();
    const tgConfig = await getActiveTelegramConfig();

    const allUsers = await db
      .select()
      .from(users)
      .orderBy(desc(users.totalWageredStars), asc(users.id));

    const allGifts = await db
      .select()
      .from(gifts)
      .orderBy(asc(gifts.starValue));

    const logs = await db
      .select({
        id: gameLogs.id,
        userId: gameLogs.userId,
        mode: gameLogs.mode,
        wagerStars: gameLogs.wagerStars,
        payoutStars: gameLogs.payoutStars,
        isWin: gameLogs.isWin,
        rigApplied: gameLogs.rigApplied,
        details: gameLogs.details,
        createdAt: gameLogs.createdAt,
        username: users.username,
        firstName: users.firstName,
      })
      .from(gameLogs)
      .innerJoin(users, eq(gameLogs.userId, users.id))
      .orderBy(desc(gameLogs.createdAt))
      .limit(40);

    return NextResponse.json({
      authorized: true,
      houseStats,
      settings: {
        houseEdgePercent: settings.houseEdgePercent,
        baseNftDropChance: settings.baseNftDropChance,
        wheel1in3Chance: settings.wheel1in3Chance,
        wheel1in3Multiplier: settings.wheel1in3Multiplier,
        upgradeHouseEdge: settings.upgradeHouseEdge,
        chickenHouseEdge: settings.chickenHouseEdge,
        crashHouseEdge: settings.crashHouseEdge,
        minesHouseEdge: settings.minesHouseEdge,
        winEveryNTurns: settings.winEveryNTurns,
        maxCashoutPercentOfDeposit: settings.maxCashoutPercentOfDeposit,
        strictProfitGuard: settings.strictProfitGuard,
        botUsername: settings.botUsername,
      },
      users: allUsers,
      gifts: allGifts,
      logs,
      nftDeposits: await db
        .select({
          id: nftDeposits.id,
          userId: nftDeposits.userId,
          giftId: nftDeposits.giftId,
          giftNumber: nftDeposits.giftNumber,
          senderUsername: nftDeposits.senderUsername,
          creditMode: nftDeposits.creditMode,
          creditedStars: nftDeposits.creditedStars,
          transferCode: nftDeposits.transferCode,
          status: nftDeposits.status,
          createdAt: nftDeposits.createdAt,
          username: users.username,
          giftName: gifts.name,
          giftEmoji: gifts.emoji,
          floorTon: gifts.floorTon,
        })
        .from(nftDeposits)
        .innerJoin(users, eq(nftDeposits.userId, users.id))
        .innerJoin(gifts, eq(nftDeposits.giftId, gifts.id))
        .orderBy(desc(nftDeposits.createdAt))
        .limit(30),
      withdrawals: await db
        .select({
          id: userInventory.id,
          withdrawTarget: userInventory.withdrawTarget,
          acquiredStarsValue: userInventory.acquiredStarsValue,
          createdAt: userInventory.createdAt,
          username: users.username,
          firstName: users.firstName,
          giftName: gifts.name,
          giftSlug: gifts.slug,
          giftIsNft: gifts.isNft,
          giftFloorTon: gifts.floorTon,
        })
        .from(userInventory)
        .innerJoin(users, eq(userInventory.userId, users.id))
        .innerJoin(gifts, eq(userInventory.giftId, gifts.id))
        .where(eq(userInventory.status, "withdrawn"))
        .orderBy(desc(userInventory.createdAt))
        .limit(40),
      cases: await db
        .select({
          id: cases.id,
          name: cases.name,
          priceStars: cases.priceStars,
          badge: cases.badge,
        })
        .from(cases)
        .orderBy(asc(cases.sortOrder)),
      promos: await db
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
        .orderBy(desc(casePromoCodes.createdAt)),
      telegramLiveMode: tgConfig.isLive,
      adminTelegramId: tgConfig.adminChatId || "",
    });
  } catch (error) {
    console.error("Admin overview error:", error);
    return NextResponse.json(
      { error: "Не удалось загрузить админ-панель" },
      { status: 500 }
    );
  }
}
