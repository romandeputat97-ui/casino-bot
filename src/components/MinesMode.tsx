"use client";

import { useState, useEffect } from "react";
import type { ActiveMinesGame } from "@/types/casino";
import { apiFetch } from "@/lib/api-fetch";
import {
  Bomb,
  Gem,
  Star,
  Coins,
  Sparkles,
  Trophy,
  AlertTriangle,
} from "lucide-react";

interface MinesModeProps {
  userBalance: number;
  initialActiveGame: ActiveMinesGame | null;
  onSuccessRefresh: () => Promise<void>;
  onOpenDeposit: () => void;
}

const PRESET_BETS = [25, 50, 100, 250, 500, 1000];
const MINE_COUNTS = [3, 5, 8, 12];

export function MinesMode({
  userBalance,
  initialActiveGame,
  onSuccessRefresh,
  onOpenDeposit,
}: MinesModeProps) {
  const [wager, setWager] = useState<number>(
    initialActiveGame?.wagerStars ?? 100
  );
  const [minesCount, setMinesCount] = useState<number>(
    initialActiveGame?.minesCount ?? 5
  );
  const [activeGame, setActiveGame] = useState<ActiveMinesGame | null>(
    initialActiveGame
  );
  const [explodedCell, setExplodedCell] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{
    type: "win" | "loss";
    text: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialActiveGame && !activeGame) {
      setActiveGame(initialActiveGame);
    }
  }, [initialActiveGame, activeGame]);

  async function handleStart() {
    if (busy) return;
    setErrorMsg(null);
    setBanner(null);
    setExplodedCell(null);

    if (userBalance < wager) {
      setErrorMsg("Недостаточно Telegram Stars (⭐). Пополните баланс!");
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch("/api/games/mines/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wagerStars: wager, minesCount }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Ошибка запуска");
        setBusy(false);
        return;
      }
      setActiveGame(data.game);
      await onSuccessRefresh();
    } catch {
      setErrorMsg("Ошибка соединения");
    } finally {
      setBusy(false);
    }
  }

  async function handleCellClick(cellIndex: number) {
    if (!activeGame || busy) return;
    if (activeGame.revealedCells.includes(cellIndex)) return;

    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch("/api/games/mines/reveal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: activeGame.id, cellIndex }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Ошибка открытия клетки");
        setBusy(false);
        return;
      }

      if (!data.safe) {
        setExplodedCell(cellIndex);
        setBanner({
          type: "loss",
          text: `💣 Бум! Вы наткнулись на бомбу. Ставка ${activeGame.wagerStars} ⭐ сгорела.`,
        });
        setActiveGame(null);
      } else if (data.status === "cashed_out") {
        setBanner({
          type: "win",
          text: `💎 Все кристаллы открыты! Зачислено +${data.payoutStars.toLocaleString(
            "ru-RU"
          )} ⭐`,
        });
        setActiveGame(null);
      } else {
        setActiveGame((prev) =>
          prev
            ? {
                ...prev,
                revealedCells: data.revealedCells,
                currentMultiplier: Math.round(data.multiplier * 100),
              }
            : null
        );
      }
      await onSuccessRefresh();
    } catch {
      setErrorMsg("Сетевая ошибка");
    } finally {
      setBusy(false);
    }
  }

  async function handleCashout() {
    if (!activeGame || activeGame.revealedCells.length < 1 || busy) return;
    setBusy(true);
    try {
      const res = await apiFetch("/api/games/mines/cashout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: activeGame.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Ошибка вывода");
        setBusy(false);
        return;
      }

      setBanner({
        type: "win",
        text: `💎 Забрано +${data.payoutStars.toLocaleString(
          "ru-RU"
        )} ⭐ (${data.multiplier.toFixed(2)}x)!`,
      });
      setActiveGame(null);
      await onSuccessRefresh();
    } finally {
      setBusy(false);
    }
  }

  const currentMult = activeGame ? activeGame.currentMultiplier / 100 : 1.0;
  const currentPayout = activeGame
    ? Math.round(activeGame.wagerStars * currentMult)
    : 0;

  return (
    <div className="rounded-3xl border border-white/15 bg-[#121622] bg-cyber-grid p-5 sm:p-7 shadow-2xl">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left Controls */}
        <div className="lg:col-span-5 space-y-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 text-xs font-extrabold mb-2">
              <Bomb className="w-3.5 h-3.5" />
              NFT САПЁР • 5x5 ПОЛЕ
            </div>
            <h2 className="text-2xl font-extrabold text-white">
              Ищи Кристаллы, избегай Бомб
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Каждый открытый алмаз умножает вашу ставку. Можно забрать звёзды
              после любого хода.
            </p>
          </div>

          <div className="rounded-2xl bg-[#090B10]/90 border border-white/10 p-4 space-y-3">
            <div>
              <div className="text-[11px] font-bold uppercase text-slate-400 mb-2">
                Ставка (⭐)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_BETS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={Boolean(activeGame)}
                    onClick={() => setWager(amt)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-mono-num font-bold cursor-pointer ${
                      wager === amt
                        ? "bg-[#FFB800] text-slate-950"
                        : "bg-[#1A2030] text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    {amt} ⭐
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={10}
                max={50000}
                disabled={Boolean(activeGame)}
                value={wager}
                onChange={(e) => setWager(Math.max(10, Number(e.target.value)))}
                className="mt-2 w-full rounded-xl bg-[#1A2030] border border-white/10 px-3 py-2 text-xs font-mono-num font-bold text-white outline-none"
              />
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase text-slate-400 mb-2">
                Количество бомб
              </div>
              <div className="grid grid-cols-4 gap-2">
                {MINE_COUNTS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    disabled={Boolean(activeGame)}
                    onClick={() => setMinesCount(cnt)}
                    className={`py-2 rounded-xl text-xs font-mono-num font-extrabold cursor-pointer ${
                      minesCount === cnt
                        ? "bg-red-500 text-white shadow-[0_0_16px_rgba(239,68,68,0.4)]"
                        : "bg-[#1A2030] text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    {cnt} 💣
                  </button>
                ))}
              </div>
            </div>

            {activeGame && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 p-3 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase text-emerald-300">
                    Текущий выигрыш
                  </div>
                  <div className="text-lg font-mono-num font-extrabold text-white flex items-center gap-1">
                    {currentPayout.toLocaleString("ru-RU")}
                    <Star className="w-4 h-4 fill-[#FFB800] text-[#FFB800]" />
                  </div>
                </div>
                <span className="text-sm font-mono-num font-extrabold text-[#FFB800]">
                  {currentMult.toFixed(2)}x
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300 flex items-center justify-between">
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

            {!activeGame ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleStart}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#2AABEE] to-indigo-500 hover:brightness-110 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-[0_8px_24px_rgba(42,171,238,0.35)] disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                Играть за {wager.toLocaleString("ru-RU")} ⭐
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || activeGame.revealedCells.length < 1}
                onClick={handleCashout}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 shadow-[0_8px_24px_rgba(16,185,129,0.35)]"
              >
                <Coins className="w-4 h-4" />
                {activeGame.revealedCells.length < 1
                  ? "Откройте 1 клетку"
                  : `Забрать ${currentPayout.toLocaleString("ru-RU")} ⭐`}
              </button>
            )}
          </div>

          {banner && (
            <div
              className={`rounded-2xl border px-4 py-3 flex items-center gap-2.5 text-xs font-bold ${
                banner.type === "win"
                  ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                  : "border-red-400/45 bg-red-500/15 text-red-200"
              }`}
            >
              {banner.type === "win" ? (
                <Trophy className="w-4 h-4 text-[#FFB800] shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              )}
              <span>{banner.text}</span>
            </div>
          )}
        </div>

        {/* Right 5x5 Tile Grid */}
        <div className="lg:col-span-7 flex justify-center">
          <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#090B10]/95 p-4 shadow-[inset_0_0_30px_rgba(0,0,0,0.85)]">
            <div className="grid grid-cols-5 gap-2.5">
              {Array.from({ length: 25 }).map((_, idx) => {
                const isSafeRevealed =
                  activeGame?.revealedCells.includes(idx) ?? false;
                const isBomb = explodedCell === idx;

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!activeGame || isSafeRevealed || busy}
                    onClick={() => handleCellClick(idx)}
                    className={`aspect-square rounded-2xl border flex items-center justify-center transition-all duration-200 ${
                      isBomb
                        ? "border-red-400 bg-gradient-to-br from-red-500/40 to-red-950 shadow-[0_0_24px_rgba(239,68,68,0.55)] scale-95"
                        : isSafeRevealed
                        ? "border-emerald-400/70 bg-gradient-to-br from-emerald-500/25 to-sky-950/60 shadow-[0_0_18px_rgba(16,185,129,0.35)]"
                        : activeGame
                        ? "border-white/15 bg-gradient-to-b from-[#1E2538] to-[#121622] hover:border-[#2AABEE] hover:-translate-y-0.5 cursor-pointer shadow-md"
                        : "border-white/5 bg-[#121622]/70 opacity-75"
                    }`}
                  >
                    {isBomb ? (
                      <Bomb className="w-7 h-7 text-red-400 animate-bounce" />
                    ) : isSafeRevealed ? (
                      <Gem className="w-7 h-7 text-sky-300 drop-shadow-[0_0_10px_#38BDF8]" />
                    ) : (
                      <div className="w-2.5 h-2.5 rounded-full bg-white/15" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
