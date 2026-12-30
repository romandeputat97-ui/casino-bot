"use client";

import { useState, useEffect, useCallback } from "react";
import type { BootstrapData, CasinoCase } from "@/types/casino";
import {
  CaseChestVisual,
  GiftCard,
  GiftVisual,
  XenonDropLogo,
} from "./GiftArtwork";
import { CaseOpeningModal } from "./CaseOpeningModal";
import { Wheel1in3Mode } from "./Wheel1in3Mode";
import { UpgradeMode } from "./UpgradeMode";
import { ChickenRoadMode } from "./ChickenRoadMode";
import { RocketCrashMode } from "./RocketCrashMode";
import { MinesMode } from "./MinesMode";
import { StarsDepositModal } from "./StarsDepositModal";
import { AdminPanelModal } from "./AdminPanelModal";
import { ReferralPanel } from "./ReferralPanel";
import { LiveDropsTicker, BigWinnersBoard } from "./LiveWinnersShowcase";
import { apiFetch, setClientSessionToken } from "@/lib/api-fetch";
import {
  Star,
  Plus,
  Shield,
  Package,
  Sparkles,
  Flame,
  Target,
  Send,
  Coins,
  ChevronDown,
  Gem,
  TrendingUp,
  Rocket,
  Bomb,
  Search,
  Users,
} from "lucide-react";

type ActiveTab =
  | "cases"
  | "chicken"
  | "crash"
  | "mines"
  | "wheel"
  | "upgrade"
  | "inventory"
  | "referral"
  | "market";

export function CasinoApp({ initialData }: { initialData: BootstrapData }) {
  const [data, setData] = useState<BootstrapData>(initialData);
  const [activeTab, setActiveTab] = useState<ActiveTab>("cases");
  const [selectedCase, setSelectedCase] = useState<CasinoCase | null>(null);
  const [showDeposit, setShowDeposit] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [withdrawTargetMap, setWithdrawTargetMap] = useState<
    Record<number, string>
  >({});
  const [busyInvId, setBusyInvId] = useState<number | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [marketSearch, setMarketSearch] = useState("");
  const [marketRarity, setMarketRarity] = useState<string>("all");

  const refreshBootstrap = useCallback(async () => {
    const res = await apiFetch("/api/bootstrap", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as BootstrapData;
      setData(json);
    }
  }, []);

  useEffect(() => {
    const tg = (
      window as unknown as {
        Telegram?: {
          WebApp?: {
            ready?: () => void;
            expand?: () => void;
            setHeaderColor?: (c: string) => void;
            setBackgroundColor?: (c: string) => void;
            initData?: string;
            initDataUnsafe?: {
              user?: { id?: number; username?: string; first_name?: string };
            };
          };
        };
      }
    )?.Telegram?.WebApp;

    let urlRef: string | null = null;
    try {
      urlRef = new URLSearchParams(window.location.search).get("ref");
    } catch {
      // ignore
    }

    if (tg) {
      tg.ready?.();
      tg.expand?.();
      tg.setHeaderColor?.("#090B10");
      tg.setBackgroundColor?.("#090B10");
      if (tg.initData) {
        fetch("/api/auth/telegram", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ initData: tg.initData, refCode: urlRef }),
        })
          .then((r) => r.json())
          .then((j) => {
            if (j?.sessionToken) setClientSessionToken(j.sessionToken);
            return refreshBootstrap();
          });
      } else if (urlRef) {
        apiFetch("/api/referral/attach", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refCode: urlRef }),
        }).then(() => refreshBootstrap());
      }
    } else if (urlRef) {
      apiFetch("/api/referral/attach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refCode: urlRef }),
      }).then(() => refreshBootstrap());
    }
  }, [refreshBootstrap]);

  async function handleSwitchAccount(telegramId: string) {
    setShowAccountMenu(false);
    const res = await fetch("/api/auth/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ telegramId }),
    });
    const j = await res.json();
    if (j?.sessionToken) {
      setClientSessionToken(j.sessionToken);
    }
    await refreshBootstrap();
  }

  async function handleInventoryAction(
    inventoryId: number,
    action: "sell" | "withdraw"
  ) {
    if (busyInvId) return;
    setBusyInvId(inventoryId);
    try {
      const targetUsername =
        withdrawTargetMap[inventoryId] || data.user.username;
      const res = await apiFetch("/api/inventory/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inventoryId, action, targetUsername }),
      });
      const json = await res.json();
      if (res.ok) {
        if (action === "sell") {
          setStatusBanner({
            type: "ok",
            text: `Подарок продан за +${json.creditedStars.toLocaleString(
              "ru-RU"
            )} Telegram Stars!`,
          });
        } else {
          setStatusBanner({
            type: "ok",
            text: `🎁 Подарок «${json.giftName}» передан пользователю ${json.target}! Списано ${json.feeStars} ⭐.`,
          });
        }
        setTimeout(() => setStatusBanner(null), 4500);
        await refreshBootstrap();
      } else {
        setStatusBanner({
          type: "err",
          text: json.error || "Ошибка операции с подарком",
        });
        setTimeout(() => setStatusBanner(null), 6000);
      }
    } finally {
      setBusyInvId(null);
    }
  }

  const heldInventory = data.inventory.filter((i) => i.status === "held");
  const archiveInventory = data.inventory.filter((i) => i.status !== "held");
  const pepeGift = data.gifts.find((g) => g.slug === "plush-pepe");
  const capGift = data.gifts.find((g) => g.slug === "durov-cap");
  const locketGift = data.gifts.find((g) => g.slug === "heart-locket");

  return (
    <div className="min-h-screen flex flex-col text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#090B10]/85 backdrop-blur-2xl">
        <div className="max-w-6xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-2">
          {/* Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <XenonDropLogo className="w-10 h-10 shrink-0 drop-shadow-[0_0_16px_rgba(42,171,238,0.5)]" />
            <div className="truncate">
              <div className="text-sm sm:text-lg font-black tracking-wide text-white truncate flex items-center gap-2">
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-sky-200 to-[#FFB800]">
                  XENONDROP
                </span>
                <span className="hidden md:inline-flex px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[9px] font-extrabold uppercase tracking-wider">
                  Fragment Market
                </span>
              </div>
              <div className="text-[10px] font-semibold text-[#2AABEE] hidden sm:block">
                Telegram NFT & Gifts • Оплата ⭐ Stars & NFT
              </div>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {/* Stars Balance + Deposit */}
            <div className="flex items-center rounded-2xl bg-[#121622] border border-amber-400/40 p-1 pl-3 gap-2 shadow-[0_0_20px_rgba(255,184,0,0.12)]">
              <div className="flex items-center gap-1.5">
                <Star className="w-4 h-4 fill-[#FFB800] text-[#FFB800]" />
                <span className="font-mono-num text-sm font-extrabold text-white">
                  {data.user.starsBalance.toLocaleString("ru-RU")}
                </span>
              </div>
              <button
                onClick={() => setShowDeposit(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#FFB800] to-[#F59E0B] hover:brightness-110 text-slate-950 font-extrabold text-xs cursor-pointer transition shadow"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Пополнить</span>
              </button>
            </div>

            {/* Account Switcher (hidden in Live Telegram Mode) */}
            {!data.config.telegramLiveMode && (
            <div className="relative">
              <button
                onClick={() => setShowAccountMenu((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#121622] border border-white/10 hover:border-white/25 text-xs font-bold text-slate-200 cursor-pointer"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: data.user.avatarColor }}
                />
                <span className="max-w-[85px] truncate hidden md:inline">
                  @{data.user.username}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {showAccountMenu && (
                <div className="absolute right-0 mt-2 w-68 rounded-2xl border border-white/15 bg-[#121622] shadow-2xl p-2 z-50">
                  <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase text-slate-400">
                    Тестовые аккаунты (проверка подкрутки)
                  </div>
                  <div className="space-y-1">
                    {data.quickAccounts.map((acc) => (
                      <button
                        key={acc.id}
                        onClick={() => handleSwitchAccount(acc.telegramId)}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left text-xs cursor-pointer ${
                          acc.telegramId === data.user.telegramId
                            ? "bg-[#2AABEE]/20 text-white border border-[#2AABEE]/40"
                            : "hover:bg-white/5 text-slate-300"
                        }`}
                      >
                        <div className="truncate">
                          <div className="font-bold truncate">
                            {acc.firstName}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            @{acc.username}
                          </div>
                        </div>
                        <span className="font-mono-num text-[11px] font-bold text-[#FFB800]">
                          {acc.starsBalance.toLocaleString("ru-RU")} ⭐
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            )}

            {/* Owner Control Panel Button */}
            <button
              onClick={() => setShowAdmin(true)}
              title="Панель Владельца"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-[#FFB800] text-xs font-extrabold cursor-pointer transition shadow-[0_0_16px_rgba(255,184,0,0.15)]"
            >
              <Shield className="w-4 h-4" />
              <span className="hidden sm:inline">Панель</span>
            </button>
          </div>
        </div>
      </header>

      {/* Live Drops & Online Players Ticker */}
      <LiveDropsTicker feed={data.feed} gifts={data.gifts} />

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-5 py-5 space-y-6">
        {statusBanner && (
          <div
            className={`rounded-2xl border px-4 py-3 text-xs font-bold ${
              statusBanner.type === "err"
                ? "border-red-400/45 bg-red-500/15 text-red-200"
                : "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
            }`}
          >
            {statusBanner.text}
          </div>
        )}

        {/* Luxury 3D Hero Showcase */}
        <section className="relative rounded-3xl border border-white/15 glass-panel overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#2AABEE] to-transparent opacity-80" />
          {/* Background 3D Vault Render */}
          <div className="absolute inset-0">
            <img
              src="/images/hero-nft-vault.png"
              alt="XENONDROP 3D Showcase"
              className="w-full h-full object-cover object-center opacity-50 scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#06080E] via-[#06080E]/82 to-[#06080E]/35" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#06080E] via-transparent to-transparent" />
          </div>

          <div className="relative p-6 sm:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2AABEE]/20 border border-[#2AABEE]/45 text-[#2AABEE] text-xs font-extrabold mb-3 backdrop-blur-md shadow-[0_0_20px_rgba(42,171,238,0.2)]">
                <Sparkles className="w-3.5 h-3.5" />
                XENONDROP • 126 ОФИЦИАЛЬНЫХ NFT FRAGMENT
              </div>
              <h1 className="text-2xl sm:text-4xl font-black text-white leading-tight tracking-tight">
                Выбивай{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 via-[#FFB800] to-amber-400">
                  Plush Pepe
                </span>{" "}
                и{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#2AABEE] to-violet-400">
                  Durov&apos;s Cap
                </span>{" "}
                в Telegram
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-2.5 leading-relaxed">
                Реальные рыночные цены <b className="text-white">Fragment / TON</b>.
                Мгновенная отправка подарка любому получателю в Telegram всего за{" "}
                <b className="text-[#FFB800]">25 ⭐</b>.
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  onClick={() => setActiveTab("chicken")}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FFB800] to-orange-500 text-slate-950 text-xs font-extrabold cursor-pointer hover:brightness-110 shadow-[0_8px_26px_rgba(255,184,0,0.35)]"
                >
                  <span>🐥</span>
                  Цыплёнок на шоссе
                </button>
                <button
                  onClick={() => setActiveTab("crash")}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#2AABEE] to-indigo-500 text-white text-xs font-extrabold cursor-pointer hover:brightness-110 shadow-[0_8px_24px_rgba(42,171,238,0.35)]"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  Ракета Краш
                </button>
                <button
                  onClick={() => setShowDeposit(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-extrabold cursor-pointer backdrop-blur"
                >
                  <Gem className="w-3.5 h-3.5 text-[#2AABEE]" />
                  Пополнить ⭐ / NFT
                </button>
              </div>
            </div>

            {/* Real Floor Spotlight Podiums */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3 w-full lg:w-auto shrink-0">
              {[pepeGift, locketGift, capGift]
                .filter((g): g is NonNullable<typeof g> => Boolean(g))
                .map((gift) => (
                  <div
                    key={gift.id}
                    className="shimmer-overlay rounded-2xl border border-amber-400/35 bg-[#090B10]/85 backdrop-blur-xl p-2.5 sm:p-3.5 flex flex-col items-center text-center shadow-[0_12px_32px_rgba(0,0,0,0.65)] hover:border-amber-400/70 transition"
                  >
                    <div className="animate-float-slow">
                      <GiftVisual gift={gift} size="sm" />
                    </div>
                    <div className="mt-1.5 text-[11px] font-extrabold text-white truncate w-full">
                      {gift.name}
                    </div>
                    <div className="text-[10px] font-mono-num font-bold text-[#FFB800]">
                      {gift.starValue.toLocaleString("ru-RU")} ⭐
                    </div>
                    <div className="text-[9px] font-mono-num text-[#2AABEE] font-semibold">
                      {gift.floorTon} (~${gift.usdValue.toLocaleString("ru-RU")})
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </section>

        {/* Mode Switcher Tabs */}
        <nav className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveTab("cases")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              activeTab === "cases"
                ? "bg-gradient-to-r from-[#2AABEE] to-[#0088CC] text-white shadow-[0_6px_22px_rgba(42,171,238,0.35)]"
                : "bg-[#121622] text-slate-300 border border-white/10 hover:border-white/25"
            }`}
          >
            <Package className="w-4 h-4" />
            Кейсы NFT
          </button>
          <button
            onClick={() => setActiveTab("chicken")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              activeTab === "chicken"
                ? "bg-gradient-to-r from-amber-400 via-[#FFB800] to-orange-500 text-slate-950 shadow-[0_6px_24px_rgba(255,184,0,0.45)]"
                : "bg-[#121622] text-slate-200 border border-amber-400/25 hover:border-amber-400/60"
            }`}
          >
            <span className="text-base leading-none">🐥</span>
            Цыплёнок
          </button>
          <button
            onClick={() => setActiveTab("crash")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              activeTab === "crash"
                ? "bg-gradient-to-r from-sky-400 via-[#2AABEE] to-indigo-500 text-white shadow-[0_6px_24px_rgba(42,171,238,0.45)]"
                : "bg-[#121622] text-slate-200 border border-sky-400/25 hover:border-sky-400/60"
            }`}
          >
            <Rocket className="w-4 h-4" />
            Ракета Краш
            <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[9px] font-black uppercase">
              NEW
            </span>
          </button>
          <button
            onClick={() => setActiveTab("mines")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              activeTab === "mines"
                ? "bg-gradient-to-r from-cyan-400 to-blue-600 text-slate-950 shadow-[0_6px_24px_rgba(56,189,248,0.45)]"
                : "bg-[#121622] text-slate-200 border border-cyan-400/25 hover:border-cyan-400/60"
            }`}
          >
            <Bomb className="w-4 h-4" />
            NFT Сапёр
            <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[9px] font-black uppercase">
              NEW
            </span>
          </button>
          <button
            onClick={() => setActiveTab("wheel")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              activeTab === "wheel"
                ? "bg-gradient-to-r from-[#FFB800] to-[#F59E0B] text-slate-950 shadow-[0_6px_22px_rgba(255,184,0,0.35)]"
                : "bg-[#121622] text-slate-300 border border-white/10 hover:border-white/25"
            }`}
          >
            <Target className="w-4 h-4" />
            Шанс 1 к 3
          </button>
          <button
            onClick={() => setActiveTab("upgrade")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              activeTab === "upgrade"
                ? "bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 shadow-[0_6px_22px_rgba(16,185,129,0.35)]"
                : "bg-[#121622] text-slate-300 border border-white/10 hover:border-white/25"
            }`}
          >
            <Flame className="w-4 h-4" />
            Апгрейд Подарков
          </button>
          <button
            onClick={() => setActiveTab("inventory")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              activeTab === "inventory"
                ? "bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-[0_6px_22px_rgba(139,92,246,0.35)]"
                : "bg-[#121622] text-slate-300 border border-white/10 hover:border-white/25"
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Инвентарь ({heldInventory.length})
          </button>
          <button
            onClick={() => setActiveTab("referral")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              activeTab === "referral"
                ? "bg-gradient-to-r from-[#2AABEE] to-indigo-500 text-white shadow-[0_6px_22px_rgba(42,171,238,0.35)]"
                : "bg-[#121622] text-slate-200 border border-[#2AABEE]/25 hover:border-[#2AABEE]/60"
            }`}
          >
            <Users className="w-4 h-4" />
            Рефералы ({data.referral.referralsCount})
          </button>
          <button
            onClick={() => setActiveTab("market")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
              activeTab === "market"
                ? "bg-white text-slate-950 shadow-[0_6px_22px_rgba(255,255,255,0.2)]"
                : "bg-[#121622] text-slate-300 border border-white/10 hover:border-white/25"
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            Рынок Цен (Fragment)
          </button>
        </nav>

        {/* TAB CONTENT: CASES */}
        {activeTab === "cases" && (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {data.cases.map((c) => {
              const topGift = c.items[0];
              const secondGift = c.items[1];
              const thirdGift = c.items[2];
              const isPureBlack = c.slug === "black-vault";
              const displayAccent = isPureBlack ? "#FFFFFF" : c.accentColor;

              return (
                <div
                  key={c.id}
                  onClick={() => setSelectedCase(c)}
                  className={`group relative rounded-3xl border p-5 flex flex-col justify-between transition-all duration-300 hover:-translate-y-1.5 cursor-pointer shadow-xl overflow-hidden ${
                    isPureBlack
                      ? "border-white/30 bg-[#000000] hover:border-white shadow-[0_14px_45px_rgba(0,0,0,0.95)]"
                      : "border-white/15 bg-gradient-to-b from-[#161C2C] to-[#0E121C] hover:border-[#2AABEE]/70"
                  }`}
                >
                  {/* Top Accent Glow Line */}
                  <div
                    className="absolute top-0 inset-x-0 h-[3px] opacity-85"
                    style={{ backgroundColor: displayAccent }}
                  />

                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border"
                        style={
                          isPureBlack
                            ? {
                                backgroundColor: "#000000",
                                borderColor: "rgba(255,255,255,0.45)",
                                color: "#FFFFFF",
                              }
                            : {
                                backgroundColor: `${c.accentColor}22`,
                                borderColor: `${c.accentColor}50`,
                                color: c.accentColor,
                              }
                        }
                      >
                        {c.badge}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">
                        {c.items.length} подарков
                      </span>
                    </div>

                    {/* 3D Layered Case Visual Stage */}
                    <div
                      className={`h-44 rounded-2xl border flex items-center justify-center relative overflow-hidden mb-4 shimmer-overlay ${
                        isPureBlack
                          ? "bg-[#000000] border-white/15"
                          : "bg-[#07090E] bg-cyber-grid border-white/10"
                      }`}
                    >
                      {!isPureBlack && (
                        <div
                          className="absolute inset-0 opacity-35 group-hover:opacity-60 transition-opacity"
                          style={{
                            background: `radial-gradient(circle at 50% 52%, ${c.accentColor} 0%, transparent 72%)`,
                          }}
                        />
                      )}
                      {/* Glowing 3D Pedestal Ring */}
                      <div
                        className="absolute bottom-3 w-32 h-7 rounded-full blur-md opacity-45"
                        style={{
                          backgroundColor: isPureBlack ? "#3F3F46" : c.accentColor,
                        }}
                      />
                      <div className="absolute bottom-3.5 w-28 h-5 rounded-full border border-white/25 bg-white/5" />
                      {/* Side background items */}
                      {secondGift && (
                        <div className="absolute left-2.5 bottom-3 opacity-75 -rotate-12 scale-75 group-hover:-translate-x-1.5 transition-transform">
                          <GiftVisual gift={secondGift} size="sm" />
                        </div>
                      )}
                      {thirdGift && (
                        <div className="absolute right-2.5 bottom-3 opacity-75 rotate-12 scale-75 group-hover:translate-x-1.5 transition-transform">
                          <GiftVisual gift={thirdGift} size="sm" />
                        </div>
                      )}
                      {/* 3D Chest Base */}
                      <div className="absolute bottom-1 z-0 opacity-90 group-hover:scale-105 transition-transform duration-300">
                        <CaseChestVisual
                          accentColor={displayAccent}
                          badge={c.badge}
                        />
                      </div>
                      {/* Main Center Top Gift */}
                      {topGift && (
                        <div className="relative z-10 -mt-6 animate-float-slow group-hover:scale-110 transition-transform duration-300">
                          <GiftVisual gift={topGift} size="md" />
                        </div>
                      )}
                    </div>

                    <h3 className="text-base font-extrabold text-white">
                      {c.name}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                      {c.description}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                    <div className="text-[11px] text-slate-400 leading-tight">
                      <div>Топ дроп:</div>
                      <span className="text-[#FFB800] font-mono-num font-extrabold">
                        {topGift?.starValue.toLocaleString("ru-RU")} ⭐
                      </span>
                      {topGift?.isNft && (
                        <span className="block text-[10px] text-[#2AABEE] font-semibold">
                          {topGift.floorTon}
                        </span>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl font-mono-num text-xs font-extrabold ${
                        isPureBlack
                          ? "bg-white text-black shadow-[0_4px_18px_rgba(255,255,255,0.22)]"
                          : "bg-gradient-to-r from-[#2AABEE] to-[#0088CC] text-white shadow-[0_4px_16px_rgba(42,171,238,0.35)]"
                      }`}
                    >
                      {c.priceStars.toLocaleString("ru-RU")} ⭐
                    </span>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* TAB CONTENT: 1 IN 3 WHEEL */}
        {activeTab === "wheel" && (
          <Wheel1in3Mode
            userBalance={data.user.starsBalance}
            multiplier={data.config.wheel1in3Multiplier}
            onSuccessRefresh={refreshBootstrap}
            onOpenDeposit={() => setShowDeposit(true)}
          />
        )}

        {/* TAB CONTENT: CHICKEN ROAD */}
        {activeTab === "chicken" && (
          <ChickenRoadMode
            userBalance={data.user.starsBalance}
            initialActiveGame={data.activeChickenGame}
            onSuccessRefresh={refreshBootstrap}
            onOpenDeposit={() => setShowDeposit(true)}
          />
        )}

        {/* TAB CONTENT: ROCKET CRASH */}
        {activeTab === "crash" && (
          <RocketCrashMode
            userBalance={data.user.starsBalance}
            onSuccessRefresh={refreshBootstrap}
            onOpenDeposit={() => setShowDeposit(true)}
          />
        )}

        {/* TAB CONTENT: NFT MINES */}
        {activeTab === "mines" && (
          <MinesMode
            userBalance={data.user.starsBalance}
            initialActiveGame={data.activeMinesGame}
            onSuccessRefresh={refreshBootstrap}
            onOpenDeposit={() => setShowDeposit(true)}
          />
        )}

        {/* TAB CONTENT: REFERRAL */}
        {activeTab === "referral" && (
          <ReferralPanel
            referral={data.referral}
            botUsername={data.config.botUsername}
          />
        )}

        {/* TAB CONTENT: UPGRADE */}
        {activeTab === "upgrade" && (
          <UpgradeMode
            inventory={data.inventory}
            allGifts={data.gifts}
            userBalance={data.user.starsBalance}
            upgradeHouseEdge={data.config.upgradeHouseEdge}
            onSuccessRefresh={refreshBootstrap}
            onGoCases={() => setActiveTab("cases")}
          />
        )}

        {/* TAB CONTENT: INVENTORY */}
        {activeTab === "inventory" && (
          <section className="space-y-6">
            <div className="rounded-3xl border border-white/15 bg-[#121622] p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-white">
                    Мои NFT-подарки ({heldInventory.length})
                  </h2>
                  <p className="text-xs text-slate-400">
                    Укажите <b className="text-[#2AABEE]">@username</b> любого
                    пользователя — передача подарка в Telegram стоит всего{" "}
                    <b className="text-[#FFB800]">25 ⭐</b>, или продайте его за
                    90% стоимости в ⭐.
                  </p>
                </div>
              </div>

              {heldInventory.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  Инвентарь пуст. Откройте кейс, чтобы выбить Telegram NFT!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {heldInventory.map((item) => {
                    const sellValue = Math.max(
                      1,
                      Math.round(item.gift.starValue * 0.9)
                    );
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-white/10 bg-[#090B10] p-3.5 space-y-3"
                      >
                        <GiftCard gift={item.gift} size="sm" />
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              placeholder={`Кому (@${data.user.username})`}
                              value={withdrawTargetMap[item.id] ?? ""}
                              onChange={(e) =>
                                setWithdrawTargetMap((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              className="flex-1 rounded-xl bg-[#121622] border border-white/10 px-2.5 py-2 text-xs text-white outline-none focus:border-[#2AABEE]"
                            />
                            <button
                              disabled={busyInvId === item.id}
                              onClick={() =>
                                handleInventoryAction(item.id, "withdraw")
                              }
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-gradient-to-r from-[#2AABEE] to-[#0088CC] hover:brightness-110 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 shrink-0 shadow"
                            >
                              <Send className="w-3 h-3" />
                              Передать • 25 ⭐
                            </button>
                          </div>
                          <button
                            disabled={busyInvId === item.id}
                            onClick={() =>
                              handleInventoryAction(item.id, "sell")
                            }
                            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-[#FFB800] text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Coins className="w-3.5 h-3.5" />
                            Продать за {sellValue.toLocaleString("ru-RU")} ⭐
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {archiveInventory.length > 0 && (
              <div className="rounded-3xl border border-white/10 bg-[#121622] p-5">
                <h3 className="text-sm font-extrabold text-slate-300 mb-3">
                  История операций ({archiveInventory.length})
                </h3>
                <div className="space-y-2">
                  {archiveInventory.slice(0, 12).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#090B10] border border-white/5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <GiftVisual gift={item.gift} size="xs" />
                        <span className="font-bold text-white">
                          {item.gift.name}
                        </span>
                      </div>
                      <span
                        className={`font-bold ${
                          item.status === "withdrawn"
                            ? "text-[#2AABEE]"
                            : item.status === "sold"
                            ? "text-[#FFB800]"
                            : "text-slate-400"
                        }`}
                      >
                        {item.status === "withdrawn"
                          ? `Выведено → ${item.withdrawTarget}`
                          : item.status === "sold"
                          ? "Продано за ⭐"
                          : "Использовано в Апгрейде"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB CONTENT: REAL FRAGMENT PRICES MARKET */}
        {activeTab === "market" && (
          <section className="rounded-3xl border border-white/15 bg-[#121622] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
                  <Gem className="w-5 h-5 text-[#2AABEE]" />
                  Все {data.gifts.length} подарков Telegram & Fragment (Реальные цены)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  126 официальных коллекций NFT на TON + 4 базовых подарка
                  Telegram. Курс: 1 ⭐ ≈ $0.015 USD.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 bg-[#090B10] border border-white/10 rounded-xl px-3 py-1.5">
                  <Search className="w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={marketSearch}
                    onChange={(e) => setMarketSearch(e.target.value)}
                    placeholder="Поиск NFT..."
                    className="bg-transparent text-xs text-white outline-none w-36"
                  />
                </div>
                <select
                  value={marketRarity}
                  onChange={(e) => setMarketRarity(e.target.value)}
                  className="bg-[#090B10] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
                >
                  <option value="all">Все редкости</option>
                  <option value="mythic">Мифик NFT</option>
                  <option value="legendary">Легендарные</option>
                  <option value="epic">Эпик NFT</option>
                  <option value="rare">Редкие NFT</option>
                  <option value="common">Обычные</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {data.gifts
                .filter((g) => {
                  if (marketRarity !== "all" && g.rarity !== marketRarity)
                    return false;
                  if (
                    marketSearch.trim() &&
                    !g.name
                      .toLowerCase()
                      .includes(marketSearch.trim().toLowerCase())
                  )
                    return false;
                  return true;
                })
                .sort((a, b) => b.starValue - a.starValue)
                .map((gift) => (
                  <GiftCard key={gift.id} gift={gift} size="sm" />
                ))}
            </div>
          </section>
        )}

        {/* Live Big Wins Showcase Board */}
        <BigWinnersBoard gifts={data.gifts} />
      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 bg-[#090B10] py-4 px-5 text-center text-[11px] text-slate-500">
        <div className="max-w-6xl mx-auto flex items-center justify-center">
          <span>
            XENONDROP • Telegram Mini App • Оплата в{" "}
            <b className="text-[#FFB800]">Telegram Stars (XTR)</b> и{" "}
            <b className="text-[#2AABEE]">NFT</b>
          </span>
        </div>
      </footer>

      {/* Modals */}
      {selectedCase && (
        <CaseOpeningModal
          selectedCase={selectedCase}
          userBalance={data.user.starsBalance}
          onClose={() => setSelectedCase(null)}
          onSuccessRefresh={refreshBootstrap}
          onOpenDeposit={() => {
            setSelectedCase(null);
            setShowDeposit(true);
          }}
        />
      )}

      {showDeposit && (
        <StarsDepositModal
          gifts={data.gifts}
          userUsername={data.user.username}
          botUsername={data.config.botUsername}
          onClose={() => setShowDeposit(false)}
          onSuccessRefresh={refreshBootstrap}
          telegramLiveMode={data.config.telegramLiveMode}
        />
      )}

      {showAdmin && (
        <AdminPanelModal
          onClose={() => setShowAdmin(false)}
          onRefreshMain={refreshBootstrap}
        />
      )}
    </div>
  );
}
