"use client";

import { useState, useEffect } from "react";
import type { FeedEntry, Gift } from "@/types/casino";
import { Star, Zap, Flame, Trophy, Users } from "lucide-react";

interface LiveDropCard {
  uid: string;
  username: string;
  gameLabel: string;
  rewardText: string;
  starsAmount: number;
  multiplierText?: string;
  giftSlug?: string;
  isBig: boolean;
  secondsAgo: number;
}

function maskHalf(username: string): string {
  const clean = username.replace(/^@/, "").trim();
  if (!clean) return "anon***";
  if (clean.includes("*")) return clean;
  if (clean.length <= 2) return `${clean[0]}*`;
  const visibleLen = Math.max(2, Math.ceil(clean.length / 2));
  const hiddenLen = Math.max(2, clean.length - visibleLen);
  return `${clean.slice(0, visibleLen)}${"*".repeat(hiddenLen)}`;
}

const STREAM_USERNAMES = [
  "artem_ton",
  "kristina_x",
  "danya_pepe",
  "vova_nft",
  "liza_vip",
  "egor_crash",
  "ton_whale",
  "maksim_777",
  "sasha_stars",
  "alina_gem",
  "nikita_cap",
  "denis_pro",
  "roma_xtr",
  "dasha_moon",
  "igor_vault",
  "kirill_ton",
];

const FEATURED_SLUGS = [
  "plush-pepe",
  "heart-locket",
  "durov-cap",
  "precious-peach",
  "resistancedog",
  "scaredcat",
  "durovsglasses",
  "heroichelmet",
  "westsidesign",
  "lootbag",
  "ion-gem",
  "magic-potion",
  "vintage-cigar",
  "toy-bear",
  "snoopdogg",
  "khabibspapakha",
  "ufcstrike",
  "swisswatch",
  "lol-pop",
  "jelly-bunny",
];

function buildSimulatedDrop(gifts: Gift[], forceBig = false): LiveDropCard {
  const username =
    STREAM_USERNAMES[Math.floor(Math.random() * STREAM_USERNAMES.length)];
  const roll = forceBig ? 0.1 : Math.random();

  if (roll < 0.58 && gifts.length > 0) {
    const nftPool = gifts.filter(
      (g) => g.isNft && FEATURED_SLUGS.includes(g.slug)
    );
    const pool = nftPool.length > 0 ? nftPool : gifts.filter((g) => g.isNft);
    // Weight towards mid/high exciting NFTs
    const pick =
      forceBig && pool.length > 3
        ? pool[pool.length - 1 - Math.floor(Math.random() * 5)]
        : pool[Math.floor(Math.random() * pool.length)];

    const modes = ["Кейс NFT", "Апгрейд", "Тайник Дурова"];
    return {
      uid: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      username,
      gameLabel: modes[Math.floor(Math.random() * modes.length)],
      rewardText: pick.name,
      starsAmount: pick.starValue,
      giftSlug: pick.slug,
      isBig: pick.starValue >= 4000,
      secondsAgo: 1,
    };
  }

  if (roll < 0.78) {
    const mult = Number((2.4 + Math.random() * 14.5).toFixed(2));
    const bet = [250, 500, 1000, 2500][Math.floor(Math.random() * 4)];
    const win = Math.round(bet * mult);
    return {
      uid: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      username,
      gameLabel: "Ракета Краш",
      rewardText: `+${win.toLocaleString("ru-RU")} ⭐`,
      starsAmount: win,
      multiplierText: `${mult.toFixed(2)}x`,
      isBig: win >= 5000,
      secondsAgo: 1,
    };
  }

  if (roll < 0.9) {
    const mult = [3.2, 4.5, 6.5, 9.8, 15.0][Math.floor(Math.random() * 5)];
    const bet = [200, 500, 1000, 1500][Math.floor(Math.random() * 4)];
    const win = Math.round(bet * mult);
    return {
      uid: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      username,
      gameLabel: "🐥 Цыплёнок",
      rewardText: `+${win.toLocaleString("ru-RU")} ⭐`,
      starsAmount: win,
      multiplierText: `${mult.toFixed(2)}x`,
      isBig: win >= 5000,
      secondsAgo: 1,
    };
  }

  const mult = Number((2.8 + Math.random() * 6.5).toFixed(2));
  const bet = [300, 500, 1000, 2000][Math.floor(Math.random() * 4)];
  const win = Math.round(bet * mult);
  return {
    uid: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    username,
    gameLabel: "💣 NFT Сапёр",
    rewardText: `+${win.toLocaleString("ru-RU")} ⭐`,
    starsAmount: win,
    multiplierText: `${mult.toFixed(2)}x`,
    isBig: win >= 4500,
    secondsAgo: 1,
  };
}

export function LiveDropsTicker({
  feed,
  gifts,
}: {
  feed: FeedEntry[];
  gifts: Gift[];
}) {
  const [onlineCount, setOnlineCount] = useState(1284);
  const [drops, setDrops] = useState<LiveDropCard[]>(() => {
    const giftByName = new Map(gifts.map((g) => [g.name, g]));
    const realWins: LiveDropCard[] = feed
      .filter((f) => f.isWin && f.payoutStars > 0)
      .slice(0, 6)
      .map((f) => {
        const g = f.giftName ? giftByName.get(f.giftName) : undefined;
        return {
          uid: `real-${f.id}`,
          username: f.username,
          gameLabel: f.mode,
          rewardText: f.giftName
            ? f.giftName
            : `+${f.payoutStars.toLocaleString("ru-RU")} ⭐`,
          starsAmount: f.payoutStars,
          giftSlug: g?.isNft ? g.slug : undefined,
          isBig: f.payoutStars >= 4000,
          secondsAgo: 8,
        };
      });

    const initialSim = Array.from({ length: 12 }, (_, idx) =>
      buildSimulatedDrop(gifts, idx % 3 === 0)
    );
    return [...realWins, ...initialSim].slice(0, 14);
  });

  useEffect(() => {
    const timer = setInterval(() => {
      setOnlineCount((prev) =>
        Math.max(1120, prev + Math.floor(Math.random() * 19) - 9)
      );
      setDrops((prev) => {
        const nextItem = buildSimulatedDrop(gifts, Math.random() < 0.35);
        const aged = prev.map((d) => ({
          ...d,
          secondsAgo: d.secondsAgo + 3,
        }));
        return [nextItem, ...aged].slice(0, 14);
      });
    }, 3200);
    return () => clearInterval(timer);
  }, [gifts]);

  return (
    <div className="border-b border-white/10 bg-[#0A0D15]/95">
      <div className="max-w-6xl mx-auto px-3 sm:px-5 py-2 flex items-center gap-2.5 overflow-x-auto no-scrollbar">
        {/* Live Online Badge */}
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-extrabold uppercase shrink-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <Users className="w-3 h-3" />
          <span className="font-mono-num">{onlineCount.toLocaleString("ru-RU")}</span>
        </div>

        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-400/35 text-[#FFB800] text-[10px] font-extrabold uppercase shrink-0">
          <Zap className="w-3 h-3" />
          Топ Дропы
        </span>

        {drops.map((d) => (
          <div
            key={d.uid}
            className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-xl border text-[11px] shrink-0 transition-all duration-300 ${
              d.isBig
                ? "bg-gradient-to-r from-amber-500/15 to-violet-500/15 border-amber-400/45 shadow-[0_0_14px_rgba(255,184,0,0.18)]"
                : "bg-[#131826] border-white/10"
            }`}
          >
            {d.giftSlug ? (
              <img
                src={`/images/gifts/nft/${d.giftSlug}.webp`}
                alt={d.rewardText}
                className="w-5 h-5 object-contain shrink-0"
              />
            ) : (
              <Star className="w-3.5 h-3.5 fill-[#FFB800] text-[#FFB800] shrink-0" />
            )}
            <span className="font-bold text-slate-200">
              @{maskHalf(d.username)}
            </span>
            <span className="text-slate-500">→</span>
            <span className="font-extrabold text-white">{d.rewardText}</span>
            <span className="font-mono-num font-extrabold text-[#FFB800]">
              {d.multiplierText || `${d.starsAmount.toLocaleString("ru-RU")} ⭐`}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BigWinnersBoard({ gifts }: { gifts: Gift[] }) {
  const [cards, setCards] = useState<LiveDropCard[]>(() =>
    Array.from({ length: 6 }, (_, i) => buildSimulatedDrop(gifts, i < 3))
  );
  const [paidToday, setPaidToday] = useState(2845900);

  useEffect(() => {
    const t = setInterval(() => {
      const fresh = buildSimulatedDrop(gifts, Math.random() < 0.45);
      setPaidToday((p) => p + fresh.starsAmount);
      setCards((prev) =>
        [
          fresh,
          ...prev.map((c) => ({ ...c, secondsAgo: c.secondsAgo + 4 })),
        ].slice(0, 6)
      );
    }, 4200);
    return () => clearInterval(t);
  }, [gifts]);

  return (
    <section className="rounded-3xl border border-amber-400/25 bg-gradient-to-br from-[#121726] via-[#0F1320] to-[#171228] p-5 shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-extrabold uppercase mb-1.5">
            <Flame className="w-3 h-3 text-[#FFB800]" />
            В прямом эфире • Крупные заносы
          </div>
          <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#FFB800]" />
            Последние выигрыши игроков
          </h2>
        </div>

        <div className="rounded-2xl bg-[#090B10]/90 border border-amber-400/30 px-4 py-2 text-right">
          <div className="text-[10px] font-bold uppercase text-slate-400">
            Выдано подарков и ⭐ за 24ч
          </div>
          <div className="text-lg font-mono-num font-black text-[#FFB800] flex items-center justify-end gap-1">
            {paidToday.toLocaleString("ru-RU")}
            <Star className="w-4 h-4 fill-[#FFB800]" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {cards.map((c) => (
          <div
            key={c.uid}
            className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition-all ${
              c.isBig
                ? "border-amber-400/45 bg-gradient-to-r from-amber-500/10 via-[#141928] to-violet-500/10 shadow-[0_0_20px_rgba(255,184,0,0.12)]"
                : "border-white/10 bg-[#0A0D16]/90"
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {c.giftSlug ? (
                <img
                  src={`/images/gifts/nft/${c.giftSlug}.webp`}
                  alt={c.rewardText}
                  className="w-12 h-12 object-contain shrink-0 drop-shadow-[0_6px_12px_rgba(0,0,0,0.75)]"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
                  <Star className="w-6 h-6 fill-[#FFB800] text-[#FFB800]" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold text-white truncate">
                    @{maskHalf(c.username)}
                  </span>
                  {c.multiplierText && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono-num text-[10px] font-extrabold">
                      {c.multiplierText}
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-bold text-[#2AABEE] truncate">
                  {c.gameLabel} → {c.rewardText}
                </div>
                <div className="text-[10px] text-slate-500">
                  {c.secondsAgo <= 2 ? "Только что" : `${c.secondsAgo} сек. назад`}
                </div>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className="font-mono-num text-sm font-black text-[#FFB800]">
                +{c.starsAmount.toLocaleString("ru-RU")} ⭐
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
