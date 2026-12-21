import React from "react";

const STEEL = "#94a3b8";
const WOOD = "#b45309";

/**
 * The things on the kitchen table, drawn in code, 64 by 64. The search scene
 * shows these without their names: the clue is an English sentence, and the
 * learner has to know which picture it describes.
 */
const ART: Record<string, React.ReactElement> = {
  key: (
    <g>
      <circle cx={20} cy={32} r={12} fill="none" stroke="#fbbf24" strokeWidth={6} />
      <path d="M32 32H56M48 32V42M54 32V40" stroke="#fbbf24" strokeWidth={6} strokeLinecap="round" />
      <path d="M22 44V52" stroke="#16a34a" strokeWidth={4} />
      <rect x={16} y={50} width={12} height={9} rx={2} fill="#16a34a" />
    </g>
  ),
  "oven-mitts": (
    <g>
      <path d="M16 54V30C16 22 24 20 26 28L28 18C28 12 36 12 36 18V12C36 8 44 8 44 14V30C50 28 52 34 48 40L44 54Z" fill="#dc2626" />
      <path d="M16 46H44" stroke="#fca5a5" strokeWidth={3} />
    </g>
  ),
  "rolling-pin": (
    <g transform="rotate(-30 32 32)">
      <rect x={14} y={24} width={36} height={16} rx={6} fill="#d4a373" />
      <rect x={4} y={28} width={12} height={8} rx={3} fill={WOOD} />
      <rect x={48} y={28} width={12} height={8} rx={3} fill={WOOD} />
    </g>
  ),
  scale: (
    <g>
      <path d="M10 56H54L50 38H14Z" fill={STEEL} />
      <rect x={14} y={30} width={36} height={8} rx={3} fill="#cbd5e1" />
      <path d="M20 38A12 12 0 0 1 44 38Z" fill="#f1f5f9" stroke="#475569" strokeWidth={2} />
      <path d="M32 38L38 26" stroke="#dc2626" strokeWidth={3} strokeLinecap="round" />
    </g>
  ),
  whisk: (
    <g>
      <path d="M32 6V26" stroke={STEEL} strokeWidth={6} strokeLinecap="round" />
      <path d="M32 26C14 34 18 58 32 58S50 34 32 26Z" fill="none" stroke="#cbd5e1" strokeWidth={3} />
      <path d="M32 26C24 38 26 54 32 58C38 54 40 38 32 26Z" fill="none" stroke="#cbd5e1" strokeWidth={3} />
    </g>
  ),
  apron: (
    <g>
      <path d="M22 8H42L40 22C48 26 50 40 48 58H16C14 40 16 26 24 22Z" fill="#fef3c7" />
      <path d="M22 8Q32 20 42 8" fill="none" stroke="#d97706" strokeWidth={3} />
      <rect x={22} y={38} width={20} height={12} rx={2} fill="#fde68a" />
    </g>
  ),
  tray: (
    <g>
      <rect x={6} y={28} width={52} height={22} rx={4} fill="#64748b" />
      <rect x={10} y={32} width={44} height={14} rx={2} fill="#94a3b8" />
      <path d="M2 28H62" stroke="#cbd5e1" strokeWidth={4} strokeLinecap="round" />
    </g>
  ),
  flour: (
    <g>
      <path d="M16 56V22L22 12H42L48 22V56Z" fill="#f1f5f9" />
      <path d="M22 12L26 20H38L42 12" fill="none" stroke="#cbd5e1" strokeWidth={3} />
      <rect x={22} y={30} width={20} height={14} rx={3} fill="#fbbf24" />
    </g>
  ),
};

export function ObjectArt({ id, className = "" }: { id: string; className?: string }) {
  const art = ART[id];
  if (!art) return null;
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {art}
    </svg>
  );
}

export const hasObjectArt = (id: string): boolean => id in ART;
