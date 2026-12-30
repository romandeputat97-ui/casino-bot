"use client";

import { useState, useMemo } from "react";
import type { Gift, GiftRarity, InventoryItem } from "@/types/casino";
import { GiftCard, GiftVisual } from "./GiftArtwork";
import { apiFetch } from "@/lib/api-fetch";
import {
  ArrowUpRight,
  Sparkles,
  Star,
  Flame,
  Package,
  Coins,
  Search,
} from "lucide-react";

interface UpgradeModeProps {
  inventory: InventoryItem[];
  allGifts: Gift[];
  userBalance: number;
  upgradeHouseEdge: number;
  onSuccessRefresh: () => Promise<void>;
  onGoCases: () => void;
}

const STAR_STAKE_PRESETS = [25, 100, 350, 1000, 3000, 10000];

export function UpgradeMode({
  inventory,
  allGifts,
  userBalance,
  upgradeHouseEdge,
  onSuccessRefresh,
  onGoCases,
}: UpgradeModeProps) {
  const heldItems = useMemo(
    () => inventory.filter((i) => i.status === "held"),
    [inventory]
  );

  const [sourceMode, setSourceMode] = useState<"stars" | "gift">(
    heldItems.length > 0 ? "gift" : "stars"
  );
  const [stakeStars, setStakeStars] = useState<number>(100);
  const [selectedInvId, setSelectedInvId] = useState<number | null>(
    heldItems[0]?.id ?? null
  );
  const [targetGiftId, setTargetGiftId] = useState<number>(
    allGifts.find((g) => g.slug === "lol-pop")?.id ?? allGifts[0]?.id ?? 1
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [rarityFilter, setRarityFilter] = useState<"all" | GiftRarity>("all");
  const [spinning, setSpinning] = useState(false);
  const [needleDeg, setNeedleDeg] = useState(0);
  const [resultMsg, setResultMsg] = useState<{
    isWin: boolean;
    text: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedItem =
    heldItems.find((i) => i.id === selectedInvId) ?? heldItems[0] ?? null;

  // Show ALL gifts in the catalog so users can pick ANY gift
  const filteredCatalogGifts = useMemo(() => {
    return allGifts.filter((g) => {
      if (rarityFilter !== "all" && g.rarity !== rarityFilter) return false;
      if (
        searchTerm.trim() &&
        !g.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [allGifts, rarityFilter, searchTerm]);

  const targetGift =
    allGifts.find((g) => g.id === targetGiftId) ?? allGifts[0] ?? null;

  const activeWagerStars =
    sourceMode === "gift" && selectedItem
      ? selectedItem.gift.starValue
      : stakeStars;

  const estChance = useMemo(() => {
    if (!targetGift || activeWagerStars <= 0) return 0;
    const ratio = activeWagerStars / targetGift.starValue;
    const houseCut = (100 - upgradeHouseEdge) / 100;
    return Math.max(1, Math.min(95, Math.round(ratio * 100 * houseCut)));
  }, [activeWagerStars, targetGift, upgradeHouseEdge]);

  const winArcDeg = (estChance / 100) * 360;

  async function handleUpgrade() {
    if (!targetGift || spinning) return;
    if (sourceMode === "gift" && !selectedItem) {
      setErrorMsg("Выберите подарок из инвентаря или переключитесь на Звёзды");
      return;
    }
    if (sourceMode === "stars" && userBalance < stakeStars) {
      setErrorMsg("Недостаточно Telegram Stars (⭐)");
      return;
    }

    setErrorMsg(null);
    setResultMsg(null);
    setSpinning(true);

    try {
      const payload =
        sourceMode === "gift" && selectedItem
          ? { inventoryId: selectedItem.id, targetGiftId: targetGift.id }
          : { stakeStars, targetGiftId: targetGift.id };

      const res = await apiFetch("/api/games/upgrade/play", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Ошибка апгрейда");
        setSpinning(false);
        return;
      }

      const finalZoneDeg = data.isWin
        ? Math.max(8, Math.min(winArcDeg - 8, winArcDeg * 0.48))
        : Math.min(
            352,
            Math.max(winArcDeg + 18, winArcDeg + (360 - winArcDeg) * 0.52)
          );

      const currentMod = needleDeg % 360;
      const delta = 360 * 5 + (finalZoneDeg - currentMod);
      setNeedleDeg((prev) => prev + delta);

      setTimeout(async () => {
        setSpinning(false);
        setResultMsg({
          isWin: data.isWin,
          text: data.isWin
            ? `🎉 Апгрейд успешен! Получен ${targetGift.name} (${targetGift.starValue.toLocaleString(
                "ru-RU"
              )} ⭐)!`
            : `Подарок сгорел при апгрейде... Попробуйте ещё раз!`,
        });
        await onSuccessRefresh();
      }, 3300);
    } catch {
      setErrorMsg("Сетевая ошибка");
      setSpinning(false);
    }
  }

  return (
    <div className="rounded-3xl border border-white/15 bg-[#121622] bg-cyber-grid p-5 sm:p-7 shadow-2xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold mb-2">
            <ArrowUpRight className="w-3.5 h-3.5" />
            АПГРЕЙД ПОДАРКОВ NFT • ВСЕ {allGifts.length} ПОДАРКОВ
          </div>
          <h2 className="text-2xl font-extrabold text-white">
            Прокачай звёзды или подарок в любой NFT Telegram
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Выбирайте любой из {allGifts.length} подарков каталога и ставьте
            подарок из инвентаря либо напрямую Telegram Stars (⭐).
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#090B10] p-1 rounded-2xl border border-white/10 shrink-0">
          <button
            type="button"
            disabled={spinning}
            onClick={() => setSourceMode("gift")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
              sourceMode === "gift"
                ? "bg-violet-500 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            Подарок ({heldItems.length})
          </button>
          <button
            type="button"
            disabled={spinning}
            onClick={() => setSourceMode("stars")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
              sourceMode === "stars"
                ? "bg-[#FFB800] text-slate-950"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            За Звёзды ⭐
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Source (Inventory OR Stars) */}
        <div className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#090B10]/90 p-4">
          {sourceMode === "gift" ? (
            heldItems.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <div className="text-3xl">🎁</div>
                <div className="text-xs font-bold text-slate-300">
                  В инвентаре пока нет подарков
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    onClick={() => setSourceMode("stars")}
                    className="px-4 py-2 rounded-xl bg-[#FFB800] text-slate-950 text-xs font-extrabold cursor-pointer"
                  >
                    Апгрейдить за Звёзды ⭐
                  </button>
                  <button
                    onClick={onGoCases}
                    className="px-4 py-2 rounded-xl bg-white/5 text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Открыть кейсы
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="text-xs font-bold uppercase text-slate-400 mb-3">
                  1. Ваш подарок ({heldItems.length})
                </div>
                <div className="grid grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
                  {heldItems.map((item) => (
                    <GiftCard
                      key={item.id}
                      gift={item.gift}
                      size="sm"
                      selected={selectedItem?.id === item.id}
                      onClick={() => !spinning && setSelectedInvId(item.id)}
                    />
                  ))}
                </div>
              </>
            )
          ) : (
            <div className="space-y-3">
              <div className="text-xs font-bold uppercase text-slate-400">
                1. Ставка в Telegram Stars (⭐)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {STAR_STAKE_PRESETS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={spinning}
                    onClick={() => setStakeStars(amt)}
                    className={`py-2.5 rounded-xl font-mono-num text-xs font-extrabold cursor-pointer ${
                      stakeStars === amt
                        ? "bg-[#FFB800] text-slate-950"
                        : "bg-[#121622] text-slate-300 border border-white/10 hover:border-white/25"
                    }`}
                  >
                    {amt.toLocaleString("ru-RU")} ⭐
                  </button>
                ))}
              </div>
              <div className="rounded-xl bg-[#121622] border border-white/10 p-3 flex items-center justify-between">
                <span className="text-xs text-slate-400">Своя сумма:</span>
                <input
                  type="number"
                  min={10}
                  max={500000}
                  disabled={spinning}
                  value={stakeStars}
                  onChange={(e) =>
                    setStakeStars(Math.max(10, Number(e.target.value)))
                  }
                  className="w-28 bg-transparent text-right font-mono-num text-sm font-extrabold text-[#FFB800] outline-none"
                />
              </div>
              <div className="text-[11px] text-slate-400">
                Доступно:{" "}
                <b className="text-white font-mono-num">
                  {userBalance.toLocaleString("ru-RU")} ⭐
                </b>
              </div>
            </div>
          )}
        </div>

        {/* Center: Neon Upgrade Wheel */}
        <div className="lg:col-span-4 flex flex-col items-center justify-center py-2">
          {targetGift && (
            <div className="flex items-center justify-center gap-3 mb-4 px-4 py-2 rounded-2xl bg-[#090B10]/85 border border-white/10">
              {sourceMode === "gift" && selectedItem ? (
                <GiftVisual gift={selectedItem.gift} size="xs" />
              ) : (
                <Star className="w-5 h-5 fill-[#FFB800] text-[#FFB800]" />
              )}
              <span className="text-xs font-mono-num text-slate-300 font-bold">
                {activeWagerStars.toLocaleString("ru-RU")} ⭐
              </span>
              <ArrowUpRight className="w-4 h-4 text-emerald-400" />
              <GiftVisual gift={targetGift} size="xs" />
              <span className="text-xs font-mono-num font-extrabold text-[#FFB800]">
                {targetGift.starValue.toLocaleString("ru-RU")} ⭐
              </span>
            </div>
          )}

          <div className="relative w-60 h-60 flex items-center justify-center">
            <div className="absolute inset-4 rounded-full bg-emerald-500/12 blur-2xl pointer-events-none" />
            <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90">
              <circle
                cx="100"
                cy="100"
                r="82"
                fill="none"
                stroke="#1A2030"
                strokeWidth="18"
              />
              <circle
                cx="100"
                cy="100"
                r="82"
                fill="none"
                stroke="#10B981"
                strokeWidth="18"
                strokeDasharray={`${(estChance / 100) * 515.22} 515.22`}
                strokeLinecap="round"
                className="drop-shadow-[0_0_14px_rgba(16,185,129,0.75)]"
              />
            </svg>

            <div
              className="absolute inset-0 flex items-start justify-center pointer-events-none"
              style={{
                transform: `rotate(${needleDeg}deg)`,
                transition: spinning
                  ? "transform 3.2s cubic-bezier(0.12, 0.85, 0.2, 1)"
                  : "none",
              }}
            >
              <div className="w-2 h-9 bg-[#FFB800] rounded-full mt-0.5 shadow-[0_0_16px_#FFB800]" />
            </div>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <div className="text-[11px] uppercase font-bold text-slate-400">
                Шанс успеха
              </div>
              <div className="text-3xl font-mono-num font-extrabold text-white">
                {estChance}%
              </div>
              {targetGift && activeWagerStars > 0 && (
                <div className="text-xs font-mono-num font-bold text-[#FFB800] mt-0.5">
                  x{(targetGift.starValue / activeWagerStars).toFixed(2)}
                </div>
              )}
              <div className="text-[9px] text-slate-500 mt-0.5">
                -{upgradeHouseEdge}% ком.
              </div>
            </div>
          </div>

          {resultMsg && !spinning && (
            <div
              className={`mt-4 w-full rounded-xl border px-3 py-2.5 text-center text-xs font-bold ${
                resultMsg.isWin
                  ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                  : "border-red-400/40 bg-red-500/10 text-red-200"
              }`}
            >
              {resultMsg.text}
            </div>
          )}

          {errorMsg && (
            <div className="mt-3 text-xs text-red-400 font-semibold text-center">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={
              spinning ||
              !targetGift ||
              (sourceMode === "gift" && !selectedItem)
            }
            onClick={handleUpgrade}
            className="mt-5 w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950 font-extrabold text-sm shadow-[0_8px_28px_rgba(16,185,129,0.35)] disabled:opacity-50 cursor-pointer"
          >
            {spinning ? (
              <>
                <Sparkles className="w-4 h-4 animate-spin" />
                Апгрейдим...
              </>
            ) : (
              <>
                <Flame className="w-4 h-4" />
                Апгрейдить в {targetGift?.name}
              </>
            )}
          </button>
        </div>

        {/* Right: ALL Gifts Catalog */}
        <div className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#090B10]/90 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-400">
              2. Любой подарок ({filteredCatalogGifts.length})
            </span>
          </div>

          <div className="flex items-center gap-2 bg-[#121622] border border-white/10 rounded-xl px-2.5 py-1.5">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Поиск подарка..."
              className="w-full bg-transparent text-xs text-white outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: "all", label: "Все" },
                { id: "rare", label: "Редкие" },
                { id: "epic", label: "Эпик" },
                { id: "legendary", label: "Легенд." },
                { id: "mythic", label: "Мифик" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRarityFilter(f.id)}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                  rarityFilter === f.id
                    ? "bg-[#2AABEE] text-white"
                    : "bg-[#121622] text-slate-400 hover:text-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
            {filteredCatalogGifts.map((gift) => (
              <GiftCard
                key={gift.id}
                gift={gift}
                size="sm"
                selected={targetGift?.id === gift.id}
                onClick={() => !spinning && setTargetGiftId(gift.id)}
              />
            ))}
          </div>

          {targetGift && (
            <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
              <span className="text-slate-400 truncate">
                {targetGift.name} ({targetGift.floorTon})
              </span>
              <span className="font-mono-num font-bold text-[#FFB800] flex items-center gap-1 shrink-0">
                <Star className="w-3 h-3 fill-[#FFB800]" />
                {targetGift.starValue.toLocaleString("ru-RU")}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
