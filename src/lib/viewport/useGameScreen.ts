"use client";

import { useEffect, useState } from "react";
import { keyboardOpen, visibleBox, type VisibleBox } from "./visibleViewport";

/**
 * For a full-screen game that is typed in: the box of what is visible. The
 * game keeps a `fixed inset-0` backdrop and puts its playing field in this box,
 * so the keyboard never covers the field. While the game is up the page behind
 * is painted the game's colour and does not scroll: Safari shows what is under
 * its floating bars, and the page wrappers there are painted with
 * `--background`, which is light (owner 2026-12-02: a white strip above the
 * keyboard even with the body painted).
 */
export function useGameScreen(color: string): VisibleBox | null {
  const [box, setBox] = useState<VisibleBox | null>(null);

  useEffect(() => {
    const visual = window.visualViewport;
    if (!visual) return;
    let frame = 0;
    const measure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const next = visibleBox(visual);
        setBox((was) => (was && next && was.top === next.top && was.height === next.height ? was : next));
      });
    };
    measure();
    visual.addEventListener("resize", measure);
    visual.addEventListener("scroll", measure);
    return () => {
      window.cancelAnimationFrame(frame);
      visual.removeEventListener("resize", measure);
      visual.removeEventListener("scroll", measure);
    };
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    const { body } = document;
    const before = {
      html: html.style.backgroundColor,
      body: body.style.backgroundColor,
      overflow: body.style.overflow,
      token: html.style.getPropertyValue("--background"),
    };
    html.style.setProperty("--background", color);
    html.style.backgroundColor = color;
    body.style.backgroundColor = color;
    body.style.overflow = "hidden";
    const themes = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const colors = themes.map((meta) => meta.content);
    for (const meta of themes) meta.content = color;
    return () => {
      if (before.token) html.style.setProperty("--background", before.token);
      else html.style.removeProperty("--background");
      html.style.backgroundColor = before.html;
      body.style.backgroundColor = before.body;
      body.style.overflow = before.overflow;
      themes.forEach((meta, i) => (meta.content = colors[i]));
    };
  }, [color]);

  return box;
}

/**
 * Call from a tap on a typing box. iOS leaves a box focused by code with a
 * caret and no keyboard, and tapping it again does nothing; giving up the
 * focus and taking it back inside the tap opens the keyboard.
 */
export function reopenKeyboard(input: HTMLInputElement | null): void {
  if (!input || document.activeElement !== input) return;
  const visual = window.visualViewport;
  if (visual && keyboardOpen(window.innerHeight, visual.height)) return;
  if (!window.matchMedia("(pointer: coarse)").matches) return;
  input.blur();
  input.focus({ preventScroll: true });
}
