import { strict as assert } from "node:assert";
import fs from "node:fs";
import test from "node:test";

const root = new URL("../../", import.meta.url);
const read = (relativePath: string) =>
  fs.readFileSync(new URL(relativePath, root), "utf8");

test("Account Hub exposes the canonical learning-progress tab and dropdown target", () => {
  const accountHub = read("components/profile/AccountHub.tsx");
  const header = read("components/navigation/AppHeader.tsx");

  assert.match(accountHub, /learning-progress/);
  assert.match(accountHub, /Tiến độ học tập/);
  assert.match(header, /\/hub\?tab=learning-progress/);
});

test("skill navigation uses canonical home routes and practice is not a hub CTA", () => {
  const nav = read("components/navigation/navUtils.ts");
  const header = read("components/navigation/AppHeader.tsx");

  for (const route of ["/listening", "/speaking", "/reading", "/writing"]) {
    assert.match(nav, new RegExp(`href: [\"']${route.replace("/", "\\/")}`));
    assert.match(header, new RegExp(`href: [\"']${route.replace("/", "\\/")}`));
  }
  assert.doesNotMatch(nav, /href: ["']\/practice["']/);
});

test("Reading micro-skill telemetry remains internal and is not rendered in Account Hub", () => {
  const progressTab = read("components/profile/LearningProgressTab.tsx");
  const readingHome = read("app/(student)/reading/page.tsx");
  const mistakesPage = read("app/(student)/reading/mistakes/page.tsx");
  const notebook = read("components/mistakes/MistakeNotebook.tsx");
  const nextConfig = read("../next.config.ts");

  assert.doesNotMatch(progressTab, /Theo dõi kỹ năng con/);
  assert.doesNotMatch(progressTab, /readingService\.getTracking/);
  assert.doesNotMatch(progressTab, /href="\/reading\/mistakes"/);
  // Reading mistakes moved into the notebook of all skills; the old address forwards there.
  assert.match(mistakesPage, /router\.replace\("\/mistakes\?skill=reading"\)/);
  assert.doesNotMatch(notebook, /readingService\.getTracking/);
  assert.doesNotMatch(nextConfig, /practice\/reading\/mistakes/);
  // The only rewrite is the /api proxy to the backend (owner 2026-11-14), never a page alias.
  assert.doesNotMatch(nextConfig, /source: ["'`]\/(?!api\/)[^"'`]*["'`],\s*destination: [`"'][^`"']*(?:reading|practice)/);
  assert.doesNotMatch(readingHome, /Theo dõi tiến bộ theo kỹ năng con/);
});

test("canonical skill homes own their implementations and obsolete aliases are absent", () => {
  for (const route of ["listening", "speaking", "reading", "writing"]) {
    assert.equal(fs.existsSync(new URL(`app/(student)/${route}/page.tsx`, root)), true);
    assert.equal(fs.existsSync(new URL(`app/(student)/practice/${route}/page.tsx`, root)), false);
  }
  assert.equal(fs.existsSync(new URL("app/(student)/practice/page.tsx", root)), false);
  assert.equal(fs.existsSync(new URL("app/(student)/practice/reading/mistakes/page.tsx", root)), false);
});

test("Account Hub exposes only canonical tab keys after alias cleanup", () => {
  const accountHub = read("components/profile/AccountHub.tsx");
  for (const legacyTab of ["profile:", "plan:", "plans:", "quotas:", "password:", "device:", "notification:", "notifications:", "inventory:", "progress:"]) {
    assert.doesNotMatch(accountHub, new RegExp(`\\b${legacyTab}`));
  }
  for (const canonicalTab of ["account-profile", "account-plan", "account-password", "account-device", "account-install", "account-inventory", "learning-progress", "diagnostic-result"]) {
    assert.match(accountHub, new RegExp(canonicalTab));
  }
});

test("Dashboard keeps missions visible without rendering the adaptive planner card", () => {
  const dashboard = read("app/(student)/dashboard/page.tsx");

  assert.match(dashboard, /Nhiệm vụ hôm nay/);
  assert.doesNotMatch(dashboard, /<DailyPracticeCard/);
  assert.doesNotMatch(dashboard, /Hôm nay nên luyện gì/);
});
