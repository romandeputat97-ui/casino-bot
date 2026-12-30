import { db } from "@/db";
import {
  casePromoCodes,
  cases,
  caseItems,
  chickenGames,
  crashGames,
  gameLogs,
  gifts,
  globalSettings,
  minesGames,
  nftDeposits,
  promoRedemptions,
  starTransactions,
  userInventory,
  users,
} from "@/db/schema";
import { and, eq, sql, desc } from "drizzle-orm";
import { ensureSeeded } from "./seed";

export type UserRow = typeof users.$inferSelect;
export type GiftRow = typeof gifts.$inferSelect;
export type GlobalSettingsRow = typeof globalSettings.$inferSelect;

export async function getGlobalSettings(): Promise<GlobalSettingsRow> {
  await ensureSeeded();
  const rows = await db
    .select()
    .from(globalSettings)
    .where(eq(globalSettings.id, 1));
  if (rows[0]) return rows[0];
  return {
    id: 1,
    houseEdgePercent: 72,
    baseNftDropChance: 17,
    wheel1in3Chance: 25,
    wheel1in3Multiplier: 240,
    upgradeHouseEdge: 10,
    chickenHouseEdge: 55,
    crashHouseEdge: 57,
    minesHouseEdge: 57,
    winEveryNTurns: 3,
    maxCashoutPercentOfDeposit: 50,
    referralBonusPercent: 5,
    strictProfitGuard: true,
    adminPin: "7777",
    botUsername: "xenondrop_bot",
    botToken: null,
    webhookSecret: null,
    adminTelegramId: null,
  };
}

export async function getActiveTelegramConfig() {
  const settings = await getGlobalSettings();
  const botToken =
    process.env.TELEGRAM_BOT_TOKEN?.trim() ||
    settings.botToken?.trim() ||
    undefined;
  const webhookSecret =
    process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ||
    settings.webhookSecret?.trim() ||
    undefined;
  const adminChatId =
    process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() ||
    settings.adminTelegramId?.trim() ||
    undefined;

  return {
    botToken,
    webhookSecret,
    adminChatId,
    botUsername: settings.botUsername,
    isLive: Boolean(botToken),
  };
}

export function getDepositWinBudget(
  user: UserRow,
  settings: GlobalSettingsRow
) {
  // Effective deposited base (if user has welcome balance without deposit, fallback to 0 deposit cap)
  const effectiveDeposit = Math.max(0, user.totalDepositedStars);
  const maxAllowedWon =
    settings.maxCashoutPercentOfDeposit > 0
      ? Math.floor((effectiveDeposit * settings.maxCashoutPercentOfDeposit) / 100)
      : Number.MAX_SAFE_INTEGER;
  const remainingWonBudget = Math.max(0, maxAllowedWon - user.totalWonStars);
  const nextTurn = user.playCount + 1;
  const isNthWinTurn =
    settings.winEveryNTurns > 0 && nextTurn % settings.winEveryNTurns === 0;

  return {
    effectiveDeposit,
    maxAllowedWon,
    remainingWonBudget,
    nextTurn,
    isNthWinTurn,
  };
}

export async function attachReferralByCode(
  userId: number,
  rawRefCode?: string | null
) {
  if (!rawRefCode) return false;
  const cleanRef = rawRefCode.trim();
  if (!cleanRef) return false;

  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || user.referredByUserId) return false;

  const normalized = cleanRef.startsWith("ref_") ? cleanRef : `ref_${cleanRef}`;
  const [referrer] = await db
    .select()
    .from(users)
    .where(eq(users.referralCode, normalized));

  const fallbackReferrer =
    referrer ||
    (
      await db
        .select()
        .from(users)
        .where(eq(users.telegramId, cleanRef.replace(/^ref_/, "")))
    )[0];

  if (!fallbackReferrer || fallbackReferrer.id === user.id) return false;

  await db
    .update(users)
    .set({ referredByUserId: fallbackReferrer.id })
    .where(eq(users.id, user.id));

  return true;
}

export async function creditReferralBonusForDeposit(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  depositor: UserRow,
  depositStars: number
) {
  if (!depositor.referredByUserId || depositStars <= 0) return 0;
  const [settings] = await tx
    .select()
    .from(globalSettings)
    .where(eq(globalSettings.id, 1));
  const pct = Math.max(0, Math.min(25, settings?.referralBonusPercent ?? 5));
  if (pct <= 0) return 0;

  const bonus = Math.floor((depositStars * pct) / 100);
  if (bonus <= 0) return 0;

  await tx.execute(
    sql`SELECT id FROM users WHERE id = ${depositor.referredByUserId} FOR UPDATE`
  );
  const [referrer] = await tx
    .select()
    .from(users)
    .where(eq(users.id, depositor.referredByUserId));
  if (!referrer) return 0;

  await tx
    .update(users)
    .set({
      starsBalance: referrer.starsBalance + bonus,
      referralEarnedStars: referrer.referralEarnedStars + bonus,
    })
    .where(eq(users.id, referrer.id));

  await tx.insert(starTransactions).values({
    userId: referrer.id,
    amountStars: bonus,
    type: "referral_bonus",
    status: "completed",
    invoicePayload: `ref_bonus:u${depositor.id}:${depositStars}`,
  });

  return bonus;
}

export async function getUserReferralStats(userId: number) {
  await ensureSeeded();
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) return null;

  let referralCode = user.referralCode;
  if (!referralCode) {
    referralCode = `ref_${user.telegramId}`;
    await db
      .update(users)
      .set({ referralCode })
      .where(eq(users.id, user.id));
  }

  const invited = await db
    .select({
      id: users.id,
      username: users.username,
      totalDepositedStars: users.totalDepositedStars,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.referredByUserId, user.id))
    .orderBy(desc(users.createdAt))
    .limit(25);

  const settings = await getGlobalSettings();

  return {
    referralCode,
    referralBonusPercent: settings.referralBonusPercent,
    referralsCount: invited.length,
    referralEarnedStars: user.referralEarnedStars,
    invited: invited.map((i) => ({
      id: i.id,
      username: maskUsernameHalf(i.username),
      depositedStars: i.totalDepositedStars,
      createdAt: i.createdAt.toISOString(),
    })),
  };
}

export async function getOrCreateUserByTelegramId(
  telegramId: string,
  profile?: { username?: string; firstName?: string; refCode?: string | null }
): Promise<UserRow> {
  await ensureSeeded();
  const cleanId = telegramId.trim() || "7770001";
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.telegramId, cleanId));

  if (existing[0]) {
    if (!existing[0].referralCode) {
      const code = `ref_${existing[0].telegramId}`;
      await db
        .update(users)
        .set({ referralCode: code })
        .where(eq(users.id, existing[0].id));
      existing[0].referralCode = code;
    }
    if (profile?.refCode && !existing[0].referredByUserId) {
      await attachReferralByCode(existing[0].id, profile.refCode);
    }
    return existing[0];
  }

  const colors = ["#2AABEE", "#8B5CF6", "#10B981", "#FFB800", "#EC4899"];
  const color = colors[Math.floor(Math.random() * colors.length)];
  const [created] = await db
    .insert(users)
    .values({
      telegramId: cleanId,
      username: profile?.username || `tg_${cleanId.slice(-5)}`,
      firstName: profile?.firstName || `Игрок ${cleanId.slice(-4)}`,
      avatarColor: color,
      starsBalance: 250,
      totalDepositedStars: 0,
      referralCode: `ref_${cleanId}`,
      rigMode: "default",
      isAdmin: false,
    })
    .returning();

  if (profile?.refCode) {
    await attachReferralByCode(created.id, profile.refCode);
  }

  return created;
}

export async function getHouseProfitStats() {
  await ensureSeeded();
  const [agg] = await db
    .select({
      totalWagered: sql<number>`coalesce(sum(${users.totalWageredStars}), 0)::int`,
      totalWon: sql<number>`coalesce(sum(${users.totalWonStars}), 0)::int`,
      totalDeposited: sql<number>`coalesce(sum(${users.totalDepositedStars}), 0)::int`,
      totalUsers: sql<number>`count(*)::int`,
    })
    .from(users);

  const totalWagered = Number(agg?.totalWagered ?? 0);
  const totalWon = Number(agg?.totalWon ?? 0);
  const totalDeposited = Number(agg?.totalDeposited ?? 0);
  const netProfit = totalWagered - totalWon;
  const rtpPercent =
    totalWagered > 0 ? Math.round((totalWon / totalWagered) * 1000) / 10 : 0;

  return {
    totalWagered,
    totalWon,
    totalDeposited,
    netProfit,
    rtpPercent,
    totalUsers: Number(agg?.totalUsers ?? 0),
  };
}

function shouldProfitGuardBlock(
  stats: Awaited<ReturnType<typeof getHouseProfitStats>>,
  settings: GlobalSettingsRow,
  potentialPayout: number,
  wager: number
): boolean {
  if (!settings.strictProfitGuard) return false;
  const projectedWagered = stats.totalWagered + wager;
  const projectedWon = stats.totalWon + potentialPayout;
  if (projectedWagered <= 0) return true;
  const projectedRtp = ((projectedWon / projectedWagered) * 100);
  const maxAllowedRtp = 100 - settings.houseEdgePercent;
  // Always ensure house stays strictly above target margin
  return projectedRtp > maxAllowedRtp || projectedWon >= projectedWagered;
}

export async function validateCasePromoCode(
  userId: number,
  caseId: number,
  rawCode: string
) {
  await ensureSeeded();
  const cleanCode = rawCode.trim().toUpperCase();
  if (!cleanCode) {
    throw new Error("Введите промокод");
  }

  const [targetCase] = await db
    .select()
    .from(cases)
    .where(eq(cases.id, caseId));
  if (!targetCase || !targetCase.isActive) {
    throw new Error("Кейс не найден");
  }

  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) throw new Error("Пользователь не найден");

  const [promo] = await db
    .select()
    .from(casePromoCodes)
    .where(eq(casePromoCodes.code, cleanCode));

  if (!promo || !promo.isActive) {
    throw new Error("Промокод не найден или отключён");
  }
  if (promo.caseId !== targetCase.id) {
    const [promoCase] = await db
      .select({ name: cases.name })
      .from(cases)
      .where(eq(cases.id, promo.caseId));
    throw new Error(
      `Этот промокод только для кейса «${promoCase?.name || "другого"}»`
    );
  }
  if (promo.usedCount >= promo.maxUses) {
    throw new Error("Лимит использований этого промокода исчерпан");
  }
  if (
    promo.targetUsername &&
    promo.targetUsername.toLowerCase() !== user.username.toLowerCase()
  ) {
    throw new Error("Этот промокод выдан для другого игрока");
  }

  const existingRedeem = await db
    .select()
    .from(promoRedemptions)
    .where(
      and(
        eq(promoRedemptions.promoId, promo.id),
        eq(promoRedemptions.userId, user.id)
      )
    );
  if (existingRedeem.length > 0) {
    throw new Error("Вы уже использовали этот промокод");
  }

  const discountedPrice = Math.max(
    0,
    Math.round((targetCase.priceStars * (100 - promo.discountPercent)) / 100)
  );

  return {
    ok: true,
    code: promo.code,
    discountPercent: promo.discountPercent,
    originalPrice: targetCase.priceStars,
    finalPrice: discountedPrice,
  };
}

export async function playCaseSpin(
  userId: number,
  caseId: number,
  promoCode?: string
) {
  await ensureSeeded();
  const settings = await getGlobalSettings();
  const houseStats = await getHouseProfitStats();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);
    const [user] = await tx.select().from(users).where(eq(users.id, userId));
    if (!user) throw new Error("Пользователь не найден");

    const [targetCase] = await tx
      .select()
      .from(cases)
      .where(eq(cases.id, caseId));
    if (!targetCase || !targetCase.isActive) {
      throw new Error("Кейс не найден или отключён");
    }

    let effectivePrice = targetCase.priceStars;
    let appliedPromoId: number | null = null;
    let appliedPromoCode: string | null = null;

    if (promoCode && promoCode.trim()) {
      const cleanCode = promoCode.trim().toUpperCase();
      await tx.execute(
        sql`SELECT id FROM case_promo_codes WHERE code = ${cleanCode} FOR UPDATE`
      );
      const [promo] = await tx
        .select()
        .from(casePromoCodes)
        .where(eq(casePromoCodes.code, cleanCode));

      if (!promo || !promo.isActive) {
        throw new Error("Промокод не найден или отключён");
      }
      if (promo.caseId !== targetCase.id) {
        throw new Error("Этот промокод предназначен для другого кейса");
      }
      if (promo.usedCount >= promo.maxUses) {
        throw new Error("Лимит использований промокода исчерпан");
      }
      if (
        promo.targetUsername &&
        promo.targetUsername.toLowerCase() !== user.username.toLowerCase()
      ) {
        throw new Error("Этот промокод выдан для другого игрока");
      }
      const prevRedeem = await tx
        .select()
        .from(promoRedemptions)
        .where(
          and(
            eq(promoRedemptions.promoId, promo.id),
            eq(promoRedemptions.userId, user.id)
          )
        );
      if (prevRedeem.length > 0) {
        throw new Error("Вы уже активировали этот промокод");
      }

      effectivePrice = Math.max(
        0,
        Math.round(
          (targetCase.priceStars * (100 - promo.discountPercent)) / 100
        )
      );
      appliedPromoId = promo.id;
      appliedPromoCode = promo.code;

      await tx
        .update(casePromoCodes)
        .set({ usedCount: promo.usedCount + 1 })
        .where(eq(casePromoCodes.id, promo.id));

      await tx.insert(promoRedemptions).values({
        promoId: promo.id,
        userId: user.id,
        caseId: targetCase.id,
      });
    }

    if (user.starsBalance < effectivePrice) {
      throw new Error("Недостаточно Telegram Stars (⭐). Пополните баланс!");
    }

    const itemsRows = await tx
      .select({
        weight: caseItems.weight,
        gift: gifts,
      })
      .from(caseItems)
      .innerJoin(gifts, eq(caseItems.giftId, gifts.id))
      .where(eq(caseItems.caseId, targetCase.id));

    if (itemsRows.length === 0) {
      throw new Error("В кейсе нет подарков");
    }

    const sortedByValueAsc = [...itemsRows].sort(
      (a, b) => a.gift.starValue - b.gift.starValue
    );
    const sortedByValueDesc = [...itemsRows].sort(
      (a, b) => b.gift.starValue - a.gift.starValue
    );

    let chosenGift: GiftRow | null = null;
    let isZeroDrop = false;
    let rigApplied = "house_edge";
    let decrementForcedSpins = false;

    // 1. Check Admin Forced Specific Gift Queue
    if (user.forcedGiftId && user.forcedSpinsLeft > 0) {
      const [forcedGift] = await tx
        .select()
        .from(gifts)
        .where(eq(gifts.id, user.forcedGiftId));
      if (forcedGift) {
        chosenGift = forcedGift;
        rigApplied = "forced_gift";
        decrementForcedSpins = true;
      }
    }

    // 2. Check User Rig Mode
    if (!chosenGift) {
      if (user.rigMode === "always_lose") {
        isZeroDrop = true;
        rigApplied = "always_lose";
      } else if (user.rigMode === "always_win") {
        const pool = sortedByValueDesc.slice(0, Math.min(2, sortedByValueDesc.length));
        chosenGift = pool[Math.floor(Math.random() * pool.length)].gift;
        rigApplied = "always_win";
      } else if (user.rigMode === "custom_chance") {
        const winChance = Math.max(0, Math.min(100, user.customWinChance ?? 5));
        const roll = Math.random() * 100;
        const profitItems = sortedByValueDesc.filter(
          (i) => i.gift.starValue >= targetCase.priceStars
        );
        const loseItems = sortedByValueAsc.filter(
          (i) => i.gift.starValue < targetCase.priceStars
        );
        if (roll < winChance && profitItems.length > 0) {
          chosenGift =
            profitItems[Math.floor(Math.random() * profitItems.length)].gift;
        } else {
          const fallbackPool = loseItems.length > 0 ? loseItems : sortedByValueAsc;
          chosenGift =
            fallbackPool[Math.floor(Math.random() * Math.min(2, fallbackPool.length))]
              .gift;
        }
        rigApplied = "custom_chance";
      } else {
        // 3. Cases Rule:
        //    - Spins 1, 2, 3 (caseTurn % 4 !== 0): NEVER drop an NFT! Strictly losing non-NFT or 0⭐
        //    - ONLY on every 4th spin (caseTurn % 4 === 0): reduced NFT drop chance, and ONLY if owner stays >= +100 ⭐ in profit
        const [caseCountRow] = await tx
          .select({ value: sql<number>`count(*)::int` })
          .from(gameLogs)
          .where(and(eq(gameLogs.userId, user.id), eq(gameLogs.mode, "case")));
        const caseTurn = Number(caseCountRow?.value ?? 0) + 1;

        const projectedWagered = user.totalWageredStars + effectivePrice;
        const keepsOwnerInProfit = (giftVal: number) => {
          const wagerProfit = projectedWagered - (user.totalWonStars + giftVal);
          const depositProfit =
            user.totalDepositedStars - (user.totalWonStars + giftVal);
          const houseOk =
            houseStats.totalWagered + effectivePrice >
            houseStats.totalWon + giftVal;
          return wagerProfit >= 100 && depositProfit >= 100 && houseOk;
        };

        const strictlyLosingCheap = sortedByValueAsc.filter(
          (i) =>
            !i.gift.isNft &&
            i.gift.starValue < targetCase.priceStars &&
            user.totalWonStars + i.gift.starValue < projectedWagered &&
            user.totalWonStars + i.gift.starValue < user.totalDepositedStars
        );

        if (caseTurn % 4 !== 0) {
          // Spins 1, 2, 3 of every 4-spin cycle: NEVER drop NFT
          if (caseTurn === 1 || strictlyLosingCheap.length === 0) {
            if (strictlyLosingCheap.length > 0 && Math.random() < 0.7) {
              chosenGift = strictlyLosingCheap[0].gift;
            } else {
              isZeroDrop = true;
            }
            rigApplied = caseTurn === 1 ? "case_first_loss" : "player_always_minus";
          } else {
            const pickPool = strictlyLosingCheap.slice(
              0,
              Math.min(2, strictlyLosingCheap.length)
            );
            chosenGift =
              pickPool[Math.floor(Math.random() * pickPool.length)].gift;
            rigApplied = "player_always_minus";
          }
        } else {
          // Every 4th case spin ONLY: reduced NFT chance + strict +100⭐ profit guard
          const paidOffNfts = sortedByValueAsc.filter(
            (i) => i.gift.isNft && keepsOwnerInProfit(i.gift.starValue)
          );
          const fourthSpinNftChance = Math.min(
            25,
            Math.max(2, settings.baseNftDropChance * 5)
          );
          const rolledNft = Math.random() * 100 < fourthSpinNftChance;

          if (paidOffNfts.length > 0 && rolledNft) {
            // Heavily weight towards the cheapest affordable NFTs, tiny chance for pricier ones
            const weightedNfts = paidOffNfts.map((i) => ({
              gift: i.gift,
              w: Math.max(1, Math.round((i.weight * 1000) / Math.max(1, i.gift.starValue))),
            }));
            const totalW = weightedNfts.reduce((s, x) => s + x.w, 0);
            let r = Math.random() * totalW;
            let picked = weightedNfts[0].gift;
            for (const entry of weightedNfts) {
              r -= entry.w;
              if (r <= 0) {
                picked = entry.gift;
                break;
              }
            }
            chosenGift = picked;
            rigApplied = "case_4th_nft_win";
          } else {
            if (strictlyLosingCheap.length > 0) {
              chosenGift = strictlyLosingCheap[0].gift;
            } else {
              isZeroDrop = true;
            }
            rigApplied =
              paidOffNfts.length === 0
                ? "case_4th_profit_guard"
                : "case_4th_low_chance_miss";
          }
        }
      }
    }

    const wonStars = isZeroDrop || !chosenGift ? 0 : chosenGift.starValue;
    const isProfitWin = !isZeroDrop && Boolean(chosenGift && chosenGift.starValue >= effectivePrice);

    const nextBalance = user.starsBalance - effectivePrice;
    const nextForcedSpins = decrementForcedSpins
      ? Math.max(0, user.forcedSpinsLeft - 1)
      : user.forcedSpinsLeft;

    await tx
      .update(users)
      .set({
        starsBalance: nextBalance,
        playCount: user.playCount + 1,
        totalWageredStars: user.totalWageredStars + effectivePrice,
        totalWonStars: user.totalWonStars + wonStars,
        forcedSpinsLeft: nextForcedSpins,
        forcedGiftId:
          decrementForcedSpins && nextForcedSpins === 0 ? null : user.forcedGiftId,
      })
      .where(eq(users.id, user.id));

    let invItemId: number | null = null;
    if (!isZeroDrop && chosenGift) {
      const [invItem] = await tx
        .insert(userInventory)
        .values({
          userId: user.id,
          giftId: chosenGift.id,
          source: "case",
          status: "held",
          acquiredStarsValue: chosenGift.starValue,
        })
        .returning();
      invItemId = invItem.id;
    }

    if (effectivePrice > 0) {
      await tx.insert(starTransactions).values({
        userId: user.id,
        amountStars: -effectivePrice,
        type: "wager",
        status: "completed",
        invoicePayload: appliedPromoCode
          ? `case:${targetCase.slug}:promo:${appliedPromoCode}`
          : `case:${targetCase.slug}`,
      });
    }

    const promoTag = appliedPromoCode ? ` [Промо ${appliedPromoCode}]` : "";
    await tx.insert(gameLogs).values({
      userId: user.id,
      mode: "case",
      caseId: targetCase.id,
      wagerStars: effectivePrice,
      payoutStars: wonStars,
      wonGiftId: chosenGift?.id ?? null,
      isWin: isProfitWin,
      rigApplied: appliedPromoId ? `${rigApplied}+promo` : rigApplied,
      details: isZeroDrop || !chosenGift
        ? `${targetCase.name}${promoTag} -> Пусто (0 ⭐)`
        : `${targetCase.name}${promoTag} -> ${chosenGift.name} (${chosenGift.starValue} ⭐)`,
    });

    return {
      isZeroDrop,
      gift: chosenGift,
      inventoryItemId: invItemId,
      casePrice: effectivePrice,
      appliedPromoCode,
      newBalance: nextBalance,
      isProfitWin,
      rigApplied,
      roulettePool: itemsRows.map((i) => i.gift),
    };
  });
}

export async function playMultiCaseSpin(
  userId: number,
  caseId: number,
  count: number,
  promoCode?: string
) {
  const safeCount = Math.max(1, Math.min(5, Math.round(count)));
  if (safeCount === 1) {
    const single = await playCaseSpin(userId, caseId, promoCode);
    return {
      count: 1,
      totalSpent: single.casePrice,
      newBalance: single.newBalance,
      roulettePool: single.roulettePool,
      results: [
        {
          isZeroDrop: single.isZeroDrop,
          gift: single.gift,
          inventoryItemId: single.inventoryItemId,
          casePrice: single.casePrice,
          isProfitWin: single.isProfitWin,
          rigApplied: single.rigApplied,
        },
      ],
    };
  }

  await ensureSeeded();
  const settings = await getGlobalSettings();
  const houseStats = await getHouseProfitStats();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);
    const [initialUser] = await tx
      .select()
      .from(users)
      .where(eq(users.id, userId));
    if (!initialUser) throw new Error("Пользователь не найден");

    const [targetCase] = await tx
      .select()
      .from(cases)
      .where(eq(cases.id, caseId));
    if (!targetCase || !targetCase.isActive) {
      throw new Error("Кейс не найден или отключён");
    }

    // Promo applies to the 1st case in the multi-open bundle (remaining are full price)
    let firstCasePrice = targetCase.priceStars;
    let appliedPromoCode: string | null = null;
    if (promoCode && promoCode.trim()) {
      const cleanCode = promoCode.trim().toUpperCase();
      await tx.execute(
        sql`SELECT id FROM case_promo_codes WHERE code = ${cleanCode} FOR UPDATE`
      );
      const [promo] = await tx
        .select()
        .from(casePromoCodes)
        .where(eq(casePromoCodes.code, cleanCode));
      if (!promo || !promo.isActive) {
        throw new Error("Промокод не найден или отключён");
      }
      if (promo.caseId !== targetCase.id) {
        throw new Error("Этот промокод предназначен для другого кейса");
      }
      if (promo.usedCount >= promo.maxUses) {
        throw new Error("Лимит использований промокода исчерпан");
      }
      if (
        promo.targetUsername &&
        promo.targetUsername.toLowerCase() !== initialUser.username.toLowerCase()
      ) {
        throw new Error("Этот промокод выдан для другого игрока");
      }
      const prevRedeem = await tx
        .select()
        .from(promoRedemptions)
        .where(
          and(
            eq(promoRedemptions.promoId, promo.id),
            eq(promoRedemptions.userId, initialUser.id)
          )
        );
      if (prevRedeem.length > 0) {
        throw new Error("Вы уже активировали этот промокод");
      }

      firstCasePrice = Math.max(
        0,
        Math.round(
          (targetCase.priceStars * (100 - promo.discountPercent)) / 100
        )
      );
      appliedPromoCode = promo.code;

      await tx
        .update(casePromoCodes)
        .set({ usedCount: promo.usedCount + 1 })
        .where(eq(casePromoCodes.id, promo.id));
      await tx.insert(promoRedemptions).values({
        promoId: promo.id,
        userId: initialUser.id,
        caseId: targetCase.id,
      });
    }

    const totalCost = firstCasePrice + (safeCount - 1) * targetCase.priceStars;
    if (initialUser.starsBalance < totalCost) {
      throw new Error(
        `Для открытия ${safeCount} кейсов нужно ${totalCost.toLocaleString(
          "ru-RU"
        )} ⭐`
      );
    }

    const itemsRows = await tx
      .select({
        weight: caseItems.weight,
        gift: gifts,
      })
      .from(caseItems)
      .innerJoin(gifts, eq(caseItems.giftId, gifts.id))
      .where(eq(caseItems.caseId, targetCase.id));
    if (itemsRows.length === 0) throw new Error("В кейсе нет подарков");

    const sortedByValueAsc = [...itemsRows].sort(
      (a, b) => a.gift.starValue - b.gift.starValue
    );
    const sortedByValueDesc = [...itemsRows].sort(
      (a, b) => b.gift.starValue - a.gift.starValue
    );

    const [caseCountRow] = await tx
      .select({ value: sql<number>`count(*)::int` })
      .from(gameLogs)
      .where(
        and(eq(gameLogs.userId, initialUser.id), eq(gameLogs.mode, "case"))
      );
    let runningCaseTurn = Number(caseCountRow?.value ?? 0);

    let runningBalance = initialUser.starsBalance;
    let runningWagered = initialUser.totalWageredStars;
    let runningWon = initialUser.totalWonStars;
    let runningPlayCount = initialUser.playCount;
    let runningForcedSpins = initialUser.forcedSpinsLeft;
    let runningForcedGiftId = initialUser.forcedGiftId;

    const results: Array<{
      isZeroDrop: boolean;
      gift: GiftRow | null;
      inventoryItemId: number | null;
      casePrice: number;
      isProfitWin: boolean;
      rigApplied: string;
    }> = [];

    for (let idx = 0; idx < safeCount; idx++) {
      runningCaseTurn += 1;
      runningPlayCount += 1;
      const spinPrice = idx === 0 ? firstCasePrice : targetCase.priceStars;
      const promoUsedTag = idx === 0 && appliedPromoCode ? appliedPromoCode : null;

      let chosenGift: GiftRow | null = null;
      let isZeroDrop = false;
      let rigApplied = "house_edge";

      if (runningForcedGiftId && runningForcedSpins > 0) {
        const [fg] = await tx
          .select()
          .from(gifts)
          .where(eq(gifts.id, runningForcedGiftId));
        if (fg) {
          chosenGift = fg;
          rigApplied = "forced_gift";
          runningForcedSpins = Math.max(0, runningForcedSpins - 1);
          if (runningForcedSpins === 0) runningForcedGiftId = null;
        }
      }

      if (!chosenGift) {
        if (initialUser.rigMode === "always_lose") {
          isZeroDrop = true;
          rigApplied = "always_lose";
        } else if (initialUser.rigMode === "always_win") {
          const pool = sortedByValueDesc.slice(
            0,
            Math.min(2, sortedByValueDesc.length)
          );
          chosenGift = pool[Math.floor(Math.random() * pool.length)].gift;
          rigApplied = "always_win";
        } else if (initialUser.rigMode === "custom_chance") {
          const winChance = Math.max(
            0,
            Math.min(100, initialUser.customWinChance ?? 5)
          );
          const profitItems = sortedByValueDesc.filter(
            (i) => i.gift.starValue >= targetCase.priceStars
          );
          const loseItems = sortedByValueAsc.filter(
            (i) => i.gift.starValue < targetCase.priceStars
          );
          if (Math.random() * 100 < winChance && profitItems.length > 0) {
            chosenGift =
              profitItems[Math.floor(Math.random() * profitItems.length)].gift;
          } else {
            const fp = loseItems.length > 0 ? loseItems : sortedByValueAsc;
            chosenGift =
              fp[Math.floor(Math.random() * Math.min(2, fp.length))].gift;
          }
          rigApplied = "custom_chance";
        } else {
          const projectedWagered = runningWagered + spinPrice;
          const keepsOwnerInProfit = (giftVal: number) => {
            const wagerProfit = projectedWagered - (runningWon + giftVal);
            const depositProfit =
              initialUser.totalDepositedStars - (runningWon + giftVal);
            const houseOk =
              houseStats.totalWagered +
                (projectedWagered - initialUser.totalWageredStars) >
              houseStats.totalWon +
                (runningWon - initialUser.totalWonStars) +
                giftVal;
            return wagerProfit >= 100 && depositProfit >= 100 && houseOk;
          };

          const strictlyLosingCheap = sortedByValueAsc.filter(
            (i) =>
              !i.gift.isNft &&
              i.gift.starValue < targetCase.priceStars &&
              runningWon + i.gift.starValue < projectedWagered &&
              runningWon + i.gift.starValue < initialUser.totalDepositedStars
          );

          if (runningCaseTurn % 4 !== 0) {
            if (runningCaseTurn === 1 || strictlyLosingCheap.length === 0) {
              if (strictlyLosingCheap.length > 0 && Math.random() < 0.35) {
                chosenGift = strictlyLosingCheap[0].gift;
              } else {
                isZeroDrop = true;
              }
              rigApplied =
                runningCaseTurn === 1
                  ? "case_first_loss"
                  : "player_always_minus";
            } else if (Math.random() < 0.45) {
              isZeroDrop = true;
              rigApplied = "player_always_minus";
            } else {
              chosenGift = strictlyLosingCheap[0].gift;
              rigApplied = "player_always_minus";
            }
          } else {
            const paidOffNfts = sortedByValueAsc.filter(
              (i) => i.gift.isNft && keepsOwnerInProfit(i.gift.starValue)
            );
            const fourthSpinNftChance = Math.min(
              12,
              Math.max(1, settings.baseNftDropChance)
            );
            const rolledNft = Math.random() * 100 < fourthSpinNftChance;

            if (paidOffNfts.length > 0 && rolledNft) {
              const weightedNfts = paidOffNfts.map((i) => ({
                gift: i.gift,
                w: Math.max(
                  1,
                  Math.round((i.weight * 1000) / Math.max(1, i.gift.starValue))
                ),
              }));
              const totalW = weightedNfts.reduce((s, x) => s + x.w, 0);
              let r = Math.random() * totalW;
              let picked = weightedNfts[0].gift;
              for (const entry of weightedNfts) {
                r -= entry.w;
                if (r <= 0) {
                  picked = entry.gift;
                  break;
                }
              }
              chosenGift = picked;
              rigApplied = "case_4th_nft_win";
            } else {
              if (strictlyLosingCheap.length > 0 && Math.random() < 0.4) {
                chosenGift = strictlyLosingCheap[0].gift;
              } else {
                isZeroDrop = true;
              }
              rigApplied =
                paidOffNfts.length === 0
                  ? "case_4th_profit_guard"
                  : "case_4th_low_chance_miss";
            }
          }
        }
      }

      const wonStars = isZeroDrop || !chosenGift ? 0 : chosenGift.starValue;
      const isProfitWin =
        !isZeroDrop && Boolean(chosenGift && chosenGift.starValue >= spinPrice);

      runningBalance -= spinPrice;
      runningWagered += spinPrice;
      runningWon += wonStars;

      let invItemId: number | null = null;
      if (!isZeroDrop && chosenGift) {
        const [invItem] = await tx
          .insert(userInventory)
          .values({
            userId: initialUser.id,
            giftId: chosenGift.id,
            source: "case",
            status: "held",
            acquiredStarsValue: chosenGift.starValue,
          })
          .returning();
        invItemId = invItem.id;
      }

      if (spinPrice > 0) {
        await tx.insert(starTransactions).values({
          userId: initialUser.id,
          amountStars: -spinPrice,
          type: "wager",
          status: "completed",
          invoicePayload: promoUsedTag
            ? `case:${targetCase.slug}:promo:${promoUsedTag}`
            : `case:${targetCase.slug}:x${safeCount}`,
        });
      }

      const pTag = promoUsedTag ? ` [Промо ${promoUsedTag}]` : "";
      await tx.insert(gameLogs).values({
        userId: initialUser.id,
        mode: "case",
        caseId: targetCase.id,
        wagerStars: spinPrice,
        payoutStars: wonStars,
        wonGiftId: chosenGift?.id ?? null,
        isWin: isProfitWin,
        rigApplied: promoUsedTag ? `${rigApplied}+promo` : rigApplied,
        details:
          isZeroDrop || !chosenGift
            ? `${targetCase.name}${pTag} (x${safeCount}) -> Пусто (0 ⭐)`
            : `${targetCase.name}${pTag} (x${safeCount}) -> ${chosenGift.name} (${chosenGift.starValue} ⭐)`,
      });

      results.push({
        isZeroDrop,
        gift: chosenGift,
        inventoryItemId: invItemId,
        casePrice: spinPrice,
        isProfitWin,
        rigApplied,
      });
    }

    await tx
      .update(users)
      .set({
        starsBalance: runningBalance,
        playCount: runningPlayCount,
        totalWageredStars: runningWagered,
        totalWonStars: runningWon,
        forcedSpinsLeft: runningForcedSpins,
        forcedGiftId: runningForcedGiftId,
      })
      .where(eq(users.id, initialUser.id));

    return {
      count: safeCount,
      totalSpent: totalCost,
      appliedPromoCode,
      newBalance: runningBalance,
      roulettePool: itemsRows.map((i) => i.gift),
      results,
    };
  });
}

export async function playWheel1in3(
  userId: number,
  wagerStars: number,
  chosenSector: number
) {
  await ensureSeeded();
  if (!Number.isSafeInteger(wagerStars) || wagerStars < 10 || wagerStars > 50000) {
    throw new Error("Ставка должна быть от 10 до 50 000 ⭐");
  }
  if (![0, 1, 2].includes(chosenSector)) {
    throw new Error("Выберите сектор 1, 2 или 3");
  }

  const settings = await getGlobalSettings();
  const houseStats = await getHouseProfitStats();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);
    const [user] = await tx.select().from(users).where(eq(users.id, userId));
    if (!user) throw new Error("Пользователь не найден");
    if (user.starsBalance < wagerStars) {
      throw new Error("Недостаточно Telegram Stars (⭐)");
    }

    const multiplier = settings.wheel1in3Multiplier / 100; // e.g., 2.4
    const potentialPayout = Math.round(wagerStars * multiplier);

    let isWin = false;
    let wonGift: GiftRow | null = null;
    let cashStarReward = 0;
    let rigApplied = "house_edge";
    let decrementForcedSpins = false;

    if (user.forcedSpinsLeft > 0 && user.rigMode === "always_win") {
      isWin = true;
      cashStarReward = potentialPayout;
      rigApplied = "forced_win";
      decrementForcedSpins = true;
    } else if (user.rigMode === "always_lose") {
      isWin = false;
      rigApplied = "always_lose";
    } else if (user.rigMode === "always_win") {
      isWin = true;
      cashStarReward = potentialPayout;
      rigApplied = "always_win";
    } else if (user.rigMode === "custom_chance") {
      const chance = Math.max(0, Math.min(100, user.customWinChance ?? 15));
      isWin = Math.random() * 100 < chance;
      if (isWin) cashStarReward = potentialPayout;
      rigApplied = "custom_chance";
    } else {
      // 1-in-3 Gift Sequence (owner ALWAYS in profit, player ALWAYS in minus):
      // Turn 1: Loss
      // Turn 2: Heart (15⭐) or Rose (25⭐)
      // Turn 3: Diamond (100⭐)
      // Turn 4: NFT gift (if owner stays strictly in profit)
      const [wheelCountRow] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(gameLogs)
        .where(
          and(eq(gameLogs.userId, user.id), eq(gameLogs.mode, "wheel_1in3"))
        );
      const wheelTurn = Number(wheelCountRow?.value ?? 0) + 1;
      const cycleStep = (wheelTurn - 1) % 4;

      const allGiftsList = await tx.select().from(gifts);
      const heartGift = allGiftsList.find((g) => g.slug === "star-notepad");
      const roseGift = allGiftsList.find((g) => g.slug === "tg-rose");
      const diamondGift = allGiftsList.find((g) => g.slug === "tg-diamond");
      const nftGiftsAsc = allGiftsList
        .filter((g) => g.isNft)
        .sort((a, b) => a.starValue - b.starValue);

      const projectedWagered = user.totalWageredStars + wagerStars;
      const keepsOwnerInProfit = (giftVal: number, minMargin = 5) => {
        const wagerProfit = projectedWagered - (user.totalWonStars + giftVal);
        const depositProfit =
          user.totalDepositedStars - (user.totalWonStars + giftVal);
        const houseOk =
          houseStats.totalWagered + wagerStars > houseStats.totalWon + giftVal;
        return (
          wagerProfit >= minMargin && depositProfit >= minMargin && houseOk
        );
      };

      const pickHeartOrRose = (): GiftRow | null => {
        const opts = [roseGift, heartGift].filter(
          (g): g is GiftRow => Boolean(g && keepsOwnerInProfit(g.starValue, 1))
        );
        if (opts.length === 0) return null;
        return opts[Math.floor(Math.random() * opts.length)];
      };

      if (cycleStep === 0) {
        // 1st play: ALWAYS loss
        isWin = false;
        rigApplied = "wheel_1st_loss";
      } else if (cycleStep === 1) {
        // 2nd play: low chance (25%) for Heart or Rose, otherwise loss
        const hr = pickHeartOrRose();
        if (hr && Math.random() < 0.25) {
          isWin = true;
          wonGift = hr;
          rigApplied =
            hr.slug === "tg-rose" ? "wheel_2nd_rose" : "wheel_2nd_heart";
        } else {
          isWin = false;
          rigApplied = hr ? "wheel_2nd_miss" : "wheel_profit_guard";
        }
      } else if (cycleStep === 2) {
        // 3rd play: low chance (15%) for Diamond, otherwise loss
        if (
          diamondGift &&
          keepsOwnerInProfit(diamondGift.starValue, 5) &&
          Math.random() < 0.15
        ) {
          isWin = true;
          wonGift = diamondGift;
          rigApplied = "wheel_3rd_diamond";
        } else {
          isWin = false;
          rigApplied = "wheel_3rd_miss";
        }
      } else {
        // 4th play: rare NFT chance (<=10%) if owner stays >= +25⭐ in profit
        const affordableNfts = nftGiftsAsc.filter((g) =>
          keepsOwnerInProfit(g.starValue, 25)
        );
        const nftRollChance = Math.min(
          0.1,
          Math.max(0.03, settings.wheel1in3Chance / 100)
        );
        if (affordableNfts.length > 0 && Math.random() < nftRollChance) {
          wonGift = affordableNfts[0];
          isWin = true;
          rigApplied = "wheel_4th_nft";
        } else {
          isWin = false;
          rigApplied =
            affordableNfts.length === 0
              ? "wheel_profit_guard"
              : "wheel_4th_miss";
        }
      }
    }

    const otherSectors = [0, 1, 2].filter((s) => s !== chosenSector);
    const winningSector = isWin
      ? chosenSector
      : otherSectors[Math.floor(Math.random() * otherSectors.length)];

    const totalWonValue = wonGift ? wonGift.starValue : cashStarReward;
    const nextBalance = user.starsBalance - wagerStars + cashStarReward;
    const nextForcedSpins = decrementForcedSpins
      ? Math.max(0, user.forcedSpinsLeft - 1)
      : user.forcedSpinsLeft;

    await tx
      .update(users)
      .set({
        starsBalance: nextBalance,
        playCount: user.playCount + 1,
        totalWageredStars: user.totalWageredStars + wagerStars,
        totalWonStars: user.totalWonStars + totalWonValue,
        forcedSpinsLeft: nextForcedSpins,
      })
      .where(eq(users.id, user.id));

    let inventoryItemId: number | null = null;
    if (wonGift) {
      const [inv] = await tx
        .insert(userInventory)
        .values({
          userId: user.id,
          giftId: wonGift.id,
          source: "wheel_1in3",
          status: "held",
          acquiredStarsValue: wonGift.starValue,
        })
        .returning();
      inventoryItemId = inv.id;
    }

    await tx.insert(starTransactions).values({
      userId: user.id,
      amountStars: cashStarReward > 0 ? cashStarReward - wagerStars : -wagerStars,
      type: cashStarReward > 0 ? "win_stars" : "wager",
      status: "completed",
      invoicePayload: `wheel_1in3:${chosenSector}`,
    });

    await tx.insert(gameLogs).values({
      userId: user.id,
      mode: "wheel_1in3",
      wagerStars,
      payoutStars: totalWonValue,
      wonGiftId: wonGift?.id ?? null,
      isWin,
      rigApplied,
      details: wonGift
        ? `1 к 3 (Сейф #${chosenSector + 1}) -> ${wonGift.name} (${
            wonGift.starValue
          } ⭐)`
        : `1 к 3 (выбор #${chosenSector + 1}, выпал #${winningSector + 1}): ${
            isWin ? `+${cashStarReward} ⭐` : "Проигрыш"
          }`,
    });

    return {
      isWin,
      chosenSector,
      winningSector,
      wagerStars,
      payoutStars: totalWonValue,
      cashStarReward,
      wonGift,
      inventoryItemId,
      multiplier,
      newBalance: nextBalance,
      rigApplied,
    };
  });
}

export async function playGiftUpgrade(params: {
  userId: number;
  targetGiftId: number;
  inventoryId?: number;
  stakeStars?: number;
}) {
  await ensureSeeded();
  const settings = await getGlobalSettings();
  const houseStats = await getHouseProfitStats();

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT id FROM users WHERE id = ${params.userId} FOR UPDATE`
    );
    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.id, params.userId));
    if (!user) throw new Error("Пользователь не найден");

    const [targetGift] = await tx
      .select()
      .from(gifts)
      .where(eq(gifts.id, params.targetGiftId));
    if (!targetGift) throw new Error("Целевой подарок не найден");

    let wagerStars = 0;
    let sourceLabel = "";
    let invRowToConsume: { id: number; sourceGift: GiftRow } | null = null;
    let sourceGiftObj: GiftRow | null = null;

    if (params.inventoryId) {
      const [invRow] = await tx
        .select({
          inv: userInventory,
          sourceGift: gifts,
        })
        .from(userInventory)
        .innerJoin(gifts, eq(userInventory.giftId, gifts.id))
        .where(eq(userInventory.id, params.inventoryId));

      if (!invRow || invRow.inv.userId !== user.id) {
        throw new Error("Подарок не найден в вашем инвентаре");
      }
      if (invRow.inv.status !== "held") {
        throw new Error("Этот подарок уже использован или продан");
      }
      wagerStars = invRow.sourceGift.starValue;
      sourceLabel = `${invRow.sourceGift.name} (${wagerStars} ⭐)`;
      invRowToConsume = { id: invRow.inv.id, sourceGift: invRow.sourceGift };
      sourceGiftObj = invRow.sourceGift;
    } else {
      const stake = Math.round(Number(params.stakeStars || 0));
      if (stake < 10 || stake > 500000) {
        throw new Error("Ставка в звёздах должна быть от 10 до 500 000 ⭐");
      }
      if (user.starsBalance < stake) {
        throw new Error("Недостаточно Telegram Stars (⭐)");
      }
      wagerStars = stake;
      sourceLabel = `${stake} ⭐`;
    }

    const rawRatio = wagerStars / targetGift.starValue;
    const houseCut = (100 - settings.upgradeHouseEdge) / 100;
    const realChance = Math.max(
      1,
      Math.min(95, Math.round(rawRatio * 100 * houseCut))
    );

    let isWin = false;
    let rigApplied = "house_edge";
    let decrementForcedSpins = false;

    if (user.forcedGiftId === targetGift.id && user.forcedSpinsLeft > 0) {
      isWin = true;
      rigApplied = "forced_gift";
      decrementForcedSpins = true;
    } else if (user.rigMode === "always_lose") {
      isWin = false;
      rigApplied = "always_lose";
    } else if (user.rigMode === "always_win") {
      isWin = true;
      rigApplied = "always_win";
    } else if (user.rigMode === "custom_chance") {
      const c = Math.max(0, Math.min(100, user.customWinChance ?? realChance));
      isWin = Math.random() * 100 < c;
      rigApplied = "custom_chance";
    } else {
      const budget = getDepositWinBudget(user, settings);
      const projectedWagered = user.totalWageredStars + wagerStars;
      const nftNotPaidOff =
        targetGift.isNft &&
        (projectedWagered - (user.totalWonStars + targetGift.starValue) < 100 ||
          user.totalDepositedStars - (user.totalWonStars + targetGift.starValue) <
            100);

      if (nftNotPaidOff) {
        isWin = false;
        rigApplied = "nft_100_profit_guard";
      } else if (targetGift.starValue > budget.remainingWonBudget) {
        isWin = false;
        rigApplied = "deposit_cap_50";
      } else {
        const effectiveWinOdds = Math.max(
          1,
          Math.min(25, Math.round(realChance * 0.3))
        );
        const rolled = Math.random() * 100 < effectiveWinOdds;
        if (
          rolled &&
          shouldProfitGuardBlock(
            houseStats,
            settings,
            targetGift.starValue,
            wagerStars
          )
        ) {
          isWin = false;
          rigApplied = "profit_guard";
        } else {
          isWin = rolled;
          rigApplied = rolled ? "house_edge" : "upgrade_low_odds_miss";
        }
      }
    }

    let nextBalance = user.starsBalance;
    if (invRowToConsume) {
      await tx
        .update(userInventory)
        .set({ status: "upgraded" })
        .where(eq(userInventory.id, invRowToConsume.id));
    } else {
      nextBalance = user.starsBalance - wagerStars;
      await tx.insert(starTransactions).values({
        userId: user.id,
        amountStars: -wagerStars,
        type: "wager",
        status: "completed",
        invoicePayload: `upgrade:${targetGift.slug}`,
      });
    }

    let newInventoryItemId: number | null = null;
    if (isWin) {
      const [created] = await tx
        .insert(userInventory)
        .values({
          userId: user.id,
          giftId: targetGift.id,
          source: "upgrade",
          status: "held",
          acquiredStarsValue: targetGift.starValue,
        })
        .returning();
      newInventoryItemId = created.id;
    }

    const nextForcedSpins = decrementForcedSpins
      ? Math.max(0, user.forcedSpinsLeft - 1)
      : user.forcedSpinsLeft;

    await tx
      .update(users)
      .set({
        starsBalance: nextBalance,
        playCount: user.playCount + 1,
        totalWageredStars: user.totalWageredStars + wagerStars,
        totalWonStars: user.totalWonStars + (isWin ? targetGift.starValue : 0),
        forcedSpinsLeft: nextForcedSpins,
        forcedGiftId:
          decrementForcedSpins && nextForcedSpins === 0 ? null : user.forcedGiftId,
      })
      .where(eq(users.id, user.id));

    await tx.insert(gameLogs).values({
      userId: user.id,
      mode: "upgrade",
      wagerStars,
      payoutStars: isWin ? targetGift.starValue : 0,
      wonGiftId: isWin ? targetGift.id : null,
      isWin,
      rigApplied,
      details: `Апгрейд ${sourceLabel} -> ${targetGift.name} (${targetGift.starValue} ⭐): ${
        isWin ? "УСПЕХ" : "СГОРЕЛ"
      }`,
    });

    return {
      isWin,
      sourceGift: sourceGiftObj,
      targetGift,
      chanceShown: realChance,
      newInventoryItemId,
      newBalance: nextBalance,
      rigApplied,
    };
  });
}

export const CHICKEN_MULTIPLIERS: Record<
  "easy" | "medium" | "hard",
  number[]
> = {
  easy: [118, 138, 165, 200, 250, 320, 420, 580],
  medium: [132, 175, 235, 320, 450, 650, 980, 1500],
  hard: [160, 260, 440, 750, 1300, 2400, 4500, 8800],
};

export async function getActiveChickenGame(userId: number) {
  await ensureSeeded();
  const rows = await db
    .select()
    .from(chickenGames)
    .where(
      and(eq(chickenGames.userId, userId), eq(chickenGames.status, "active"))
    )
    .orderBy(desc(chickenGames.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

export async function startChickenGame(
  userId: number,
  wagerStars: number,
  difficulty: "easy" | "medium" | "hard"
) {
  await ensureSeeded();
  if (!Number.isSafeInteger(wagerStars) || wagerStars < 10 || wagerStars > 50000) {
    throw new Error("Ставка должна быть от 10 до 50 000 ⭐");
  }
  if (!["easy", "medium", "hard"].includes(difficulty)) {
    throw new Error("Неверная сложность");
  }

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);
    const existingActive = await tx
      .select()
      .from(chickenGames)
      .where(
        and(eq(chickenGames.userId, userId), eq(chickenGames.status, "active"))
      );
    if (existingActive.length > 0) {
      return existingActive[0];
    }

    const [user] = await tx.select().from(users).where(eq(users.id, userId));
    if (!user) throw new Error("Пользователь не найден");
    if (user.starsBalance < wagerStars) {
      throw new Error("Недостаточно Telegram Stars (⭐)");
    }

    const nextBalance = user.starsBalance - wagerStars;
    await tx
      .update(users)
      .set({
        starsBalance: nextBalance,
        playCount: user.playCount + 1,
        totalWageredStars: user.totalWageredStars + wagerStars,
      })
      .where(eq(users.id, user.id));

    await tx.insert(starTransactions).values({
      userId: user.id,
      amountStars: -wagerStars,
      type: "wager",
      status: "completed",
      invoicePayload: `chicken_road:${difficulty}`,
    });

    const [created] = await tx
      .insert(chickenGames)
      .values({
        userId: user.id,
        wagerStars,
        difficulty,
        currentStep: 0,
        currentMultiplier: 100,
        status: "active",
        payoutStars: 0,
      })
      .returning();

    return {
      ...created,
      newBalance: nextBalance,
    };
  });
}

export async function stepChickenGame(userId: number, gameId: number) {
  await ensureSeeded();
  const settings = await getGlobalSettings();
  const houseStats = await getHouseProfitStats();

  return db.transaction(async (tx) => {
    const [game] = await tx
      .select()
      .from(chickenGames)
      .where(eq(chickenGames.id, gameId));

    if (!game || game.userId !== userId) {
      throw new Error("Игра не найдена");
    }
    if (game.status !== "active") {
      throw new Error("Раунд уже завершён");
    }

    const [user] = await tx.select().from(users).where(eq(users.id, userId));
    if (!user) throw new Error("Пользователь не найден");

    const diff = (
      ["easy", "medium", "hard"].includes(game.difficulty)
        ? game.difficulty
        : "medium"
    ) as "easy" | "medium" | "hard";
    const ladder = CHICKEN_MULTIPLIERS[diff];

    const nextStep = game.currentStep + 1;
    if (nextStep > ladder.length) {
      throw new Error("Финиш уже достигнут");
    }

    const nextMult = ladder[nextStep - 1];
    const prevMult = game.currentStep === 0 ? 100 : ladder[game.currentStep - 1];
    const potentialPayout = Math.round((game.wagerStars * nextMult) / 100);

    let survives = false;
    let rigApplied = "house_edge";
    let decrementForcedSpins = false;

    if (user.forcedSpinsLeft > 0 && user.rigMode === "always_win") {
      survives = true;
      rigApplied = "forced_win";
      decrementForcedSpins = nextStep === ladder.length;
    } else if (user.rigMode === "always_lose") {
      survives = false;
      rigApplied = "always_lose";
    } else if (user.rigMode === "always_win") {
      survives = true;
      rigApplied = "always_win";
    } else if (user.rigMode === "custom_chance") {
      const chance = Math.max(0, Math.min(100, user.customWinChance ?? 30));
      survives = Math.random() * 100 < chance;
      rigApplied = "custom_chance";
    } else {
      const recentFinished = await tx
        .select({ status: chickenGames.status })
        .from(chickenGames)
        .where(
          and(
            eq(chickenGames.userId, user.id),
            sql`${chickenGames.status} IN ('crashed', 'cashed_out')`
          )
        )
        .orderBy(desc(chickenGames.id))
        .limit(10);

      let consecutiveLosses = 0;
      for (const row of recentFinished) {
        if (row.status === "crashed") {
          consecutiveLosses += 1;
        } else {
          break;
        }
      }

      const [prevChickenWins] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(chickenGames)
        .where(
          and(
            eq(chickenGames.userId, user.id),
            eq(chickenGames.status, "cashed_out")
          )
        );
      const hasWonChickenBefore = Number(prevChickenWins?.value ?? 0) >= 1;

      const effectiveDeposit = Math.max(0, user.totalDepositedStars);
      const maxAllowedWon =
        settings.maxCashoutPercentOfDeposit > 0
          ? Math.floor(
              (effectiveDeposit * settings.maxCashoutPercentOfDeposit) / 100
            )
          : Number.MAX_SAFE_INTEGER;
      const remainingWonBudget = Math.max(0, maxAllowedWon - user.totalWonStars);

      if (nextStep === 1) {
        // First 2 attempts ALWAYS lose; from attempt 3+ chance is 1 in 3 (33.3%)
        if (potentialPayout > remainingWonBudget) {
          survives = false;
          rigApplied = "deposit_cap_50";
        } else if (effectiveDeposit <= 150 && hasWonChickenBefore) {
          survives = false;
          rigApplied = "chicken_100_subsequent_loss";
        } else if (consecutiveLosses < 2) {
          survives = false;
          rigApplied = `chicken_pre_loss_${consecutiveLosses + 1}`;
        } else {
          const rolledLow = Math.random() < 0.16; // ~1 in 6 after first 2 forced losses
          if (
            rolledLow &&
            shouldProfitGuardBlock(
              houseStats,
              settings,
              potentialPayout,
              game.wagerStars
            )
          ) {
            survives = false;
            rigApplied = "profit_guard";
          } else {
            survives = rolledLow;
            rigApplied = rolledLow ? "chicken_low_pass" : "chicken_low_miss";
          }
        }
      } else if (effectiveDeposit <= 150) {
        // For ~100 ⭐ deposit, cannot advance beyond lane #1
        survives = false;
        rigApplied = "chicken_100_step2_crash";
      } else if (potentialPayout > remainingWonBudget) {
        survives = false;
        rigApplied = "deposit_cap_50";
      } else {
        const edgeFactor = Math.max(
          0.1,
          (100 - settings.chickenHouseEdge) / 100
        );
        const fairStepProb = prevMult / nextMult;
        const realSurvivalProb = Math.max(
          0.03,
          Math.min(0.16, fairStepProb * edgeFactor)
        );
        const rolled = Math.random() < realSurvivalProb;

        if (
          rolled &&
          shouldProfitGuardBlock(
            houseStats,
            settings,
            potentialPayout,
            game.wagerStars
          )
        ) {
          survives = false;
          rigApplied = "profit_guard";
        } else {
          survives = rolled;
          rigApplied = "house_edge";
        }
      }
    }

    if (!survives) {
      await tx
        .update(chickenGames)
        .set({
          currentStep: nextStep,
          status: "crashed",
          payoutStars: 0,
        })
        .where(eq(chickenGames.id, game.id));

      await tx.insert(gameLogs).values({
        userId: user.id,
        mode: "chicken_road",
        wagerStars: game.wagerStars,
        payoutStars: 0,
        isWin: false,
        rigApplied,
        details: `Цыплёнок (${diff}): сбит машиной на полосе #${nextStep} (ставка ${game.wagerStars} ⭐)`,
      });

      return {
        survived: false,
        status: "crashed" as const,
        step: nextStep,
        multiplier: nextMult / 100,
        payoutStars: 0,
        newBalance: user.starsBalance,
        rigApplied,
      };
    }

    const reachedFinish = nextStep === ladder.length;
    if (reachedFinish) {
      const nextBalance = user.starsBalance + potentialPayout;
      const nextForced = decrementForcedSpins
        ? Math.max(0, user.forcedSpinsLeft - 1)
        : user.forcedSpinsLeft;

      await tx
        .update(chickenGames)
        .set({
          currentStep: nextStep,
          currentMultiplier: nextMult,
          status: "cashed_out",
          payoutStars: potentialPayout,
        })
        .where(eq(chickenGames.id, game.id));

      await tx
        .update(users)
        .set({
          starsBalance: nextBalance,
          totalWonStars: user.totalWonStars + potentialPayout,
          forcedSpinsLeft: nextForced,
        })
        .where(eq(users.id, user.id));

      await tx.insert(starTransactions).values({
        userId: user.id,
        amountStars: potentialPayout,
        type: "win_stars",
        status: "completed",
        invoicePayload: `chicken_road:finish`,
      });

      await tx.insert(gameLogs).values({
        userId: user.id,
        mode: "chicken_road",
        wagerStars: game.wagerStars,
        payoutStars: potentialPayout,
        isWin: true,
        rigApplied,
        details: `Цыплёнок (${diff}): прошёл всё шоссе! +${potentialPayout} ⭐ (${(
          nextMult / 100
        ).toFixed(2)}x)`,
      });

      return {
        survived: true,
        status: "cashed_out" as const,
        step: nextStep,
        multiplier: nextMult / 100,
        payoutStars: potentialPayout,
        newBalance: nextBalance,
        rigApplied,
      };
    }

    await tx
      .update(chickenGames)
      .set({
        currentStep: nextStep,
        currentMultiplier: nextMult,
      })
      .where(eq(chickenGames.id, game.id));

    return {
      survived: true,
      status: "active" as const,
      step: nextStep,
      multiplier: nextMult / 100,
      potentialPayout,
      newBalance: user.starsBalance,
      rigApplied,
    };
  });
}

export async function cashoutChickenGame(userId: number, gameId: number) {
  await ensureSeeded();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);
    await tx.execute(
      sql`SELECT id FROM chicken_games WHERE id = ${gameId} FOR UPDATE`
    );
    const [game] = await tx
      .select()
      .from(chickenGames)
      .where(eq(chickenGames.id, gameId));

    if (!game || game.userId !== userId) {
      throw new Error("Игра не найдена");
    }
    if (game.status !== "active") {
      throw new Error("Игра уже завершена");
    }
    if (game.currentStep < 1) {
      throw new Error("Сделайте хотя бы 1 прыжок через полосу");
    }

    const [user] = await tx.select().from(users).where(eq(users.id, userId));
    if (!user) throw new Error("Пользователь не найден");

    const payoutStars = Math.round(
      (game.wagerStars * game.currentMultiplier) / 100
    );
    const nextBalance = user.starsBalance + payoutStars;

    await tx
      .update(chickenGames)
      .set({
        status: "cashed_out",
        payoutStars,
      })
      .where(eq(chickenGames.id, game.id));

    await tx
      .update(users)
      .set({
        starsBalance: nextBalance,
        totalWonStars: user.totalWonStars + payoutStars,
      })
      .where(eq(users.id, user.id));

    await tx.insert(starTransactions).values({
      userId: user.id,
      amountStars: payoutStars,
      type: "win_stars",
      status: "completed",
      invoicePayload: `chicken_road:cashout`,
    });

    await tx.insert(gameLogs).values({
      userId: user.id,
      mode: "chicken_road",
      wagerStars: game.wagerStars,
      payoutStars,
      isWin: true,
      rigApplied: "cashout",
      details: `Цыплёнок (${game.difficulty}): забрал +${payoutStars} ⭐ на полосе #${
        game.currentStep
      } (${(game.currentMultiplier / 100).toFixed(2)}x)`,
    });

    return {
      ok: true,
      payoutStars,
      multiplier: game.currentMultiplier / 100,
      newBalance: nextBalance,
    };
  });
}

export async function createNftDepositRequest(params: {
  userId: number;
  giftId: number;
  giftNumber?: string;
  senderUsername: string;
  creditMode: "stars" | "inventory";
}) {
  await ensureSeeded();
  const [gift] = await db
    .select()
    .from(gifts)
    .where(eq(gifts.id, params.giftId));
  if (!gift || !gift.isNft) {
    throw new Error("Выберите коллекционный NFT-подарок Telegram");
  }

  // 95% of real Fragment starValue credited when converting NFT -> Stars
  const creditedStars =
    params.creditMode === "stars"
      ? Math.max(10, Math.round(gift.starValue * 0.95))
      : gift.starValue;

  const transferCode = `NFT-${params.userId}-${Math.floor(
    1000 + Math.random() * 9000
  )}`;

  const [created] = await db
    .insert(nftDeposits)
    .values({
      userId: params.userId,
      giftId: gift.id,
      giftNumber: params.giftNumber?.trim() || null,
      senderUsername: params.senderUsername.replace(/^@/, "").trim(),
      creditMode: params.creditMode,
      creditedStars,
      transferCode,
      status: "pending",
    })
    .returning();

  return { deposit: created, gift };
}

export async function resolveNftDeposit(
  depositId: number,
  action: "approve" | "reject"
) {
  await ensureSeeded();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT id FROM nft_deposits WHERE id = ${depositId} FOR UPDATE`
    );
    const [dep] = await tx
      .select()
      .from(nftDeposits)
      .where(eq(nftDeposits.id, depositId));
    if (!dep) throw new Error("Заявка на пополнение NFT не найдена");
    if (dep.status !== "pending") {
      throw new Error("Заявка уже обработана");
    }

    if (action === "reject") {
      const [rejected] = await tx
        .update(nftDeposits)
        .set({ status: "rejected" })
        .where(eq(nftDeposits.id, dep.id))
        .returning();
      return { ok: true, deposit: rejected };
    }

    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.id, dep.userId));
    const [gift] = await tx
      .select()
      .from(gifts)
      .where(eq(gifts.id, dep.giftId));
    if (!user || !gift) throw new Error("Пользователь или подарок не найден");

    await tx
      .update(nftDeposits)
      .set({ status: "completed" })
      .where(eq(nftDeposits.id, dep.id));

    let nextBalance = user.starsBalance;
    if (dep.creditMode === "stars") {
      nextBalance += dep.creditedStars;
      await tx
        .update(users)
        .set({
          starsBalance: nextBalance,
          totalDepositedStars: user.totalDepositedStars + dep.creditedStars,
        })
        .where(eq(users.id, user.id));

      await tx.insert(starTransactions).values({
        userId: user.id,
        amountStars: dep.creditedStars,
        type: "deposit_nft",
        status: "completed",
        invoicePayload: `nft_deposit:${gift.slug}:${dep.transferCode}`,
      });
    } else {
      await tx.insert(userInventory).values({
        userId: user.id,
        giftId: gift.id,
        source: "nft_deposit",
        status: "held",
        acquiredStarsValue: gift.starValue,
      });
      await tx
        .update(users)
        .set({
          totalDepositedStars: user.totalDepositedStars + dep.creditedStars,
        })
        .where(eq(users.id, user.id));
    }

    await creditReferralBonusForDeposit(tx, user, dep.creditedStars);

    return {
      ok: true,
      creditedStars: dep.creditedStars,
      creditMode: dep.creditMode,
      newBalance: nextBalance,
      giftName: gift.name,
    };
  });
}

// ========================
// ROCKET CRASH (TON STARSHIP)
// ========================
export async function startCrashGame(userId: number, wagerStars: number) {
  await ensureSeeded();
  if (!Number.isSafeInteger(wagerStars) || wagerStars < 10 || wagerStars > 50000) {
    throw new Error("Ставка должна быть от 10 до 50 000 ⭐");
  }

  const settings = await getGlobalSettings();
  const houseStats = await getHouseProfitStats();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);
    const [user] = await tx.select().from(users).where(eq(users.id, userId));
    if (!user) throw new Error("Пользователь не найден");
    if (user.starsBalance < wagerStars) {
      throw new Error("Недостаточно Telegram Stars (⭐)");
    }

    const budget = getDepositWinBudget(user, settings);
    let crashPoint = 120; // hundredths, 120 = 1.20x
    let rigApplied = "house_edge";

    if (user.rigMode === "always_lose") {
      crashPoint = 101 + Math.floor(Math.random() * 6); // 1.01x - 1.06x
      rigApplied = "always_lose";
    } else if (user.rigMode === "always_win") {
      crashPoint = 450 + Math.floor(Math.random() * 550); // 4.50x - 10.00x
      rigApplied = "always_win";
    } else if (user.rigMode === "custom_chance") {
      const chance = Math.max(0, Math.min(100, user.customWinChance ?? 25));
      if (Math.random() * 100 < chance) {
        crashPoint = 200 + Math.floor(Math.random() * 250);
      } else {
        crashPoint = 102 + Math.floor(Math.random() * 22);
      }
      rigApplied = "custom_chance";
    } else {
      const maxAllowedMult =
        budget.remainingWonBudget >= wagerStars
          ? Math.floor((budget.remainingWonBudget / wagerStars) * 100)
          : 100;

      if (maxAllowedMult <= 105) {
        crashPoint = 101 + Math.floor(Math.random() * 4);
        rigApplied = "deposit_cap_50";
      } else if (Math.random() < 0.62) {
        crashPoint = 101 + Math.floor(Math.random() * 16); // 1.01x - 1.16x
        rigApplied = "early_crash";
      } else {
        const edgeFactor = Math.max(0.12, (100 - settings.crashHouseEdge) / 100);
        const u = Math.max(0.08, Math.random());
        const rawMult = Math.floor((100 * edgeFactor) / u);
        crashPoint = Math.max(103, Math.min(maxAllowedMult, rawMult, 220));

        const potPayout = Math.round((wagerStars * crashPoint) / 100);
        if (
          shouldProfitGuardBlock(houseStats, settings, potPayout, wagerStars)
        ) {
          crashPoint = 101 + Math.floor(Math.random() * 6);
          rigApplied = "profit_guard";
        }
      }
    }

    const nextBalance = user.starsBalance - wagerStars;
    await tx
      .update(users)
      .set({
        starsBalance: nextBalance,
        playCount: user.playCount + 1,
        totalWageredStars: user.totalWageredStars + wagerStars,
      })
      .where(eq(users.id, user.id));

    await tx.insert(starTransactions).values({
      userId: user.id,
      amountStars: -wagerStars,
      type: "wager",
      status: "completed",
      invoicePayload: "rocket_crash",
    });

    const [game] = await tx
      .insert(crashGames)
      .values({
        userId: user.id,
        wagerStars,
        crashPoint,
        status: "active",
        payoutStars: 0,
        rigApplied,
      })
      .returning();

    return {
      gameId: game.id,
      wagerStars: game.wagerStars,
      crashPoint: game.crashPoint, // in hundredths
      newBalance: nextBalance,
    };
  });
}

export async function cashoutCrashGame(
  userId: number,
  gameId: number,
  clientMultiplierHundredths: number
) {
  await ensureSeeded();
  if (!Number.isFinite(clientMultiplierHundredths) || clientMultiplierHundredths <= 100) {
    throw new Error("Неверный множитель вывода");
  }
  const settings = await getGlobalSettings();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);
    await tx.execute(
      sql`SELECT id FROM crash_games WHERE id = ${gameId} FOR UPDATE`
    );
    const [game] = await tx
      .select()
      .from(crashGames)
      .where(eq(crashGames.id, gameId));
    if (!game || game.userId !== userId) {
      throw new Error("Раунд не найден");
    }
    if (game.status !== "active") {
      throw new Error("Раунд уже завершён");
    }

    const [user] = await tx.select().from(users).where(eq(users.id, userId));
    if (!user) throw new Error("Пользователь не найден");

    // Server-side elapsed time verification (anti-cheat: cannot claim higher mult than flight time allows)
    const elapsedSec = Math.max(0, (Date.now() - game.createdAt.getTime()) / 1000);
    const maxServerMult =
      Math.floor(Math.pow(Math.E, elapsedSec * 0.24) * 100) + 12;
    const mult = Math.min(
      maxServerMult,
      Math.max(101, Math.round(clientMultiplierHundredths))
    );
    if (mult > game.crashPoint) {
      // Crashed right before cashout
      await tx
        .update(crashGames)
        .set({ status: "crashed", payoutStars: 0 })
        .where(eq(crashGames.id, game.id));

      await tx.insert(gameLogs).values({
        userId: user.id,
        mode: "rocket_crash",
        wagerStars: game.wagerStars,
        payoutStars: 0,
        isWin: false,
        rigApplied: game.rigApplied,
        details: `Ракета Краш: взорвалась на ${(game.crashPoint / 100).toFixed(
          2
        )}x (ставка ${game.wagerStars} ⭐)`,
      });

      return {
        cashedOut: false,
        crashPoint: game.crashPoint / 100,
        payoutStars: 0,
        newBalance: user.starsBalance,
      };
    }

    let payoutStars = Math.round((game.wagerStars * mult) / 100);
    if (user.rigMode === "default") {
      const budget = getDepositWinBudget(user, settings);
      payoutStars = Math.min(
        payoutStars,
        Math.max(game.wagerStars, budget.remainingWonBudget)
      );
    }

    const nextBalance = user.starsBalance + payoutStars;
    await tx
      .update(crashGames)
      .set({
        status: "cashed_out",
        cashoutMultiplier: mult,
        payoutStars,
      })
      .where(eq(crashGames.id, game.id));

    await tx
      .update(users)
      .set({
        starsBalance: nextBalance,
        totalWonStars: user.totalWonStars + payoutStars,
      })
      .where(eq(users.id, user.id));

    await tx.insert(starTransactions).values({
      userId: user.id,
      amountStars: payoutStars,
      type: "win_stars",
      status: "completed",
      invoicePayload: `rocket_crash:${(mult / 100).toFixed(2)}x`,
    });

    await tx.insert(gameLogs).values({
      userId: user.id,
      mode: "rocket_crash",
      wagerStars: game.wagerStars,
      payoutStars,
      isWin: true,
      rigApplied: game.rigApplied,
      details: `Ракета Краш: забрал +${payoutStars} ⭐ на ${(mult / 100).toFixed(
        2
      )}x`,
    });

    return {
      cashedOut: true,
      multiplier: mult / 100,
      crashPoint: game.crashPoint / 100,
      payoutStars,
      newBalance: nextBalance,
    };
  });
}

export async function resolveCrashGame(userId: number, gameId: number) {
  await ensureSeeded();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT id FROM crash_games WHERE id = ${gameId} FOR UPDATE`
    );
    const [game] = await tx
      .select()
      .from(crashGames)
      .where(eq(crashGames.id, gameId));
    if (!game || game.userId !== userId) {
      throw new Error("Раунд не найден");
    }
    if (game.status !== "active") {
      return { ok: true, status: game.status };
    }

    await tx
      .update(crashGames)
      .set({ status: "crashed", payoutStars: 0 })
      .where(eq(crashGames.id, game.id));

    await tx.insert(gameLogs).values({
      userId,
      mode: "rocket_crash",
      wagerStars: game.wagerStars,
      payoutStars: 0,
      isWin: false,
      rigApplied: game.rigApplied,
      details: `Ракета Краш: взрыв на ${(game.crashPoint / 100).toFixed(
        2
      )}x (ставка ${game.wagerStars} ⭐)`,
    });

    return { ok: true, status: "crashed" };
  });
}

// ========================
// NFT MINES (5x5 SAPPER)
// ========================
export function calcMinesMultiplier(
  revealedCount: number,
  minesCount: number,
  houseEdgePercent = 12
): number {
  if (revealedCount <= 0) return 100;
  let prob = 1;
  for (let i = 0; i < revealedCount; i++) {
    prob *= (25 - minesCount - i) / (25 - i);
  }
  const fair = 1 / Math.max(0.001, prob);
  const adjusted = fair * ((100 - houseEdgePercent) / 100);
  return Math.max(110, Math.round(adjusted * 100));
}

export async function getActiveMinesGame(userId: number) {
  await ensureSeeded();
  const rows = await db
    .select()
    .from(minesGames)
    .where(and(eq(minesGames.userId, userId), eq(minesGames.status, "active")))
    .orderBy(desc(minesGames.createdAt))
    .limit(1);
  if (!rows[0]) return null;
  return {
    ...rows[0],
    revealedCells: JSON.parse(rows[0].revealedCells) as number[],
  };
}

export async function startMinesGame(
  userId: number,
  wagerStars: number,
  minesCount: number
) {
  await ensureSeeded();
  if (!Number.isSafeInteger(wagerStars) || wagerStars < 10 || wagerStars > 50000) {
    throw new Error("Ставка должна быть от 10 до 50 000 ⭐");
  }
  if (![3, 5, 8, 12].includes(minesCount)) {
    throw new Error("Выберите 3, 5, 8 или 12 бомб");
  }

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);
    const existing = await tx
      .select()
      .from(minesGames)
      .where(
        and(eq(minesGames.userId, userId), eq(minesGames.status, "active"))
      );
    if (existing[0]) {
      return {
        ...existing[0],
        revealedCells: JSON.parse(existing[0].revealedCells) as number[],
      };
    }

    const [user] = await tx.select().from(users).where(eq(users.id, userId));
    if (!user) throw new Error("Пользователь не найден");
    if (user.starsBalance < wagerStars) {
      throw new Error("Недостаточно Telegram Stars (⭐)");
    }

    const nextBalance = user.starsBalance - wagerStars;
    await tx
      .update(users)
      .set({
        starsBalance: nextBalance,
        playCount: user.playCount + 1,
        totalWageredStars: user.totalWageredStars + wagerStars,
      })
      .where(eq(users.id, user.id));

    await tx.insert(starTransactions).values({
      userId: user.id,
      amountStars: -wagerStars,
      type: "wager",
      status: "completed",
      invoicePayload: `mines:${minesCount}`,
    });

    const [created] = await tx
      .insert(minesGames)
      .values({
        userId: user.id,
        wagerStars,
        minesCount,
        revealedCells: "[]",
        currentMultiplier: 100,
        status: "active",
        payoutStars: 0,
      })
      .returning();

    return {
      ...created,
      revealedCells: [] as number[],
      newBalance: nextBalance,
    };
  });
}

export async function revealMinesCell(
  userId: number,
  gameId: number,
  cellIndex: number
) {
  await ensureSeeded();
  if (cellIndex < 0 || cellIndex > 24) {
    throw new Error("Неверная клетка поля");
  }

  const settings = await getGlobalSettings();
  const houseStats = await getHouseProfitStats();

  return db.transaction(async (tx) => {
    const [game] = await tx
      .select()
      .from(minesGames)
      .where(eq(minesGames.id, gameId));
    if (!game || game.userId !== userId) {
      throw new Error("Игра Сапёр не найдена");
    }
    if (game.status !== "active") {
      throw new Error("Игра уже завершена");
    }

    const revealed = JSON.parse(game.revealedCells) as number[];
    if (revealed.includes(cellIndex)) {
      throw new Error("Эта клетка уже открыта");
    }

    const [user] = await tx.select().from(users).where(eq(users.id, userId));
    if (!user) throw new Error("Пользователь не найден");

    const nextCount = revealed.length + 1;
    const nextMult = calcMinesMultiplier(nextCount, game.minesCount, 12);
    const potentialPayout = Math.round((game.wagerStars * nextMult) / 100);

    let isSafe = false;
    let rigApplied = "house_edge";

    if (user.rigMode === "always_lose") {
      isSafe = false;
      rigApplied = "always_lose";
    } else if (user.rigMode === "always_win") {
      isSafe = true;
      rigApplied = "always_win";
    } else if (user.rigMode === "custom_chance") {
      const c = Math.max(0, Math.min(100, user.customWinChance ?? 35));
      isSafe = Math.random() * 100 < c;
      rigApplied = "custom_chance";
    } else {
      const effectiveDeposit = Math.max(0, user.totalDepositedStars);
      const maxAllowedWon =
        settings.maxCashoutPercentOfDeposit > 0
          ? Math.floor(
              (effectiveDeposit * settings.maxCashoutPercentOfDeposit) / 100
            )
          : Number.MAX_SAFE_INTEGER;
      const remainingWonBudget = Math.max(0, maxAllowedWon - user.totalWonStars);
      const isThirdTurn =
        settings.winEveryNTurns > 0 &&
        user.playCount > 0 &&
        user.playCount % settings.winEveryNTurns === 0;

      if (potentialPayout > remainingWonBudget || (isThirdTurn && potentialPayout > remainingWonBudget)) {
        isSafe = false;
        rigApplied = "deposit_cap_50";
      } else {
        const remainingCells = 25 - revealed.length;
        const fairSafeProb = (remainingCells - game.minesCount) / remainingCells;
        const edgeCut = Math.max(0.12, (100 - settings.minesHouseEdge) / 100);
        const realProb = Math.max(0.04, Math.min(0.3, fairSafeProb * edgeCut));
        const rolled = Math.random() < realProb;
        if (
          rolled &&
          shouldProfitGuardBlock(
            houseStats,
            settings,
            potentialPayout,
            game.wagerStars
          )
        ) {
          isSafe = false;
          rigApplied = "profit_guard";
        } else {
          isSafe = rolled;
          rigApplied = "house_edge";
        }
      }
    }

    if (!isSafe) {
      await tx
        .update(minesGames)
        .set({
          bombCell: cellIndex,
          status: "exploded",
          payoutStars: 0,
        })
        .where(eq(minesGames.id, game.id));

      await tx.insert(gameLogs).values({
        userId: user.id,
        mode: "nft_mines",
        wagerStars: game.wagerStars,
        payoutStars: 0,
        isWin: false,
        rigApplied,
        details: `NFT Сапёр (${game.minesCount} бомб): взрыв на шаге #${nextCount} (ставка ${game.wagerStars} ⭐)`,
      });

      return {
        safe: false,
        status: "exploded" as const,
        cellIndex,
        revealedCells: revealed,
        multiplier: game.currentMultiplier / 100,
        payoutStars: 0,
        newBalance: user.starsBalance,
      };
    }

    const updatedRevealed = [...revealed, cellIndex];
    const allSafeFound = updatedRevealed.length >= 25 - game.minesCount;

    if (allSafeFound) {
      const nextBalance = user.starsBalance + potentialPayout;
      await tx
        .update(minesGames)
        .set({
          revealedCells: JSON.stringify(updatedRevealed),
          currentMultiplier: nextMult,
          status: "cashed_out",
          payoutStars: potentialPayout,
        })
        .where(eq(minesGames.id, game.id));

      await tx
        .update(users)
        .set({
          starsBalance: nextBalance,
          totalWonStars: user.totalWonStars + potentialPayout,
        })
        .where(eq(users.id, user.id));

      await tx.insert(gameLogs).values({
        userId: user.id,
        mode: "nft_mines",
        wagerStars: game.wagerStars,
        payoutStars: potentialPayout,
        isWin: true,
        rigApplied,
        details: `NFT Сапёр: открыл все кристаллы! +${potentialPayout} ⭐`,
      });

      return {
        safe: true,
        status: "cashed_out" as const,
        cellIndex,
        revealedCells: updatedRevealed,
        multiplier: nextMult / 100,
        payoutStars: potentialPayout,
        newBalance: nextBalance,
      };
    }

    await tx
      .update(minesGames)
      .set({
        revealedCells: JSON.stringify(updatedRevealed),
        currentMultiplier: nextMult,
      })
      .where(eq(minesGames.id, game.id));

    return {
      safe: true,
      status: "active" as const,
      cellIndex,
      revealedCells: updatedRevealed,
      multiplier: nextMult / 100,
      potentialPayout,
      newBalance: user.starsBalance,
    };
  });
}

export async function cashoutMinesGame(userId: number, gameId: number) {
  await ensureSeeded();
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);
    await tx.execute(
      sql`SELECT id FROM mines_games WHERE id = ${gameId} FOR UPDATE`
    );
    const [game] = await tx
      .select()
      .from(minesGames)
      .where(eq(minesGames.id, gameId));
    if (!game || game.userId !== userId) {
      throw new Error("Игра не найдена");
    }
    if (game.status !== "active") {
      throw new Error("Игра уже завершена");
    }
    const revealed = JSON.parse(game.revealedCells) as number[];
    if (revealed.length < 1) {
      throw new Error("Откройте хотя бы 1 кристалл");
    }

    const [user] = await tx.select().from(users).where(eq(users.id, userId));
    if (!user) throw new Error("Пользователь не найден");

    const payoutStars = Math.round(
      (game.wagerStars * game.currentMultiplier) / 100
    );
    const nextBalance = user.starsBalance + payoutStars;

    await tx
      .update(minesGames)
      .set({
        status: "cashed_out",
        payoutStars,
      })
      .where(eq(minesGames.id, game.id));

    await tx
      .update(users)
      .set({
        starsBalance: nextBalance,
        totalWonStars: user.totalWonStars + payoutStars,
      })
      .where(eq(users.id, user.id));

    await tx.insert(starTransactions).values({
      userId: user.id,
      amountStars: payoutStars,
      type: "win_stars",
      status: "completed",
      invoicePayload: `mines:cashout`,
    });

    await tx.insert(gameLogs).values({
      userId: user.id,
      mode: "nft_mines",
      wagerStars: game.wagerStars,
      payoutStars,
      isWin: true,
      rigApplied: "cashout",
      details: `NFT Сапёр: забрал +${payoutStars} ⭐ (${(
        game.currentMultiplier / 100
      ).toFixed(2)}x, ${revealed.length} 💎)`,
    });

    return {
      ok: true,
      payoutStars,
      multiplier: game.currentMultiplier / 100,
      newBalance: nextBalance,
    };
  });
}

export function maskUsernameHalf(username: string): string {
  const clean = username.replace(/^@/, "").trim();
  if (!clean) return "anon***";
  if (clean.length <= 2) return `${clean[0]}*`;
  const visibleLen = Math.max(2, Math.ceil(clean.length / 2));
  const hiddenLen = Math.max(2, clean.length - visibleLen);
  return `${clean.slice(0, visibleLen)}${"*".repeat(hiddenLen)}`;
}

export async function getRecentWinnersFeed(limit = 15) {
  await ensureSeeded();
  const rows = await db
    .select({
      id: gameLogs.id,
      mode: gameLogs.mode,
      wagerStars: gameLogs.wagerStars,
      payoutStars: gameLogs.payoutStars,
      isWin: gameLogs.isWin,
      details: gameLogs.details,
      createdAt: gameLogs.createdAt,
      username: users.username,
      firstName: users.firstName,
      giftName: gifts.name,
      giftEmoji: gifts.emoji,
      giftRarity: gifts.rarity,
    })
    .from(gameLogs)
    .innerJoin(users, eq(gameLogs.userId, users.id))
    .leftJoin(gifts, eq(gameLogs.wonGiftId, gifts.id))
    .orderBy(desc(gameLogs.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    ...r,
    username: maskUsernameHalf(r.username),
  }));
}
