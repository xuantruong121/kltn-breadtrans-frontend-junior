"use client";

import { useEffect, useState } from "react";
import { keyboardOpen, visibleBox, type VisibleBox } from "./visibleViewport";

/**
 * For a full-screen game that is typed in: the box of what is visible (put it
 * on the `fixed` root, so the keyboard never covers the playing field), and
 * while the game is up the page behind is painted the game's colour and does
 * not scroll. Without the paint, iOS shows the light page between the game
 * and the keyboard bar.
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
    const before = { html: html.style.backgroundColor, body: body.style.backgroundColor, overflow: body.style.overflow };
    html.style.backgroundColor = color;
    body.style.backgroundColor = color;
    body.style.overflow = "hidden";
    const themes = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const colors = themes.map((meta) => meta.content);
    for (const meta of themes) meta.content = color;
    return () => {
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
