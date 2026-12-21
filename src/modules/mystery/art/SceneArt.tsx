import React from "react";
import type { StoryPlace } from "@/lib/api/services/story.service";

/**
 * Backdrops for the six places of the case, drawn in code: night blue and
 * amber, the colours of a detective story told in a bakery. 640 by 360, drawn
 * to be cropped by `slice` on a phone.
 */
const INK = "#0b1226";
const NAVY = "#16213e";
const DEEP = "#1e2d52";
const AMBER = "#f59e0b";
const GLOW = "#fcd34d";
const WOOD = "#7c4a2d";
const WOOD_DARK = "#4a2a18";
const STEEL = "#94a3b8";

function Moon({ x = 540, y = 60 }: { x?: number; y?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={34} fill="#fde68a" opacity={0.12} />
      <circle cx={x} cy={y} r={20} fill="#fef3c7" />
      <circle cx={x + 7} cy={y - 4} r={18} fill={NAVY} />
    </g>
  );
}

function Counter() {
  return (
    <>
      <rect width={640} height={360} fill={NAVY} />
      <rect x={40} y={40} width={200} height={170} rx={6} fill={INK} />
      <Moon x={170} y={92} />
      <rect x={40} y={40} width={200} height={170} rx={6} fill="none" stroke={WOOD_DARK} strokeWidth={8} />
      <path d="M140 40V210M40 125H240" stroke={WOOD_DARK} strokeWidth={6} />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={300} y={60 + i * 62} width={300} height={8} fill={WOOD_DARK} />
          {[0, 1, 2, 3, 4].map((j) => (
            <ellipse key={j} cx={330 + j * 56} cy={50 + i * 62} rx={22} ry={11} fill={j % 2 ? "#d97706" : "#b45309"} />
          ))}
        </g>
      ))}
      <circle cx={430} cy={14} r={46} fill={GLOW} opacity={0.18} />
      <path d="M430 0V16" stroke={STEEL} strokeWidth={3} />
      <path d="M414 16H446L438 34H422Z" fill={AMBER} />
      <rect x={0} y={250} width={640} height={110} fill={WOOD} />
      <rect x={0} y={250} width={640} height={12} fill="#a16207" />
      <rect x={0} y={262} width={640} height={98} fill={WOOD_DARK} opacity={0.5} />
      <rect x={470} y={216} width={110} height={34} rx={4} fill="#374151" />
      <circle cx={525} cy={206} r={10} fill={STEEL} />
    </>
  );
}

function Phone() {
  return (
    <>
      <rect width={640} height={360} fill={INK} />
      <circle cx={320} cy={170} r={150} fill={AMBER} opacity={0.08} />
      <rect x={250} y={40} width={140} height={250} rx={22} fill="#0f172a" stroke={STEEL} strokeWidth={5} />
      <rect x={262} y={64} width={116} height={190} rx={8} fill={DEEP} />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
        const h = [18, 42, 28, 60, 34, 50, 22, 40, 16][i];
        return <rect key={i} x={272 + i * 12} y={160 - h / 2} width={7} height={h} rx={3} fill={GLOW} />;
      })}
      <circle cx={320} cy={276} r={7} fill="#475569" />
      <path d="M180 120q-30 50 0 100M150 100q-52 70 0 140M460 120q30 50 0 100M490 100q52 70 0 140" fill="none" stroke={AMBER} strokeWidth={4} strokeLinecap="round" opacity={0.55} />
      <rect x={0} y={300} width={640} height={60} fill={WOOD_DARK} />
    </>
  );
}

function Kitchen() {
  return (
    <>
      <rect width={640} height={360} fill="#1b2a4a" />
      {Array.from({ length: 9 }, (_, r) =>
        Array.from({ length: 16 }, (_, c) => <rect key={`${r}-${c}`} x={c * 40 + 1} y={r * 28 + 1} width={38} height={26} fill={(r + c) % 2 ? "#22325a" : "#1e2d52"} />)
      )}
      <rect x={0} y={20} width={640} height={6} fill={STEEL} />
      {[70, 170, 270, 390, 500].map((x, i) => (
        <g key={x}>
          <path d={`M${x} 26V${60 + (i % 2) * 14}`} stroke={STEEL} strokeWidth={3} />
          <circle cx={x} cy={84 + (i % 2) * 14} r={i % 2 ? 22 : 28} fill="#475569" />
          <circle cx={x} cy={84 + (i % 2) * 14} r={i % 2 ? 15 : 20} fill="#334155" />
        </g>
      ))}
      <rect x={440} y={150} width={170} height={150} rx={10} fill="#334155" />
      <rect x={456} y={170} width={138} height={90} rx={6} fill={INK} />
      <circle cx={525} cy={215} r={30} fill={AMBER} opacity={0.35} />
      <rect x={0} y={280} width={640} height={80} fill="#475569" />
      <rect x={0} y={280} width={640} height={10} fill="#64748b" />
    </>
  );
}

function Desk() {
  return (
    <>
      <rect width={640} height={360} fill={INK} />
      <ellipse cx={320} cy={250} rx={280} ry={90} fill={GLOW} opacity={0.14} />
      <path d="M300 0V40" stroke={STEEL} strokeWidth={3} />
      <path d="M268 40H332L350 76H250Z" fill={AMBER} />
      <rect x={0} y={250} width={640} height={110} fill={WOOD} />
      <rect x={0} y={250} width={640} height={10} fill="#a16207" />
      <rect x={110} y={180} width={190} height={110} rx={4} fill="#f1e5c8" transform="rotate(-4 205 235)" />
      <rect x={340} y={190} width={150} height={100} rx={4} fill="#e2e8f0" transform="rotate(5 415 240)" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M130 ${205 + i * 16}H${240 - (i % 2) * 40}`} stroke="#92793c" strokeWidth={4} strokeLinecap="round" transform="rotate(-4 205 235)" />
      ))}
      <circle cx={560} cy={228} r={22} fill="none" stroke={STEEL} strokeWidth={6} />
      <path d="M576 244L604 276" stroke={STEEL} strokeWidth={7} strokeLinecap="round" />
    </>
  );
}

function BackDoor() {
  return (
    <>
      <rect width={640} height={360} fill="#0f1a33" />
      <Moon x={96} y={64} />
      <rect x={0} y={0} width={190} height={360} fill={INK} />
      <rect x={440} y={0} width={200} height={360} fill={INK} />
      <rect x={230} y={70} width={170} height={230} rx={4} fill={WOOD_DARK} />
      <rect x={246} y={86} width={138} height={198} rx={2} fill={WOOD} />
      <circle cx={366} cy={190} r={7} fill={GLOW} />
      <circle cx={315} cy={46} r={52} fill={GLOW} opacity={0.2} />
      <rect x={298} y={38} width={34} height={22} rx={4} fill={AMBER} />
      <path d="M0 300H640V360H0Z" fill="#1f2937" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={250 + i * 52} y={262 - (i === 1 ? 26 : 0)} width={46} height={i === 1 ? 62 : 38} rx={6} fill="#e2e8f0" />
          <rect x={258 + i * 52} y={272 - (i === 1 ? 26 : 0)} width={30} height={8} rx={2} fill="#94a3b8" />
        </g>
      ))}
    </>
  );
}

function Office() {
  return (
    <>
      <rect width={640} height={360} fill="#1a2440" />
      <rect x={380} y={40} width={200} height={170} fill={INK} />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <rect key={i} x={380} y={46 + i * 21} width={200} height={9} fill={DEEP} />
      ))}
      <Moon x={500} y={96} />
      <rect x={60} y={60} width={120} height={230} rx={4} fill="#475569" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={72} y={74 + i * 72} width={96} height={62} rx={3} fill="#64748b" />
          <rect x={104} y={96 + i * 72} width={32} height={6} rx={2} fill="#cbd5e1" />
        </g>
      ))}
      <rect x={0} y={280} width={640} height={80} fill={WOOD_DARK} />
      <rect x={250} y={214} width={240} height={14} fill={WOOD} />
      <rect x={270} y={228} width={12} height={62} fill={WOOD_DARK} />
      <rect x={458} y={228} width={12} height={62} fill={WOOD_DARK} />
      <circle cx={320} cy={198} r={26} fill={GLOW} opacity={0.2} />
      <path d="M320 168V196M302 196H338L330 214H310Z" stroke={AMBER} strokeWidth={4} fill={AMBER} />
    </>
  );
}

const SCENES: Record<StoryPlace, () => React.ReactElement> = {
  counter: Counter,
  phone: Phone,
  kitchen: Kitchen,
  desk: Desk,
  "back-door": BackDoor,
  office: Office,
};

export function SceneArt({ place, className = "" }: { place: StoryPlace; className?: string }) {
  const Scene = SCENES[place] ?? Counter;
  return (
    <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <Scene />
    </svg>
  );
}
