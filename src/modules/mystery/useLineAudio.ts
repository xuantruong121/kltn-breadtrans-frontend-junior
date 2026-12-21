"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SpeakerId } from "@/lib/api/services/story.service";
import { audioUrl, speakerVoice } from "./mysteryLogic";

type Line = { id: string; speaker: SpeakerId; text: string };

/** What a scene needs to read a line aloud and to show which one is being read. */
export type LineAudio = { play: (caseId: string, line: Line) => void; playing: string | null };

/**
 * Reads a line of the case aloud. A recorded file (public/story/<case>/<line>.mp3)
 * comes first; when there is none, or the browser refuses it, the browser's own
 * English voice reads the text, each speaker at their own pitch and pace.
 */
export function useLineAudio() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  const stop = useCallback(() => {
    const a = audioRef.current;
    audioRef.current = null;
    if (a) {
      a.onended = null;
      a.onerror = null;
      a.pause();
    }
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setPlaying(null);
  }, []);

  const play = useCallback(
    (caseId: string, line: Line) => {
      stop();
      setPlaying(line.id);
      let spoke = false;
      const speak = () => {
        if (spoke) return;
        spoke = true;
        const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
        if (!synth) return setPlaying(null);
        const u = new SpeechSynthesisUtterance(line.text);
        const v = speakerVoice(line.speaker);
        u.lang = "en-US";
        u.pitch = v.pitch;
        u.rate = v.rate;
        const english = synth.getVoices().find((x) => x.lang.toLowerCase().startsWith("en"));
        if (english) u.voice = english;
        u.onend = () => setPlaying((p) => (p === line.id ? null : p));
        u.onerror = u.onend;
        synth.speak(u);
      };
      const audio = new Audio(audioUrl(caseId, line.id));
      audioRef.current = audio;
      audio.onended = () => setPlaying((p) => (p === line.id ? null : p));
      audio.onerror = speak;
      // A line replaced by the next one has its play() cancelled; only the line still current may fall back.
      audio.play().catch(() => {
        if (audioRef.current === audio) speak();
      });
    },
    [stop]
  );

  useEffect(() => stop, [stop]);

  return { play, stop, playing };
}
