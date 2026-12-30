import crypto from "node:crypto";

export interface TelegramInitUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export function verifyTelegramInitData(
  initData: string,
  botToken?: string
): TelegramInitUser | null {
  if (!initData) return null;
  try {
    const params = new URLSearchParams(initData);
    const userStr = params.get("user");
    if (!userStr) return null;

    if (botToken) {
      const hash = params.get("hash");
      if (!hash) return null;

      // Reject stale initData older than 24 hours to prevent replay attacks
      const authDate = Number(params.get("auth_date") || 0);
      const nowSec = Math.floor(Date.now() / 1000);
      if (!authDate || nowSec - authDate > 86400) return null;

      params.delete("hash");
      const entries = Array.from(params.entries()).sort(([a], [b]) =>
        a.localeCompare(b)
      );
      const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join("\n");
      const secretKey = crypto
        .createHmac("sha256", "WebAppData")
        .update(botToken)
        .digest();
      const computedHash = crypto
        .createHmac("sha256", secretKey)
        .update(dataCheckString)
        .digest("hex");
      const bufA = Buffer.from(computedHash, "utf8");
      const bufB = Buffer.from(hash, "utf8");
      if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
        return null;
      }
    }

    return JSON.parse(userStr) as TelegramInitUser;
  } catch {
    return null;
  }
}

export async function createTelegramStarsInvoiceLink(params: {
  botToken: string;
  title: string;
  description: string;
  payload: string;
  amountStars: number;
}): Promise<{ ok: boolean; result?: string; description?: string }> {
  const res = await fetch(
    `https://api.telegram.org/bot${params.botToken}/createInvoiceLink`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: params.title,
        description: params.description,
        payload: params.payload,
        provider_token: "", // Official Telegram Stars requirement: empty string
        currency: "XTR", // Telegram Stars currency code
        prices: [
          {
            label: `${params.amountStars} Telegram Stars`,
            amount: params.amountStars,
          },
        ],
      }),
    }
  );
  return res.json();
}

export async function answerPreCheckoutQuery(
  botToken: string,
  preCheckoutQueryId: string,
  ok = true,
  errorMessage?: string
) {
  return fetch(
    `https://api.telegram.org/bot${botToken}/answerPreCheckoutQuery`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pre_checkout_query_id: preCheckoutQueryId,
        ok,
        ...(errorMessage ? { error_message: errorMessage } : {}),
      }),
    }
  );
}

export async function sendTelegramWebAppWelcome(
  botToken: string,
  chatId: number | string,
  webAppUrl: string
) {
  return fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: "✨ Добро пожаловать в **XENONDROP**!\n\nОткрывайте кейсы с коллекционными NFT-подарками Telegram, играйте в Цыплёнка, Ракету, Сапёра и апгрейдите подарки за Telegram Stars!",
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: "💎 Открыть XENONDROP",
              web_app: { url: webAppUrl },
            },
          ],
        ],
      },
    }),
  });
}

export async function notifyTelegramGiftTransfer(params: {
  botToken: string;
  chatId: string | number;
  giftName: string;
  giftEmoji: string;
  targetUsername: string;
  fromUsername: string;
}) {
  return fetch(`https://api.telegram.org/bot${params.botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: params.chatId,
      text: `🎁 **XENONDROP — Передача NFT**\n\nПодарок: ${params.giftEmoji} **${params.giftName}**\nПолучатель: @${params.targetUsername}\nОтправитель: @${params.fromUsername}\nКомиссия вывода: 25 ⭐ (оплачено)`,
      parse_mode: "Markdown",
    }),
  }).catch(() => null);
}

export async function getTelegramBotInfo(botToken: string): Promise<{
  ok: boolean;
  result?: { id: number; username?: string; first_name?: string };
  description?: string;
}> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
  return res.json();
}

export async function setTelegramChatMenuButton(
  botToken: string,
  webAppUrl: string,
  text = "💎 Открыть XENONDROP"
) {
  const res = await fetch(
    `https://api.telegram.org/bot${botToken}/setChatMenuButton`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        menu_button: {
          type: "web_app",
          text,
          web_app: { url: webAppUrl },
        },
      }),
    }
  );
  return res.json();
}

export async function getTelegramWebhookInfo(botToken: string) {
  const res = await fetch(
    `https://api.telegram.org/bot${botToken}/getWebhookInfo`
  );
  return res.json();
}

export async function setTelegramWebhook(
  botToken: string,
  webhookUrl: string,
  secretToken?: string
) {
  const res = await fetch(
    `https://api.telegram.org/bot${botToken}/setWebhook`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: webhookUrl,
        allowed_updates: ["message", "pre_checkout_query"],
        ...(secretToken ? { secret_token: secretToken } : {}),
      }),
    }
  );
  return res.json();
}
