import { cookies, headers } from "next/headers";
import {
  getActiveTelegramConfig,
  getOrCreateUserByTelegramId,
  type UserRow,
} from "./casino-engine";
import { verifyTelegramInitData } from "./telegram";
import { verifyToken } from "./security";

export async function resolveCurrentUser(options?: {
  allowGuest?: boolean;
}): Promise<UserRow> {
  const hdrs = await headers();
  const cookieStore = await cookies();
  const tgConfig = await getActiveTelegramConfig();
  const botToken = tgConfig.botToken;

  // 1. Cryptographically verified Telegram Mini App initData header
  const initData = hdrs.get("x-telegram-init-data");
  if (initData) {
    const tgUser = verifyTelegramInitData(initData, botToken);
    if (tgUser?.id) {
      return getOrCreateUserByTelegramId(String(tgUser.id), {
        username: tgUser.username || `tg_${tgUser.id}`,
        firstName: tgUser.first_name || "Telegram User",
      });
    }
    if (botToken && !options?.allowGuest) {
      throw new Error("Недействительная подпись Telegram Mini App");
    }
  }

  // 2. Signed HMAC session token (via header or httpOnly cookie)
  const headerToken = hdrs.get("x-session-token");
  const cookieToken = cookieStore.get("tg_session")?.value;
  const session = verifyToken<{ tgId: string }>(headerToken || cookieToken);
  if (session?.tgId) {
    return getOrCreateUserByTelegramId(session.tgId);
  }

  // 3. In live Telegram production mode, block unsigned fallback access for mutations
  if (botToken) {
    if (options?.allowGuest) {
      return {
        id: 0,
        telegramId: "0",
        username: "guest",
        firstName: "Гость",
        avatarColor: "#2AABEE",
        starsBalance: 0,
        totalDepositedStars: 0,
        totalWageredStars: 0,
        totalWonStars: 0,
        totalWithdrawnStars: 0,
        playCount: 0,
        rigMode: "default",
        customWinChance: null,
        forcedGiftId: null,
        forcedSpinsLeft: 0,
        referredByUserId: null,
        referralCode: null,
        referralEarnedStars: 0,
        isAdmin: false,
        createdAt: new Date(),
      };
    }
    throw new Error("Откройте приложение через официального Telegram-бота");
  }

  // 4. Sandbox browser preview default account
  return getOrCreateUserByTelegramId("7770001");
}
