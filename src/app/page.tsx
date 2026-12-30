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
import { CasinoApp } from "@/components/CasinoApp";
import type { BootstrapData, GiftRarity } from "@/types/casino";

export const dynamic = "force-dynamic";

export default async function HomePage() {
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

  const allGifts = await db.select().from(gifts).orderBy(asc(gifts.starValue));

  const inventoryRows =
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

  const feedRows = await getRecentWinnersFeed(16);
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

  const initialData: BootstrapData = {
    user: {
      id: user.id,
      telegramId: user.telegramId,
      username: user.username,
      firstName: user.firstName,
      avatarColor: user.avatarColor,
      starsBalance: user.starsBalance,
      isAdmin: user.isAdmin,
    },
    cases: allCases.map((c) => ({
      ...c,
      items: allCaseItems
        .filter((ci) => ci.caseId === c.id)
        .sort((a, b) => b.gift.starValue - a.gift.starValue)
        .map((i) => ({
          ...i.gift,
          rarity: i.gift.rarity as GiftRarity,
        })),
    })),
    gifts: allGifts.map((g) => ({
      ...g,
      rarity: g.rarity as GiftRarity,
    })),
    inventory: inventoryRows.map((row) => ({
      id: row.id,
      status: row.status as "held" | "sold" | "withdrawn" | "upgraded",
      source: row.source,
      withdrawTarget: row.withdrawTarget,
      acquiredStarsValue: row.acquiredStarsValue,
      createdAt: row.createdAt.toISOString(),
      gift: {
        ...row.gift,
        rarity: row.gift.rarity as GiftRarity,
      },
    })),
    feed: feedRows.map((f) => ({
      ...f,
      createdAt: f.createdAt.toISOString(),
      giftRarity: (f.giftRarity as GiftRarity | null) ?? null,
    })),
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
  };

  return <CasinoApp initialData={initialData} />;
}
