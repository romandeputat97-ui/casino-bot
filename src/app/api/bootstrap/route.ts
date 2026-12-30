import { NextResponse } from "next/server";
import { db } from "@/db";
import { cases, caseItems, gifts, userInventory, users } from "@/db/schema";
import { asc, desc, eq } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import {
  getActiveChickenGame,
  getActiveMinesGame,
  getActiveTelegramConfig,
  getGlobalSettings,
  getRecentWinnersFeed,
  getUserReferralStats,
} from "@/lib/casino-engine";
import { resolveCurrentUser } from "@/lib/request-user";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureSeeded();
    const user = await resolveCurrentUser({ allowGuest: true });
    const settings = await getGlobalSettings();
    const tgConfig = await getActiveTelegramConfig();

    const allCases = await db
      .select()
      .from(cases)
      .where(eq(cases.isActive, true))
      .orderBy(asc(cases.sortOrder));

    const allCaseItems = await db
      .select({
        id: caseItems.id,
        caseId: caseItems.caseId,
        weight: caseItems.weight,
        gift: gifts,
      })
      .from(caseItems)
      .innerJoin(gifts, eq(caseItems.giftId, gifts.id));

    const allGifts = await db
      .select()
      .from(gifts)
      .orderBy(asc(gifts.starValue));

    const inventory =
      user.id > 0
        ? await db
            .select({
              id: userInventory.id,
              status: userInventory.status,
              source: userInventory.source,
              withdrawTarget: userInventory.withdrawTarget,
              acquiredStarsValue: userInventory.acquiredStarsValue,
              createdAt: userInventory.createdAt,
              gift: gifts,
            })
            .from(userInventory)
            .innerJoin(gifts, eq(userInventory.giftId, gifts.id))
            .where(eq(userInventory.userId, user.id))
            .orderBy(desc(userInventory.createdAt))
        : [];

    const quickAccounts = tgConfig.isLive
      ? []
      : await db
          .select({
            id: users.id,
            telegramId: users.telegramId,
            username: users.username,
            firstName: users.firstName,
            starsBalance: users.starsBalance,
            avatarColor: users.avatarColor,
            isAdmin: users.isAdmin,
          })
          .from(users)
          .orderBy(asc(users.id))
          .limit(8);

    const feed = await getRecentWinnersFeed(16);
    const activeChickenGame =
      user.id > 0 ? await getActiveChickenGame(user.id) : null;
    const activeMinesGame =
      user.id > 0 ? await getActiveMinesGame(user.id) : null;
    const referralStats = (user.id > 0 ? await getUserReferralStats(user.id) : null) ?? {
      referralCode: `ref_${user.telegramId}`,
      referralBonusPercent: settings.referralBonusPercent,
      referralsCount: 0,
      referralEarnedStars: 0,
      invited: [],
    };

    const casesWithItems = allCases.map((c) => {
      const items = allCaseItems
        .filter((ci) => ci.caseId === c.id)
        .sort((a, b) => b.gift.starValue - a.gift.starValue);
      return {
        ...c,
        items: items.map((i) => i.gift),
      };
    });

    return NextResponse.json({
      user: {
        id: user.id,
        telegramId: user.telegramId,
        username: user.username,
        firstName: user.firstName,
        avatarColor: user.avatarColor,
        starsBalance: user.starsBalance,
        isAdmin: user.isAdmin,
      },
      cases: casesWithItems,
      gifts: allGifts,
      inventory,
      feed,
      quickAccounts,
      activeChickenGame: activeChickenGame
        ? {
            id: activeChickenGame.id,
            wagerStars: activeChickenGame.wagerStars,
            difficulty: activeChickenGame.difficulty as
              | "easy"
              | "medium"
              | "hard",
            currentStep: activeChickenGame.currentStep,
            currentMultiplier: activeChickenGame.currentMultiplier,
            status: activeChickenGame.status as
              | "active"
              | "cashed_out"
              | "crashed",
          }
        : null,
      activeMinesGame: activeMinesGame
        ? {
            id: activeMinesGame.id,
            wagerStars: activeMinesGame.wagerStars,
            minesCount: activeMinesGame.minesCount,
            revealedCells: activeMinesGame.revealedCells,
            currentMultiplier: activeMinesGame.currentMultiplier,
            status: activeMinesGame.status as
              | "active"
              | "cashed_out"
              | "exploded",
          }
        : null,
      referral: referralStats,
      config: {
        wheel1in3Multiplier: settings.wheel1in3Multiplier / 100,
        upgradeHouseEdge: settings.upgradeHouseEdge,
        botUsername: tgConfig.botUsername,
        telegramLiveMode: tgConfig.isLive,
      },
    });
  } catch (error) {
    console.error("Bootstrap error:", error);
    return NextResponse.json(
      { error: "Не удалось загрузить данные казино" },
      { status: 500 }
    );
  }
}
