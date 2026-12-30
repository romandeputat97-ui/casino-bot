"use client";

import { useState, useEffect, useRef } from "react";
import type { ActiveChickenGame } from "@/types/casino";
import { apiFetch } from "@/lib/api-fetch";
import {
  Star,
  Flame,
  Coins,
  ArrowRight,
  RotateCcw,
  Sparkles,
  Trophy,
  AlertTriangle,
} from "lucide-react";

interface ChickenRoadModeProps {
  userBalance: number;
  initialActiveGame: ActiveChickenGame | null;
  onSuccessRefresh: () => Promise<void>;
  onOpenDeposit: () => void;
}

const MULTIPLIER_TABLES: Record<"easy" | "medium" | "hard", number[]> = {
  easy: [1.18, 1.38, 1.65, 2.0, 2.5, 3.2, 4.2, 5.8],
  medium: [1.32, 1.75, 2.35, 3.2, 4.5, 6.5, 9.8, 15.0],
  hard: [1.6, 2.6, 4.4, 7.5, 13.0, 24.0, 45.0, 88.0],
};

const PRESET_BETS = [25, 50, 100, 250, 500, 1000];

interface CarEntity {
  lane: number; // 1..8
  y: number;
  speed: number;
  direction: 1 | -1;
  color: string;
  accent: string;
  length: number;
  kind: "sport" | "taxi" | "cyber" | "police";
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

const CAR_PALETTES: Array<{
  color: string;
  accent: string;
  kind: CarEntity["kind"];
}> = [
  { color: "#2AABEE", accent: "#7DD3FC", kind: "sport" },
  { color: "#EF4444", accent: "#FCA5A5", kind: "sport" },
  { color: "#F59E0B", accent: "#FDE68A", kind: "taxi" },
  { color: "#8B5CF6", accent: "#C4B5FD", kind: "cyber" },
  { color: "#10B981", accent: "#6EE7B7", kind: "cyber" },
  { color: "#1E293B", accent: "#38BDF8", kind: "police" },
];

export function ChickenRoadMode({
  userBalance,
  initialActiveGame,
  onSuccessRefresh,
  onOpenDeposit,
}: ChickenRoadModeProps) {
  const [wager, setWager] = useState<number>(
    initialActiveGame?.wagerStars ?? 100
  );
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">(
    initialActiveGame?.difficulty ?? "medium"
  );
  const [activeGame, setActiveGame] = useState<ActiveChickenGame | null>(
    initialActiveGame
  );
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{
    type: "win" | "loss";
    text: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Visual animation state refs for 60fps canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animStateRef = useRef({
    currentLane: initialActiveGame?.currentStep ?? 0,
    targetLane: initialActiveGame?.currentStep ?? 0,
    jumpProgress: 1, // 0..1
    crashedLane: null as number | null,
    crashFlash: 0,
    cars: [] as CarEntity[],
    particles: [] as Particle[],
    killerCar: null as CarEntity | null,
  });

  useEffect(() => {
    if (initialActiveGame && !activeGame) {
      setActiveGame(initialActiveGame);
      animStateRef.current.currentLane = initialActiveGame.currentStep;
      animStateRef.current.targetLane = initialActiveGame.currentStep;
    }
  }, [initialActiveGame, activeGame]);

  // Initialize traffic cars
  useEffect(() => {
    const cars: CarEntity[] = [];
    for (let lane = 1; lane <= 8; lane++) {
      const dir: 1 | -1 = lane % 2 === 0 ? 1 : -1;
      const baseSpeed = 1.6 + (lane % 3) * 0.7 + (difficulty === "hard" ? 0.9 : 0);
      for (let k = 0; k < 2; k++) {
        const pal = CAR_PALETTES[(lane * 3 + k) % CAR_PALETTES.length];
        cars.push({
          lane,
          y: k * 190 + Math.random() * 60,
          speed: baseSpeed + Math.random() * 0.6,
          direction: dir,
          color: pal.color,
          accent: pal.accent,
          length: pal.kind === "cyber" ? 64 : 54,
          kind: pal.kind,
        });
      }
    }
    animStateRef.current.cars = cars;
  }, [difficulty]);

  // 60FPS Highway Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;

    const spawnBurst = (x: number, y: number, color: string, count = 16) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 1.2 + Math.random() * 3.5;
        animStateRef.current.particles.push({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          life: 1,
          maxLife: 1,
          color,
          size: 3 + Math.random() * 4,
        });
      }
    };

    const drawCar = (car: CarEntity, laneX: number, laneW: number) => {
      const carW = Math.min(34, laneW * 0.52);
      const carH = car.length;
      const x = laneX - carW / 2;
      const y = car.y - carH / 2;

      ctx.save();

      // Ground shadow
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.beginPath();
      ctx.roundRect(x + 3, y + 4, carW, carH, 8);
      ctx.fill();

      // Motion speed lines behind car
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 1.4;
      const tailY = car.direction === 1 ? y - 4 : y + carH + 4;
      const tailOffset = car.direction === 1 ? -18 : 18;
      ctx.beginPath();
      ctx.moveTo(x + 6, tailY);
      ctx.lineTo(x + 6, tailY + tailOffset);
      ctx.moveTo(x + carW - 6, tailY);
      ctx.lineTo(x + carW - 6, tailY + tailOffset);
      ctx.stroke();

      // Headlight beam
      const beamGrad =
        car.direction === 1
          ? ctx.createLinearGradient(0, y + carH, 0, y + carH + 46)
          : ctx.createLinearGradient(0, y, 0, y - 46);
      beamGrad.addColorStop(0, "rgba(255, 238, 170, 0.35)");
      beamGrad.addColorStop(1, "rgba(255, 238, 170, 0)");
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      if (car.direction === 1) {
        ctx.moveTo(x + 3, y + carH);
        ctx.lineTo(x + carW - 3, y + carH);
        ctx.lineTo(x + carW + 10, y + carH + 46);
        ctx.lineTo(x - 10, y + carH + 46);
      } else {
        ctx.moveTo(x + 3, y);
        ctx.lineTo(x + carW - 3, y);
        ctx.lineTo(x + carW + 10, y - 46);
        ctx.lineTo(x - 10, y - 46);
      }
      ctx.closePath();
      ctx.fill();

      // Car body gradient
      const bodyGrad = ctx.createLinearGradient(x, y, x + carW, y + carH);
      bodyGrad.addColorStop(0, car.accent);
      bodyGrad.addColorStop(0.35, car.color);
      bodyGrad.addColorStop(1, "#0B0E16");
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(x, y, carW, carH, 8);
      ctx.fill();
      ctx.stroke();

      // Windshield & Roof
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.roundRect(x + 4, y + carH * 0.24, carW - 8, carH * 0.44, 5);
      ctx.fill();

      // Police / Taxi detail
      if (car.kind === "police") {
        const blink = Math.floor(Date.now() / 160) % 2 === 0;
        ctx.fillStyle = blink ? "#EF4444" : "#3B82F6";
        ctx.fillRect(x + 5, y + carH * 0.44, (carW - 10) / 2, 5);
        ctx.fillStyle = blink ? "#3B82F6" : "#EF4444";
        ctx.fillRect(
          x + 5 + (carW - 10) / 2,
          y + carH * 0.44,
          (carW - 10) / 2,
          5
        );
      } else if (car.kind === "taxi") {
        ctx.fillStyle = "#FDE047";
        ctx.fillRect(x + carW * 0.3, y + carH * 0.43, carW * 0.4, 5);
      }

      // Headlights & Taillights
      const frontY = car.direction === 1 ? y + carH - 4 : y + 1;
      const rearY = car.direction === 1 ? y + 1 : y + carH - 4;
      ctx.fillStyle = "#FEF08A";
      ctx.fillRect(x + 4, frontY, 6, 3);
      ctx.fillRect(x + carW - 10, frontY, 6, 3);
      ctx.fillStyle = "#EF4444";
      ctx.fillRect(x + 4, rearY, 6, 3);
      ctx.fillRect(x + carW - 10, rearY, 6, 3);

      ctx.restore();
    };

    const drawChicken = (
      cx: number,
      cy: number,
      jumpScale: number,
      isCrashed: boolean
    ) => {
      ctx.save();
      ctx.translate(cx, cy);

      // Ground shadow (shrinks while jumping)
      ctx.fillStyle = "rgba(0,0,0,0.48)";
      ctx.beginPath();
      ctx.ellipse(
        0,
        18,
        16 / jumpScale,
        7 / jumpScale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      ctx.scale(jumpScale, jumpScale);
      if (isCrashed) {
        ctx.rotate(0.65);
        ctx.globalAlpha = 0.7;
      }

      // Golden glow aura around chicken
      const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
      aura.addColorStop(
        0,
        isCrashed ? "rgba(239,68,68,0.55)" : "rgba(255,184,0,0.4)"
      );
      aura.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();

      // Feet
      ctx.strokeStyle = "#F59E0B";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-6, 11);
      ctx.lineTo(-6, 17);
      ctx.moveTo(6, 11);
      ctx.lineTo(6, 17);
      ctx.stroke();

      // Body (plump 3D shaded white/cream sphere)
      const bodyGrad = ctx.createRadialGradient(-4, -5, 3, 0, 0, 18);
      bodyGrad.addColorStop(0, "#FFFFFF");
      bodyGrad.addColorStop(0.65, "#FEF3C7");
      bodyGrad.addColorStop(1, "#D97706");
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(0, 1, 16, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Flapping wing
      const wingFlap = jumpScale > 1.05 ? Math.sin(Date.now() * 0.04) * 5 : 0;
      ctx.fillStyle = "#FDE68A";
      ctx.beginPath();
      ctx.ellipse(-8, 2 + wingFlap, 6, 4, -0.3, 0, Math.PI * 2);
      ctx.fill();

      // Red Comb on head
      ctx.fillStyle = "#EF4444";
      ctx.beginPath();
      ctx.arc(-2, -14, 4.5, 0, Math.PI * 2);
      ctx.arc(3, -15, 4, 0, Math.PI * 2);
      ctx.fill();

      // Eyes
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.arc(7, -4, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(7.8, -4.8, 0.9, 0, Math.PI * 2);
      ctx.fill();

      // Orange Beak pointing right
      ctx.fillStyle = "#F97316";
      ctx.beginPath();
      ctx.moveTo(13, -3);
      ctx.lineTo(22, 0);
      ctx.lineTo(13, 4);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    };

    const render = () => {
      const W = canvas.width;
      const H = canvas.height;
      const st = animStateRef.current;

      ctx.clearRect(0, 0, W, H);

      const startZoneW = W * 0.11;
      const finishZoneW = W * 0.11;
      const roadW = W - startZoneW - finishZoneW;
      const laneW = roadW / 8;

      // 1. Start sidewalk (left)
      const startGrad = ctx.createLinearGradient(0, 0, startZoneW, 0);
      startGrad.addColorStop(0, "#1E293B");
      startGrad.addColorStop(1, "#334155");
      ctx.fillStyle = startGrad;
      ctx.fillRect(0, 0, startZoneW, H);

      // Curb stripe
      ctx.fillStyle = "#FFB800";
      ctx.fillRect(startZoneW - 4, 0, 4, H);

      // 2. Asphalt Highway Lanes (1..8)
      const mults = MULTIPLIER_TABLES[difficulty];
      for (let lane = 1; lane <= 8; lane++) {
        const lx = startZoneW + (lane - 1) * laneW;
        const isPassed = lane <= st.currentLane && st.crashedLane !== lane;
        const isCrashedHere = st.crashedLane === lane;

        ctx.fillStyle = isCrashedHere
          ? "#2A1218"
          : isPassed
          ? "#121E26"
          : lane % 2 === 0
          ? "#111520"
          : "#141926";
        ctx.fillRect(lx, 0, laneW, H);

        // Dashed lane separator
        if (lane < 8) {
          ctx.save();
          ctx.strokeStyle = "rgba(255,255,255,0.16)";
          ctx.setLineDash([12, 12]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(lx + laneW, 0);
          ctx.lineTo(lx + laneW, H);
          ctx.stroke();
          ctx.restore();
        }

        // Multiplier Manhole Cover at center of lane
        const cx = lx + laneW / 2;
        const cy = H * 0.56;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(24, laneW * 0.34), 0, Math.PI * 2);
        ctx.fillStyle = isCrashedHere
          ? "rgba(239, 68, 68, 0.25)"
          : isPassed
          ? "rgba(16, 185, 129, 0.25)"
          : "rgba(30, 41, 59, 0.85)";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = isCrashedHere
          ? "#EF4444"
          : isPassed
          ? "#10B981"
          : lane === st.currentLane + 1
          ? "#FFB800"
          : "rgba(255,255,255,0.18)";
        ctx.stroke();

        ctx.fillStyle = isPassed
          ? "#6EE7B7"
          : lane === st.currentLane + 1
          ? "#FFB800"
          : "#CBD5E1";
        ctx.font = "bold 11px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${mults[lane - 1].toFixed(2)}x`, cx, cy);
        ctx.restore();

        // Safety barrier on passed lanes
        if (isPassed) {
          ctx.save();
          ctx.fillStyle = "#FFB800";
          ctx.fillRect(lx + 8, cy - 52, laneW - 16, 7);
          ctx.fillStyle = "#0F172A";
          for (let s = lx + 12; s < lx + laneW - 14; s += 14) {
            ctx.fillRect(s, cy - 52, 6, 7);
          }
          ctx.restore();
        }
      }

      // 3. Finish Zone (right)
      const finishX = startZoneW + roadW;
      const finGrad = ctx.createLinearGradient(finishX, 0, W, 0);
      finGrad.addColorStop(0, "#064E3B");
      finGrad.addColorStop(1, "#10B981");
      ctx.fillStyle = finGrad;
      ctx.fillRect(finishX, 0, finishZoneW, H);

      ctx.fillStyle = "#ECFDF5";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("ФИНИШ", finishX + finishZoneW / 2, H * 0.45);
      ctx.fillText("🏆", finishX + finishZoneW / 2, H * 0.58);

      // 4. Update & Draw Cars
      for (const car of st.cars) {
        const laneX = startZoneW + (car.lane - 0.5) * laneW;
        const isPassedLane =
          car.lane <= st.currentLane && st.crashedLane !== car.lane;

        if (!isPassedLane) {
          car.y += car.speed * car.direction;
          if (car.direction === 1 && car.y > H + 60) car.y = -60;
          if (car.direction === -1 && car.y < -60) car.y = H + 60;
          drawCar(car, laneX, laneW);
        } else {
          // Car stopped behind barrier at top
          const parkedY = Math.min(car.y, H * 0.24);
          car.y = parkedY;
          drawCar(car, laneX, laneW);
        }
      }

      // Killer car animation on crash
      if (st.killerCar) {
        const kc = st.killerCar;
        const laneX = startZoneW + (kc.lane - 0.5) * laneW;
        kc.y += kc.speed * kc.direction;
        if (kc.y > H + 80) kc.y = H + 80;
        drawCar(kc, laneX, laneW);
      }

      // 5. Update Chicken Jump Interpolation
      if (st.jumpProgress < 1) {
        st.jumpProgress = Math.min(1, st.jumpProgress + 0.065);
        if (st.jumpProgress === 1) {
          st.currentLane = st.targetLane;
          const landX =
            st.currentLane === 0
              ? startZoneW / 2
              : startZoneW + (st.currentLane - 0.5) * laneW;
          if (st.crashedLane === st.currentLane) {
            spawnBurst(landX, H * 0.56, "#EF4444", 22);
            st.crashFlash = 1;
          } else {
            spawnBurst(landX, H * 0.56, "#FFB800", 12);
          }
        }
      }

      const prevX =
        st.currentLane === 0
          ? startZoneW / 2
          : startZoneW + (st.currentLane - 0.5) * laneW;
      const nextX =
        st.targetLane === 0
          ? startZoneW / 2
          : startZoneW + (st.targetLane - 0.5) * laneW;
      const t = st.jumpProgress;
      const chickenX = prevX + (nextX - prevX) * t;
      const arcOffset = Math.sin(t * Math.PI) * 26;
      const chickenY = H * 0.56 - arcOffset;
      const jumpScale = 1 + Math.sin(t * Math.PI) * 0.32;

      drawChicken(
        chickenX,
        chickenY,
        jumpScale,
        st.crashedLane !== null && st.jumpProgress === 1
      );

      // 6. Particles
      st.particles = st.particles.filter((p) => p.life > 0);
      for (const p of st.particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.035;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Crash red flash
      if (st.crashFlash > 0) {
        ctx.fillStyle = `rgba(239, 68, 68, ${st.crashFlash * 0.28})`;
        ctx.fillRect(0, 0, W, H);
        st.crashFlash = Math.max(0, st.crashFlash - 0.04);
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [difficulty]);

  async function handleStart() {
    if (busy) return;
    setErrorMsg(null);
    setBanner(null);
    if (userBalance < wager) {
      setErrorMsg("Недостаточно Telegram Stars (⭐). Пополните баланс!");
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch("/api/games/chicken/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wagerStars: wager, difficulty }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Не удалось начать игру");
        setBusy(false);
        return;
      }

      animStateRef.current.currentLane = data.game.currentStep;
      animStateRef.current.targetLane = data.game.currentStep;
      animStateRef.current.jumpProgress = 1;
      animStateRef.current.crashedLane = null;
      animStateRef.current.killerCar = null;

      setActiveGame(data.game);
      await onSuccessRefresh();
    } catch {
      setErrorMsg("Ошибка соединения");
    } finally {
      setBusy(false);
    }
  }

  async function handleJumpNext() {
    if (!activeGame || busy) return;
    setBusy(true);
    setErrorMsg(null);

    try {
      const res = await apiFetch("/api/games/chicken/step", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: activeGame.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Ошибка прыжка");
        setBusy(false);
        return;
      }

      // Trigger jump animation
      animStateRef.current.targetLane = data.step;
      animStateRef.current.jumpProgress = 0;

      if (!data.survived) {
        animStateRef.current.crashedLane = data.step;
        animStateRef.current.killerCar = {
          lane: data.step,
          y: -40,
          speed: 14,
          direction: 1,
          color: "#EF4444",
          accent: "#FCA5A5",
          length: 62,
          kind: "sport",
        };
      }

      setTimeout(async () => {
        if (data.status === "crashed") {
          setBanner({
            type: "loss",
            text: `💥 Машина сбила цыплёнка на полосе #${data.step}! Ставка ${activeGame.wagerStars} ⭐ сгорела.`,
          });
          setActiveGame(null);
        } else if (data.status === "cashed_out") {
          setBanner({
            type: "win",
            text: `🏆 ФИНИШ! Цыплёнок пересёк всё шоссе! Выигрыш +${data.payoutStars.toLocaleString(
              "ru-RU"
            )} ⭐ (${data.multiplier.toFixed(2)}x)!`,
          });
          setActiveGame(null);
        } else {
          setActiveGame((prev) =>
            prev
              ? {
                  ...prev,
                  currentStep: data.step,
                  currentMultiplier: Math.round(data.multiplier * 100),
                }
              : null
          );
        }
        setBusy(false);
        await onSuccessRefresh();
      }, 520);
    } catch {
      setErrorMsg("Ошибка соединения");
      setBusy(false);
    }
  }

  async function handleCashout() {
    if (!activeGame || activeGame.currentStep < 1 || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch("/api/games/chicken/cashout", {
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
        text: `💰 Вы вовремя остановились на ${data.multiplier.toFixed(
          2
        )}x! Зачислено +${data.payoutStars.toLocaleString("ru-RU")} ⭐`,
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
  const mults = MULTIPLIER_TABLES[activeGame?.difficulty ?? difficulty];
  const nextStepMult = activeGame
    ? mults[activeGame.currentStep] ?? mults[mults.length - 1]
    : mults[0];

  return (
    <div className="rounded-3xl border border-white/15 bg-[#121622] p-5 sm:p-7 shadow-2xl space-y-5 relative overflow-hidden">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-[#FFB800] text-xs font-extrabold mb-2">
            <Flame className="w-3.5 h-3.5" />
            CHICKEN ROAD • ШОССЕ УДАЧИ
          </div>
          <h2 className="text-2xl font-extrabold text-white">
            Проведи Цыплёнка через шоссе с машинами
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Каждая пройденная полоса увеличивает множитель звёзд. Забирайте
            выигрыш в любой момент или рискуйте до финиша!
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="rounded-2xl bg-[#090B10] border border-white/10 px-4 py-2.5 text-center">
            <div className="text-[10px] font-bold uppercase text-slate-400">
              Текущий множитель
            </div>
            <div className="text-xl font-mono-num font-extrabold text-[#FFB800]">
              {currentMult.toFixed(2)}x
            </div>
          </div>
          {activeGame && activeGame.currentStep >= 1 && (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-2.5 text-center">
              <div className="text-[10px] font-bold uppercase text-emerald-300">
                Можно забрать
              </div>
              <div className="text-xl font-mono-num font-extrabold text-white flex items-center gap-1">
                {currentPayout.toLocaleString("ru-RU")}
                <Star className="w-4 h-4 fill-[#FFB800] text-[#FFB800]" />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Highway Canvas Stage */}
      <div className="relative rounded-2xl border border-white/15 bg-[#090B10] overflow-hidden shadow-[inset_0_0_40px_rgba(0,0,0,0.85)]">
        <canvas
          ref={canvasRef}
          width={920}
          height={290}
          className="w-full h-60 sm:h-72 block"
        />

        {/* Step Indicator Strip */}
        <div className="bg-[#0B0E16]/90 border-t border-white/10 px-4 py-2 flex items-center justify-between text-[11px] text-slate-400">
          <span>
            Полоса:{" "}
            <b className="text-white font-mono-num">
              {activeGame?.currentStep ?? 0} / 8
            </b>
          </span>
          <span>
            Следующий шаг:{" "}
            <b className="text-[#FFB800] font-mono-num">
              {nextStepMult.toFixed(2)}x
            </b>
          </span>
          <span className="hidden sm:inline text-emerald-400 font-semibold">
            {activeGame
              ? "Щит блокирует пройденные полосы"
              : "Сделайте ставку чтобы начать"}
          </span>
        </div>
      </div>

      {/* Result Banner */}
      {banner && (
        <div
          className={`rounded-2xl border px-4 py-3.5 flex items-center gap-3 text-xs sm:text-sm font-bold ${
            banner.type === "win"
              ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
              : "border-red-400/45 bg-red-500/15 text-red-200"
          }`}
        >
          {banner.type === "win" ? (
            <Trophy className="w-5 h-5 text-[#FFB800] shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
          )}
          <span>{banner.text}</span>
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
      {!activeGame ? (
        <div className="rounded-2xl bg-[#090B10]/90 border border-white/10 p-4 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Bet presets */}
            <div className="flex flex-wrap items-center gap-2">
              {PRESET_BETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setWager(amt)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-mono-num font-bold cursor-pointer transition ${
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
                  value={wager}
                  onChange={(e) =>
                    setWager(Math.max(10, Number(e.target.value)))
                  }
                  className="w-20 bg-transparent text-xs font-mono-num font-bold text-white outline-none"
                />
              </div>
            </div>

            {/* Difficulty selector */}
            <div className="flex items-center gap-1.5 bg-[#1A2030] p-1 rounded-xl border border-white/10">
              {(
                [
                  { id: "easy", label: "Лёгкий (до 5.8x)" },
                  { id: "medium", label: "Средний (до 15x)" },
                  { id: "hard", label: "Хардкор (до 88x)" },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition ${
                    difficulty === d.id
                      ? d.id === "hard"
                        ? "bg-red-500 text-white"
                        : d.id === "medium"
                        ? "bg-[#FFB800] text-slate-950"
                        : "bg-emerald-500 text-slate-950"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleStart}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#FFB800] via-amber-400 to-[#F59E0B] hover:brightness-110 text-slate-950 font-extrabold text-sm sm:text-base shadow-[0_8px_28px_rgba(255,184,0,0.35)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {busy ? (
              <>
                <Sparkles className="w-5 h-5 animate-spin" />
                Выходим на шоссе...
              </>
            ) : (
              <>
                <RotateCcw className="w-5 h-5" />
                Начать забег за {wager.toLocaleString("ru-RU")} ⭐
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleJumpNext}
            className="py-4 rounded-2xl bg-gradient-to-r from-[#2AABEE] to-[#0088CC] hover:brightness-110 text-white font-extrabold text-sm sm:text-base shadow-[0_8px_28px_rgba(42,171,238,0.38)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <ArrowRight className="w-5 h-5" />
            {busy
              ? "Прыгаем..."
              : `Прыгнуть на полосу #${activeGame.currentStep + 1} (${nextStepMult.toFixed(
                  2
                )}x)`}
          </button>

          <button
            type="button"
            disabled={busy || activeGame.currentStep < 1}
            onClick={handleCashout}
            className="py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950 font-extrabold text-sm sm:text-base shadow-[0_8px_28px_rgba(16,185,129,0.35)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
          >
            <Coins className="w-5 h-5" />
            {activeGame.currentStep < 1
              ? "Сначала прыгните на 1 полосу"
              : `Забрать ${currentPayout.toLocaleString("ru-RU")} ⭐`}
          </button>
        </div>
      )}
    </div>
  );
}
