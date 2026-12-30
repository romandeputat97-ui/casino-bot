import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";

export const gifts = pgTable("gifts", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  emoji: text("emoji").notNull(),
  rarity: text("rarity").notNull(), // 'common' | 'rare' | 'epic' | 'legendary' | 'mythic'
  starValue: integer("star_value").notNull(),
  floorTon: text("floor_ton").notNull().default("—"),
  usdValue: integer("usd_value").notNull().default(1), // Approximate real USD value
  imageType: text("image_type").notNull(),
  accentColor: text("accent_color").notNull(),
  isNft: boolean("is_nft").notNull().default(true),
});

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  telegramId: text("telegram_id").notNull().unique(),
  username: text("username").notNull(),
  firstName: text("first_name").notNull(),
  avatarColor: text("avatar_color").notNull().default("#2AABEE"),
  starsBalance: integer("stars_balance").notNull().default(0),
  totalDepositedStars: integer("total_deposited_stars").notNull().default(0),
  totalWageredStars: integer("total_wagered_stars").notNull().default(0),
  totalWonStars: integer("total_won_stars").notNull().default(0),
  totalWithdrawnStars: integer("total_withdrawn_stars").notNull().default(0),
  playCount: integer("play_count").notNull().default(0),
  rigMode: text("rig_mode").notNull().default("default"), // 'default' | 'always_lose' | 'always_win' | 'custom_chance'
  customWinChance: integer("custom_win_chance"),
  forcedGiftId: integer("forced_gift_id").references(() => gifts.id, {
    onDelete: "set null",
  }),
  forcedSpinsLeft: integer("forced_spins_left").notNull().default(0),
  referredByUserId: integer("referred_by_user_id"),
  referralCode: text("referral_code"),
  referralEarnedStars: integer("referral_earned_stars").notNull().default(0),
  isAdmin: boolean("is_admin").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const cases = pgTable("cases", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  priceStars: integer("price_stars").notNull(),
  badge: text("badge").notNull().default("NFT"),
  accentColor: text("accent_color").notNull().default("#2AABEE"),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const caseItems = pgTable("case_items", {
  id: serial("id").primaryKey(),
  caseId: integer("case_id")
    .notNull()
    .references(() => cases.id, { onDelete: "cascade" }),
  giftId: integer("gift_id")
    .notNull()
    .references(() => gifts.id, { onDelete: "cascade" }),
  weight: integer("weight").notNull(),
});

export const userInventory = pgTable("user_inventory", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  giftId: integer("gift_id")
    .notNull()
    .references(() => gifts.id, { onDelete: "cascade" }),
  source: text("source").notNull(), // 'case' | 'wheel' | 'upgrade'
  status: text("status").notNull().default("held"), // 'held' | 'sold' | 'withdrawn' | 'upgraded'
  withdrawTarget: text("withdraw_target"),
  acquiredStarsValue: integer("acquired_stars_value").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const gameLogs = pgTable("game_logs", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  mode: text("mode").notNull(), // 'case' | 'wheel_1in3' | 'upgrade'
  caseId: integer("case_id").references(() => cases.id, {
    onDelete: "set null",
  }),
  wagerStars: integer("wager_stars").notNull(),
  payoutStars: integer("payout_stars").notNull().default(0),
  wonGiftId: integer("won_gift_id").references(() => gifts.id, {
    onDelete: "set null",
  }),
  isWin: boolean("is_win").notNull(),
  rigApplied: text("rig_applied").notNull().default("house_edge"),
  details: text("details"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const starTransactions = pgTable("star_transactions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  amountStars: integer("amount_stars").notNull(),
  type: text("type").notNull(), // 'deposit_xtr' | 'sell_gift' | 'wager' | 'win_stars' | 'admin_grant'
  status: text("status").notNull().default("completed"), // 'pending' | 'completed' | 'failed'
  telegramChargeId: text("telegram_charge_id"),
  invoicePayload: text("invoice_payload"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const globalSettings = pgTable("global_settings", {
  id: integer("id").primaryKey().default(1),
  houseEdgePercent: integer("house_edge_percent").notNull().default(72),
  baseNftDropChance: integer("base_nft_drop_chance").notNull().default(17),
  wheel1in3Chance: integer("wheel_1in3_chance").notNull().default(25),
  wheel1in3Multiplier: integer("wheel_1in3_multiplier").notNull().default(240), // 240 = 2.40x
  upgradeHouseEdge: integer("upgrade_house_edge").notNull().default(10),
  chickenHouseEdge: integer("chicken_house_edge").notNull().default(55),
  crashHouseEdge: integer("crash_house_edge").notNull().default(57),
  minesHouseEdge: integer("mines_house_edge").notNull().default(57),
  winEveryNTurns: integer("win_every_n_turns").notNull().default(3),
  maxCashoutPercentOfDeposit: integer("max_cashout_percent_of_deposit")
    .notNull()
    .default(50),
  referralBonusPercent: integer("referral_bonus_percent").notNull().default(5),
  strictProfitGuard: boolean("strict_profit_guard").notNull().default(true),
  adminPin: text("admin_pin").notNull().default("7777"),
  botUsername: text("bot_username").notNull().default("xenondrop_bot"),
  botToken: text("bot_token"),
  webhookSecret: text("webhook_secret"),
  adminTelegramId: text("admin_telegram_id"),
});

export const crashGames = pgTable("crash_games", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  wagerStars: integer("wager_stars").notNull(),
  crashPoint: integer("crash_point").notNull(), // 150 = 1.50x
  cashoutMultiplier: integer("cashout_multiplier"), // null until cashed out
  status: text("status").notNull().default("active"), // 'active' | 'cashed_out' | 'crashed'
  payoutStars: integer("payout_stars").notNull().default(0),
  rigApplied: text("rig_applied").notNull().default("house_edge"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const minesGames = pgTable("mines_games", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  wagerStars: integer("wager_stars").notNull(),
  minesCount: integer("mines_count").notNull().default(5),
  revealedCells: text("revealed_cells").notNull().default("[]"), // JSON array of indices 0..24
  bombCell: integer("bomb_cell"), // index where bomb hit
  currentMultiplier: integer("current_multiplier").notNull().default(100), // 100 = 1.00x
  status: text("status").notNull().default("active"), // 'active' | 'cashed_out' | 'exploded'
  payoutStars: integer("payout_stars").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const chickenGames = pgTable("chicken_games", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  wagerStars: integer("wager_stars").notNull(),
  difficulty: text("difficulty").notNull().default("medium"), // 'easy' | 'medium' | 'hard'
  currentStep: integer("current_step").notNull().default(0), // 0..8
  currentMultiplier: integer("current_multiplier").notNull().default(100), // 100 = 1.00x
  status: text("status").notNull().default("active"), // 'active' | 'cashed_out' | 'crashed'
  payoutStars: integer("payout_stars").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const nftDeposits = pgTable("nft_deposits", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  giftId: integer("gift_id")
    .notNull()
    .references(() => gifts.id, { onDelete: "cascade" }),
  giftNumber: text("gift_number"),
  senderUsername: text("sender_username").notNull(),
  creditMode: text("credit_mode").notNull().default("stars"), // 'stars' | 'inventory'
  creditedStars: integer("credited_stars").notNull(),
  transferCode: text("transfer_code").notNull(),
  status: text("status").notNull().default("pending"), // 'pending' | 'completed' | 'rejected'
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const casePromoCodes = pgTable("case_promo_codes", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  caseId: integer("case_id")
    .notNull()
    .references(() => cases.id, { onDelete: "cascade" }),
  discountPercent: integer("discount_percent").notNull().default(100), // 100 = free open
  maxUses: integer("max_uses").notNull().default(1),
  usedCount: integer("used_count").notNull().default(0),
  targetUsername: text("target_username"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const promoRedemptions = pgTable("promo_redemptions", {
  id: serial("id").primaryKey(),
  promoId: integer("promo_id")
    .notNull()
    .references(() => casePromoCodes.id, { onDelete: "cascade" }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  caseId: integer("case_id")
    .notNull()
    .references(() => cases.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
