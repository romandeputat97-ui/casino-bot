"use client";

import { useState, useEffect, useRef } from "react";
import { Rocket, Star, Sparkles, Coins, AlertTriangle, Trophy } from "lucide-react";
import { apiFetch } from "@/lib/api-fetch";

interface RocketCrashModeProps {
  userBalance: number;
  onSuccessRefresh: () => Promise<void>;
  onOpenDeposit: () => void;
}

const PRESET_BETS = [25, 50, 100, 250, 500, 1000];

export function RocketCrashMode({
  userBalance,
  onSuccessRefresh,
  onOpenDeposit,
}: RocketCrashModeProps) {
  const [wager, setWager] = useState<number>(100);
  const [phase, setPhase] = useState<"idle" | "flying" | "cashed" | "crashed">(
    "idle"
  );
  const [currentMult, setCurrentMult] = useState<number>(1.0);
  const [gameId, setGameId] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([1.14, 2.38, 1.04, 1.72, 3.1]);
  const [resultBanner, setResultBanner] = useState<{
    type: "win" | "loss";
    text: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const flightRef = useRef({
    active: false,
    crashed: false,
    cashed: false,
    startTime: 0,
    crashPoint: 150,
    mult: 1.0,
    gameId: 0,
    stars: Array.from({ length: 55 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.8 + Math.random() * 1.8,
      s: 0.4 + Math.random() * 1.2,
    })),
    particles: [] as Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      color: string;
    }>,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;

    const render = () => {
      const W = canvas.width;
      const H = canvas.height;
      const fl = flightRef.current;

      ctx.clearRect(0, 0, W, H);

      // Deep space gradient
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#060812");
      bg.addColorStop(1, "#101629");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Animated starfield
      for (const st of fl.stars) {
        if (fl.active) {
          st.x -= 0.002 * st.s;
          st.y += 0.0012 * st.s;
          if (st.x < 0) st.x = 1;
          if (st.y > 1) st.y = 0;
        }
        ctx.fillStyle = `rgba(255,255,255,${0.3 + st.s * 0.35})`;
        ctx.beginPath();
        ctx.arc(st.x * W, st.y * H, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle horizon grid
      ctx.strokeStyle = "rgba(42,171,238,0.08)";
      ctx.lineWidth = 1;
      for (let gx = 60; gx < W; gx += 80) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 45; gy < H; gy += 55) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      if (fl.active) {
        const elapsedSec = (performance.now() - fl.startTime) / 1000;
        const nextMult = Math.max(
          1.0,
          Math.pow(Math.E, elapsedSec * 0.24)
        );
        fl.mult = nextMult;
        setCurrentMult(nextMult);

        if (Math.round(nextMult * 100) >= fl.crashPoint) {
          fl.active = false;
          fl.crashed = true;
          const crashVal = fl.crashPoint / 100;
          setCurrentMult(crashVal);
          setPhase("crashed");
          setHistory((prev) => [crashVal, ...prev].slice(0, 8));
          setResultBanner({
            type: "loss",
            text: `💥 Ракета взорвалась на ${crashVal.toFixed(2)}x!`,
          });
          // Explosion particles
          const ex = Math.min(W - 90, 90 + elapsedSec * 95);
          const ey = Math.max(55, H - 55 - Math.min(H - 110, (nextMult - 1) * 95));
          for (let i = 0; i < 28; i++) {
            const ang = (Math.PI * 2 * i) / 28;
            const spd = 1.8 + Math.random() * 4.5;
            fl.particles.push({
              x: ex,
              y: ey,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              life: 1,
              color: i % 2 === 0 ? "#EF4444" : "#FFB800",
            });
          }
          apiFetch("/api/games/crash/resolve", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ gameId: fl.gameId }),
          }).then(() => onSuccessRefresh());
        }
      }

      // Draw trajectory curve + Rocket
      const progressT = fl.active || fl.crashed || fl.cashed
        ? Math.min(1, (fl.mult - 1) / 2.6)
        : 0;
      const rocketX = 70 + progressT * (W - 180);
      const rocketY = H - 50 - Math.pow(progressT, 0.85) * (H - 115);

      if (fl.active || fl.crashed || fl.cashed) {
        const lineGrad = ctx.createLinearGradient(50, H - 40, rocketX, rocketY);
        lineGrad.addColorStop(0, "#2AABEE");
        lineGrad.addColorStop(
          1,
          fl.crashed ? "#EF4444" : fl.cashed ? "#10B981" : "#FFB800"
        );

        // Area under curve
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(55, H - 35);
        ctx.quadraticCurveTo(
          (55 + rocketX) * 0.55,
          H - 35,
          rocketX,
          rocketY
        );
        ctx.lineTo(rocketX, H - 35);
        ctx.closePath();
        const fillGrad = ctx.createLinearGradient(0, rocketY, 0, H - 35);
        fillGrad.addColorStop(
          0,
          fl.crashed ? "rgba(239,68,68,0.28)" : "rgba(42,171,238,0.25)"
        );
        fillGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = fillGrad;
        ctx.fill();

        // Neon spline
        ctx.beginPath();
        ctx.moveTo(55, H - 35);
        ctx.quadraticCurveTo(
          (55 + rocketX) * 0.55,
          H - 35,
          rocketX,
          rocketY
        );
        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = 4;
        ctx.shadowColor = fl.crashed ? "#EF4444" : "#FFB800";
        ctx.shadowBlur = 14;
        ctx.stroke();
        ctx.restore();
      }

      // Thruster flame particles while flying
      if (fl.active) {
        for (let k = 0; k < 2; k++) {
          fl.particles.push({
            x: rocketX - 14,
            y: rocketY + 8,
            vx: -2.2 - Math.random() * 1.8,
            vy: 1.1 + Math.random() * 1.4,
            life: 1,
            color: k === 0 ? "#FFB800" : "#38BDF8",
          });
        }
      }

      // Draw Rocket SVG-style on Canvas if not exploded
      if (!fl.crashed) {
        ctx.save();
        ctx.translate(rocketX, rocketY);
        ctx.rotate(-0.42);

        // Rocket aura
        const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
        aura.addColorStop(0, "rgba(42,171,238,0.45)");
        aura.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, Math.PI * 2);
        ctx.fill();

        // Rocket fins
        ctx.fillStyle = "#FFB800";
        ctx.beginPath();
        ctx.moveTo(-12, -8);
        ctx.lineTo(-22, -16);
        ctx.lineTo(-4, -5);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-12, 8);
        ctx.lineTo(-22, 16);
        ctx.lineTo(-4, 5);
        ctx.closePath();
        ctx.fill();

        // Rocket fuselage
        const hull = ctx.createLinearGradient(-14, -10, 18, 10);
        hull.addColorStop(0, "#E2E8F0");
        hull.addColorStop(0.55, "#FFFFFF");
        hull.addColorStop(1, "#2AABEE");
        ctx.fillStyle = hull;
        ctx.beginPath();
        ctx.ellipse(2, 0, 20, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Nose cone
        ctx.fillStyle = "#2AABEE";
        ctx.beginPath();
        ctx.moveTo(14, -8);
        ctx.lineTo(28, 0);
        ctx.lineTo(14, 8);
        ctx.closePath();
        ctx.fill();

        // Window
        ctx.fillStyle = "#0F172A";
        ctx.beginPath();
        ctx.arc(4, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#7DD3FC";
        ctx.beginPath();
        ctx.arc(5, -1, 1.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // Render particles
      fl.particles = fl.particles.filter((p) => p.life > 0);
      for (const p of fl.particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.035;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [onSuccessRefresh]);

  async function handleLaunch() {
    if (phase === "flying") return;
    setErrorMsg(null);
    setResultBanner(null);

    if (userBalance < wager) {
      setErrorMsg("Недостаточно Telegram Stars (⭐). Пополните баланс!");
      return;
    }

    const res = await apiFetch("/api/games/crash/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wagerStars: wager }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Не удалось запустить ракету");
      return;
    }

    setGameId(data.gameId);
    setCurrentMult(1.0);
    setPhase("flying");

    flightRef.current.active = true;
    flightRef.current.crashed = false;
    flightRef.current.cashed = false;
    flightRef.current.startTime = performance.now();
    flightRef.current.crashPoint = data.crashPoint;
    flightRef.current.mult = 1.0;
    flightRef.current.gameId = data.gameId;

    await onSuccessRefresh();
  }

  async function handleCashout() {
    if (phase !== "flying" || !gameId) return;
    const snapMult = flightRef.current.mult;
    flightRef.current.active = false;
    flightRef.current.cashed = true;

    const res = await apiFetch("/api/games/crash/cashout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        gameId,
        multiplierHundredths: Math.round(snapMult * 100),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Ошибка вывода");
      return;
    }

    if (data.cashedOut) {
      setPhase("cashed");
      setHistory((prev) => [data.crashPoint, ...prev].slice(0, 8));
      setResultBanner({
        type: "win",
        text: `🚀 Успешный прыжок с ракеты на ${data.multiplier.toFixed(
          2
        )}x! Зачислено +${data.payoutStars.toLocaleString("ru-RU")} ⭐`,
      });
    } else {
      flightRef.current.crashed = true;
      setPhase("crashed");
      setHistory((prev) => [data.crashPoint, ...prev].slice(0, 8));
      setResultBanner({
        type: "loss",
        text: `💥 Ракета взорвалась на ${data.crashPoint.toFixed(
          2
        )}x за долю секунды до вывода!`,
      });
    }
    await onSuccessRefresh();
  }

  const livePayout = Math.round(wager * currentMult);

  return (
    <div className="rounded-3xl border border-white/15 bg-[#121622] p-5 sm:p-7 shadow-2xl space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2AABEE]/20 border border-[#2AABEE]/40 text-[#2AABEE] text-xs font-extrabold mb-2">
            <Rocket className="w-3.5 h-3.5" />
            TON STARSHIP • РАКЕТА КРАШ
          </div>
          <h2 className="text-2xl font-extrabold text-white">
            Успей забрать звёзды до взрыва ракеты
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Множитель растёт каждую миллисекунду. Нажмите «Забрать», пока
            ракета в полёте!
          </p>
        </div>

        {/* Recent Crash History Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {history.map((h, i) => (
            <span
              key={i}
              className={`px-2.5 py-1 rounded-xl font-mono-num text-xs font-extrabold border ${
                h >= 2.0
                  ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                  : h >= 1.4
                  ? "bg-sky-500/15 border-sky-400/40 text-sky-300"
                  : "bg-red-500/15 border-red-400/35 text-red-300"
              }`}
            >
              {h.toFixed(2)}x
            </span>
          ))}
        </div>
      </div>

      {/* Space Canvas + Live Multiplier Overlay */}
      <div className="relative rounded-2xl border border-white/15 bg-[#060812] overflow-hidden shadow-[inset_0_0_40px_rgba(0,0,0,0.9)]">
        <canvas
          ref={canvasRef}
          width={920}
          height={290}
          className="w-full h-60 sm:h-72 block"
        />

        {/* Center HUD Multiplier */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <div
            className={`text-4xl sm:text-6xl font-mono-num font-black tracking-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)] ${
              phase === "crashed"
                ? "text-red-400"
                : phase === "cashed"
                ? "text-emerald-400"
                : phase === "flying"
                ? "text-[#FFB800]"
                : "text-white/80"
            }`}
          >
            {currentMult.toFixed(2)}x
          </div>
          <div className="mt-1 text-xs font-bold uppercase tracking-widest text-slate-300">
            {phase === "flying"
              ? `Текущий выигрыш: ${livePayout.toLocaleString("ru-RU")} ⭐`
              : phase === "crashed"
              ? "КРАШ!"
              : phase === "cashed"
              ? "ЗАБРАНО!"
              : "Готово к старту"}
          </div>
        </div>
      </div>

      {resultBanner && (
        <div
          className={`rounded-2xl border px-4 py-3 flex items-center gap-3 text-xs sm:text-sm font-bold ${
            resultBanner.type === "win"
              ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
              : "border-red-400/45 bg-red-500/15 text-red-200"
          }`}
        >
          {resultBanner.type === "win" ? (
            <Trophy className="w-5 h-5 text-[#FFB800] shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
          )}
          <span>{resultBanner.text}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300 flex items-center justify-between">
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

      {/* Controls */}
      <div className="rounded-2xl bg-[#090B10]/90 border border-white/10 p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_BETS.map((amt) => (
            <button
              key={amt}
              type="button"
              disabled={phase === "flying"}
              onClick={() => setWager(amt)}
              className={`px-3.5 py-2 rounded-xl text-xs font-mono-num font-bold cursor-pointer ${
                wager === amt
                  ? "bg-[#FFB800] text-slate-950"
                  : "bg-[#1A2030] text-slate-300 hover:bg-white/10"
              }`}
            >
              {amt} ⭐
            </button>
          ))}
          <div className="flex items-center gap-1.5 bg-[#1A2030] rounded-xl px-3 py-1.5 border border-white/10">
            <span className="text-xs text-slate-400">Ставка:</span>
            <input
              type="number"
              min={10}
              max={50000}
              disabled={phase === "flying"}
              value={wager}
              onChange={(e) => setWager(Math.max(10, Number(e.target.value)))}
              className="w-20 bg-transparent text-xs font-mono-num font-bold text-white outline-none"
            />
          </div>
        </div>

        {phase === "flying" ? (
          <button
            type="button"
            onClick={handleCashout}
            className="px-8 py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950 font-extrabold text-sm sm:text-base shadow-[0_0_32px_rgba(16,185,129,0.5)] flex items-center justify-center gap-2 cursor-pointer animate-pulse"
          >
            <Coins className="w-5 h-5" />
            Забрать {livePayout.toLocaleString("ru-RU")} ⭐ ({currentMult.toFixed(2)}x)
          </button>
        ) : (
          <button
            type="button"
            onClick={handleLaunch}
            className="px-8 py-4 rounded-2xl bg-gradient-to-r from-[#2AABEE] via-sky-500 to-indigo-500 hover:brightness-110 text-white font-extrabold text-sm sm:text-base shadow-[0_8px_28px_rgba(42,171,238,0.4)] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-5 h-5" />
            Запустить ракету ({wager.toLocaleString("ru-RU")} ⭐)
          </button>
        )}
      </div>
    </div>
  );
}
