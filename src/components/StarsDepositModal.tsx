"use client";

import { useState, useMemo } from "react";
import type { Gift } from "@/types/casino";
import { GiftVisual } from "./GiftArtwork";
import { apiFetch } from "@/lib/api-fetch";
import {
  X,
  Star,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Gem,
  Copy,
  Send,
  Coins,
  Package,
} from "lucide-react";

interface StarsDepositModalProps {
  gifts: Gift[];
  userUsername: string;
  botUsername: string;
  onClose: () => void;
  onSuccessRefresh: () => Promise<void>;
  telegramLiveMode: boolean;
}

const STAR_PACKS = [
  { amount: 100, tag: "Мини" },
  { amount: 500, tag: "Старт" },
  { amount: 1500, tag: "Хит" },
  { amount: 5000, tag: "Джекпот" },
  { amount: 15000, tag: "VIP" },
  { amount: 30000, tag: "Кит" },
];

export function StarsDepositModal({
  gifts,
  userUsername,
  botUsername,
  onClose,
  onSuccessRefresh,
  telegramLiveMode,
}: StarsDepositModalProps) {
  const [depositTab, setDepositTab] = useState<"stars" | "nft">("stars");

  // Stars XTR state
  const [amount, setAmount] = useState<number>(500);
  const [loading, setLoading] = useState(false);
  const [sandboxInvoice, setSandboxInvoice] = useState<{
    transactionId: number;
    amountStars: number;
    payload: string;
  } | null>(null);
  const [paidSuccess, setPaidSuccess] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // NFT Deposit state
  const nftGifts = useMemo(() => gifts.filter((g) => g.isNft), [gifts]);
  const [selectedGiftId, setSelectedGiftId] = useState<number>(
    nftGifts[0]?.id ?? 0
  );
  const [giftNumber, setGiftNumber] = useState<string>("");
  const [senderUsername, setSenderUsername] = useState<string>(userUsername);
  const [creditMode, setCreditMode] = useState<"stars" | "inventory">("stars");
  const [pendingNftDeposit, setPendingNftDeposit] = useState<{
    id: number;
    transferCode: string;
    creditedStars: number;
    receiverBot: string;
    sandboxMode: boolean;
    gift: Gift;
  } | null>(null);

  const selectedNft =
    nftGifts.find((g) => g.id === selectedGiftId) ?? nftGifts[0];

  const nftCreditStars = selectedNft
    ? creditMode === "stars"
      ? Math.max(10, Math.round(selectedNft.starValue * 0.95))
      : selectedNft.starValue
    : 0;

  async function handleCreateInvoice() {
    if (loading) return;
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await apiFetch("/api/payments/create-invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountStars: amount }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Не удалось создать счёт");
        setLoading(false);
        return;
      }

      if (data.mode === "telegram_xtr" && data.invoiceUrl) {
        const tgWebApp = (
          window as unknown as {
            Telegram?: {
              WebApp?: {
                openInvoice?: (
                  url: string,
                  cb?: (status: string) => void
                ) => void;
              };
            };
          }
        )?.Telegram?.WebApp;

        if (tgWebApp?.openInvoice) {
          tgWebApp.openInvoice(data.invoiceUrl, async (status: string) => {
            setLoading(false);
            if (status === "paid") {
              setPaidSuccess(
                `+${data.amountStars.toLocaleString("ru-RU")} ⭐ зачислено!`
              );
              await onSuccessRefresh();
            } else if (status === "failed" || status === "cancelled") {
              setErrorMsg("Оплата в Telegram Stars отменена");
            }
          });
          return;
        } else {
          window.open(data.invoiceUrl, "_blank", "noopener,noreferrer");
          setLoading(false);
          return;
        }
      }

      setSandboxInvoice({
        transactionId: data.transactionId,
        amountStars: data.amountStars,
        payload: data.payload,
      });
      setLoading(false);
    } catch {
      setErrorMsg("Ошибка сети при создании счёта");
      setLoading(false);
    }
  }

  async function handleConfirmSandbox() {
    if (!sandboxInvoice || loading) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await apiFetch("/api/payments/confirm-sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId: sandboxInvoice.transactionId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Ошибка оплаты");
        setLoading(false);
        return;
      }

      setPaidSuccess(
        `+${data.amountStars.toLocaleString("ru-RU")} ⭐ зачислено!`
      );
      setSandboxInvoice(null);
      await onSuccessRefresh();
    } catch {
      setErrorMsg("Сетевая ошибка");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateNftDeposit() {
    if (!selectedNft || loading) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await apiFetch("/api/payments/nft-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          giftId: selectedNft.id,
          giftNumber,
          senderUsername,
          creditMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Не удалось создать заявку");
        setLoading(false);
        return;
      }

      setPendingNftDeposit({
        id: data.deposit.id,
        transferCode: data.deposit.transferCode,
        creditedStars: data.deposit.creditedStars,
        receiverBot: data.receiverBot || botUsername,
        sandboxMode: Boolean(data.sandboxMode),
        gift: data.gift,
      });
    } catch {
      setErrorMsg("Сетевая ошибка");
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmNftSandbox() {
    if (!pendingNftDeposit || loading) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch("/api/payments/nft-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm_sandbox",
          depositId: pendingNftDeposit.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Ошибка подтверждения NFT");
        setLoading(false);
        return;
      }

      setPaidSuccess(
        data.creditMode === "stars"
          ? `NFT принят! +${data.creditedStars.toLocaleString(
              "ru-RU"
            )} ⭐ зачислено!`
          : `NFT «${data.giftName}» добавлен в ваш инвентарь!`
      );
      setPendingNftDeposit(null);
      await onSuccessRefresh();
    } catch {
      setErrorMsg("Ошибка сети");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-3xl border border-white/15 bg-[#121622] shadow-2xl overflow-hidden my-auto">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#090B10]/85">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
              {depositTab === "stars" ? (
                <Star className="w-5 h-5 fill-[#FFB800] text-[#FFB800]" />
              ) : (
                <Gem className="w-5 h-5 text-[#2AABEE]" />
              )}
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">
                Пополнение баланса
              </h3>
              <p className="text-[11px] text-[#2AABEE] font-semibold">
                Telegram Stars (XTR) или NFT-подарки
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        {!paidSuccess && !sandboxInvoice && !pendingNftDeposit && (
          <div className="grid grid-cols-2 gap-2 p-4 pb-0">
            <button
              type="button"
              onClick={() => {
                setDepositTab("stars");
                setErrorMsg(null);
              }}
              className={`py-2.5 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                depositTab === "stars"
                  ? "bg-gradient-to-r from-[#FFB800] to-[#F59E0B] text-slate-950 shadow"
                  : "bg-[#090B10] text-slate-400 border border-white/10 hover:text-white"
              }`}
            >
              <Star className="w-4 h-4 fill-current" />
              Звёзды (XTR)
            </button>
            <button
              type="button"
              onClick={() => {
                setDepositTab("nft");
                setErrorMsg(null);
              }}
              className={`py-2.5 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                depositTab === "nft"
                  ? "bg-gradient-to-r from-[#2AABEE] to-violet-500 text-white shadow"
                  : "bg-[#090B10] text-slate-400 border border-white/10 hover:text-white"
              }`}
            >
              <Gem className="w-4 h-4" />
              Пополнить NFT
            </button>
          </div>
        )}

        <div className="p-5">
          {paidSuccess !== null ? (
            <div className="py-6 text-center">
              <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto mb-3" />
              <div className="text-xl font-extrabold text-white">
                {paidSuccess}
              </div>
              <p className="text-xs text-slate-400 mt-1 mb-5">
                Ваш баланс обновлён. Удачной игры!
              </p>
              <button
                onClick={onClose}
                className="w-full py-3 rounded-2xl bg-[#2AABEE] text-white font-bold text-sm cursor-pointer"
              >
                Вернуться в казино
              </button>
            </div>
          ) : depositTab === "stars" ? (
            sandboxInvoice ? (
              <div className="rounded-2xl border border-[#2AABEE]/40 bg-[#090B10] p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold uppercase text-[#2AABEE]">
                    Telegram Stars Checkout
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/20 text-[#FFB800] font-bold">
                    Валюта: XTR
                  </span>
                </div>
                <div className="text-center py-4 border-y border-white/10">
                  <div className="text-3xl font-mono-num font-extrabold text-[#FFB800] flex items-center justify-center gap-1.5">
                    <Star className="w-7 h-7 fill-[#FFB800]" />
                    {sandboxInvoice.amountStars.toLocaleString("ru-RU")}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    Пополнение баланса XENONDROP
                  </div>
                </div>
                <div className="text-[11px] text-slate-400 mt-3 mb-4 leading-relaxed">
                  Тестовый режим песочницы. После добавления{" "}
                  <code className="text-slate-200">TELEGRAM_BOT_TOKEN</code>{" "}
                  откроется нативное окно оплаты Telegram Stars.
                </div>
                <div className="flex gap-2.5">
                  <button
                    onClick={() => setSandboxInvoice(null)}
                    className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 cursor-pointer"
                  >
                    Назад
                  </button>
                  <button
                    onClick={handleConfirmSandbox}
                    disabled={loading}
                    className="flex-[2] py-3 rounded-xl bg-gradient-to-r from-[#2AABEE] to-[#0088CC] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {loading
                      ? "Подтверждение..."
                      : `Оплатить ${sandboxInvoice.amountStars.toLocaleString(
                          "ru-RU"
                        )} ⭐`}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2.5 mb-4">
                  {STAR_PACKS.map((pack) => (
                    <button
                      key={pack.amount}
                      type="button"
                      onClick={() => setAmount(pack.amount)}
                      className={`rounded-2xl border p-3 text-center transition cursor-pointer ${
                        amount === pack.amount
                          ? "border-[#FFB800] bg-amber-500/15 shadow-[0_0_16px_rgba(255,184,0,0.2)]"
                          : "border-white/10 bg-[#090B10] hover:border-white/25"
                      }`}
                    >
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        {pack.tag}
                      </div>
                      <div className="mt-1 font-mono-num text-sm font-extrabold text-white flex items-center justify-center gap-1">
                        <Star className="w-3.5 h-3.5 fill-[#FFB800] text-[#FFB800]" />
                        {pack.amount.toLocaleString("ru-RU")}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="rounded-2xl bg-[#090B10] border border-white/10 p-3 flex items-center justify-between mb-4">
                  <span className="text-xs text-slate-400 font-semibold">
                    Своя сумма ⭐:
                  </span>
                  <input
                    type="number"
                    min={10}
                    max={100000}
                    value={amount}
                    onChange={(e) =>
                      setAmount(Math.max(10, Number(e.target.value)))
                    }
                    className="w-28 bg-transparent text-right font-mono-num text-base font-extrabold text-[#FFB800] outline-none"
                  />
                </div>

                {errorMsg && (
                  <div className="mb-3 rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-300">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleCreateInvoice}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#FFB800] to-[#F59E0B] hover:brightness-110 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  {loading
                    ? "Создаём XTR-счёт..."
                    : `Пополнить на ${amount.toLocaleString("ru-RU")} ⭐`}
                </button>

                <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#2AABEE]" />
                  <span>
                    {telegramLiveMode
                      ? "Прямая оплата Telegram Stars (XTR)"
                      : "Готово к подключению Telegram Bot Stars (XTR)"}
                  </span>
                </div>
              </>
            )
          ) : pendingNftDeposit ? (
            /* Step 2 of NFT Deposit: Transfer Instructions + Sandbox / Admin Verification */
            <div className="rounded-2xl border border-violet-400/40 bg-[#090B10] p-4 space-y-4">
              <div className="flex items-center gap-3">
                <GiftVisual gift={pendingNftDeposit.gift} size="sm" />
                <div>
                  <div className="text-xs font-extrabold text-[#2AABEE] uppercase">
                    Заявка #{pendingNftDeposit.id} создана
                  </div>
                  <div className="text-sm font-extrabold text-white">
                    {pendingNftDeposit.gift.name}{" "}
                    {giftNumber ? `#${giftNumber.replace(/^#/, "")}` : ""}
                  </div>
                  <div className="text-xs text-[#FFB800] font-mono-num font-bold">
                    К зачислению:{" "}
                    {pendingNftDeposit.creditedStars.toLocaleString("ru-RU")} ⭐
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#121622] border border-white/10 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">1. Отправьте NFT на:</span>
                  <span className="font-extrabold text-[#2AABEE]">
                    @{pendingNftDeposit.receiverBot}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">2. Код проверки:</span>
                  <button
                    type="button"
                    onClick={() =>
                      navigator.clipboard.writeText(
                        pendingNftDeposit.transferCode
                      )
                    }
                    className="inline-flex items-center gap-1 font-mono-num font-bold text-[#FFB800] cursor-pointer"
                  >
                    {pendingNftDeposit.transferCode}
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                Передайте подарок внутри Telegram на профиль{" "}
                <b className="text-white">@{pendingNftDeposit.receiverBot}</b>.
                После получения владелец подтвердит заявку в Админ-панели, и
                звёзды или NFT поступят на ваш счёт.
              </p>

              {errorMsg && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-300">
                  {errorMsg}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPendingNftDeposit(null)}
                  className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 cursor-pointer"
                >
                  Назад
                </button>
                {pendingNftDeposit.sandboxMode ? (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleConfirmNftSandbox}
                    className="flex-[2] py-3 rounded-xl bg-gradient-to-r from-[#2AABEE] to-violet-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {loading
                      ? "Зачисляем..."
                      : "Я передал NFT (Тест-зачисление)"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-[2] py-3 rounded-xl bg-[#2AABEE] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Ожидать подтверждения
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Step 1 of NFT Deposit */
            <div className="space-y-4">
              <div>
                <div className="text-xs font-bold uppercase text-slate-400 mb-2">
                  1. Выберите ваш Telegram NFT-подарок:
                </div>
                <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                  {nftGifts.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setSelectedGiftId(g.id)}
                      className={`rounded-2xl border p-2 flex flex-col items-center text-center cursor-pointer transition ${
                        selectedNft?.id === g.id
                          ? "border-[#2AABEE] bg-[#2AABEE]/15 shadow-[0_0_16px_rgba(42,171,238,0.25)]"
                          : "border-white/10 bg-[#090B10] hover:border-white/25"
                      }`}
                    >
                      <GiftVisual gift={g} size="sm" />
                      <div className="mt-1 text-[10px] font-extrabold text-white truncate w-full">
                        {g.name}
                      </div>
                      <div className="text-[10px] font-mono-num text-[#FFB800] font-bold">
                        {g.starValue.toLocaleString("ru-RU")} ⭐
                      </div>
                      <div className="text-[9px] text-[#2AABEE]">
                        {g.floorTon}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">
                    Ваш @username в ТГ
                  </label>
                  <input
                    type="text"
                    value={senderUsername}
                    onChange={(e) => setSenderUsername(e.target.value)}
                    placeholder="@username"
                    className="w-full rounded-xl bg-[#090B10] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-[#2AABEE]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">
                    Номер NFT (если есть)
                  </label>
                  <input
                    type="text"
                    value={giftNumber}
                    onChange={(e) => setGiftNumber(e.target.value)}
                    placeholder="#1420"
                    className="w-full rounded-xl bg-[#090B10] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-[#2AABEE]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCreditMode("stars")}
                  className={`rounded-xl border p-2.5 text-left cursor-pointer ${
                    creditMode === "stars"
                      ? "border-[#FFB800] bg-amber-500/15"
                      : "border-white/10 bg-[#090B10]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FFB800]">
                    <Coins className="w-3.5 h-3.5" />
                    Обменять в ⭐ (95%)
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    На баланс:{" "}
                    <b className="text-white">
                      {nftCreditStars.toLocaleString("ru-RU")} ⭐
                    </b>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setCreditMode("inventory")}
                  className={`rounded-xl border p-2.5 text-left cursor-pointer ${
                    creditMode === "inventory"
                      ? "border-violet-400 bg-violet-500/15"
                      : "border-white/10 bg-[#090B10]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-violet-300">
                    <Package className="w-3.5 h-3.5" />В инвентарь (100%)
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Для апгрейда подарков
                  </div>
                </button>
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-300">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                disabled={loading || !selectedNft}
                onClick={handleCreateNftDeposit}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#2AABEE] to-violet-500 hover:brightness-110 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {loading
                  ? "Создаём заявку..."
                  : `Пополнить через ${selectedNft?.name || "NFT"}`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
