"use client";

import { useState, useEffect, useCallback } from "react";
import type { Gift } from "@/types/casino";
import {
  X,
  Shield,
  Users,
  Sliders,
  Send,
  Activity,
  Lock,
  TrendingUp,
  Star,
  Search,
  Gift as GiftIcon,
  CheckCircle2,
  Copy,
  Gem,
  Eye,
  EyeOff,
  Ticket,
  Trash2,
} from "lucide-react";

interface AdminUserRow {
  id: number;
  telegramId: string;
  username: string;
  firstName: string;
  starsBalance: number;
  totalDepositedStars: number;
  totalWageredStars: number;
  totalWonStars: number;
  totalWithdrawnStars: number;
  playCount: number;
  rigMode: "default" | "always_lose" | "always_win" | "custom_chance";
  customWinChance: number | null;
  forcedGiftId: number | null;
  forcedSpinsLeft: number;
}

interface AdminSettings {
  houseEdgePercent: number;
  baseNftDropChance: number;
  wheel1in3Chance: number;
  wheel1in3Multiplier: number;
  upgradeHouseEdge: number;
  chickenHouseEdge: number;
  crashHouseEdge: number;
  minesHouseEdge: number;
  winEveryNTurns: number;
  maxCashoutPercentOfDeposit: number;
  strictProfitGuard: boolean;
  botUsername: string;
}

interface AdminNftDepositRow {
  id: number;
  userId: number;
  giftId: number;
  giftNumber: string | null;
  senderUsername: string;
  creditMode: string;
  creditedStars: number;
  transferCode: string;
  status: string;
  createdAt: string;
  username: string;
  giftName: string;
  giftEmoji: string;
  floorTon: string;
}

interface AdminWithdrawalRow {
  id: number;
  withdrawTarget: string | null;
  acquiredStarsValue: number;
  createdAt: string;
  username: string;
  firstName: string;
  giftName: string;
  giftSlug: string;
  giftIsNft: boolean;
  giftFloorTon: string;
}

interface AdminLogRow {
  id: number;
  mode: string;
  wagerStars: number;
  payoutStars: number;
  isWin: boolean;
  rigApplied: string;
  details: string | null;
  createdAt: string;
  username: string;
  firstName: string;
}

interface AdminCaseSummary {
  id: number;
  name: string;
  priceStars: number;
  badge: string;
}

interface AdminPromoRow {
  id: number;
  code: string;
  caseId: number;
  discountPercent: number;
  maxUses: number;
  usedCount: number;
  targetUsername: string | null;
  isActive: boolean;
  createdAt: string;
  caseName: string;
  casePriceStars: number;
}

interface AdminOverviewData {
  authorized: boolean;
  houseStats: {
    totalWagered: number;
    totalWon: number;
    totalDeposited: number;
    netProfit: number;
    rtpPercent: number;
    totalUsers: number;
  };
  settings: AdminSettings;
  users: AdminUserRow[];
  gifts: Gift[];
  logs: AdminLogRow[];
  nftDeposits?: AdminNftDepositRow[];
  withdrawals?: AdminWithdrawalRow[];
  cases?: AdminCaseSummary[];
  promos?: AdminPromoRow[];
  telegramLiveMode: boolean;
  adminTelegramId?: string;
}

interface AdminPanelModalProps {
  onClose: () => void;
  onRefreshMain: () => Promise<void>;
  fullPage?: boolean;
}

function readStoredAdminToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return (
      window.localStorage.getItem("casino_admin_token") ||
      window.sessionStorage.getItem("casino_admin_token")
    );
  } catch {
    return null;
  }
}

function writeStoredAdminToken(token: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem("casino_admin_token", token);
  } catch {
    // ignore storage errors in restricted iframes
  }
  try {
    window.sessionStorage.setItem("casino_admin_token", token);
  } catch {
    // ignore
  }
}

function clearStoredAdminToken() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem("casino_admin_token");
    window.sessionStorage.removeItem("casino_admin_token");
  } catch {
    // ignore
  }
}

export function AdminPanelModal({
  onClose,
  onRefreshMain,
  fullPage = false,
}: AdminPanelModalProps) {
  const [authorized, setAuthorized] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [pinInput, setPinInput] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(() =>
    readStoredAdminToken()
  );

  const [tab, setTab] = useState<
    | "users"
    | "economy"
    | "promos"
    | "withdrawals"
    | "nft_deposits"
    | "telegram"
    | "logs"
  >("users");
  const [promoCaseId, setPromoCaseId] = useState<number>(0);
  const [promoCodeInput, setPromoCodeInput] = useState("");
  const [promoDiscount, setPromoDiscount] = useState<number>(100);
  const [promoMaxUses, setPromoMaxUses] = useState<number>(1);
  const [promoTargetUser, setPromoTargetUser] = useState("");
  const [creatingPromo, setCreatingPromo] = useState(false);
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const [giftSelections, setGiftSelections] = useState<Record<number, number>>(
    {}
  );
  const [spinCounts, setSpinCounts] = useState<Record<number, number>>({});
  const [customChances, setCustomChances] = useState<Record<number, number>>(
    {}
  );

  const [settingsForm, setSettingsForm] = useState<
    AdminSettings & { newAdminPin?: string }
  >({
    houseEdgePercent: 48,
    baseNftDropChance: 7,
    wheel1in3Chance: 16,
    wheel1in3Multiplier: 240,
    upgradeHouseEdge: 38,
    chickenHouseEdge: 42,
    crashHouseEdge: 40,
    minesHouseEdge: 40,
    winEveryNTurns: 3,
    maxCashoutPercentOfDeposit: 50,
    strictProfitGuard: true,
    botUsername: "xenondrop_bot",
    newAdminPin: "",
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);
  const [botTokenInput, setBotTokenInput] = useState("");
  const [adminTgIdInput, setAdminTgIdInput] = useState("");
  const [connectingBot, setConnectingBot] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const getAdminHeaders = useCallback(
    (overrideToken?: string | null) => {
      const tok = overrideToken ?? adminToken ?? readStoredAdminToken();
      const h: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (tok) h["x-admin-token"] = tok;
      return h;
    },
    [adminToken]
  );

  const fetchOverview = useCallback(
    async (overrideToken?: string | null) => {
      setCheckingAuth(true);
      try {
        const tok = overrideToken ?? adminToken ?? readStoredAdminToken();
        const res = await fetch("/api/admin/overview", {
          headers: tok ? { "x-admin-token": tok } : {},
          cache: "no-store",
        });
        if (res.status === 401) {
          clearStoredAdminToken();
          setAuthorized(false);
          setCheckingAuth(false);
          return;
        }
        const json = await res.json();
        if (!res.ok || !json?.houseStats) {
          setAuthError(json?.error || "Ошибка загрузки админ-панели");
          setAuthorized(false);
          setCheckingAuth(false);
          return;
        }
        setAuthError(null);
        setAuthorized(true);
        setData(json as AdminOverviewData);
        setSettingsForm({ ...json.settings, newAdminPin: "" });
        if (json.cases?.length && promoCaseId === 0) {
          setPromoCaseId(json.cases[0].id);
        }
      } catch {
        setAuthError("Ошибка соединения с сервером");
        setAuthorized(false);
      } finally {
        setCheckingAuth(false);
      }
    },
    [adminToken]
  );

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  async function submitPinLogin(pinToSubmit: string) {
    if (loggingIn) return;
    setAuthError(null);
    setLoggingIn(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pinToSubmit.trim() }),
      });
      const j = await res.json();
      if (!res.ok) {
        setAuthError(j.error || "Неверный PIN");
        setLoggingIn(false);
        return;
      }
      if (j.token) {
        writeStoredAdminToken(j.token);
        setAdminToken(j.token);
      }
      await fetchOverview(j.token);
    } catch {
      setAuthError("Ошибка соединения с сервером");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    await submitPinLogin(pinInput);
  }

  async function updateUserRig(
    userId: number,
    payload: {
      rigMode?: AdminUserRow["rigMode"];
      customWinChance?: number | null;
      forcedGiftId?: number | null;
      forcedSpinsLeft?: number;
      grantStarsDelta?: number;
    },
    successText: string
  ) {
    const res = await fetch("/api/admin/rig-user", {
      method: "POST",
      headers: getAdminHeaders(),
      body: JSON.stringify({ userId, ...payload }),
    });
    if (res.ok) {
      showToast(successText);
      await fetchOverview();
      await onRefreshMain();
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: getAdminHeaders(),
        body: JSON.stringify(settingsForm),
      });
      const json = await res.json();
      if (res.ok) {
        if (json.token) {
          writeStoredAdminToken(json.token);
          setAdminToken(json.token);
        }
        showToast("Настройки экономики и шансов сохранены!");
        await fetchOverview(json.token);
        await onRefreshMain();
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSetupWebhook() {
    setWebhookStatus(null);
    const webhookUrl = `${window.location.origin}/api/telegram/webhook`;
    const res = await fetch("/api/admin/telegram-webhook", {
      method: "POST",
      headers: getAdminHeaders(),
      body: JSON.stringify({ webhookUrl }),
    });
    const j = await res.json();
    if (!res.ok) {
      setWebhookStatus(j.error || "Ошибка установки Webhook");
    } else {
      setWebhookStatus("Webhook успешно установлен в Telegram!");
    }
  }

  const originUrl =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://your-domain.com";

  const filteredUsers =
    data?.users.filter((u) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.firstName.toLowerCase().includes(q) ||
        u.telegramId.includes(q)
      );
    }) ?? [];

  return (
    <div
      className={
        fullPage
          ? "min-h-screen bg-[#06080E] p-3 sm:p-6"
          : "fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-5 overflow-y-auto"
      }
    >
      <div
        className={`w-full mx-auto rounded-3xl border border-amber-400/35 bg-[#12151F] shadow-2xl overflow-hidden flex flex-col ${
          fullPage ? "max-w-6xl min-h-[90vh]" : "max-w-5xl my-auto max-h-[92vh]"
        }`}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#0E1017] gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5 text-[#FFB800]" />
            </div>
            <div className="truncate">
              <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                Панель Владельца XENONDROP
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Кому выпадет NFT, подкрутка, выводы (25 ⭐), депозиты и перенос в
                Telegram
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!fullPage ? (
              <a
                href="/admin"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200"
              >
                На весь экран ↗
              </a>
            ) : (
              <a
                href="/"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2AABEE] hover:brightness-110 text-xs font-extrabold text-white"
              >
                ← Вернуться в игру
              </a>
            )}
            {!fullPage && (
              <button
                onClick={onClose}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Toast */}
        {toast && (
          <div className="mx-5 mt-3 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-4 py-2 text-xs font-bold text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            {toast}
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {checkingAuth ? (
            <div className="py-16 text-center text-sm text-slate-400">
              Проверка доступа...
            </div>
          ) : !authorized ? (
            <form
              onSubmit={handleLogin}
              className="max-w-sm mx-auto my-8 rounded-2xl border border-white/10 bg-[#161A25] p-6 text-center space-y-3"
            >
              <Lock className="w-10 h-10 text-[#FFB800] mx-auto" />
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  Вход для владельца
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Введите PIN-код администратора (по умолчанию:{" "}
                  <code className="text-[#FFB800] font-bold">7777</code>)
                </p>
              </div>
              <div className="relative">
                <input
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  autoFocus
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Введите 7777"
                  className="w-full rounded-xl bg-[#0E1017] border border-white/15 px-4 py-3 text-center font-mono-num text-lg tracking-widest text-white outline-none focus:border-[#FFB800]"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  {showPin ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              {authError && (
                <div className="rounded-lg bg-red-500/15 border border-red-400/35 px-3 py-2 text-xs font-semibold text-red-300">
                  {authError}
                </div>
              )}
              <button
                type="submit"
                disabled={loggingIn}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FFB800] to-[#F59E0B] text-slate-950 font-extrabold text-sm cursor-pointer disabled:opacity-50"
              >
                {loggingIn ? "Входим..." : "Открыть управление"}
              </button>
              <button
                type="button"
                disabled={loggingIn}
                onClick={() => {
                  setPinInput("7777");
                  submitPinLogin("7777");
                }}
                className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-[#FFB800] cursor-pointer disabled:opacity-50"
              >
                Быстрый вход (стандартный PIN: 7777)
              </button>
            </form>
          ) : (
            data && (
              <div className="space-y-5">
                {/* KPI Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
                    <div className="text-[11px] font-bold uppercase text-emerald-300 flex items-center gap-1">
                      <TrendingUp className="w-3.5 h-3.5" />
                      Чистая прибыль
                    </div>
                    <div className="mt-1 text-2xl font-mono-num font-extrabold text-white flex items-center gap-1">
                      {data.houseStats.netProfit >= 0 ? "+" : ""}
                      {data.houseStats.netProfit.toLocaleString("ru-RU")}
                      <Star className="w-4 h-4 fill-[#FFB800] text-[#FFB800]" />
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#161A25] p-4">
                    <div className="text-[11px] font-bold uppercase text-slate-400">
                      Оборот ставок
                    </div>
                    <div className="mt-1 text-2xl font-mono-num font-extrabold text-white">
                      {data.houseStats.totalWagered.toLocaleString("ru-RU")} ⭐
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#161A25] p-4">
                    <div className="text-[11px] font-bold uppercase text-slate-400">
                      Фактический RTP
                    </div>
                    <div className="mt-1 text-2xl font-mono-num font-extrabold text-[#2AABEE]">
                      {data.houseStats.rtpPercent}%
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#161A25] p-4">
                    <div className="text-[11px] font-bold uppercase text-slate-400">
                      Депозиты Stars
                    </div>
                    <div className="mt-1 text-2xl font-mono-num font-extrabold text-[#FFB800]">
                      {data.houseStats.totalDeposited.toLocaleString("ru-RU")} ⭐
                    </div>
                  </div>
                </div>

                {/* Sub-tabs */}
                <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
                  <button
                    onClick={() => setTab("users")}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      tab === "users"
                        ? "bg-[#2AABEE] text-white"
                        : "bg-[#161A25] text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    Игроки и Подкрутка ({data.users.length})
                  </button>
                  <button
                    onClick={() => setTab("economy")}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      tab === "economy"
                        ? "bg-[#FFB800] text-slate-950"
                        : "bg-[#161A25] text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    <Sliders className="w-4 h-4" />
                    Шансы & Профит
                  </button>
                  <button
                    onClick={() => setTab("promos")}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      tab === "promos"
                        ? "bg-pink-500 text-white"
                        : "bg-[#161A25] text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    <Ticket className="w-4 h-4" />
                    Промокоды ({data.promos?.length ?? 0})
                  </button>
                  <button
                    onClick={() => setTab("withdrawals")}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      tab === "withdrawals"
                        ? "bg-amber-400 text-slate-950"
                        : "bg-[#161A25] text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    <GiftIcon className="w-4 h-4" />
                    Выводы NFT ({data.withdrawals?.length ?? 0})
                  </button>
                  <button
                    onClick={() => setTab("nft_deposits")}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      tab === "nft_deposits"
                        ? "bg-sky-500 text-white"
                        : "bg-[#161A25] text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    <Gem className="w-4 h-4" />
                    NFT Депозиты (
                    {data.nftDeposits?.filter((d) => d.status === "pending")
                      .length ?? 0}
                    )
                  </button>
                  <button
                    onClick={() => setTab("telegram")}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      tab === "telegram"
                        ? "bg-violet-500 text-white"
                        : "bg-[#161A25] text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    <Send className="w-4 h-4" />
                    Перенос в Telegram
                  </button>
                  <button
                    onClick={() => setTab("logs")}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      tab === "logs"
                        ? "bg-emerald-500 text-slate-950"
                        : "bg-[#161A25] text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    <Activity className="w-4 h-4" />
                    Лог Спинов
                  </button>
                </div>

                {/* TAB 1: USERS & PER-USER RIGGING */}
                {tab === "users" && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 bg-[#0E1017] border border-white/10 rounded-xl px-3.5 py-2.5">
                      <Search className="w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Поиск игрока по @username, имени или Telegram ID..."
                        className="w-full bg-transparent text-xs text-white outline-none"
                      />
                    </div>

                    <div className="space-y-3">
                      {filteredUsers.map((u) => {
                        const houseGain =
                          u.totalWageredStars - u.totalWonStars;
                        const selectedGiftId =
                          giftSelections[u.id] ??
                          u.forcedGiftId ??
                          data.gifts[data.gifts.length - 1]?.id ??
                          1;
                        const selectedSpins = spinCounts[u.id] ?? 1;
                        const customVal =
                          customChances[u.id] ?? u.customWinChance ?? 5;

                        return (
                          <div
                            key={u.id}
                            className="rounded-2xl border border-white/10 bg-[#161A25] p-4 space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-extrabold text-sm text-white">
                                    {u.firstName}
                                  </span>
                                  <span className="text-xs text-[#2AABEE] font-semibold">
                                    @{u.username}
                                  </span>
                                  <span className="text-[11px] font-mono-num text-slate-500">
                                    ID: {u.telegramId}
                                  </span>
                                  {u.forcedSpinsLeft > 0 && u.forcedGiftId && (
                                    <span className="px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-200 text-[10px] font-bold">
                                      🎯 Заряжен дроп ({u.forcedSpinsLeft} спин)
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap gap-4 mt-1 text-xs text-slate-400">
                                  <span>
                                    Баланс:{" "}
                                    <b className="text-[#FFB800] font-mono-num">
                                      {u.starsBalance.toLocaleString("ru-RU")} ⭐
                                    </b>
                                  </span>
                                  <span>
                                    Игр:{" "}
                                    <b className="text-slate-200 font-mono-num">
                                      {u.playCount}
                                    </b>{" "}
                                    | Лимит (50%):{" "}
                                    <b className="text-[#2AABEE] font-mono-num">
                                      {Math.floor(
                                        (u.totalDepositedStars *
                                          (settingsForm.maxCashoutPercentOfDeposit ||
                                            50)) /
                                          100
                                      ).toLocaleString("ru-RU")}{" "}
                                      ⭐
                                    </b>
                                  </span>
                                  <span>
                                    Ваш профит с него:{" "}
                                    <b
                                      className={`font-mono-num ${
                                        houseGain >= 0
                                          ? "text-emerald-400"
                                          : "text-red-400"
                                      }`}
                                    >
                                      {houseGain >= 0 ? "+" : ""}
                                      {houseGain} ⭐
                                    </b>
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() =>
                                    updateUserRig(
                                      u.id,
                                      { grantStarsDelta: 500 },
                                      `Начислено +500 ⭐ игроку @${u.username}`
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-[#FFB800] text-[11px] font-bold cursor-pointer"
                                >
                                  +500 ⭐
                                </button>
                                <button
                                  onClick={() =>
                                    updateUserRig(
                                      u.id,
                                      { grantStarsDelta: -500 },
                                      `Списано -500 ⭐ у @${u.username}`
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 text-[11px] font-bold cursor-pointer"
                                >
                                  -500 ⭐
                                </button>
                              </div>
                            </div>

                            {/* Rig Mode Buttons */}
                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/5">
                              <span className="text-[11px] text-slate-400 font-semibold mr-1">
                                Режим выдачи:
                              </span>
                              <button
                                onClick={() =>
                                  updateUserRig(
                                    u.id,
                                    { rigMode: "default" },
                                    `@${u.username}: Обычный режим (мин. шансы)`
                                  )
                                }
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                  u.rigMode === "default"
                                    ? "bg-[#2AABEE] text-white"
                                    : "bg-[#0E1017] text-slate-400 hover:text-white"
                                }`}
                              >
                                Обычный (Мин.)
                              </button>
                              <button
                                onClick={() =>
                                  updateUserRig(
                                    u.id,
                                    { rigMode: "always_lose" },
                                    `@${u.username}: Включён СЛИВ (не выпадет)`
                                  )
                                }
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                  u.rigMode === "always_lose"
                                    ? "bg-red-500 text-white"
                                    : "bg-[#0E1017] text-red-400/80 hover:bg-red-500/15"
                                }`}
                              >
                                🔴 Слив (Никогда)
                              </button>
                              <button
                                onClick={() =>
                                  updateUserRig(
                                    u.id,
                                    { rigMode: "always_win" },
                                    `@${u.username}: Включена ПОДКРУТКА (всегда плюс)`
                                  )
                                }
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                  u.rigMode === "always_win"
                                    ? "bg-emerald-500 text-slate-950"
                                    : "bg-[#0E1017] text-emerald-400/80 hover:bg-emerald-500/15"
                                }`}
                              >
                                🟢 Подкрутка (Победа)
                              </button>

                              <div className="flex items-center gap-1.5 bg-[#0E1017] rounded-lg px-2 py-1 border border-white/10">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={customVal}
                                  onChange={(e) =>
                                    setCustomChances((prev) => ({
                                      ...prev,
                                      [u.id]: Number(e.target.value),
                                    }))
                                  }
                                  className="w-11 bg-transparent text-xs font-mono-num text-white text-center outline-none"
                                />
                                <span className="text-[11px] text-slate-400">
                                  %
                                </span>
                                <button
                                  onClick={() =>
                                    updateUserRig(
                                      u.id,
                                      {
                                        rigMode: "custom_chance",
                                        customWinChance: customVal,
                                      },
                                      `@${u.username}: Персональный шанс ${customVal}%`
                                    )
                                  }
                                  className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                                    u.rigMode === "custom_chance"
                                      ? "bg-amber-400 text-slate-950"
                                      : "bg-white/10 text-slate-200"
                                  }`}
                                >
                                  Задать %
                                </button>
                              </div>
                            </div>

                            {/* Targeted Next-Spin Gift Drop */}
                            <div className="flex flex-wrap items-center gap-2 bg-[#0E1017]/80 rounded-xl p-2.5 border border-white/5">
                              <GiftIcon className="w-4 h-4 text-violet-400 shrink-0" />
                              <span className="text-[11px] text-slate-300 font-semibold">
                                Кому какой NFT выдать:
                              </span>
                              <select
                                value={selectedGiftId}
                                onChange={(e) =>
                                  setGiftSelections((prev) => ({
                                    ...prev,
                                    [u.id]: Number(e.target.value),
                                  }))
                                }
                                className="bg-[#161A25] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none max-w-[230px]"
                              >
                                {data.gifts.map((g) => (
                                  <option key={g.id} value={g.id}>
                                    {g.name} ({g.starValue.toLocaleString("ru-RU")} ⭐)
                                  </option>
                                ))}
                              </select>
                              <select
                                value={selectedSpins}
                                onChange={(e) =>
                                  setSpinCounts((prev) => ({
                                    ...prev,
                                    [u.id]: Number(e.target.value),
                                  }))
                                }
                                className="bg-[#161A25] border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white outline-none"
                              >
                                <option value={1}>На 1 спин</option>
                                <option value={2}>На 2 спина</option>
                                <option value={3}>На 3 спина</option>
                                <option value={5}>На 5 спинов</option>
                              </select>
                              <button
                                onClick={() =>
                                  updateUserRig(
                                    u.id,
                                    {
                                      forcedGiftId: selectedGiftId,
                                      forcedSpinsLeft: selectedSpins,
                                    },
                                    `Назначен гарантированный дроп для @${u.username}`
                                  )
                                }
                                className="px-3 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-xs font-bold cursor-pointer"
                              >
                                Выдать на след. спине
                              </button>
                              {u.forcedSpinsLeft > 0 && (
                                <button
                                  onClick={() =>
                                    updateUserRig(
                                      u.id,
                                      { forcedGiftId: null, forcedSpinsLeft: 0 },
                                      `Очередь дропа сброшена для @${u.username}`
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white text-[11px] cursor-pointer"
                                >
                                  Сброс
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* TAB 2: ECONOMY & MINIMAL CHANCES */}
                {tab === "economy" && (
                  <form
                    onSubmit={handleSaveSettings}
                    className="grid grid-cols-1 md:grid-cols-2 gap-4"
                  >
                    <div className="rounded-2xl border border-white/10 bg-[#161A25] p-4 space-y-4">
                      <h4 className="text-sm font-extrabold text-white">
                        Математика прибыли и минимальные шансы
                      </h4>

                      <div>
                        <label className="text-xs text-slate-300 font-semibold block mb-1">
                          Целевая маржа казино (House Edge %):{" "}
                          <b className="text-[#FFB800]">
                            {settingsForm.houseEdgePercent}%
                          </b>
                        </label>
                        <input
                          type="range"
                          min={10}
                          max={85}
                          value={settingsForm.houseEdgePercent}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              houseEdgePercent: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-[#FFB800]"
                        />
                        <p className="text-[11px] text-slate-400">
                          Максимальный RTP ограничен{" "}
                          {100 - settingsForm.houseEdgePercent}%.
                        </p>
                      </div>

                      <div>
                        <label className="text-xs text-slate-300 font-semibold block mb-1">
                          Базовый шанс редких NFT в кейсах (%):{" "}
                          <b className="text-[#2AABEE]">
                            {settingsForm.baseNftDropChance}%
                          </b>
                        </label>
                        <input
                          type="range"
                          min={1}
                          max={35}
                          value={settingsForm.baseNftDropChance}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              baseNftDropChance: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-[#2AABEE]"
                        />
                      </div>

                      <div>
                        <label className="text-xs text-slate-300 font-semibold block mb-1">
                          Реальный шанс в режиме «1 к 3» (визуально 33.3%):{" "}
                          <b className="text-violet-400">
                            {settingsForm.wheel1in3Chance}%
                          </b>
                        </label>
                        <input
                          type="range"
                          min={1}
                          max={30}
                          value={settingsForm.wheel1in3Chance}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              wheel1in3Chance: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-violet-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs text-slate-300 font-semibold block mb-1">
                          Множитель в «1 к 3» (в сотых, 240 = 2.40x):
                        </label>
                        <input
                          type="number"
                          min={120}
                          max={300}
                          value={settingsForm.wheel1in3Multiplier}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              wheel1in3Multiplier: Number(e.target.value),
                            }))
                          }
                          className="w-full rounded-xl bg-[#0E1017] border border-white/10 px-3 py-2 text-sm font-mono-num text-white"
                        />
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-[#161A25] p-4 space-y-4">
                      <h4 className="text-sm font-extrabold text-white">
                        Защита профита и доступ
                      </h4>

                      <label className="flex items-start gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settingsForm.strictProfitGuard}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              strictProfitGuard: e.target.checked,
                            }))
                          }
                          className="mt-1 accent-emerald-500 w-4 h-4"
                        />
                        <div>
                          <div className="text-xs font-extrabold text-emerald-300">
                            Защита профита (Strict Profit Guard)
                          </div>
                          <div className="text-[11px] text-slate-300 mt-0.5">
                            Автоматически блокирует крупные выигрыши, если общий
                            профит казино опускается ниже целевой маржи — вы
                            всегда в плюсе.
                          </div>
                        </div>
                      </label>

                      <div>
                        <label className="text-xs text-slate-300 font-semibold block mb-1">
                          Урезка шанса в Апгрейде (%):{" "}
                          <b>{settingsForm.upgradeHouseEdge}%</b>
                        </label>
                        <input
                          type="range"
                          min={10}
                          max={75}
                          value={settingsForm.upgradeHouseEdge}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              upgradeHouseEdge: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-emerald-400"
                        />
                      </div>

                      <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 space-y-3">
                        <div className="text-xs font-extrabold text-[#FFB800]">
                          Лимит выигрыша от депозита и N-й ход
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-[11px] text-slate-300 block mb-1">
                              Победа каждый N-й ход:
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={20}
                              value={settingsForm.winEveryNTurns}
                              onChange={(e) =>
                                setSettingsForm((s) => ({
                                  ...s,
                                  winEveryNTurns: Number(e.target.value),
                                }))
                              }
                              className="w-full rounded-lg bg-[#0E1017] border border-white/10 px-2.5 py-1.5 text-xs font-mono-num text-white"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] text-slate-300 block mb-1">
                              Макс. выигрыш (% от депа):
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={200}
                              value={settingsForm.maxCashoutPercentOfDeposit}
                              onChange={(e) =>
                                setSettingsForm((s) => ({
                                  ...s,
                                  maxCashoutPercentOfDeposit: Number(
                                    e.target.value
                                  ),
                                }))
                              }
                              className="w-full rounded-lg bg-[#0E1017] border border-white/10 px-2.5 py-1.5 text-xs font-mono-num text-[#FFB800]"
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs text-slate-300 font-semibold block mb-1">
                          Урезка в Цыплёнке / Ракете / Сапёре (%):{" "}
                          <b className="text-[#FFB800]">
                            {settingsForm.chickenHouseEdge}% /{" "}
                            {settingsForm.crashHouseEdge}% /{" "}
                            {settingsForm.minesHouseEdge}%
                          </b>
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="range"
                            min={10}
                            max={80}
                            value={settingsForm.chickenHouseEdge}
                            onChange={(e) =>
                              setSettingsForm((s) => ({
                                ...s,
                                chickenHouseEdge: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-[#FFB800]"
                          />
                          <input
                            type="range"
                            min={10}
                            max={80}
                            value={settingsForm.crashHouseEdge}
                            onChange={(e) =>
                              setSettingsForm((s) => ({
                                ...s,
                                crashHouseEdge: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-[#2AABEE]"
                          />
                          <input
                            type="range"
                            min={10}
                            max={80}
                            value={settingsForm.minesHouseEdge}
                            onChange={(e) =>
                              setSettingsForm((s) => ({
                                ...s,
                                minesHouseEdge: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-emerald-400"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-xs text-slate-300 font-semibold block mb-1">
                          Username вашего Telegram-бота:
                        </label>
                        <input
                          type="text"
                          value={settingsForm.botUsername}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              botUsername: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl bg-[#0E1017] border border-white/10 px-3 py-2 text-sm text-white"
                        />
                      </div>

                      <div>
                        <label className="text-xs text-slate-300 font-semibold block mb-1">
                          Сменить PIN-код админки (необязательно):
                        </label>
                        <input
                          type="text"
                          placeholder="Новый PIN (мин. 4 символа)"
                          value={settingsForm.newAdminPin || ""}
                          onChange={(e) =>
                            setSettingsForm((s) => ({
                              ...s,
                              newAdminPin: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl bg-[#0E1017] border border-white/10 px-3 py-2 text-sm text-white"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FFB800] to-[#F59E0B] text-slate-950 font-extrabold text-sm cursor-pointer disabled:opacity-50"
                      >
                        {savingSettings
                          ? "Сохранение..."
                          : "Сохранить настройки"}
                      </button>
                    </div>
                  </form>
                )}

                {/* TAB: OWNER PROMO CODES PER CASE */}
                {tab === "promos" && (
                  <div className="space-y-4">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (creatingPromo) return;
                        setCreatingPromo(true);
                        try {
                          const targetId =
                            promoCaseId || data.cases?.[0]?.id || 1;
                          const r = await fetch("/api/admin/promos", {
                            method: "POST",
                            headers: getAdminHeaders(),
                            body: JSON.stringify({
                              caseId: targetId,
                              code: promoCodeInput.trim() || undefined,
                              discountPercent: promoDiscount,
                              maxUses: promoMaxUses,
                              targetUsername:
                                promoTargetUser.trim() || undefined,
                            }),
                          });
                          const j = await r.json();
                          if (!r.ok) {
                            showToast(j.error || "Ошибка создания промокода");
                          } else {
                            showToast(
                              `Промокод ${j.promo.code} создан!`
                            );
                            setPromoCodeInput("");
                            setPromoTargetUser("");
                            await fetchOverview();
                          }
                        } finally {
                          setCreatingPromo(false);
                        }
                      }}
                      className="rounded-2xl border border-pink-400/30 bg-[#161A25] p-4 space-y-3"
                    >
                      <div className="text-sm font-extrabold text-white flex items-center gap-2">
                        <Ticket className="w-4 h-4 text-pink-400" />
                        Выдать промокод на конкретный кейс (только для вас)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                        <select
                          value={promoCaseId || data.cases?.[0]?.id || 1}
                          onChange={(e) =>
                            setPromoCaseId(Number(e.target.value))
                          }
                          className="rounded-xl bg-[#0E1017] border border-white/10 px-3 py-2 text-xs text-white outline-none"
                        >
                          {(data.cases ?? []).map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.priceStars} ⭐)
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={promoCodeInput}
                          onChange={(e) =>
                            setPromoCodeInput(e.target.value.toUpperCase())
                          }
                          placeholder="Код (пусто = авто)"
                          className="rounded-xl bg-[#0E1017] border border-white/10 px-3 py-2 text-xs font-mono-num text-white outline-none uppercase"
                        />
                        <select
                          value={promoDiscount}
                          onChange={(e) =>
                            setPromoDiscount(Number(e.target.value))
                          }
                          className="rounded-xl bg-[#0E1017] border border-white/10 px-3 py-2 text-xs text-white outline-none"
                        >
                          <option value={100}>100% (Бесплатно)</option>
                          <option value={75}>Скидка 75%</option>
                          <option value={50}>Скидка 50%</option>
                          <option value={25}>Скидка 25%</option>
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={10000}
                          value={promoMaxUses}
                          onChange={(e) =>
                            setPromoMaxUses(Math.max(1, Number(e.target.value)))
                          }
                          placeholder="Активаций"
                          className="rounded-xl bg-[#0E1017] border border-white/10 px-3 py-2 text-xs font-mono-num text-white outline-none"
                        />
                        <input
                          type="text"
                          value={promoTargetUser}
                          onChange={(e) => setPromoTargetUser(e.target.value)}
                          placeholder="Для @username (все если пусто)"
                          className="rounded-xl bg-[#0E1017] border border-white/10 px-3 py-2 text-xs text-white outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={creatingPromo}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-violet-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {creatingPromo ? "Создаём..." : "+ Создать промокод"}
                      </button>
                    </form>

                    <div className="space-y-2.5">
                      {(!data.promos || data.promos.length === 0) ? (
                        <div className="rounded-2xl border border-white/10 bg-[#161A25] p-8 text-center text-xs text-slate-400">
                          Пока нет созданных промокодов.
                        </div>
                      ) : (
                        data.promos.map((p) => (
                          <div
                            key={p.id}
                            className="rounded-2xl border border-white/10 bg-[#161A25] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <code className="px-2.5 py-1 rounded-lg bg-[#0E1017] border border-pink-400/40 text-pink-300 font-mono-num text-xs font-extrabold">
                                  {p.code}
                                </code>
                                <span className="text-xs font-extrabold text-white">
                                  {p.caseName} ({p.casePriceStars} ⭐)
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                                  -{p.discountPercent}%
                                </span>
                                {p.targetUsername && (
                                  <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                                    Только @{p.targetUsername}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-1">
                                Использовано:{" "}
                                <b className="text-white font-mono-num">
                                  {p.usedCount} / {p.maxUses}
                                </b>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(p.code);
                                  showToast(`Код ${p.code} скопирован`);
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                Копировать
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const r = await fetch("/api/admin/promos", {
                                    method: "DELETE",
                                    headers: getAdminHeaders(),
                                    body: JSON.stringify({ id: p.id }),
                                  });
                                  if (r.ok) {
                                    showToast(`Промокод ${p.code} удалён`);
                                    await fetchOverview();
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-xs font-bold text-red-300 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* TAB: WITHDRAWALS (25 STAR TRANSFERS) */}
                {tab === "withdrawals" && (
                  <div className="space-y-3">
                    {!data.withdrawals || data.withdrawals.length === 0 ? (
                      <div className="rounded-2xl border border-white/10 bg-[#161A25] p-8 text-center text-xs text-slate-400">
                        Пока нет передач/выводов подарков за 25 ⭐.
                      </div>
                    ) : (
                      data.withdrawals.map((w) => (
                        <div
                          key={w.id}
                          className="rounded-2xl border border-white/10 bg-[#161A25] p-4 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3">
                            {w.giftIsNft ? (
                              <img
                                src={`/images/gifts/nft/${w.giftSlug}.webp`}
                                alt={w.giftName}
                                className="w-11 h-11 object-contain"
                              />
                            ) : (
                              <span className="text-2xl">🎁</span>
                            )}
                            <div>
                              <div className="text-sm font-extrabold text-white">
                                {w.giftName}{" "}
                                <span className="text-xs font-mono-num text-[#FFB800]">
                                  (
                                  {w.acquiredStarsValue.toLocaleString("ru-RU")}{" "}
                                  ⭐)
                                </span>
                              </div>
                              <div className="text-xs text-slate-400">
                                От <b className="text-slate-200">@{w.username}</b>{" "}
                                → Получатель:{" "}
                                <b className="text-[#2AABEE]">
                                  {w.withdrawTarget}
                                </b>{" "}
                                • Комиссия 25 ⭐ оплачена
                              </div>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold">
                            Передан
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* TAB: NFT DEPOSITS */}
                {tab === "nft_deposits" && (
                  <div className="space-y-3">
                    {!data.nftDeposits || data.nftDeposits.length === 0 ? (
                      <div className="rounded-2xl border border-white/10 bg-[#161A25] p-8 text-center text-xs text-slate-400">
                        Пока нет заявок на пополнение NFT-подарками.
                      </div>
                    ) : (
                      data.nftDeposits.map((dep) => (
                        <div
                          key={dep.id}
                          className="rounded-2xl border border-white/10 bg-[#161A25] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <span className="text-3xl">{dep.giftEmoji}</span>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-extrabold text-white">
                                  {dep.giftName}{" "}
                                  {dep.giftNumber ? `#${dep.giftNumber}` : ""}
                                </span>
                                <span className="text-[11px] text-[#2AABEE] font-bold">
                                  {dep.floorTon}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    dep.status === "pending"
                                      ? "bg-amber-500/20 text-amber-300"
                                      : dep.status === "completed"
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : "bg-red-500/20 text-red-300"
                                  }`}
                                >
                                  {dep.status}
                                </span>
                              </div>
                              <div className="text-xs text-slate-400 mt-0.5">
                                От @{dep.senderUsername} (игрок @{dep.username}) •
                                Код:{" "}
                                <code className="text-slate-200">
                                  {dep.transferCode}
                                </code>{" "}
                                •{" "}
                                <b className="text-[#FFB800]">
                                  {dep.creditMode === "stars"
                                    ? `+${dep.creditedStars.toLocaleString(
                                        "ru-RU"
                                      )} ⭐`
                                    : "В инвентарь"}
                                </b>
                              </div>
                            </div>
                          </div>

                          {dep.status === "pending" && (
                            <div className="flex items-center gap-2">
                              <button
                                onClick={async () => {
                                  const r = await fetch(
                                    "/api/admin/nft-deposits",
                                    {
                                      method: "POST",
                                      headers: getAdminHeaders(),
                                      body: JSON.stringify({
                                        depositId: dep.id,
                                        action: "approve",
                                      }),
                                    }
                                  );
                                  if (r.ok) {
                                    showToast(
                                      `NFT депозит #${dep.id} подтверждён!`
                                    );
                                    await fetchOverview();
                                    await onRefreshMain();
                                  }
                                }}
                                className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-extrabold cursor-pointer"
                              >
                                ✅ Подтвердить
                              </button>
                              <button
                                onClick={async () => {
                                  const r = await fetch(
                                    "/api/admin/nft-deposits",
                                    {
                                      method: "POST",
                                      headers: getAdminHeaders(),
                                      body: JSON.stringify({
                                        depositId: dep.id,
                                        action: "reject",
                                      }),
                                    }
                                  );
                                  if (r.ok) {
                                    showToast(
                                      `NFT депозит #${dep.id} отклонён`
                                    );
                                    await fetchOverview();
                                  }
                                }}
                                className="px-3 py-1.5 rounded-lg bg-red-500/20 text-red-300 text-xs font-bold cursor-pointer"
                              >
                                ❌ Отклонить
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* TAB 3: TELEGRAM 1-CLICK DEPLOYMENT */}
                {tab === "telegram" && (
                  <div className="rounded-2xl border border-white/10 bg-[#161A25] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h4 className="text-base font-extrabold text-white">
                          Автоматический перенос XENONDROP в Telegram (в 1 клик)
                        </h4>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Всё на сервере уже настроено (секреты{" "}
                          <code className="text-emerald-400">SESSION_SECRET</code>{" "}
                          и{" "}
                          <code className="text-violet-300">
                            TELEGRAM_WEBHOOK_SECRET
                          </code>{" "}
                          уже сгенерированы в <code>.env</code>). Просто вставьте
                          токен от <b>@BotFather</b> ниже — сайт сам подключит
                          бота, кнопку меню и приём оплаты Stars!
                        </p>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold ${
                          data.telegramLiveMode
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                            : "bg-amber-500/20 text-amber-300 border border-amber-400/40"
                        }`}
                      >
                        {data.telegramLiveMode
                          ? `🟢 Бот @${data.settings.botUsername} подключён`
                          : "Режим песочницы (токен не задан)"}
                      </span>
                    </div>

                    {/* 1-Click Connect Form */}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (connectingBot) return;
                        setConnectingBot(true);
                        setWebhookStatus(null);
                        try {
                          const r = await fetch("/api/admin/telegram-connect", {
                            method: "POST",
                            headers: getAdminHeaders(),
                            body: JSON.stringify({
                              action: "connect",
                              botToken: botTokenInput.trim() || undefined,
                              adminTelegramId: adminTgIdInput.trim(),
                              webAppUrl: originUrl,
                            }),
                          });
                          const j = await r.json();
                          if (!r.ok) {
                            setWebhookStatus(j.error || "Ошибка подключения");
                          } else {
                            setBotTokenInput("");
                            setWebhookStatus(
                              `✅ Бот @${j.botUsername} подключён! Кнопка меню: ${
                                j.menuButtonOk ? "OK" : "—"
                              }, Webhook XTR: ${
                                j.webhookOk ? "OK" : "ошибка"
                              }. ${j.note || ""}`
                            );
                            showToast(`Бот @${j.botUsername} успешно подключён!`);
                            await fetchOverview();
                            await onRefreshMain();
                          }
                        } finally {
                          setConnectingBot(false);
                        }
                      }}
                      className="rounded-2xl border border-[#2AABEE]/40 bg-[#0E1017] p-4 space-y-3"
                    >
                      <div className="text-xs font-extrabold text-[#2AABEE]">
                        Шаг 1. Получите токен у @BotFather (/newbot) и вставьте сюда:
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] text-slate-400 block mb-1">
                            Токен бота от @BotFather:
                          </label>
                          <input
                            type="password"
                            value={botTokenInput}
                            onChange={(e) => setBotTokenInput(e.target.value)}
                            placeholder={
                              data.telegramLiveMode
                                ? "Токен уже сохранён (введите новый для замены)"
                                : "1234567890:AAH..."
                            }
                            className="w-full rounded-xl bg-[#161A25] border border-white/15 px-3 py-2.5 text-xs font-mono-num text-white outline-none focus:border-[#2AABEE]"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-400 block mb-1">
                            Ваш Telegram ID для уведомлений о выводах (необязательно):
                          </label>
                          <input
                            type="text"
                            value={adminTgIdInput}
                            onChange={(e) => setAdminTgIdInput(e.target.value)}
                            placeholder="Например: 123456789 (узнать у @userinfobot)"
                            className="w-full rounded-xl bg-[#161A25] border border-white/15 px-3 py-2.5 text-xs font-mono-num text-white outline-none focus:border-[#2AABEE]"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="submit"
                          disabled={connectingBot}
                          className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#2AABEE] to-[#0088CC] hover:brightness-110 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          {connectingBot
                            ? "Настраиваем бота..."
                            : "⚡ Подключить бота и настроить всё в 1 клик"}
                        </button>
                        {data.telegramLiveMode && (
                          <>
                            <button
                              type="button"
                              onClick={handleSetupWebhook}
                              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                            >
                              Обновить Webhook
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await fetch(
                                  "/api/admin/telegram-connect",
                                  {
                                    method: "POST",
                                    headers: getAdminHeaders(),
                                    body: JSON.stringify({
                                      action: "disconnect",
                                    }),
                                  }
                                );
                                if (r.ok) {
                                  setWebhookStatus(
                                    "Бот отключён — включён тестовый режим песочницы."
                                  );
                                  await fetchOverview();
                                  await onRefreshMain();
                                }
                              }}
                              className="px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-xs font-bold text-red-300 cursor-pointer"
                            >
                              Отключить бота
                            </button>
                          </>
                        )}
                      </div>

                      {webhookStatus && (
                        <div className="rounded-xl bg-[#161A25] border border-amber-400/35 px-3.5 py-2.5 text-xs font-semibold text-amber-200">
                          {webhookStatus}
                        </div>
                      )}
                    </form>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="rounded-xl bg-[#0E1017] border border-white/10 p-3">
                        <div className="text-[11px] text-slate-400 font-bold mb-1">
                          URL Мини-приложения (подставляется автоматически):
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <code className="text-xs text-[#2AABEE] truncate">
                            {originUrl}
                          </code>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(originUrl);
                              showToast("URL скопирован");
                            }}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#0E1017] border border-white/10 p-3">
                        <div className="text-[11px] text-slate-400 font-bold mb-1">
                          Telegram Webhook URL (подключается автоматически):
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <code className="text-xs text-emerald-400 truncate">
                            {originUrl}/api/telegram/webhook
                          </code>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(
                                `${originUrl}/api/telegram/webhook`
                              );
                              showToast("Webhook URL скопирован");
                            }}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: AUDIT LOGS */}
                {tab === "logs" && (
                  <div className="rounded-2xl border border-white/10 bg-[#161A25] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#0E1017] text-slate-400 uppercase text-[10px]">
                          <tr>
                            <th className="px-4 py-3">Игрок</th>
                            <th className="px-4 py-3">Режим</th>
                            <th className="px-4 py-3">Ставка</th>
                            <th className="px-4 py-3">Выплата</th>
                            <th className="px-4 py-3">Алгоритм</th>
                            <th className="px-4 py-3">Детали</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {data.logs.map((log) => (
                            <tr key={log.id} className="hover:bg-white/[0.02]">
                              <td className="px-4 py-2.5 font-semibold text-white">
                                @{log.username}
                              </td>
                              <td className="px-4 py-2.5 text-slate-300">
                                {log.mode}
                              </td>
                              <td className="px-4 py-2.5 font-mono-num text-slate-300">
                                {log.wagerStars} ⭐
                              </td>
                              <td
                                className={`px-4 py-2.5 font-mono-num font-bold ${
                                  log.payoutStars >= log.wagerStars
                                    ? "text-emerald-400"
                                    : "text-slate-400"
                                }`}
                              >
                                {log.payoutStars} ⭐
                              </td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    log.rigApplied === "always_lose" ||
                                    log.rigApplied === "profit_guard"
                                      ? "bg-red-500/20 text-red-300"
                                      : log.rigApplied === "forced_gift" ||
                                        log.rigApplied === "always_win"
                                      ? "bg-violet-500/20 text-violet-300"
                                      : "bg-slate-700 text-slate-300"
                                  }`}
                                >
                                  {log.rigApplied}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-slate-400 max-w-xs truncate">
                                {log.details}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
