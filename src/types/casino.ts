export type GiftRarity = "common" | "rare" | "epic" | "legendary" | "mythic";

export interface Gift {
  id: number;
  slug: string;
  name: string;
  emoji: string;
  rarity: GiftRarity;
  starValue: number;
  floorTon: string;
  usdValue: number;
  imageType: string;
  accentColor: string;
  isNft: boolean;
}

export interface CasinoCase {
  id: number;
  slug: string;
  name: string;
  description: string;
  priceStars: number;
  badge: string;
  accentColor: string;
  isActive: boolean;
  items: Gift[];
}

export interface InventoryItem {
  id: number;
  status: "held" | "sold" | "withdrawn" | "upgraded";
  source: string;
  withdrawTarget: string | null;
  acquiredStarsValue: number;
  createdAt: string;
  gift: Gift;
}

export interface FeedEntry {
  id: number;
  mode: string;
  wagerStars: number;
  payoutStars: number;
  isWin: boolean;
  details: string | null;
  createdAt: string;
  username: string;
  firstName: string;
  giftName: string | null;
  giftEmoji: string | null;
  giftRarity: GiftRarity | null;
}

export interface PlayerUser {
  id: number;
  telegramId: string;
  username: string;
  firstName: string;
  avatarColor: string;
  starsBalance: number;
  isAdmin: boolean;
}

export interface QuickAccount {
  id: number;
  telegramId: string;
  username: string;
  firstName: string;
  starsBalance: number;
  avatarColor: string;
  isAdmin: boolean;
}

export interface ActiveChickenGame {
  id: number;
  wagerStars: number;
  difficulty: "easy" | "medium" | "hard";
  currentStep: number;
  currentMultiplier: number; // 132 = 1.32x
  status: "active" | "cashed_out" | "crashed";
}

export interface ActiveMinesGame {
  id: number;
  wagerStars: number;
  minesCount: number;
  revealedCells: number[];
  currentMultiplier: number; // 135 = 1.35x
  status: "active" | "cashed_out" | "exploded";
}

export interface ReferralStats {
  referralCode: string;
  referralBonusPercent: number;
  referralsCount: number;
  referralEarnedStars: number;
  invited: Array<{
    id: number;
    username: string;
    depositedStars: number;
    createdAt: string;
  }>;
}

export interface BootstrapData {
  user: PlayerUser;
  cases: CasinoCase[];
  gifts: Gift[];
  inventory: InventoryItem[];
  feed: FeedEntry[];
  quickAccounts: QuickAccount[];
  activeChickenGame: ActiveChickenGame | null;
  activeMinesGame: ActiveMinesGame | null;
  referral: ReferralStats;
  config: {
    wheel1in3Multiplier: number;
    upgradeHouseEdge: number;
    botUsername: string;
    telegramLiveMode: boolean;
  };
}
