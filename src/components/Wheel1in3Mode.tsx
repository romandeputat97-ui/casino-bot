"use client";

import { useState } from "react";
import type { Gift } from "@/types/casino";
import { GiftVisual } from "./GiftArtwork";
import { Star, Sparkles, Lock, Trophy, XCircle, Coins, Check } from "lucide-react";
import { apiFetch } from "@/lib/api-fetch";

interface Wheel1in3ModeProps {
  userBalance: number;
  multiplier: number;
  onSuccessRefresh: () => Promise<void>;
  onOpenDeposit: () => void;
}

const PRESET_BETS = [25, 50, 100, 250, 500, 1000];

export function Wheel1in3Mode({
  userBalance,
  multiplier,
  onSuccessRefresh,
  onOpenDeposit,
}: Wheel1in3ModeProps) {
  const [wager, setWager] = useState<number>(100);
  const [chosenSector, setChosenSector] = useState<number>(0);
  const [playing, setPlaying] = useState(false);
  const [highlightedSector, setHighlightedSector] = useState<number | null>(
    null
  );
  const [result, setResult] = useState<{
    isWin: boolean;
    chosenSector: number;
    winningSector: number;
    payoutStars: number;
    cashStarReward: number;
    wagerStars: number;
    wonGift: Gift | null;
    inventoryItemId: number | null;
  } | null>(null);
  const [soldGiftId, setSoldGiftId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handlePlay() {
    if (playing) return;
    setErrorMsg(null);
    if (wager < 10) {
      setErrorMsg("Минимальная ставка — 10 ⭐");
      return;
    }
    if (userBalance < wager) {
      setErrorMsg("Недостаточно Telegram Stars (⭐)");
      return;
    }

    setPlaying(true);
    setResult(null);

    try {
      const res = await apiFetch("/api/games/wheel/spin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wagerStars: wager, chosenSector }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Ошибка игры");
        setPlaying(false);
        return;
      }

      let step = 0;
      const totalSteps = 14;
      const interval = setInterval(async () => {
        setHighlightedSector(step % 3);
        step++;
        if (step >= totalSteps) {
          clearInterval(interval);
          setHighlightedSector(data.winningSector);
          setSoldGiftId(null);
          setResult({
            isWin: data.isWin,
            chosenSector: data.chosenSector,
            winningSector: data.winningSector,
            payoutStars: data.payoutStars,
            cashStarReward: data.cashStarReward ?? 0,
            wagerStars: data.wagerStars,
            wonGift: data.wonGift ?? null,
            inventoryItemId: data.inventoryItemId ?? null,
          });
          setPlaying(false);
          await onSuccessRefresh();
        }
      }, 130);
    } catch {
      setErrorMsg("Ошибка соединения с сервером");
      setPlaying(false);
    }
  }

  const potentialWin = Math.round(wager * multiplier);

  return (
    <div className="rounded-3xl border border-white/15 bg-[#121622] bg-cyber-grid p-5 sm:p-7 shadow-2xl relative overflow-hidden">
      <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-violet-500/15 blur-3xl pointer-events-none" />
      <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/20 border border-violet-400/35 text-violet-200 text-xs font-extrabold mb-2">
            <Sparkles className="w-3.5 h-3.5 text-[#FFB800]" />
            РЕЖИМ 1 К 3 • МНОЖИТЕЛЬ {multiplier.toFixed(2)}x
          </div>
          <h2 className="text-2xl font-extrabold text-white">
            Угадай Сейф со Звёздами (1 из 3)
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Выберите один из трёх бронированных NFT-сейфов. Если внутри
            сокровище — ставка умножится на{" "}
            <span className="text-[#FFB800] font-bold">
              {multiplier.toFixed(2)}x
            </span>
            !
          </p>
        </div>
        <div className="rounded-2xl bg-[#090B10]/90 border border-amber-400/40 px-5 py-3.5 text-right shrink-0 shadow-[0_0_24px_rgba(255,184,0,0.12)]">
          <div className="text-[11px] text-slate-400 uppercase font-bold">
            Потенциальный выигрыш
          </div>
          <div className="text-2xl font-mono-num font-extrabold text-[#FFB800] flex items-center justify-end gap-1.5 mt-0.5">
            <Star className="w-5 h-5 fill-[#FFB800]" />
            {potentialWin.toLocaleString("ru-RU")}
          </div>
        </div>
      </div>

      {/* 3 Luxury Vaults */}
      <div className="relative grid grid-cols-3 gap-3 sm:gap-5 my-6">
        {[0, 1, 2].map((idx) => {
          const isChosen = chosenSector === idx;
          const isLit = highlightedSector === idx;
          const isRevealedWin = result && result.winningSector === idx;
          const isRevealedLoss = result && result.winningSector !== idx;

          return (
            <button
              key={idx}
              type="button"
              disabled={playing}
              onClick={() => {
                setChosenSector(idx);
                setResult(null);
              }}
              className={`group relative rounded-3xl border p-4 sm:p-7 flex flex-col items-center justify-center transition-all duration-200 cursor-pointer overflow-hidden ${
                isRevealedWin
                  ? "border-emerald-400 bg-gradient-to-b from-emerald-500/25 to-[#090B10] shadow-[0_0_34px_rgba(16,185,129,0.4)] scale-[1.03]"
                  : isLit && playing
                  ? "border-[#FFB800] bg-gradient-to-b from-amber-500/25 to-[#090B10] scale-[1.03] shadow-[0_0_30px_rgba(255,184,0,0.4)]"
                  : isChosen
                  ? "border-[#2AABEE] bg-gradient-to-b from-[#2AABEE]/20 to-[#090B10] shadow-[0_0_26px_rgba(42,171,238,0.28)]"
                  : "border-white/10 bg-[#090B10]/90 hover:border-white/25 hover:-translate-y-0.5"
              }`}
            >
              {isChosen && (
                <span className="absolute top-2.5 px-2.5 py-0.5 rounded-full bg-[#2AABEE] text-white text-[10px] font-extrabold uppercase tracking-wide shadow">
                  Ваш выбор
                </span>
              )}

              <div
                className={`mt-4 w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border flex items-center justify-center mb-3 transition-transform duration-300 group-hover:scale-105 ${
                  isRevealedWin
                    ? "bg-emerald-500/20 border-emerald-400/50"
                    : isChosen
                    ? "bg-[#2AABEE]/15 border-[#2AABEE]/40"
                    : "bg-white/5 border-white/10"
                }`}
              >
                {isRevealedWin ? (
                  result?.wonGift ? (
                    <GiftVisual gift={result.wonGift} size="sm" />
                  ) : (
                    <Trophy className="w-10 h-10 text-[#FFB800] animate-bounce drop-shadow-[0_0_12px_#FFB800]" />
                  )
                ) : isRevealedLoss ? (
                  <XCircle className="w-8 h-8 text-slate-600" />
                ) : playing && isLit ? (
                  <Sparkles className="w-10 h-10 text-[#FFB800] animate-spin" />
                ) : (
                  <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow">
                    <defs>
                      <linearGradient id={`safe-${idx}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor={isChosen ? "#38BDF8" : "#475569"} />
                        <stop offset="100%" stopColor={isChosen ? "#0284C7" : "#1E293B"} />
                      </linearGradient>
                    </defs>
                    <rect
                      x="8"
                      y="10"
                      width="48"
                      height="44"
                      rx="10"
                      fill={`url(#safe-${idx})`}
                      stroke={isChosen ? "#7DD3FC" : "#64748B"}
                      strokeWidth="2.5"
                    />
                    <rect
                      x="14"
                      y="16"
                      width="36"
                      height="32"
                      rx="6"
                      fill="#090B10"
                      fillOpacity="0.65"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r="9"
                      fill="#FFB800"
                      fillOpacity={isChosen ? "0.95" : "0.5"}
                    />
                    <circle cx="32" cy="32" r="4" fill="#090B10" />
                  </svg>
                )}
              </div>

              <div className="text-xs sm:text-base font-extrabold text-white">
                Сейф #{idx + 1}
              </div>
              <div className="text-[11px] font-mono-num text-slate-400 mt-0.5">
                {isRevealedWin
                  ? result?.wonGift
                    ? `${result.wonGift.name} (${result.wonGift.starValue} ⭐)`
                    : `+${(result?.payoutStars ?? potentialWin).toLocaleString(
                        "ru-RU"
                      )} ⭐`
                  : isRevealedLoss
                  ? "Пусто"
                  : "Шанс 1 к 3"}
              </div>
            </button>
          );
        })}
      </div>

      {/* Result Banner */}
      {result && !playing && (
        <div
          className={`mb-5 rounded-2xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            result.isWin
              ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
              : "border-red-400/40 bg-red-500/10 text-red-200"
          }`}
        >
          <div className="flex items-center gap-3">
            {result.isWin && result.wonGift && (
              <GiftVisual gift={result.wonGift} size="sm" />
            )}
            <div className="font-bold text-sm">
              {result.isWin ? (
                result.wonGift ? (
                  <>
                    🎉 Победа в Сейфе #{result.winningSector + 1}! Выпал{" "}
                    <span className="text-[#FFB800]">
                      {result.wonGift.name}
                    </span>{" "}
                    ({result.wonGift.starValue.toLocaleString("ru-RU")} ⭐)
                  </>
                ) : (
                  `🎉 Победа! Приз был в Сейфе #${
                    result.winningSector + 1
                  }. Зачислено +${result.payoutStars.toLocaleString("ru-RU")} ⭐`
                )
              ) : (
                `Увы! Награда была в Сейфе #${
                  result.winningSector + 1
                }. Попробуйте ещё раз!`
              )}
            </div>
          </div>
          {result.isWin && result.wonGift && result.inventoryItemId ? (
            soldGiftId === result.inventoryItemId ? (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#FFB800]">
                <Check className="w-4 h-4" /> Продано за ⭐
              </span>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  const invId = result.inventoryItemId;
                  if (!invId) return;
                  const res = await apiFetch("/api/inventory/action", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ inventoryId: invId, action: "sell" }),
                  });
                  if (res.ok) {
                    setSoldGiftId(invId);
                    await onSuccessRefresh();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-[#FFB800] text-xs font-extrabold cursor-pointer shrink-0"
              >
                <Coins className="w-3.5 h-3.5" />
                Продать +
                {Math.max(1, Math.round(result.wonGift.starValue * 0.9)).toLocaleString(
                  "ru-RU"
                )}{" "}
                ⭐
              </button>
            )
          ) : (
            <Lock className="w-4 h-4 opacity-60 shrink-0" />
          )}
        </div>
      )}

      {errorMsg && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300 flex items-center justify-between">
          <span>{errorMsg}</span>
          {userBalance < wager && (
            <button
              onClick={onOpenDeposit}
              className="underline font-bold text-[#FFB800] cursor-pointer"
            >
              Пополнить ⭐
            </button>
          )}
        </div>
      )}

      {/* Bet Controls */}
      <div className="rounded-2xl bg-[#090B10]/90 border border-white/10 p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_BETS.map((amount) => (
            <button
              key={amount}
              type="button"
              disabled={playing}
              onClick={() => setWager(amount)}
              className={`px-3.5 py-2 rounded-xl text-xs font-mono-num font-bold transition cursor-pointer ${
                wager === amount
                  ? "bg-[#FFB800] text-slate-950 shadow-[0_0_16px_rgba(255,184,0,0.4)]"
                  : "bg-[#1A2030] text-slate-300 hover:bg-white/10"
              }`}
            >
              {amount} ⭐
            </button>
          ))}
          <div className="flex items-center gap-1.5 bg-[#1A2030] rounded-xl px-3 py-1.5 border border-white/10">
            <span className="text-xs text-slate-400">Своя:</span>
            <input
              type="number"
              min={10}
              max={50000}
              value={wager}
              disabled={playing}
              onChange={(e) => setWager(Math.max(10, Number(e.target.value)))}
              className="w-20 bg-transparent text-xs font-mono-num font-bold text-white outline-none"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={playing}
          onClick={handlePlay}
          className="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-[#FFB800] to-[#F59E0B] hover:brightness-110 text-slate-950 font-extrabold text-sm shadow-[0_8px_28px_rgba(255,184,0,0.35)] disabled:opacity-50 cursor-pointer transition shrink-0"
        >
          {playing
            ? "Открываем сейфы..."
            : `Испытать удачу за ${wager.toLocaleString("ru-RU")} ⭐`}
        </button>
      </div>
    </div>
  );
}
