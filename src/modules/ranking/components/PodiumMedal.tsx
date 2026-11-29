/**
 * The medal on a podium place (owner 2026-11-29): gold, silver or bronze, on a
 * ribbon, at the corner of the learner's picture. Decorative: the place is
 * written in words on the plinth under the learner.
 *
 * Shape: Phosphor Icons "Medal", the same one `LevelMedalIcon` draws for the
 * learner's level, https://phosphoricons.com, MIT License, Copyright (c) 2023
 * Phosphor Icons.
 */
import { podiumStyle, type PodiumPlace } from "../rankingLogic";

export function PodiumMedal({ place, className = "" }: { place: PodiumPlace; className?: string }) {
  const style = podiumStyle(place);
  return (
    <span
      data-podium-medal={place}
      aria-hidden="true"
      className={`flex items-center justify-center rounded-full bg-white p-0.5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700 ${className}`}
      style={{ width: style.medalSize, height: style.medalSize }}
    >
      <svg viewBox="0 0 256 256" className="h-full w-full" focusable="false">
        <path
          className={style.medalFill}
          d="M216,96A88,88,0,1,0,72,163.83V240a8,8,0,0,0,11.58,7.16L128,225l44.43,22.21A8.07,8.07,0,0,0,176,248a8,8,0,0,0,8-8V163.83A87.85,87.85,0,0,0,216,96ZM56,96a72,72,0,1,1,72,72A72.08,72.08,0,0,1,56,96Zm16,0a56,56,0,1,1,56,56A56.06,56.06,0,0,1,72,96Z"
        />
      </svg>
    </span>
  );
}

export default PodiumMedal;
