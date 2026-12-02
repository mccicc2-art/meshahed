import { test } from "node:test";
import assert from "node:assert/strict";
import { WASH_CHOICES, contrastOf, customBg, customThemeId, finishGlow, finishSheen, guardAccent, isLightTheme, isThemeId, normalizeThemeId, parseCustomTheme, pickBg, themeById, themeCss, themeScheme, washCss, type ThemeLook } from "./themes.ts";

/* 🆕 T690 — «صمّم لونك»: المعرّفُ والحارسُ والأرض */

test("custom theme id round-trips and is accepted", () => {
  const id = customThemeId("charcoal", "#5CC8FF");
  assert.match(id, /^custom:[0-9a-f]{6}:[0-9a-f]{6}$/);
  assert.equal(isThemeId(id), true);
  assert.equal(parseCustomTheme(id)?.bg, themeById("charcoal").vars.background.toLowerCase());
  assert.equal(themeById(id).id, id);
  /* أرضُ ثيمٍ ثابتٍ حرفاً تأخذ لوحتَه كما هي */
  assert.equal(themeById(id).vars.surface, themeById("charcoal").vars.surface);
});

test("the first id form (named base) still reads, and normalizes to the new form", () => {
  const old = "custom:daylight:0066ff";
  assert.equal(isThemeId(old), true);
  assert.equal(isLightTheme(old), true);
  assert.match(normalizeThemeId(old), /^custom:[0-9a-f]{6}:[0-9a-f]{6}$/);
  assert.equal(themeById(old).vars.background, themeById("daylight").vars.background);
});

test("T695 — any background: ink, muted and accent all read on it", () => {
  for (let hue = 0; hue < 360; hue += 30) {
    for (const level of [0.03, 0.2, 0.35, 0.5, 0.65, 0.8, 0.97]) {
     for (const sat of [0, 0.42, 0.6]) {
      const bg = customBg(hue, level, sat);
      const t = themeById(customThemeId(bg, "#5cc8ff"));
      const v = t.vars;
      assert.equal(v.background, bg);
      assert.ok(contrastOf(v.foreground, bg) >= 4.5, `fg on ${bg}`);
      assert.ok(contrastOf(v.muted, bg) >= 4.5, `muted on ${bg}`);
      assert.ok(contrastOf(v.accent, bg) >= 4.5, `accent on ${bg}`);
      assert.ok(contrastOf(v["on-accent"], v.accent) >= 4.5, `on-accent on ${v.accent}`);
      assert.equal(themeScheme(t), contrastOf(bg, "#ffffff") >= contrastOf(bg, "#000000") ? "dark" : "light");
     }
    }
  }
});

test("unknown or malformed ids fall back to the default", () => {
  for (const bad of ["custom:ocean:5cc8ff", "custom:loopz:xyz", "custom:loopz:5cc8ff;x", "custom:12345:5cc8ff", "custom:#050505:5cc8ff", "", null, "nope"]) {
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
  for (const base of ["loopz", "charcoal", "daylight", customBg(210, 0.18), customBg(40, 0.55), customBg(300, 0.9)]) {
    for (let i = 0; i < 2000; i++) {
      const hex = "#" + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0");
      const once = guardAccent(hex, base);
      assert.equal(guardAccent(once, base), once, `${hex} on ${base}`);
    }
  }
});

/* 🆕 T708 — اللمسةُ والتدرّج: مقطعٌ ثالثٌ اختياريٌّ في المعرّف */

test("T708 — a plain look writes the same id as before (nothing saved changes)", () => {
  const bg = pickBg(290);
  assert.match(customThemeId(bg, "#42f098"), /^custom:[0-9a-f]{6}:[0-9a-f]{6}$/);
  assert.equal(customThemeId(bg, "#42f098", { finish: "flat", to: "none", from: "bottom" }), customThemeId(bg, "#42f098"));
  const saved = "custom:54175d:5cc8ff";
  assert.equal(normalizeThemeId(saved), saved);
  assert.deepEqual(parseCustomTheme(saved)?.look, { finish: "flat", to: "none", from: "top" });
  assert.equal(themeById(saved).finish, undefined);
  assert.equal(themeById(saved).wash, undefined);
});

test("T708 — every finish × gradient round-trips and stays stable", () => {
  for (const finish of ["flat", "glow", "gloss"] as const) {
    for (const w of WASH_CHOICES) {
      const look: ThemeLook = { finish, ...w };
      const id = customThemeId(pickBg(200), "#ff6fa3", look);
      assert.equal(isThemeId(id), true, id);
      assert.equal(normalizeThemeId(id), id, id);
      assert.deepEqual(parseCustomTheme(id)?.look, look, id);
      const t = themeById(id);
      assert.equal(t.id, id);
      assert.equal(t.finish, finish === "flat" ? undefined : finish);
      assert.equal(!!t.wash, w.to !== "none");
    }
  }
  for (const bad of ["custom:54175d:42f098:x", "custom:54175d:42f098:gkx", "custom:54175d:42f098:gk", "custom:54175d:42f098:", "custom:54175d:42f098:gkt:"]) {
    assert.equal(isThemeId(bad), false, bad);
  }
});

test("T708 — a gradient puts the page on Loopz black or Daylight white, and everything reads on band and base", () => {
  for (let hue = 0; hue < 360; hue += 30) {
    for (const to of ["black", "white"] as const) {
      for (const from of ["top", "bottom"] as const) {
        const t = themeById(customThemeId(pickBg(hue), "#5cc8ff", { finish: "glow", to, from }));
        const v = t.vars;
        assert.equal(v.background, themeById(to === "black" ? "loopz" : "daylight").vars.background);
        assert.equal(themeScheme(t), to === "black" ? "dark" : "light");
        assert.ok(contrastOf(v.accent, v.background) >= 4.5, `accent on base ${hue} ${to}`);
        assert.ok(contrastOf(v.foreground, t.wash!.band) >= 4.5, `ink on band ${hue} ${to}`);
        assert.equal(t.wash!.from, from);
        assert.match(washCss(t)!, from === "top" ? /^linear-gradient\(to bottom, #[0-9a-f]{6} 0%, rgba\(/ : /^linear-gradient\(to top, /);
      }
    }
  }
});

test("T708 — finish and gradient reach the page CSS, and a plain theme resets them", () => {
  const made = themeById(customThemeId(pickBg(120), "#ffd400", { finish: "gloss", to: "black", from: "top" }));
  const css = themeCss(made);
  assert.match(css, /--finish-sheen:linear-gradient/);
  assert.match(css, /--finish-glow:none/);
  assert.match(css, /--wash:linear-gradient/);
  assert.match(css, /--body-bg:transparent/);
  assert.equal(finishSheen(made) !== null, true);
  assert.equal(finishGlow(made), null);
  const plain = themeCss(themeById("loopz"));
  assert.match(plain, /--wash:none;--body-bg:var\(--background\)/);
  assert.match(plain, /--finish-glow:none;--finish-sheen:none/);
});

test("T708 — the single background bar gives a dark tinted ground that white reads on", () => {
  for (let hue = 0; hue < 360; hue += 15) {
    const bg = pickBg(hue);
    assert.ok(contrastOf("#ffffff", bg) >= 7, bg);
    assert.equal(themeScheme(themeById(customThemeId(bg, "#5cc8ff"))), "dark");
  }
});
