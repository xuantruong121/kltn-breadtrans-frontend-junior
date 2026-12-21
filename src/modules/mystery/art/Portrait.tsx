import React from "react";
import type { SpeakerId } from "@/lib/api/services/story.service";

const SKIN = "#f1c9a5";
const SKIN_DARK = "#d9a679";

type Look = { hair: string; cloth: string; accent: string };
const LOOKS: Record<SpeakerId, Look> = {
  hana: { hair: "#cbd5e1", cloth: "#b45309", accent: "#fef3c7" },
  ben: { hair: "#3b2418", cloth: "#15803d", accent: "#bbf7d0" },
  cora: { hair: "#7c2d12", cloth: "#1d4ed8", accent: "#fde047" },
  victor: { hair: "#111827", cloth: "#4c1d24", accent: "#e5e7eb" },
  narrator: { hair: "#1f2937", cloth: "#334155", accent: "#fbbf24" },
};

/** Head and shoulders of one character, 120 by 140. Faces are plain on purpose; the clothes and the hat tell them apart. */
export function Portrait({ speaker, className = "" }: { speaker: SpeakerId; className?: string }) {
  const l = LOOKS[speaker];
  return (
    <svg viewBox="0 0 120 140" className={className} aria-hidden="true">
      <path d="M8 140C8 104 30 92 60 92s52 12 52 48Z" fill={l.cloth} />
      <path d="M44 92L60 112L76 92" fill={l.accent} opacity={0.9} />
      <rect x={50} y={78} width={20} height={20} rx={6} fill={SKIN_DARK} />
      <ellipse cx={60} cy={56} rx={30} ry={34} fill={SKIN} />
      {speaker === "hana" && (
        <>
          <path d="M28 52C26 22 94 22 92 52C86 38 34 38 28 52Z" fill={l.hair} />
          <circle cx={60} cy={20} r={13} fill={l.hair} />
          <circle cx={48} cy={58} r={9} fill="none" stroke="#475569" strokeWidth={2.5} />
          <circle cx={72} cy={58} r={9} fill="none" stroke="#475569" strokeWidth={2.5} />
          <path d="M57 58H63" stroke="#475569" strokeWidth={2.5} />
        </>
      )}
      {speaker === "ben" && (
        <>
          <path d="M28 50C30 18 90 18 92 50L98 48C98 36 90 22 60 22S22 36 22 48Z" fill="#166534" />
          <rect x={20} y={46} width={44} height={8} rx={4} fill="#14532d" />
        </>
      )}
      {speaker === "cora" && (
        <>
          <path d="M26 66C20 30 40 20 60 20s40 10 34 46C92 44 76 38 60 38S28 44 26 66Z" fill={l.hair} />
          <path d="M26 66C22 90 30 98 38 100L38 70Z" fill={l.hair} />
          <path d="M94 66C98 90 90 98 82 100L82 70Z" fill={l.hair} />
        </>
      )}
      {speaker === "victor" && (
        <>
          <path d="M26 46C28 16 92 16 94 46C84 34 36 34 26 46Z" fill={l.hair} />
          <rect x={18} y={40} width={84} height={9} rx={4} fill="#1f2937" />
          <rect x={34} y={16} width={52} height={28} rx={8} fill="#1f2937" />
          <path d="M42 72Q60 66 78 72Q70 80 60 76Q50 80 42 72Z" fill={l.hair} />
        </>
      )}
      {speaker === "narrator" && (
        <>
          <path d="M26 46C28 16 92 16 94 46C84 34 36 34 26 46Z" fill={l.hair} />
          <path d="M20 44Q60 8 100 44Q60 36 20 44Z" fill="#78350f" />
          <path d="M44 34Q60 14 76 34Z" fill="#92400e" />
        </>
      )}
      <circle cx={48} cy={58} r={3.2} fill="#1f2937" />
      <circle cx={72} cy={58} r={3.2} fill="#1f2937" />
      <path d={speaker === "victor" ? "M50 82Q60 78 70 82" : "M50 78Q60 86 70 78"} fill="none" stroke="#7c2d12" strokeWidth={2.5} strokeLinecap="round" />
    </svg>
  );
}
