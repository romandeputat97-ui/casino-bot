import { db } from "@/db";
import {
  cases,
  caseItems,
  gifts,
  globalSettings,
  users,
  gameLogs,
  starTransactions,
} from "@/db/schema";
import { count, eq } from "drizzle-orm";
import { REAL_GIFTS_CATALOG } from "./all-telegram-gifts";

let seededPromise: Promise<void> | null = null;

export async function ensureSeeded() {
  if (!seededPromise) {
    seededPromise = runSeed().catch((err) => {
      seededPromise = null;
      throw err;
    });
  }
  return seededPromise;
}

const REAL_CASES_DEFS = [
  {
    slug: "starter-box",
    name: "Стартовый Бокс",
    description:
      "Сердце, Роза, Алмаз, Мишка Toy Bear и мифический Кубок Algorithm Cup!",
    priceStars: 50,
    badge: "СТАРТ",
    accentColor: "#2AABEE",
    sortOrder: 1,
    items: [
      { giftSlug: "star-notepad", weight: 460 },
      { giftSlug: "tg-rose", weight: 270 },
      { giftSlug: "tg-cake", weight: 130 },
      { giftSlug: "tg-diamond", weight: 80 },
      { giftSlug: "lunar-snake", weight: 20 },
      { giftSlug: "lol-pop", weight: 15 },
      { giftSlug: "desk-calendar", weight: 12 },
      { giftSlug: "toy-bear", weight: 10 },
      { giftSlug: "algorithmcup", weight: 3 },
    ],
  },
  {
    slug: "nft-collection",
    name: "NFT Коллекция",
    description:
      "Сердце, Роза, Алмаз, Мишка Toy Bear, Кубок, Lol Pop, Jelly Bunny и Magic Potion.",
    priceStars: 350,
    badge: "ХИТ",
    accentColor: "#8B5CF6",
    sortOrder: 2,
    items: [
      { giftSlug: "star-notepad", weight: 200 },
      { giftSlug: "tg-rose", weight: 200 },
      { giftSlug: "tg-diamond", weight: 220 },
      { giftSlug: "lunar-snake", weight: 120 },
      { giftSlug: "lol-pop", weight: 90 },
      { giftSlug: "desk-calendar", weight: 55 },
      { giftSlug: "jelly-bunny", weight: 40 },
      { giftSlug: "toy-bear", weight: 35 },
      { giftSlug: "magic-potion", weight: 25 },
      { giftSlug: "swisswatch", weight: 10 },
      { giftSlug: "algorithmcup", weight: 5 },
    ],
  },
  {
    slug: "hype-collabs",
    name: "Хайп & Коллабы",
    description:
      "Snoop Dogg, Khabib's Papakha, UFC Strike + Сердце, Роза, Алмаз, Мишка и Кубок!",
    priceStars: 950,
    badge: "ХИТ",
    accentColor: "#EC4899",
    sortOrder: 3,
    items: [
      { giftSlug: "star-notepad", weight: 140 },
      { giftSlug: "tg-rose", weight: 140 },
      { giftSlug: "tg-diamond", weight: 140 },
      { giftSlug: "snoopdogg", weight: 210 },
      { giftSlug: "snoopcigar", weight: 130 },
      { giftSlug: "ufcstrike", weight: 90 },
      { giftSlug: "khabibspapakha", weight: 60 },
      { giftSlug: "toy-bear", weight: 40 },
      { giftSlug: "lowrider", weight: 25 },
      { giftSlug: "westsidesign", weight: 15 },
      { giftSlug: "scaredcat", weight: 6 },
      { giftSlug: "algorithmcup", weight: 4 },
    ],
  },
  {
    slug: "durov-vault",
    name: "Тайник Дурова",
    description:
      "Сердце, Роза, Алмаз, Мишка, Кубок, Кепка Дурова и Resistance Dog!",
    priceStars: 2200,
    badge: "VIP",
    accentColor: "#FFB800",
    sortOrder: 4,
    items: [
      { giftSlug: "star-notepad", weight: 110 },
      { giftSlug: "tg-rose", weight: 110 },
      { giftSlug: "tg-diamond", weight: 120 },
      { giftSlug: "toy-bear", weight: 240 },
      { giftSlug: "crystal-rose", weight: 160 },
      { giftSlug: "vintage-cigar", weight: 100 },
      { giftSlug: "ion-gem", weight: 65 },
      { giftSlug: "durovsglasses", weight: 40 },
      { giftSlug: "precious-peach", weight: 25 },
      { giftSlug: "durov-cap", weight: 15 },
      { giftSlug: "resistancedog", weight: 10 },
      { giftSlug: "algorithmcup", weight: 5 },
    ],
  },
  {
    slug: "mythic-jackpot",
    name: "Мифический Джекпот",
    description:
      "Сердце, Роза, Алмаз, Мишка, Кубок Algorithm Cup (3 000 TON) и Plush Pepe (9 999 TON)!",
    priceStars: 5500,
    badge: "MYTHIC",
    accentColor: "#22C55E",
    sortOrder: 5,
    items: [
      { giftSlug: "star-notepad", weight: 90 },
      { giftSlug: "tg-rose", weight: 90 },
      { giftSlug: "tg-diamond", weight: 110 },
      { giftSlug: "toy-bear", weight: 220 },
      { giftSlug: "vintage-cigar", weight: 160 },
      { giftSlug: "magic-potion", weight: 120 },
      { giftSlug: "ion-gem", weight: 80 },
      { giftSlug: "heroichelmet", weight: 50 },
      { giftSlug: "precious-peach", weight: 35 },
      { giftSlug: "durov-cap", weight: 20 },
      { giftSlug: "heart-locket", weight: 12 },
      { giftSlug: "algorithmcup", weight: 8 },
      { giftSlug: "plush-pepe", weight: 5 },
    ],
  },
  {
    slug: "black-vault",
    name: "Pure Black Бокс",
    description:
      "Чисто чёрный элитный бокс за 7 777 ⭐: Black Durov's Cap, Plush Pepe, Кубок, Мишка, Алмаз, Роза и Сердце!",
    priceStars: 7777,
    badge: "BLACK",
    accentColor: "#000000",
    sortOrder: 6,
    items: [
      { giftSlug: "star-notepad", weight: 70 },
      { giftSlug: "tg-rose", weight: 70 },
      { giftSlug: "tg-diamond", weight: 90 },
      { giftSlug: "toy-bear", weight: 210 },
      { giftSlug: "electricskull", weight: 140 },
      { giftSlug: "durovsglasses", weight: 120 },
      { giftSlug: "swisswatch", weight: 95 },
      { giftSlug: "vintage-cigar", weight: 70 },
      { giftSlug: "snoopdogg", weight: 45 },
      { giftSlug: "heroichelmet", weight: 35 },
      { giftSlug: "durov-cap", weight: 25 },
      { giftSlug: "resistancedog", weight: 14 },
      { giftSlug: "algorithmcup", weight: 9 },
      { giftSlug: "intelligencecup", weight: 4 },
      { giftSlug: "plush-pepe", weight: 3 },
    ],
  },
];

async function runSeed() {
  // 1. Global settings
  await db
    .insert(globalSettings)
    .values({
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
    })
    .onConflictDoNothing();

  // 2. Upsert all 130 gifts (126 NFTs + 4 TG gifts)
  for (const g of REAL_GIFTS_CATALOG) {
    await db
      .insert(gifts)
      .values(g)
      .onConflictDoUpdate({
        target: gifts.slug,
        set: {
          name: g.name,
          emoji: g.emoji,
          rarity: g.rarity,
          starValue: g.starValue,
          floorTon: g.floorTon,
          usdValue: g.usdValue,
          imageType: g.imageType,
          accentColor: g.accentColor,
          isNft: g.isNft,
        },
      });
  }

  const allGifts = await db.select().from(gifts);
  const giftBySlug = new Map(allGifts.map((g) => [g.slug, g]));

  // 3. Upsert cases & rebuild caseItems if new cases added
  const existingPepe = giftBySlug.get("plush-pepe");
  const starterCaseRow = (
    await db.select().from(cases).where(eq(cases.slug, "starter-box"))
  )[0];
  const cupGift = giftBySlug.get("algorithmcup");
  const blackCaseRow = (
    await db.select().from(cases).where(eq(cases.slug, "black-vault"))
  )[0];
  const starterHasCup =
    starterCaseRow && cupGift
      ? (
          await db
            .select()
            .from(caseItems)
            .where(eq(caseItems.caseId, starterCaseRow.id))
        ).some((ci) => ci.giftId === cupGift.id)
      : false;
  const needsCaseRebuild = !starterCaseRow || !starterHasCup || !blackCaseRow;

  for (const def of REAL_CASES_DEFS) {
    await db
      .insert(cases)
      .values({
        slug: def.slug,
        name: def.name,
        description: def.description,
        priceStars: def.priceStars,
        badge: def.badge,
        accentColor: def.accentColor,
        isActive: true,
        sortOrder: def.sortOrder,
      })
      .onConflictDoUpdate({
        target: cases.slug,
        set: {
          name: def.name,
          description: def.description,
          priceStars: def.priceStars,
          badge: def.badge,
          accentColor: def.accentColor,
          sortOrder: def.sortOrder,
        },
      });
  }

  if (needsCaseRebuild) {
    const allCases = await db.select().from(cases);
    const caseBySlug = new Map(allCases.map((c) => [c.slug, c]));

    for (const def of REAL_CASES_DEFS) {
      const c = caseBySlug.get(def.slug);
      if (!c) continue;
      await db.delete(caseItems).where(eq(caseItems.caseId, c.id));
      const rowsToInsert = def.items
        .map((item) => {
          const g = giftBySlug.get(item.giftSlug);
          if (!g) return null;
          return {
            caseId: c.id,
            giftId: g.id,
            weight: item.weight,
          };
        })
        .filter(
          (x): x is { caseId: number; giftId: number; weight: number } =>
            x !== null
        );
      if (rowsToInsert.length > 0) {
        await db.insert(caseItems).values(rowsToInsert);
      }
    }
  }

  // 4. Sample Users
  const existingUsers = await db.select({ value: count() }).from(users);
  if ((existingUsers[0]?.value ?? 0) === 0) {
    const insertedUsers = await db
      .insert(users)
      .values([
        {
          telegramId: "7770001",
          username: "owner_admin",
          firstName: "Владелец (Вы)",
          avatarColor: "#FFB800",
          starsBalance: 25000,
          totalDepositedStars: 25000,
          totalWageredStars: 0,
          totalWonStars: 0,
          rigMode: "default",
          isAdmin: true,
        },
        {
          telegramId: "7770002",
          username: "alex_crypto",
          firstName: "Алекс",
          avatarColor: "#2AABEE",
          starsBalance: 3500,
          totalDepositedStars: 6000,
          totalWageredStars: 2850,
          totalWonStars: 825,
          rigMode: "default",
          isAdmin: false,
        },
        {
          telegramId: "7770003",
          username: "sliv_player",
          firstName: "Макс",
          avatarColor: "#EF4444",
          starsBalance: 1200,
          totalDepositedStars: 2500,
          totalWageredStars: 1300,
          totalWonStars: 150,
          rigMode: "always_lose",
          isAdmin: false,
        },
        {
          telegramId: "7770004",
          username: "vip_streamer",
          firstName: "Стример VIP",
          avatarColor: "#8B5CF6",
          starsBalance: 15000,
          totalDepositedStars: 15000,
          totalWageredStars: 1500,
          totalWonStars: 420,
          rigMode: "always_win",
          forcedGiftId: existingPepe?.id ?? null,
          forcedSpinsLeft: 1,
          isAdmin: false,
        },
      ])
      .returning();

    const alex = insertedUsers.find((u) => u.telegramId === "7770002");
    const maks = insertedUsers.find((u) => u.telegramId === "7770003");
    const heart = giftBySlug.get("star-notepad");
    const lolpop = giftBySlug.get("lol-pop");

    if (alex && lolpop) {
      await db.insert(starTransactions).values([
        {
          userId: alex.id,
          amountStars: 6000,
          type: "deposit_xtr",
          status: "completed",
          telegramChargeId: "xtr_demo_1001",
          invoicePayload: "stars_pack_6000",
        },
      ]);
      await db.insert(gameLogs).values([
        {
          userId: alex.id,
          mode: "case",
          wagerStars: 350,
          payoutStars: 415,
          wonGiftId: lolpop.id,
          isWin: true,
          rigApplied: "house_edge",
          details: "NFT Коллекция -> Lol Pop (415 ⭐ / 9 TON)",
        },
        {
          userId: alex.id,
          mode: "wheel_1in3",
          wagerStars: 500,
          payoutStars: 0,
          isWin: false,
          rigApplied: "house_edge",
          details: "Колесо 1 к 3: Проигрыш (ставка 500 ⭐)",
        },
      ]);
    }

    if (maks && heart) {
      await db.insert(starTransactions).values([
        {
          userId: maks.id,
          amountStars: 2500,
          type: "deposit_xtr",
          status: "completed",
          telegramChargeId: "xtr_demo_1002",
          invoicePayload: "stars_pack_2500",
        },
      ]);
      await db.insert(gameLogs).values([
        {
          userId: maks.id,
          mode: "case",
          wagerStars: 350,
          payoutStars: 15,
          wonGiftId: heart.id,
          isWin: false,
          rigApplied: "always_lose",
          details: "NFT Коллекция -> Сердечко Telegram (15 ⭐) [Слив]",
        },
      ]);
    }
  } else {
    const owner = await db
      .select()
      .from(users)
      .where(eq(users.telegramId, "7770001"));
    if (owner.length === 0) {
      await db.insert(users).values({
        telegramId: "7770001",
        username: "owner_admin",
        firstName: "Владелец (Вы)",
        avatarColor: "#FFB800",
        starsBalance: 25000,
        totalDepositedStars: 25000,
        rigMode: "default",
        isAdmin: true,
      });
    }
  }
}
