"use client";

import { useState, useRef, useEffect } from "react";
import type { CasinoCase, Gift } from "@/types/casino";
import { GiftCard, GiftVisual, RARITY_CONFIG } from "./GiftArtwork";
import { apiFetch } from "@/lib/api-fetch";
import {
  X,
  Star,
  Sparkles,
  Check,
  Coins,
  RotateCw,
  Gem,
  Wind,
  Ticket,
} from "lucide-react";

interface CaseOpeningModalProps {
  selectedCase: CasinoCase;
  userBalance: number;
  onClose: () => void;
  onSuccessRefresh: () => Promise<void>;
  onOpenDeposit: () => void;
}

const CARD_WIDTH = 142;
const WINNING_INDEX = 40;
const TOTAL_TRACK_CARDS = 48;
const OPEN_COUNTS = [1, 2, 3, 5] as const;

type TrackEntry =
  | { kind: "gift"; gift: Gift }
  | { kind: "zero"; id: string };

interface SpinDropResult {
  isZeroDrop: boolean;
  gift: Gift | null;
  inventoryItemId: number | null;
  sold?: boolean;
}

export function CaseOpeningModal({
  selectedCase,
  userBalance,
  onClose,
  onSuccessRefresh,
  onOpenDeposit,
}: CaseOpeningModalProps) {
  const [openCount, setOpenCount] = useState<number>(1);
  const [spinning, setSpinning] = useState(false);
  const [trackEntries, setTrackEntries] = useState<TrackEntry[]>([]);
  const [translateX, setTranslateX] = useState(0);
  const [transitionActive, setTransitionActive] = useState(false);
  const [wonResults, setWonResults] = useState<SpinDropResult[]>([]);
  const [actionBusy, setActionBusy] = useState(false);
  const [promoInput, setPromoInput] = useState("");
  const [promoLoading, setPromoLoading] = useState(false);
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountPercent: number;
    finalPrice: number;
  } | null>(null);
  const [promoMsg, setPromoMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const isPureBlack = selectedCase.slug === "black-vault";
  const firstCasePrice = appliedPromo
    ? appliedPromo.finalPrice
    : selectedCase.priceStars;
  const totalOpenPrice =
    firstCasePrice + (openCount - 1) * selectedCase.priceStars;

  useEffect(() => {
    const initial: TrackEntry[] = [];
    for (let i = 0; i < 12; i++) {
      if (i % 4 === 2) {
        initial.push({ kind: "zero", id: `init-z-${i}` });
      } else {
        initial.push({
          kind: "gift",
          gift: selectedCase.items[i % selectedCase.items.length],
        });
      }
    }
    setTrackEntries(initial);
    setTranslateX(0);
    setTransitionActive(false);
    setWonResults([]);
    setAppliedPromo(null);
    setPromoInput("");
    setPromoMsg(null);
    setErrorMsg(null);
  }, [selectedCase]);

  async function handleApplyPromo() {
    if (!promoInput.trim() || promoLoading || spinning) return;
    setPromoLoading(true);
    setPromoMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch("/api/games/case/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId: selectedCase.id,
          code: promoInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAppliedPromo(null);
        setPromoMsg(data.error || "Промокод не подходит");
      } else {
        setAppliedPromo({
          code: data.code,
          discountPercent: data.discountPercent,
          finalPrice: data.finalPrice,
        });
        setPromoMsg(
          `Промокод ${data.code} применён! Скидка ${data.discountPercent}% на 1-й кейс → ${data.finalPrice.toLocaleString(
            "ru-RU"
          )} ⭐`
        );
      }
    } catch {
      setPromoMsg("Ошибка проверки промокода");
    } finally {
      setPromoLoading(false);
    }
  }

  async function handleSpin() {
    if (spinning) return;
    setErrorMsg(null);
    if (userBalance < totalOpenPrice) {
      setErrorMsg("Недостаточно ⭐. Пополните баланс!");
      return;
    }

    setSpinning(true);
    setWonResults([]);
    setTransitionActive(false);
    setTranslateX(0);

    try {
      const res = await apiFetch("/api/games/case/spin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId: selectedCase.id,
          count: openCount,
          promoCode: appliedPromo?.code,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Ошибка открытия кейса");
        setSpinning(false);
        return;
      }

      const pool: Gift[] =
        data.roulettePool && data.roulettePool.length > 0
          ? data.roulettePool
          : selectedCase.items;

      const resultsList: SpinDropResult[] = (
        data.results || [
          {
            isZeroDrop: Boolean(data.isZeroDrop || !data.gift),
            gift: data.gift || null,
            inventoryItemId: data.inventoryItemId || null,
          },
        ]
      ).map((r: SpinDropResult) => ({ ...r, sold: false }));

      // Highlight the highest-value drop on the main roulette track
      const bestResult =
        resultsList
          .filter((r) => !r.isZeroDrop && r.gift)
          .sort(
            (a, b) => (b.gift?.starValue ?? 0) - (a.gift?.starValue ?? 0)
          )[0] ?? resultsList[0];

      const strip: TrackEntry[] = [];
      for (let i = 0; i < TOTAL_TRACK_CARDS; i++) {
        if (i === WINNING_INDEX) {
          if (bestResult.isZeroDrop || !bestResult.gift) {
            strip.push({ kind: "zero", id: `win-zero` });
          } else {
            strip.push({ kind: "gift", gift: bestResult.gift });
          }
        } else if (i % 5 === 0) {
          strip.push({ kind: "zero", id: `z-${i}` });
        } else {
          strip.push({
            kind: "gift",
            gift: pool[Math.floor(Math.random() * pool.length)],
          });
        }
      }

      setTrackEntries(strip);

      const containerWidth = containerRef.current?.clientWidth || 640;
      const jitter = Math.floor(Math.random() * 44) - 22;
      const targetOffset =
        WINNING_INDEX * CARD_WIDTH +
        CARD_WIDTH / 2 -
        containerWidth / 2 +
        jitter;

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTransitionActive(true);
          setTranslateX(-targetOffset);
        });
      });

      const spinMs = openCount > 1 ? 3200 : 4300;
      setTimeout(async () => {
        setSpinning(false);
        setAppliedPromo(null);
        setPromoInput("");
        setPromoMsg(null);
        setWonResults(resultsList);
        await onSuccessRefresh();
      }, spinMs);
    } catch {
      setErrorMsg("Сетевая ошибка при открытии кейса");
      setSpinning(false);
    }
  }

  async function handleSellItem(inventoryItemId: number) {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const res = await apiFetch("/api/inventory/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inventoryId: inventoryItemId,
          action: "sell",
        }),
      });
      if (res.ok) {
        setWonResults((prev) =>
          prev.map((r) =>
            r.inventoryItemId === inventoryItemId ? { ...r, sold: true } : r
          )
        );
        await onSuccessRefresh();
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSellAll() {
    if (actionBusy) return;
    const toSell = wonResults.filter(
      (r) => !r.isZeroDrop && r.inventoryItemId && !r.sold
    );
    if (toSell.length === 0) return;
    setActionBusy(true);
    try {
      for (const item of toSell) {
        await apiFetch("/api/inventory/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            inventoryId: item.inventoryItemId,
            action: "sell",
          }),
        });
      }
      setWonResults((prev) => prev.map((r) => ({ ...r, sold: true })));
      await onSuccessRefresh();
    } finally {
      setActionBusy(false);
    }
  }

  const unsoldSellTotal = wonResults.reduce((sum, r) => {
    if (r.isZeroDrop || !r.gift || r.sold) return sum;
    return sum + Math.max(1, Math.round(r.gift.starValue * 0.9));
  }, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-5 overflow-y-auto">
      <div
        className={`relative w-full max-w-4xl rounded-3xl border shadow-[0_24px_80px_rgba(0,0,0,0.95)] overflow-hidden my-auto ${
          isPureBlack
            ? "border-white/25 bg-[#000000]"
            : "border-white/15 bg-[#121622]"
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-5 py-4 border-b border-white/10 ${
            isPureBlack ? "bg-[#000000]" : "bg-[#090B10]/80"
          }`}
        >
          <div>
            <div className="flex items-center gap-2">
              <span
                className="text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border"
                style={{
                  backgroundColor: `${selectedCase.accentColor}22`,
                  borderColor: `${selectedCase.accentColor}55`,
                  color: isPureBlack ? "#FFFFFF" : selectedCase.accentColor,
                }}
              >
                {selectedCase.badge}
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold text-white">
                {selectedCase.name}
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {selectedCase.description}
            </p>
          </div>
          <button
            onClick={() => !spinning && onClose()}
            disabled={spinning}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 disabled:opacity-40 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Roulette Stage */}
        <div className="p-5">
          <div
            ref={containerRef}
            className="relative h-48 rounded-2xl border border-white/15 bg-[#090B10] bg-cyber-grid overflow-hidden flex items-center shadow-[inset_0_0_40px_rgba(0,0,0,0.9)]"
          >
            <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#2AABEE]/60 to-transparent" />
            <div className="absolute bottom-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#FFB800]/60 to-transparent" />

            <div className="absolute left-1/2 top-0 bottom-0 -translate-x-1/2 w-[3px] bg-gradient-to-b from-[#FFB800] via-amber-200 to-[#FFB800] z-20 shadow-[0_0_20px_#FFB800]" />
            <div className="absolute left-1/2 top-1.5 -translate-x-1/2 z-20 w-0 h-0 border-l-[8px] border-r-[8px] border-t-[10px] border-l-transparent border-r-transparent border-t-[#FFB800] drop-shadow-[0_0_8px_#FFB800]" />
            <div className="absolute left-1/2 bottom-1.5 -translate-x-1/2 z-20 w-0 h-0 border-l-[8px] border-r-[8px] border-b-[10px] border-l-transparent border-r-transparent border-b-[#FFB800] drop-shadow-[0_0_8px_#FFB800]" />

            <div className="absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-[#090B10] via-[#090B10]/80 to-transparent z-10 pointer-events-none" />
            <div className="absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-[#090B10] via-[#090B10]/80 to-transparent z-10 pointer-events-none" />

            <div
              className="flex items-center will-change-transform"
              style={{
                transform: `translate3d(${translateX}px, 0, 0)`,
                transition: transitionActive
                  ? `transform ${
                      openCount > 1 ? "3.05s" : "4.15s"
                    } cubic-bezier(0.11, 0.88, 0.18, 1)`
                  : "none",
              }}
            >
              {trackEntries.map((entry, idx) => {
                if (entry.kind === "zero") {
                  return (
                    <div
                      key={`${entry.id}-${idx}`}
                      style={{
                        width: `${CARD_WIDTH - 10}px`,
                        marginRight: "10px",
                      }}
                      className="shrink-0 h-38 rounded-2xl border border-red-500/35 bg-gradient-to-b from-red-950/40 via-[#13151F] to-[#090B10] flex flex-col items-center justify-center p-2.5 shadow-lg"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-400/25 flex items-center justify-center">
                        <Wind className="w-7 h-7 text-red-400/80" />
                      </div>
                      <div className="mt-2 text-[11px] font-extrabold text-red-300">
                        Пусто
                      </div>
                      <div className="text-[11px] font-mono-num font-extrabold text-slate-400 mt-0.5">
                        0 ⭐
                      </div>
                    </div>
                  );
                }

                const gift = entry.gift;
                const r = RARITY_CONFIG[gift.rarity] || RARITY_CONFIG.common;
                return (
                  <div
                    key={`${gift.id}-${idx}`}
                    style={{
                      width: `${CARD_WIDTH - 10}px`,
                      marginRight: "10px",
                    }}
                    className={`shrink-0 h-38 rounded-2xl border ${r.border} bg-gradient-to-b ${r.bg} flex flex-col items-center justify-center p-2.5 shadow-lg`}
                  >
                    <GiftVisual gift={gift} size="sm" />
                    <div className="mt-1.5 text-[11px] font-extrabold text-white truncate w-full text-center">
                      {gift.name}
                    </div>
                    <div className="text-[11px] font-mono-num font-extrabold text-[#FFB800] flex items-center gap-0.5 mt-0.5">
                      <Star className="w-2.5 h-2.5 fill-[#FFB800]" />
                      {gift.starValue.toLocaleString("ru-RU")}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Results Reveal (Supports 1 or Multiple Cases) */}
          {wonResults.length > 0 && !spinning && (
            <div className="mt-4 space-y-3">
              {wonResults.length === 1 ? (
                wonResults[0].isZeroDrop || !wonResults[0].gift ? (
                  <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-red-500/20 flex items-center justify-center shrink-0">
                      <Wind className="w-6 h-6 text-red-300" />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-red-200">
                        Пусто — 0 ⭐
                      </div>
                      <div className="text-xs text-slate-300">
                        В этом открытии кейс оказался пустым. Крутите ещё раз!
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-amber-400/50 bg-gradient-to-r from-amber-500/15 via-[#181E2E] to-violet-500/15 p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-[0_0_32px_rgba(255,184,0,0.18)]">
                    <div className="flex items-center gap-4">
                      <div className="animate-float-slow">
                        <GiftVisual gift={wonResults[0].gift} size="md" />
                      </div>
                      <div>
                        <div className="inline-flex items-center gap-1 text-xs font-extrabold text-[#FFB800] uppercase tracking-wider">
                          <Sparkles className="w-3.5 h-3.5" />
                          Подарок получен!
                        </div>
                        <div className="text-lg font-extrabold text-white">
                          {wonResults[0].gift.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5 mt-1 text-xs text-slate-300">
                          <span className="font-mono-num font-extrabold text-[#FFB800]">
                            {wonResults[0].gift.starValue.toLocaleString(
                              "ru-RU"
                            )}{" "}
                            ⭐
                          </span>
                          {wonResults[0].gift.isNft && (
                            <span className="inline-flex items-center gap-1 text-[#2AABEE] font-bold">
                              <Gem className="w-3 h-3" />
                              {wonResults[0].gift.floorTon} (~$
                              {wonResults[0].gift.usdValue})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 w-full sm:w-auto">
                      {wonResults[0].sold ? (
                        <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500/20 text-[#FFB800] text-xs font-bold">
                          <Check className="w-4 h-4" /> Продано за ⭐
                        </span>
                      ) : (
                        <>
                          <button
                            onClick={() => setWonResults([])}
                            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-300 text-xs font-bold cursor-pointer"
                          >
                            <Check className="w-4 h-4" />В инвентарь
                          </button>
                          {wonResults[0].inventoryItemId && (
                            <button
                              onClick={() =>
                                handleSellItem(wonResults[0].inventoryItemId!)
                              }
                              disabled={actionBusy}
                              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-[#FFB800] text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              <Coins className="w-4 h-4" />
                              Продать +
                              {Math.max(
                                1,
                                Math.round(wonResults[0].gift.starValue * 0.9)
                              ).toLocaleString("ru-RU")}{" "}
                              ⭐
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )
              ) : (
                /* Multi-Case Grid Reveal */
                <div className="rounded-2xl border border-amber-400/40 bg-[#090B10]/95 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-extrabold text-[#FFB800] uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      Открыто {wonResults.length} кейсов!
                    </div>
                    {unsoldSellTotal > 0 && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={handleSellAll}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-[#FFB800] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        <Coins className="w-3.5 h-3.5" />
                        Продать всё +{unsoldSellTotal.toLocaleString("ru-RU")} ⭐
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                    {wonResults.map((resItem, i) =>
                      resItem.isZeroDrop || !resItem.gift ? (
                        <div
                          key={`zero-${i}`}
                          className="rounded-2xl border border-red-500/35 bg-red-500/10 p-3 flex flex-col items-center justify-center text-center"
                        >
                          <Wind className="w-8 h-8 text-red-400 mb-1" />
                          <div className="text-xs font-bold text-red-200">
                            Пусто
                          </div>
                          <div className="text-[11px] font-mono-num text-slate-400">
                            0 ⭐
                          </div>
                        </div>
                      ) : (
                        <div
                          key={`${resItem.inventoryItemId}-${i}`}
                          className="rounded-2xl border border-white/15 bg-[#121622] p-2.5 flex flex-col items-center text-center justify-between gap-2"
                        >
                          <GiftVisual gift={resItem.gift} size="sm" />
                          <div className="w-full">
                            <div className="text-[11px] font-extrabold text-white truncate">
                              {resItem.gift.name}
                            </div>
                            <div className="text-[11px] font-mono-num font-bold text-[#FFB800]">
                              {resItem.gift.starValue.toLocaleString("ru-RU")} ⭐
                            </div>
                          </div>
                          {resItem.sold ? (
                            <span className="text-[10px] font-bold text-emerald-300">
                              Продано ✓
                            </span>
                          ) : (
                            resItem.inventoryItemId && (
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() =>
                                  handleSellItem(resItem.inventoryItemId!)
                                }
                                className="w-full py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-[#FFB800] text-[10px] font-extrabold cursor-pointer"
                              >
                                Продать +
                                {Math.max(
                                  1,
                                  Math.round(resItem.gift.starValue * 0.9)
                                )}{" "}
                                ⭐
                              </button>
                            )
                          )}
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Promo Code Input for This Case */}
          <div
            className={`mt-4 rounded-2xl border border-white/10 p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 ${
              isPureBlack ? "bg-[#050507]" : "bg-[#090B10]/90"
            }`}
          >
            <div className="flex items-center gap-2 flex-1">
              <Ticket className="w-4 h-4 text-[#FFB800] shrink-0" />
              <input
                type="text"
                disabled={spinning}
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                placeholder="Промокод для этого кейса (от владельца)..."
                className="w-full bg-transparent text-xs font-mono-num font-bold text-white placeholder:text-slate-500 outline-none uppercase"
              />
            </div>
            <div className="flex items-center gap-2">
              {appliedPromo && (
                <button
                  type="button"
                  onClick={() => {
                    setAppliedPromo(null);
                    setPromoMsg(null);
                    setPromoInput("");
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-white/5 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                >
                  Сбросить
                </button>
              )}
              <button
                type="button"
                disabled={spinning || promoLoading || !promoInput.trim()}
                onClick={handleApplyPromo}
                className="px-4 py-1.5 rounded-xl bg-[#FFB800] hover:brightness-110 text-slate-950 text-xs font-extrabold cursor-pointer disabled:opacity-45"
              >
                {promoLoading ? "..." : "Применить"}
              </button>
            </div>
          </div>

          {promoMsg && (
            <div
              className={`mt-2 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                appliedPromo
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                  : "border-red-400/40 bg-red-500/10 text-red-300"
              }`}
            >
              {promoMsg}
            </div>
          )}

          {errorMsg && (
            <div className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300 flex items-center justify-between">
              <span>{errorMsg}</span>
              {userBalance < totalOpenPrice && (
                <button
                  onClick={onOpenDeposit}
                  className="underline font-bold text-[#FFB800] cursor-pointer"
                >
                  Пополнить ⭐
                </button>
              )}
            </div>
          )}

          {/* Multi-Open Selector + Spin Button */}
          <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-1 bg-[#090B10] p-1 rounded-xl border border-white/10">
                {OPEN_COUNTS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    disabled={spinning}
                    onClick={() => setOpenCount(cnt)}
                    className={`px-3 py-1.5 rounded-lg font-mono-num text-xs font-extrabold cursor-pointer transition ${
                      openCount === cnt
                        ? isPureBlack
                          ? "bg-white text-black"
                          : "bg-[#2AABEE] text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    x{cnt}
                  </button>
                ))}
              </div>
              <div className="text-xs text-slate-400">
                Баланс:{" "}
                <span className="font-mono-num font-bold text-[#FFB800]">
                  {userBalance.toLocaleString("ru-RU")} ⭐
                </span>
              </div>
            </div>

            <button
              onClick={handleSpin}
              disabled={spinning}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-2xl font-extrabold text-sm disabled:opacity-50 cursor-pointer transition ${
                isPureBlack
                  ? "bg-white text-black hover:bg-slate-200 shadow-[0_8px_28px_rgba(255,255,255,0.22)]"
                  : "bg-gradient-to-r from-[#2AABEE] via-[#1E96D8] to-[#0088CC] hover:brightness-110 text-white shadow-[0_8px_28px_rgba(42,171,238,0.38)]"
              }`}
            >
              <RotateCw className={`w-4 h-4 ${spinning ? "animate-spin" : ""}`} />
              {spinning
                ? `Открываем ${openCount > 1 ? `x${openCount}` : ""}...`
                : `Открыть ${
                    openCount > 1 ? `x${openCount} ` : ""
                  }за ${totalOpenPrice.toLocaleString("ru-RU")} ⭐`}
            </button>
          </div>

          <div className="mt-6">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Содержимое кейса ({selectedCase.items.length} подарков)
              </span>
              <span className="text-[11px] text-[#2AABEE] font-semibold">
                Цены синхронизированы с Fragment TON
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-h-64 overflow-y-auto pr-1">
              {selectedCase.items.map((gift) => (
                <GiftCard key={gift.id} gift={gift} size="sm" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
