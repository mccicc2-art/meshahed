import { test } from "node:test";
import assert from "node:assert/strict";
import { contrastOf, customThemeId, guardAccent, isLightTheme, isThemeId, parseCustomTheme, themeById, themeScheme } from "./themes.ts";

/* 🆕 T690 — «صمّم لونك»: المعرّفُ والحارسُ والأرض */

test("custom theme id round-trips and is accepted", () => {
  const id = customThemeId("charcoal", "#5CC8FF");
  assert.match(id, /^custom:charcoal:[0-9a-f]{6}$/);
  assert.equal(isThemeId(id), true);
  assert.deepEqual(parseCustomTheme(id)?.base, "charcoal");
  assert.equal(themeById(id).id, id);
  assert.equal(themeById(id).vars.background, themeById("charcoal").vars.background);
});

test("unknown or malformed ids fall back to the default", () => {
  for (const bad of ["custom:ocean:5cc8ff", "custom:loopz:xyz", "custom:loopz:5cc8ff;x", "", null, "nope"]) {
    assert.equal(isThemeId(bad), false);
    assert.equal(themeById(bad as string).id, "loopz");
  }
  assert.equal(isThemeId("daylight"), true);
});

test("the accent always reads on its base (contrast >= 4.5)", () => {
  for (const base of ["loopz", "charcoal", "daylight"] as const) {
    for (const c of ["#000000", "#1a1a1a", "#ffffff", "#ffd400", "#0000ff", "#7a00ff", "#ff00aa", "#888888"]) {
      const g = guardAccent(c, base);
      assert.ok(contrastOf(g, themeById(base).vars.background) >= 4.5, `${c} on ${base} → ${g}`);
    }
  }
});

test("success green and error red are pushed out of reach", () => {
  const hue = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return 0;
    const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return h * 60;
  };
  const green = hue(guardAccent("#22c55e", "loopz"));
  assert.ok(green <= 125 || green >= 157, `green hue ${green}`);
  const red = hue(guardAccent("#ef4444", "loopz"));
  assert.ok(red <= 349 && red >= 11, `red hue ${red}`);
});

test("a colour made on daylight is a light theme", () => {
  const id = customThemeId("daylight", "#0066ff");
  assert.equal(themeScheme(themeById(id)), "light");
  assert.equal(isLightTheme(id), true);
  assert.equal(isLightTheme(customThemeId("loopz", "#0066ff")), false);
  assert.equal(isLightTheme("daylight"), true);
});

test("text on the accent picks the readable ink", () => {
  const t = themeById(customThemeId("loopz", "#ffd400"));
  assert.ok(contrastOf(t.vars["on-accent"], t.vars.accent) >= 4.5);
});

test("the guard is idempotent (app, server and device may each run it)", () => {
  for (const base of ["loopz", "charcoal", "daylight"] as const) {
    for (let i = 0; i < 4000; i++) {
      const hex = "#" + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0");
      const once = guardAccent(hex, base);
      assert.equal(guardAccent(once, base), once, `${hex} on ${base}`);
    }
  }
});
