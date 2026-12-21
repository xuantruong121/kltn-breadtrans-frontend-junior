import React from "react";
import type { SpeakerId, StoryPlace } from "@/lib/api/services/story.service";
import { SceneArt } from "../art/SceneArt";
import { Portrait } from "../art/Portrait";

/**
 * The stage of a scene: the backdrop at full size, the speaker standing in it,
 * the dialogue laid over its lower edge (from `sm` up; on a phone it sits
 * under the picture). `tall` is the telling of a line; the question beat
 * lowers the stage to leave room for the choices.
 */
export function Stage({
  place,
  speaker,
  tall,
  caption,
  children,
}: {
  place: StoryPlace;
  speaker: SpeakerId;
  tall: boolean;
  caption?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-xl bg-slate-950">
      <div className={`relative ${tall ? "h-56 sm:h-[27rem]" : "h-40 sm:h-64"} transition-[height] duration-300`}>
        <SceneArt place={place} className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-slate-950/30" aria-hidden="true" />
        {/* The narrator only stands in the scene while he is talking. With the dialogue laid over the lower
            half, the speaker is raised so the face stays in view; the shoulders go behind the box. */}
        {(tall || speaker !== "narrator") && (
          <Portrait
            speaker={speaker}
            className={`absolute right-[6%] w-auto drop-shadow-[0_8px_16px_rgba(0,0,0,0.6)] sm:right-[10%] ${
              tall ? "bottom-0 h-[92%] sm:bottom-auto sm:top-[5%] sm:h-[50%]" : "bottom-0 h-[92%]"
            }`}
          />
        )}
        {caption && <p className="absolute left-3 top-3 rounded bg-black/60 px-2.5 py-1 text-sm font-semibold text-white sm:left-4 sm:top-4">{caption}</p>}
      </div>
      {children && (
        <div className="relative z-10 border-t border-slate-700 bg-slate-950/95 p-4 sm:absolute sm:inset-x-5 sm:bottom-4 sm:rounded-xl sm:border sm:bg-slate-950/90 sm:p-5 sm:backdrop-blur">{children}</div>
      )}
    </div>
  );
}
