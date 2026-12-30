"use client";

import { useState } from "react";
import type { ReferralStats } from "@/types/casino";
import { Users, Copy, Check, Star, Share2, Sparkles } from "lucide-react";

interface ReferralPanelProps {
  referral: ReferralStats;
  botUsername: string;
}

export function ReferralPanel({ referral, botUsername }: ReferralPanelProps) {
  const [copiedType, setCopiedType] = useState<"web" | "tg" | null>(null);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://xenondrop.app";

  const webRefLink = `${origin}/?ref=${referral.referralCode}`;
  const tgRefLink = `https://t.me/${botUsername}?start=${referral.referralCode}`;

  function handleCopy(text: string, kind: "web" | "tg") {
    navigator.clipboard.writeText(text);
    setCopiedType(kind);
    setTimeout(() => setCopiedType(null), 2400);
  }

  return (
    <section className="rounded-3xl border border-white/15 bg-[#121622] bg-cyber-grid p-5 sm:p-7 shadow-2xl space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2AABEE]/20 border border-[#2AABEE]/40 text-[#2AABEE] text-xs font-extrabold mb-2">
            <Users className="w-3.5 h-3.5" />
            РЕФЕРАЛЬНАЯ ПРОГРАММА • +{referral.referralBonusPercent}% С ДЕПОЗИТОВ
          </div>
          <h2 className="text-2xl font-extrabold text-white">
            Приглашай друзей и зарабатывай Telegram Stars
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Делитесь своей персональной ссылкой в Telegram или браузере. С
            каждого пополнения приглашённого друга вы получаете{" "}
            <b className="text-[#FFB800]">
              +{referral.referralBonusPercent}% в ⭐
            </b>{" "}
            моментально на баланс!
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 shrink-0">
          <div className="rounded-2xl bg-[#090B10] border border-white/10 px-4 py-3 text-center">
            <div className="text-[10px] font-bold uppercase text-slate-400">
              Приглашено
            </div>
            <div className="text-2xl font-mono-num font-black text-white mt-0.5">
              {referral.referralsCount}
            </div>
          </div>
          <div className="rounded-2xl bg-[#090B10] border border-amber-400/35 px-4 py-3 text-center">
            <div className="text-[10px] font-bold uppercase text-amber-300">
              Заработано
            </div>
            <div className="text-2xl font-mono-num font-black text-[#FFB800] flex items-center justify-center gap-1 mt-0.5">
              {referral.referralEarnedStars.toLocaleString("ru-RU")}
              <Star className="w-4 h-4 fill-[#FFB800]" />
            </div>
          </div>
        </div>
      </div>

      {/* Links */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#2AABEE]/35 bg-[#090B10]/90 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#2AABEE] flex items-center gap-1.5">
              <Share2 className="w-4 h-4" />
              Ссылка для Telegram-бота
            </span>
            <span className="text-[10px] text-slate-400">
              Открывает бота + привязка
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={tgRefLink}
              className="flex-1 rounded-xl bg-[#121622] border border-white/10 px-3 py-2 text-xs font-mono-num text-white outline-none"
            />
            <button
              type="button"
              onClick={() => handleCopy(tgRefLink, "tg")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2AABEE] hover:brightness-110 text-white text-xs font-extrabold cursor-pointer shrink-0"
            >
              {copiedType === "tg" ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Скопировано
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Копировать
                </>
              )}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-400/35 bg-[#090B10]/90 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#FFB800] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              Прямая ссылка на сайт
            </span>
            <span className="text-[10px] text-slate-400">
              Код: {referral.referralCode}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={webRefLink}
              className="flex-1 rounded-xl bg-[#121622] border border-white/10 px-3 py-2 text-xs font-mono-num text-white outline-none"
            />
            <button
              type="button"
              onClick={() => handleCopy(webRefLink, "web")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFB800] hover:brightness-110 text-slate-950 text-xs font-extrabold cursor-pointer shrink-0"
            >
              {copiedType === "web" ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Скопировано
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Копировать
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Invited friends list */}
      <div className="rounded-2xl border border-white/10 bg-[#090B10]/85 p-4">
        <div className="text-xs font-bold uppercase text-slate-400 mb-3">
          Ваши рефералы ({referral.invited.length})
        </div>
        {referral.invited.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Пока никто не перешёл по вашей ссылке. Отправьте её друзьям в
            Telegram!
          </div>
        ) : (
          <div className="space-y-2">
            {referral.invited.map((friend) => (
              <div
                key={friend.id}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#121622] border border-white/5 text-xs"
              >
                <span className="font-bold text-white">@{friend.username}</span>
                <span className="text-slate-400">
                  Депозитов:{" "}
                  <b className="text-[#FFB800] font-mono-num">
                    {friend.depositedStars.toLocaleString("ru-RU")} ⭐
                  </b>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
