'use client';

import { useEffect, useState } from 'react';
import { Coffee, Flame, Sparkles, UtensilsCrossed } from 'lucide-react';

type DishVisualProps = {
  name: string;
  code?: string;
  station?: string;
  imageUrl?: string | null;
  className?: string;
  compact?: boolean;
};

const VISUAL_THEMES: Record<
  string,
  { bg: string; ring: string; accent: string; emoji: string; tag: string }
> = {
  PANI_PURI: {
    bg: 'from-[#FFF4E4] via-[#FDE4C8] to-[#FAD0A8]',
    ring: 'border-[#F57C1F]/30 bg-[#FFFDF9]/90',
    accent: 'text-[#E84A0C]',
    emoji: '🥣',
    tag: 'Crisp · Tangy · Chilled',
  },
  BHUNJA: {
    bg: 'from-[#FAF4EC] via-[#F7E5CE] to-[#F2D2AD]',
    ring: 'border-[#D97706]/30 bg-[#FFFDF9]/90',
    accent: 'text-[#D97706]',
    emoji: '🌾',
    tag: 'Roasted · Crunchy · Fresh',
  },
  PAPRI_CHAAT: {
    bg: 'from-[#FFF5EB] via-[#FDE2CC] to-[#FACBA8]',
    ring: 'border-[#E84A0C]/30 bg-[#FFFDF9]/90',
    accent: 'text-[#E84A0C]',
    emoji: '🥗',
    tag: 'Whipped Dahi · Imli · Sev',
  },
  TEA_REGULAR: {
    bg: 'from-[#FAF1E6] via-[#EEDAC4] to-[#DFBE9B]',
    ring: 'border-[#6E4F40]/30 bg-[#FFFDF9]/90',
    accent: 'text-[#331207]',
    emoji: '☕',
    tag: 'Kadak Adrak · Elaichi',
  },
  PLAIN_SAMOSA: {
    bg: 'from-[#FFF6E5] via-[#FDE3B8] to-[#F9CB8B]',
    ring: 'border-[#F57C1F]/30 bg-[#FFFDF9]/90',
    accent: 'text-[#E84A0C]',
    emoji: '🥟',
    tag: 'Golden Flaky · Hot Fry',
  },
  SAMOSA_CHAAT: {
    bg: 'from-[#FFF2E6] via-[#FDD9BC] to-[#F9BE93]',
    ring: 'border-[#E84A0C]/30 bg-[#FFFDF9]/90',
    accent: 'text-[#E84A0C]',
    emoji: '🍲',
    tag: 'Crushed Samosa · Chole · Dahi',
  },
  BREAD_PAKODA: {
    bg: 'from-[#FFF6E8] via-[#FCE2BE] to-[#F7C98E]',
    ring: 'border-[#D97706]/30 bg-[#FFFDF9]/90',
    accent: 'text-[#D97706]',
    emoji: '🥪',
    tag: 'Stuffed Masala · Crisp Batter',
  },
  CHOLE_BHATURE: {
    bg: 'from-[#FFF0E3] via-[#FDD5B8] to-[#F8B68A]',
    ring: 'border-[#E84A0C]/35 bg-[#FFFDF9]/90',
    accent: 'text-[#E84A0C]',
    emoji: '🍛',
    tag: 'Fluffy Bhatura · Spiced Chole',
  },
  SPECIAL_TEA: {
    bg: 'from-[#F9EFE4] via-[#ECD2B6] to-[#DCb38A]',
    ring: 'border-[#331207]/25 bg-[#FFFDF9]/90',
    accent: 'text-[#331207]',
    emoji: '🫖',
    tag: 'Earthy Clay Kulhad Brew',
  },
  MANCHURIAN: {
    bg: 'from-[#FDEEE7] via-[#FACDC0] to-[#F4AC97]',
    ring: 'border-[#E84A0C]/35 bg-[#FFFDF9]/90',
    accent: 'text-[#E84A0C]',
    emoji: '🥘',
    tag: 'Fiery Wok-Tossed Gravy',
  },
  PERA: {
    bg: 'from-[#FFF8EC] via-[#F9E7C8] to-[#F0D3A2]',
    ring: 'border-[#D97706]/30 bg-[#FFFDF9]/90',
    accent: 'text-[#6E4F40]',
    emoji: '🍬',
    tag: 'Pure Khoya · Cardamom',
  },
};

export default function DishVisual({
  name,
  code,
  station,
  imageUrl,
  className = '',
  compact = false,
}: DishVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  const cleanUrl = imageUrl?.trim() ?? '';

  if (cleanUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#FAF4EC] ${className}`}>
        <img
          src={cleanUrl}
          alt={name}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const theme = (code ? VISUAL_THEMES[code] : undefined) ?? {
    bg:
      station === 'express_chai'
        ? 'from-[#FAF1E6] via-[#EEDAC4] to-[#DFBE9B]'
        : station === 'wok_counter'
          ? 'from-[#FDEEE7] via-[#FACDC0] to-[#F4AC97]'
          : 'from-[#FFF4E4] via-[#FDE2C4] to-[#FAC99E]',
    ring: 'border-[#E84A0C]/25 bg-[#FFFDF9]/90',
    accent: 'text-[#E84A0C]',
    emoji: station === 'express_chai' ? '☕' : station === 'wok_counter' ? '🥘' : '🍲',
    tag: 'Freshly Prepared',
  };

  if (compact) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br ${theme.bg} ${className}`}
        aria-hidden="true"
      >
        <span className="text-xl leading-none select-none">{theme.emoji}</span>
      </div>
    );
  }

  const StationIcon =
    station === 'express_chai'
      ? Coffee
      : station === 'wok_counter'
        ? Flame
        : station === 'halwai_fry'
          ? Sparkles
          : UtensilsCrossed;

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br ${theme.bg} ${className}`}
    >
      <div
        className="pointer-events-none absolute -top-10 -right-10 size-36 rounded-full bg-[#FFFDF9]/45 blur-xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-10 -left-10 size-32 rounded-full bg-[#E84A0C]/10 blur-xl"
        aria-hidden="true"
      />
      <div
        className={`relative flex size-20 items-center justify-center rounded-full border-2 shadow-sm transition-transform duration-200 group-hover:scale-105 ${theme.ring}`}
      >
        <span className="text-4xl leading-none select-none" role="img" aria-label={name}>
          {theme.emoji}
        </span>
        <span
          className={`absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full border border-[#EADFD2] bg-white shadow-sm ${theme.accent}`}
        >
          <StationIcon className="size-3.5" />
        </span>
      </div>
      <span className="relative mt-2.5 rounded-full bg-[#FFFDF9]/85 px-3 py-0.5 text-[11px] font-bold tracking-wide text-[#6E4F40]">
        {theme.tag}
      </span>
    </div>
  );
}
