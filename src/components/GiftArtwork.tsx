"use client";

import type { Gift, GiftRarity } from "@/types/casino";
import { Sparkles, Star, Gem } from "lucide-react";

export const RARITY_CONFIG: Record<
  GiftRarity,
  {
    label: string;
    border: string;
    bg: string;
    glow: string;
    radial: string;
    text: string;
    badgeBg: string;
  }
> = {
  common: {
    label: "Обычный",
    border: "border-slate-600/45",
    bg: "from-slate-800/60 via-[#121622] to-[#0B0E16]",
    glow: "shadow-[0_8px_20px_rgba(0,0,0,0.45)]",
    radial: "rgba(148,163,184,0.18)",
    text: "text-slate-300",
    badgeBg: "bg-slate-700/80 text-slate-200 border border-slate-500/30",
  },
  rare: {
    label: "Редкий NFT",
    border: "border-sky-400/60",
    bg: "from-sky-950/75 via-[#121726] to-[#0B0E16]",
    glow: "shadow-[0_0_24px_rgba(42,171,238,0.22)]",
    radial: "rgba(42,171,238,0.32)",
    text: "text-sky-300",
    badgeBg: "bg-sky-500/20 text-sky-300 border border-sky-400/45",
  },
  epic: {
    label: "Эпик NFT",
    border: "border-violet-400/70",
    bg: "from-violet-950/80 via-[#151529] to-[#0B0E16]",
    glow: "shadow-[0_0_28px_rgba(139,92,246,0.3)]",
    radial: "rgba(139,92,246,0.38)",
    text: "text-violet-300",
    badgeBg: "bg-violet-500/25 text-violet-200 border border-violet-400/50",
  },
  legendary: {
    label: "Легендарный",
    border: "border-amber-400/80",
    bg: "from-amber-950/80 via-[#1B1722] to-[#0B0E16]",
    glow: "shadow-[0_0_32px_rgba(255,184,0,0.34)]",
    radial: "rgba(255,184,0,0.42)",
    text: "text-amber-300",
    badgeBg: "bg-amber-500/25 text-amber-200 border border-amber-400/60",
  },
  mythic: {
    label: "Мифик NFT",
    border: "border-emerald-400/90",
    bg: "from-emerald-950/80 via-[#121B24] to-violet-950/75",
    glow: "shadow-[0_0_38px_rgba(16,185,129,0.42)]",
    radial: "rgba(16,185,129,0.48)",
    text: "text-emerald-300",
    badgeBg: "bg-emerald-500/25 text-emerald-200 border border-emerald-400/65",
  },
};

const CUSTOM_IMAGE_MAP: Record<string, string> = {
  pepe: "/images/gifts/plush-pepe.png",
  cap: "/images/gifts/durov-cap.png",
  locket: "/images/gifts/heart-locket.png",
  peach: "/images/gifts/precious-peach.png",
  gem: "/images/gifts/ion-gem.png",
  potion: "/images/gifts/magic-potion.png",
  bear: "/images/gifts/toy-bear.png",
  cigar: "/images/gifts/vintage-cigar.png",
  lolpop: "/images/gifts/lol-pop.png",
};

function VectorGiftArtwork({
  imageType,
  className,
}: {
  imageType: string;
  className?: string;
}) {
  switch (imageType) {
    case "tg-heart":
      return (
        <svg viewBox="0 0 120 120" className={className}>
          <defs>
            <radialGradient id="gHeart" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FDA4AF" />
              <stop offset="45%" stopColor="#F43F5E" />
              <stop offset="100%" stopColor="#881337" />
            </radialGradient>
          </defs>
          <path
            d="M60 100 C60 100 16 74 16 42 C16 26 29 15 44 15 C53 15 58 21 60 26 C62 21 67 15 76 15 C91 15 104 26 104 42 C104 74 60 100 60 100 Z"
            fill="url(#gHeart)"
            stroke="#FFE4E6"
            strokeWidth="2.5"
          />
          <ellipse
            cx="40"
            cy="34"
            rx="10"
            ry="5"
            transform="rotate(-28 40 34)"
            fill="white"
            fillOpacity="0.45"
          />
        </svg>
      );
    case "tg-rose":
    case "rose":
      return (
        <svg viewBox="0 0 120 120" className={className}>
          <defs>
            <radialGradient id="gRose" cx="40%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FDA4AF" />
              <stop offset="50%" stopColor="#E11D48" />
              <stop offset="100%" stopColor="#4C0519" />
            </radialGradient>
          </defs>
          <path
            d="M60 66 L60 106"
            stroke="#10B981"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M60 85 Q40 76 34 86 Q45 96 60 88 Z"
            fill="#059669"
          />
          <path
            d="M60 76 Q80 68 86 78 Q75 88 60 80 Z"
            fill="#10B981"
          />
          <circle cx="60" cy="44" r="26" fill="url(#gRose)" />
          <path
            d="M42 42 C42 26 78 26 78 42 C78 58 42 58 42 42 Z"
            fill="#FB7185"
            fillOpacity="0.45"
          />
          <path
            d="M49 36 C54 30 67 30 70 40 C72 48 54 52 50 43"
            fill="none"
            stroke="#FFF1F2"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      );
    case "tg-cake":
      return (
        <svg viewBox="0 0 120 120" className={className}>
          <defs>
            <linearGradient id="gCake" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <rect
            x="24"
            y="56"
            width="72"
            height="42"
            rx="12"
            fill="url(#gCake)"
            stroke="#FEF3C7"
            strokeWidth="2"
          />
          <path
            d="M24 62 Q36 74 48 62 Q60 74 72 62 Q84 74 96 62 L96 54 Q96 48 88 48 L32 48 Q24 48 24 54 Z"
            fill="#F472B6"
          />
          <rect x="56" y="28" width="8" height="22" rx="3" fill="#38BDF8" />
          <path
            d="M60 12 C66 20 66 27 60 28 C54 27 54 20 60 12 Z"
            fill="#FFB800"
          />
        </svg>
      );
    case "tg-diamond":
      return (
        <svg viewBox="0 0 120 120" className={className}>
          <defs>
            <linearGradient id="gDia" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E0F2FE" />
              <stop offset="50%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          <polygon
            points="32,26 88,26 106,50 60,102 14,50"
            fill="url(#gDia)"
            stroke="#BAE6FD"
            strokeWidth="2.5"
          />
          <polygon
            points="32,26 60,50 88,26"
            fill="#FFFFFF"
            fillOpacity="0.35"
          />
          <polygon
            points="14,50 60,50 60,102"
            fill="#0369A1"
            fillOpacity="0.35"
          />
        </svg>
      );
    case "snake":
      return (
        <svg viewBox="0 0 120 120" className={className}>
          <defs>
            <linearGradient id="gSnake" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6EE7B7" />
              <stop offset="55%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#065F46" />
            </linearGradient>
          </defs>
          <path
            d="M32 88 C20 88 22 68 42 66 L76 62 C92 60 92 42 74 40 L46 38 C32 36 32 22 50 22 L76 22"
            fill="none"
            stroke="url(#gSnake)"
            strokeWidth="16"
            strokeLinecap="round"
          />
          <circle cx="80" cy="22" r="12" fill="#34D399" />
          <circle cx="84" cy="19" r="3" fill="#090B10" />
          <path
            d="M92 24 L104 20 M92 24 L104 28"
            stroke="#F43F5E"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case "calendar":
      return (
        <svg viewBox="0 0 120 120" className={className}>
          <defs>
            <linearGradient id="gCal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <rect
            x="20"
            y="24"
            width="80"
            height="76"
            rx="16"
            fill="url(#gCal)"
            stroke="#38BDF8"
            strokeWidth="2.5"
          />
          <path
            d="M20 40 C20 30 26 24 36 24 L84 24 C94 24 100 30 100 40 L100 48 L20 48 Z"
            fill="#2AABEE"
          />
          <circle cx="40" cy="24" r="5" fill="#FFB800" />
          <circle cx="80" cy="24" r="5" fill="#FFB800" />
          <path
            d="M60 60 L78 72 L60 90 L42 72 Z"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="4"
          />
        </svg>
      );
    case "bunny":
    default:
      return (
        <svg viewBox="0 0 120 120" className={className}>
          <defs>
            <radialGradient id="gBunny" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FBCFE8" />
              <stop offset="55%" stopColor="#F472B6" />
              <stop offset="100%" stopColor="#9D174D" />
            </radialGradient>
          </defs>
          <ellipse
            cx="44"
            cy="34"
            rx="10"
            ry="24"
            transform="rotate(-10 44 34)"
            fill="url(#gBunny)"
          />
          <ellipse
            cx="76"
            cy="34"
            rx="10"
            ry="24"
            transform="rotate(10 76 34)"
            fill="url(#gBunny)"
          />
          <circle
            cx="60"
            cy="72"
            r="30"
            fill="url(#gBunny)"
            stroke="#FCE7F3"
            strokeWidth="2"
          />
          <circle cx="49" cy="68" r="4" fill="#1E1B4B" />
          <circle cx="71" cy="68" r="4" fill="#1E1B4B" />
          <ellipse cx="60" cy="77" rx="5" ry="3.5" fill="#FDF2F8" />
        </svg>
      );
  }
}

const KNOWN_VECTORS = new Set([
  "tg-heart",
  "tg-rose",
  "rose",
  "tg-cake",
  "tg-diamond",
  "snake",
  "calendar",
  "bunny",
]);

export function GiftVisual({
  gift,
  size = "md",
  className = "",
}: {
  gift: Pick<
    Gift,
    "slug" | "isNft" | "imageType" | "name" | "rarity" | "emoji" | "accentColor"
  >;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const nftWebpSrc = gift.isNft ? `/images/gifts/nft/${gift.slug}.webp` : null;
  const customSrc = CUSTOM_IMAGE_MAP[gift.imageType];
  const isKnownVector = KNOWN_VECTORS.has(gift.imageType);
  const r = RARITY_CONFIG[gift.rarity] || RARITY_CONFIG.common;

  const sizeClass =
    size === "xs"
      ? "w-8 h-8"
      : size === "sm"
      ? "w-16 h-16"
      : size === "lg"
      ? "w-28 h-28"
      : size === "xl"
      ? "w-36 h-36"
      : "w-22 h-22";

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 ${sizeClass} ${className}`}
    >
      <div
        className="absolute inset-1 rounded-full blur-xl opacity-75 pointer-events-none"
        style={{ background: r.radial }}
      />
      {nftWebpSrc ? (
        <img
          src={nftWebpSrc}
          alt={gift.name}
          loading="lazy"
          decoding="async"
          className="relative z-10 w-full h-full object-contain drop-shadow-[0_10px_22px_rgba(0,0,0,0.85)] select-none pointer-events-none"
        />
      ) : isKnownVector ? (
        <VectorGiftArtwork
          imageType={gift.imageType}
          className="relative z-10 w-full h-full drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)] select-none"
        />
      ) : customSrc ? (
        <img
          src={customSrc}
          alt={gift.name}
          loading="lazy"
          decoding="async"
          className="relative z-10 w-full h-full object-contain rounded-2xl drop-shadow-[0_10px_20px_rgba(0,0,0,0.75)] select-none pointer-events-none"
        />
      ) : (
        <VectorGiftArtwork
          imageType="tg-diamond"
          className="relative z-10 w-full h-full drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)] select-none"
        />
      )}
    </div>
  );
}

export function XenonDropLogo({ className = "w-10 h-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className}>
      <defs>
        <linearGradient id="sv-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2AABEE" />
          <stop offset="55%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
        <linearGradient id="sv-star" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#FFB800" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        fill="url(#sv-bg)"
        stroke="rgba(255,255,255,0.35)"
        strokeWidth="2"
      />
      <polygon
        points="32,12 49,24 44,48 20,48 15,24"
        fill="rgba(9,11,16,0.38)"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.5"
      />
      <path
        d="M32 17 L36.3 25.8 L46 27.2 L39 34 L40.7 43.6 L32 39 L23.3 43.6 L25 34 L18 27.2 L27.7 25.8 Z"
        fill="url(#sv-star)"
        stroke="#FFFBEB"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CaseChestVisual({
  accentColor,
  badge,
}: {
  accentColor: string;
  badge: string;
}) {
  const gradId = `chest-${badge.replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg
      viewBox="0 0 160 110"
      className="w-36 h-24 drop-shadow-[0_12px_22px_rgba(0,0,0,0.8)] select-none pointer-events-none"
    >
      <defs>
        <linearGradient id={`${gradId}-body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#27314A" />
          <stop offset="55%" stopColor="#141928" />
          <stop offset="100%" stopColor="#090C14" />
        </linearGradient>
        <linearGradient id={`${gradId}-glow`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor={accentColor} stopOpacity="0.9" />
          <stop offset="100%" stopColor="#FFB800" stopOpacity="0.15" />
        </linearGradient>
      </defs>
      {/* Inner light beam from open lid */}
      <polygon
        points="34,42 126,42 142,8 18,8"
        fill={`url(#${gradId}-glow)`}
        opacity="0.55"
      />
      {/* Chest lid (tilted back) */}
      <path
        d="M28 42 L34 20 Q80 8 126 20 L132 42 Z"
        fill="#1E2538"
        stroke={accentColor}
        strokeWidth="2.5"
      />
      {/* Chest lower vault */}
      <rect
        x="24"
        y="42"
        width="112"
        height="54"
        rx="12"
        fill={`url(#${gradId}-body)`}
        stroke={accentColor}
        strokeWidth="2.5"
      />
      {/* Metallic center clasp */}
      <rect
        x="68"
        y="36"
        width="24"
        height="24"
        rx="6"
        fill="#FFB800"
        stroke="#FEF3C7"
        strokeWidth="1.5"
      />
      <circle cx="80" cy="48" r="4" fill="#090B10" />
      {/* Side corner rivets */}
      <circle cx="34" cy="52" r="2.5" fill={accentColor} />
      <circle cx="126" cy="52" r="2.5" fill={accentColor} />
      <circle cx="34" cy="86" r="2.5" fill={accentColor} />
      <circle cx="126" cy="86" r="2.5" fill={accentColor} />
    </svg>
  );
}

export function GiftCard({
  gift,
  size = "md",
  selected = false,
  onClick,
}: {
  gift: Gift;
  size?: "sm" | "md" | "lg";
  selected?: boolean;
  onClick?: () => void;
}) {
  const r = RARITY_CONFIG[gift.rarity] || RARITY_CONFIG.common;
  const isHighTier =
    gift.rarity === "epic" ||
    gift.rarity === "legendary" ||
    gift.rarity === "mythic";

  const paddings =
    size === "sm" ? "p-2.5" : size === "lg" ? "p-5" : "p-3.5";

  return (
    <div
      onClick={onClick}
      className={`group relative rounded-2xl border bg-gradient-to-b ${r.bg} ${
        r.border
      } ${r.glow} ${paddings} transition-all duration-200 overflow-hidden ${
        onClick
          ? "cursor-pointer hover:-translate-y-1 hover:brightness-110"
          : ""
      } ${
        selected ? "ring-2 ring-[#FFB800] scale-[1.03]" : ""
      } ${isHighTier ? "shimmer-overlay" : ""}`}
    >
      {/* Top Badges */}
      <div className="relative z-10 flex items-center justify-between gap-1 mb-1.5">
        <span
          className={`text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full ${r.badgeBg}`}
        >
          {r.label}
        </span>
        {gift.isNft ? (
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#2AABEE]">
            <Gem className="w-2.5 h-2.5" />
            {gift.floorTon}
          </span>
        ) : (
          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-400">
            <Sparkles className="w-2.5 h-2.5" />
            TG Gift
          </span>
        )}
      </div>

      {/* 3D Artwork Stage */}
      <div className="relative z-10 flex items-center justify-center py-1.5">
        <GiftVisual
          gift={gift}
          size={size === "sm" ? "sm" : size === "lg" ? "lg" : "md"}
          className="transition-transform duration-300 group-hover:scale-110"
        />
      </div>

      {/* Gift Title & Real Star/USD Price */}
      <div className="relative z-10 mt-1.5 text-center">
        <div className="text-xs font-extrabold text-white truncate">
          {gift.name}
        </div>
        <div className="mt-1.5 flex items-center justify-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/55 border border-amber-400/35">
            <Star className="w-3 h-3 fill-[#FFB800] text-[#FFB800]" />
            <span className="font-mono-num text-[11px] font-extrabold text-[#FFB800]">
              {gift.starValue.toLocaleString("ru-RU")}
            </span>
          </span>
          {gift.usdValue >= 5 && (
            <span className="text-[10px] font-mono-num font-semibold text-slate-400">
              ~${gift.usdValue.toLocaleString("ru-RU")}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
