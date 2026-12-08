import React, { forwardRef, useCallback, useImperativeHandle, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { DISNEY_ORIGIN } from "@/core/disney";
import { DESKTOP_UA } from "../netflix/bridge";
import { fromHost } from "../fromHost";

/**
 * ====== 🆕 جسرُ Disney+ — متصفّحُ التطبيق على موقع Disney+ نفسِه (المهمّة ٦٥٤، الفحص S0 في ٣٠ نوفمبر) ======
 *
 * 🔑 **كلمةُ المرور لا تمرّ من هنا**: العضوُ يكتبها في صفحة Disney، والسكربتُ المحقون لا يلمس نموذجاً ولا يقرأ حقلاً.
 * 🔑 **لا طلبَ ولا رمز**: طلباتُ الموقع لبياناته تجري خارج الصفحة (قيس S0: لا تظهر في سجلّ الشبكة)، فلا نطلب شيئاً بأنفسنا. الصفحةُ
 * نفسُها تنتقل إلى الرئيسيّة وإلى صفحة كلِّ عمل (`history.pushState` + `popstate` — بلا إعادة تحميل، مقيس) فيرسم الموقعُ ما يرسمه
 * للعضو، ويقرأ السكربتُ **حالَ الصفحة المرسومة** (خصائص React للعناصر الظاهرة) ويقلّمها قبل أن تغادر: أسماءٌ وأرقامٌ ونسبٌ ومعرّفاتُ
 * أعمال. معرّفُ التخصيص (`pid`) يُفكّ داخل الصفحة لمعرّفات الأعمال وحدَها ولا يغادرها. والتحليلُ في `core/disney.ts` (مختبَر).
 * ⚖️ الصفوفُ تُرسم حين تظهر في الشاشة — فالصفحةُ المخفيّة بحجم شاشة جوّالٍ خارج حدود العرض (لا ٢×٢ كالمنصّات الأخرى)، وتُمرَّر
 * حتى يُرسم الصفّ المطلوب. ⚠️ لم يُقَس شيءٌ من هذا داخل متصفّح الجوّال بعد.
 *
 * حالُ الصفحة: `signed-out` (صفحةُ الدخول أو الترحيب) · `gate` («مَن يشاهد؟») · `ready` (داخلٌ بملفّ) · `wait` (تُحمَّل).
 */
export const DISNEY_HOME = `${DISNEY_ORIGIN}/`;

export type DisReady = { profileId: string; name: string };
export type DisPageState = "signed-out" | "gate" | "ready" | "wait";
/** ما رآه السكربت: أعدادٌ وأعلام (صفحةٌ مرسومة · زرُّ دخول · «مَن يشاهد؟») */
export type DisSeen = { pg: number; b: number; k: number };
export type DisData = Record<string, unknown>;

export function disneyBootScript(): string {
  return `(function () {
  if (window.__lzDis) return true;
  var post = function (m) { try { window.ReactNativeWebView.postMessage(JSON.stringify(m)); } catch (e) {} };
  /* 🆕 هويّةُ المستند: أندرويد يقول «بدأ التحميل» عند \`pushState\` أيضاً، فلا يُعرف الانتقالُ الكامل إلّا بمستندٍ جديد (المراجعة، البند ١) */
  post({ t: "doc", doc: String(Date.now()) + Math.random().toString(36).slice(2, 8) });
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var until = async function (fn, ms) { var t0 = Date.now(); while (Date.now() - t0 < ms) { var v = fn(); if (v) return v; await wait(300); } return null; };
  var fiberOf = function (el) { for (var k in el) if (k.indexOf("__reactFiber") === 0) return el[k]; return null; };
  /* الصفحةُ كما يحملها الموقع: أوّلُ أبٍ في شجرة React معه \`page.containers\` */
  var findPage = function () {
    var els = [].slice.call(document.querySelectorAll("[data-testid=set-item-tile],[data-testid=set],main button,main")).slice(0, 8);
    for (var i = 0; i < els.length; i++) {
      var f = fiberOf(els[i]);
      for (var d = 0; f && d < 90; d++) {
        var p = f.memoizedProps;
        if (p && p.page && p.page.containers) return p.page;
        if (p && p.value && p.value.page && p.value.page.containers) return p.value.page;
        f = f.return;
      }
    }
    return null;
  };
  var propOf = function (el, key, depth) { var f = fiberOf(el); for (var d = 0; f && d < depth; d++) { var p = f.memoizedProps; if (p && p[key] && typeof p[key] === "object") return p[key]; f = f.return; } return null; };
  var lang = function () { var m = /^\\/([a-z]{2}-[a-z]{2})(\\/|$)/i.exec(location.pathname); return m ? m[1] : null; };
  var go = function (path) { if (location.pathname === path) return; history.pushState({}, "", path); dispatchEvent(new PopStateEvent("popstate", { state: {} })); };
  var ids = function (pid) { try { return atob(String(pid)).split("::").filter(function (x) { return UUID.test(x); }); } catch (e) { return []; } };
  var REWATCH = /إعادة مشاهدة|إعادة المشاهدة|watch again|rewatch/i;
  /* «مَن يشاهد؟» بنصّها — المسارُ وحدَه لا يكفي: \`/profiles\` يعود بالداخل إلى الرئيسيّة بلا سؤال (قياسُ ٣٠ نوفمبر) */
  var pickText = function () { var b = document.body ? (document.body.innerText || "").slice(0, 2500) : ""; return /مَن يشاهد|من يشاهد|who.?s watching|who is watching/i.test(b); };
  var picking = function () { return pickText() || /select-profile|\\/profiles?(\\/|$)/i.test(location.pathname); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var loginBtn = function () {
    var els = document.querySelectorAll("button, a, [role=button]");
    for (var i = 0; i < els.length; i++) { var t = (els[i].textContent || "").trim(); if (t.length <= 24 && /^(تسجيل الدخول|log in|sign in)$/i.test(t) && els[i].offsetParent !== null) return 1; }
    return 0;
  };
  /* ===== الرئيسيّة: «متابعة المشاهدة» و«إعادة مشاهدة» ===== */
  var setFor = function (cid) {
    var sets = document.querySelectorAll("[data-testid=set]");
    for (var i = 0; i < sets.length; i++) { var c = propOf(sets[i], "container", 12); if (c && c.id === cid) return sets[i]; }
    return null;
  };
  var reveal = async function (cid) {
    window.scrollTo(0, 0);
    for (var step = 0; step < 45; step++) {
      var s = setFor(cid);
      if (s) { s.scrollIntoView({ block: "center" }); var ok = await until(function () { return s.querySelector("a") ? 1 : 0; }, 5000); await wait(600); return ok ? setFor(cid) || s : null; }
      window.scrollBy(0, 600);
      await wait(350);
    }
    return null;
  };
  /* اللغةُ في المسار (\`/ar-ar/\`) — قد تتأخّر لحظةً بعد التوجيه: انتظارٌ ثمّ «لم تُقرأ»، لا «خرجت» (المراجعة، البند ٤) */
  var langSoon = function () { return until(lang, 10000); };
  var readHome = async function () {
    var L = await langSoon();
    if (!L) return { status: 0 };
    go("/" + L + "/home");
    var page = await until(function () { var p = findPage(); return p && /\\/home\\/?$/.test(location.pathname) && p.containers && p.containers.length > 2 ? p : null; }, 20000);
    if (!page) return { status: 0 };
    var cs = page.containers || [];
    var cwC = cs.filter(function (c) { return c && c.style && c.style.name === "continue_watching"; })[0];
    var rwC = cs.filter(function (c) { return c && c.visuals && REWATCH.test(String(c.visuals.name || "")); })[0];
    var out = { kind: "home", cw: [], rewatch: [], rewatchTitles: {}, hasCw: false, hasRewatch: false };
    if (cwC) {
      var s1 = await reveal(cwC.id);
      if (s1) {
        var as = s1.querySelectorAll("a");
        for (var i = 0; i < as.length; i++) {
          var it = propOf(as[i], "item", 15);
          if (!it || !it.id) continue;
          out.cw.push({ playId: it.id, title: it.title, episodeTitle: it.metadata && it.metadata.episodeTitle, progress: it.progress && it.progress.value, ids: ids(it.pid).filter(function (x) { return x !== it.id; }).slice(-4) });
        }
        out.hasCw = out.cw.length > 0;
      }
    }
    if (rwC) {
      var s2 = await reveal(rwC.id);
      if (s2) {
        var rs = s2.querySelectorAll("a[href*='/browse/entity-']");
        for (var j = 0; j < rs.length; j++) {
          var m = /entity-([0-9a-f-]{36})/i.exec(rs[j].getAttribute("href") || "");
          if (!m) continue;
          out.rewatch.push(m[1]);
          /* T771 — اسمُ البطاقة احتياطاً: إن لم تُقرأ صفحةُ العمل في مزامناتٍ متتالية سُئل عنه باسمه بدل أن يضيع */
          var ri = propOf(rs[j], "item", 15);
          /* aria-label لا يُؤخذ: يحمل نصوصاً زائدة («…، اختر للتفاصيل») فيُسأل باسمٍ خاطئ. ولا يُؤخذ اسمٌ إلّا من عنصرٍ يحمل معرّفَ هذه
             البطاقة نفسها (لا اسمَ الصفّ من غلافٍ أعلى)، ولا اسمَ مسلسل («s1e3» في وصفه): السؤالُ «شاهدته؟» للأفلام وحدها */
          var rj = "";
          try { rj = ri ? JSON.stringify(ri) : ""; } catch (e) { rj = ""; }
          var rt = rj.indexOf(m[1]) >= 0 ? ri.title || (ri.visuals && ri.visuals.title) : null;
          if (typeof rt === "string" && rt.trim() && !REWATCH.test(rt) && !/ - s\\d{1,4}e\\d{1,5}\\b|"series"/i.test(rj)) out.rewatchTitles[m[1]] = rt.trim();
        }
        out.hasRewatch = out.rewatch.length > 0;
      }
    }
    window.scrollTo(0, 0);
    return { status: 200, body: out };
  };
  /* ===== صفحةُ العمل ===== */
  var progOf = function (id) {
    var el = document.querySelector('[data-item-id="' + id + '"]');
    var p = el && (el.querySelector("progress") || (el.closest("[data-testid=set-item-tile]") || el).querySelector("progress"));
    return p ? Number(p.value) : null;
  };
  var readEntity = async function (id, w) {
    var L = await langSoon();
    if (!L) return { status: 0 };
    if (!UUID.test(id)) return { status: 400 };
    go("/" + L + "/browse/entity-" + id);
    /* T771 — المحاولةُ الثانية تنتظر الصفحةَ أطول (\`w\`) */
    var page = await until(function () { var p = findPage(); return p && p.deeplinkId === "entity-" + id ? p : null; }, w || 15000);
    if (!page) return { status: /not.?found|cannot be found/i.test(document.title + " " + ((document.body && document.body.innerText) || "").slice(0, 300)) ? 404 : 0 };
    var epC = (page.containers || []).filter(function (c) { return c && c.type === "episodes"; })[0];
    if (epC) { await until(function () { return document.querySelector("[data-testid=set-item-tile]"); }, 6000); await wait(800); }
    var a0 = (page.actions || [])[0] || {};
    var v = page.visuals || {};
    var ms = v.metastringParts || {};
    var us = (page.personalization && page.personalization.userState) || {};
    var out = {
      kind: "entity",
      id: id,
      title: v.title,
      internalTitle: String(a0.internalTitle || "").replace(/ - mediaId:.*$/, ""),
      year: ms.releaseYearRange && ms.releaseYearRange.startYear,
      option: a0.options && a0.options[0] && a0.options[0].type,
      progress: us.progress && us.progress.progressPercentage,
      series: !!epC,
      seasons: [],
      episodes: []
    };
    if (epC) {
      (epC.seasons || []).forEach(function (s, i) {
        var n = /(\\d+)/.exec(String((s.visuals && s.visuals.name) || ""));
        var count = (s.pagination && s.pagination.totalCount) || (s.items || []).length;
        out.seasons.push({ n: n ? Number(n[1]) : i + 1, count: count });
        (s.items || []).forEach(function (it) {
          var iv = it.visuals || {};
          out.episodes.push({ id: it.id, s: iv.seasonNumber, e: iv.episodeNumber, progress: progOf(it.id) });
        });
      });
    }
    return { status: 200, body: out };
  };
  /* ===== 🆕 T851 — «قائمتي» (\`/browse/watchlist\`، مقيسةٌ ٨ ديسمبر بمسلسلٍ وفيلمٍ أُضيفا للقياس ثمّ حُذفا) =====
     الصفحةُ (\`deeplinkId: "watchlist"\`) شبكةٌ واحدةٌ عددُها كلُّه في \`pagination.totalCount\`، وبطاقاتُها روابطُ إلى صفحات الأعمال
     (\`/browse/entity-<id>\`) لا اسمَ فيها ولا نوع — فتُجمع المعرّفاتُ وحدها هنا، وتُقرأ صفحةُ كلِّ عملٍ جديدٍ بقارئها (\`readEntity\`).
     والبطاقاتُ تُرسم حين تظهر: تُمرَّر الصفحةُ حتى يبلغ العددُ تمامَه أو تقف */
  var readWatchlist = async function () {
    var L = await langSoon();
    if (!L) return { status: 0 };
    go("/" + L + "/browse/watchlist");
    /* القائمةُ الفارغةُ بلا شبكةٍ ولا بطاقة (\`containers: []\`) — فتُطلب الصفحةُ من أيِّ عنصرٍ داخل \`main\` لا من البطاقات وحدها (مقيس) */
    var findWl = function () {
      var p0 = findPage(); if (p0 && p0.deeplinkId === "watchlist") return p0;
      var els = [].slice.call(document.querySelectorAll("main *")).slice(0, 60);
      for (var i = 0; i < els.length; i++) {
        var f = fiberOf(els[i]);
        for (var d = 0; f && d < 90; d++) {
          var q = f.memoizedProps;
          var pg = (q && q.page) || (q && q.value && q.value.page);
          if (pg && pg.deeplinkId === "watchlist") return pg;
          f = f.return;
        }
      }
      return null;
    };
    var page = await until(findWl, 12000);
    if (!page || !Array.isArray(page.containers)) return { status: 0 };
    /* قائمةٌ فارغة: الصفحةُ بلا حاوية (مقيس) — العددُ صفرٌ صريح */
    if (!page.containers.length) return { status: 200, body: { kind: "watchlist", ids: [], total: 0 } };
    var c0 = page.containers[0] || {};
    var tc = c0.pagination && c0.pagination.totalCount;
    /* عددٌ غائب ⇒ \`null\`: لا يُعرف إن قُرئت كلُّها، فتُحسب ناقصة (لا يُخرج بها شيء — المراجعةُ المستقلّة) */
    var total = typeof tc === "number" ? tc : null;
    var grid = null;
    var collect = function () {
      var out = [], seen = {};
      /* بطاقاتُ الشبكة نفسِها إن عُرفت حاويتُها، لا كلُّ رابطٍ في الصفحة (رفٌّ آخر يُدخل أعمالاً ليست في القائمة) */
      grid = setFor(c0.id);
      var box = grid || document.querySelector("main");
      var as = box ? box.querySelectorAll("a[href*='/browse/entity-']") : [];
      for (var i = 0; i < as.length; i++) {
        var m = /entity-([0-9a-f-]{36})/i.exec(as[i].getAttribute("href") || "");
        if (m && !seen[m[1]]) { seen[m[1]] = 1; out.push(m[1]); }
      }
      return out;
    };
    if (total !== 0) await until(function () { return collect().length ? 1 : 0; }, 5000);
    var got = collect(), still = 0;
    window.scrollTo(0, 0);
    /* حدٌّ بالوقت أيضاً (≈ ١٥ ثانية) — القراءةُ كلُّها دون مهلة الطلب في التطبيق */
    for (var step = 0; step < 30 && (total == null || got.length < total) && still < 4; step++) {
      window.scrollBy(0, 900);
      await wait(450);
      var n = collect();
      still = n.length > got.length ? 0 : still + 1;
      got = n;
    }
    window.scrollTo(0, 0);
    /* الشبكةُ لم تُعرف فجُمع من الصفحة كلِّها ⇒ لا يُقبل إلّا عددٌ يطابق العددَ المعلن تماماً — وإلّا «لم تُقرأ» (رفٌّ آخر في الصفحة
       يُدخل أعمالاً ليست في القائمة — المراجعةُ المستقلّة) */
    if (!grid && (total == null || got.length !== total)) return { status: 0 };
    return { status: 200, body: { kind: "watchlist", ids: got, total: total } };
  };
  var busy = Promise.resolve();
  window.__lzDis = {
    /* 🆕 زرُّ الدخول في الصفحة نفسِها — يضغطه لوبز ليفتح صفحةَ الدخول مباشرةً (أحمد ٣٠ نوفمبر: «المفترض يفتح مباشرة صفحة تسجيل الدخول») */
    signin: function (path) {
      var HOST_RE = /(^|\\.)disneyplus\\.com$/i;
      /* حراسةٌ (مراجعةُ الوكيل الثاني): الصفحةُ نفسُها ما زالت معروضة، ولا نافذةَ دخولٍ مفتوحة، ولا حقلَ يُكتب فيه، ولا زرَّ إرسالٍ في نموذج —
         فلا يُضغط شيءٌ فوق ما يكتبه العضو */
      if (path && location.pathname.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "id") !== path) return 0;
      if (HOST_RE.test(location.host) === false || /identity|login|password|signin|auth/i.test(location.pathname)) return 0;
      /* 🆕 T665 — نافذةُ «إعدادات الخصوصية» تحجب زرَّ الدخول (تسجيلُ أحمد ٣٠ نوفمبر: \`pressed why=no\` فبقي على الترحيب): «رفض الكل» عنه
         (أحمد «١ب») — لا يُمنح Disney تتبّعٌ اختياريّ، وكوكياتُ الدخول ضروريّةٌ لا يشملها السؤال. ثمّ يُعاد الضغطُ بعد لحظة (٢) */
      try {
        var rj = document.querySelector("#onetrust-reject-all-handler, .ot-pc-refuse-all-handler");
        if (!rj || rj.offsetParent === null) {
          var bs = document.querySelectorAll("[role=dialog] button, [aria-modal=true] button, #onetrust-consent-sdk button");
          rj = null;
          for (var q = 0; q < bs.length && !rj; q++) { var bt = (bs[q].textContent || "").trim(); if (/^(رفض الكل|reject all)$/i.test(bt) && bs[q].offsetParent !== null) rj = bs[q]; }
        }
        if (rj) { rj.click(); return 2; }
      } catch (e) {}
      if (document.querySelector("[aria-modal=true],[role=dialog]")) return 0;
      var ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA|IFRAME|SELECT)$/.test(ae.tagName)) return 0;
      var els = document.querySelectorAll("button, a, [role=button]");
      for (var i = 0; i < els.length; i++) {
        var t = (els[i].textContent || "").trim();
        if (t.length > 24 || !/^(تسجيل الدخول|log in|sign in)$/i.test(t) || els[i].offsetParent === null) continue;
        if (els[i].closest("form") || els[i].getAttribute("type") === "submit") continue;
        els[i].click();
        return 1;
      }
      return 0;
    },
    /* 🆕 T660 — «غيّر الملف»: صفحةُ «مَن يشاهد؟» نفسُها داخل الموقع — رابطُها إن وُجد في الصفحة، وإلّا مسارُها بلغة الصفحة
       (قيس ٣٠ نوفمبر: \`/ar-ar/profiles/…\`). لا يُختار ملفٌّ عن العضو */
    /* 🆕 T662 — «مَن يشاهد؟» من بابها: موقعُ Disney يمرّ بعد الدخول بـ\`/profiles/loading\` ثمّ يُظهر \`/profiles/select\` في ثانيةٍ أو اثنتين
       (قيس ثلاثاً ٣٠ نوفمبر)، والقفزُ إلى \`select\` مباشرةً تركها داكنة. ثماني ثوانٍ (أحمد)، ثمّ يعود إلى الرئيسيّة بملفّه — لا خروجَ من
       الحساب أبداً (أحمد: «ليش سجل خروج؟») */
    profiles: async function () {
      var how = 0, pre = lang() ? "/" + lang() : "", t0 = Date.now(), second = false;
      try {
        go(pre + "/profiles/loading");
        while (Date.now() - t0 < 8000) {
          if (pickText()) { how = second ? 2 : 1; break; }
          if (!second && Date.now() - t0 > 3500 && !/\\/profiles\\/select/i.test(location.pathname)) { second = true; go(pre + "/profiles/select"); }
          await sleep(250);
        }
      } catch (e) {}
      var at = location.pathname.replace(/^\\/[a-z]{2}-[a-z]{2}\\//i, "/");
      if (!how) { try { go(pre + "/home"); await sleep(1200); } catch (e) {} }
      post({ t: "prof", how: how, path: at });
    },
    read: function (rid, kind, id, w) {
      busy = busy.then(async function () {
        try {
          var r = kind === "home" ? await readHome() : kind === "watchlist" ? await readWatchlist() : await readEntity(id, w);
          post(r.status === 200 ? { t: "read", id: rid, status: 200, body: JSON.stringify(r.body) } : { t: "read", id: rid, status: r.status });
        } catch (e) { post({ t: "read", id: rid, status: 0 }); }
      });
    }
  };
  var last = "", bSince = 0, leaving = false;
  var tick = function () {
    /* الصفحةُ تُغادر إلى الدخول — لا تُعاد المحاولةُ قبل أن تُفرغ (المراجعة: كانت المحاولتان تُستهلكان في زيارةٍ واحدة) */
    if (leaving) return;
    /* 🆕 T659 — مستندٌ فارغ (about:blank): الانتقالُ الأوّل رُدّ قبل أن تُرسم صفحة (رابطُ تطبيقٍ من خادم Disney لمن هو داخلٌ بحسابه) —
       «تُحمَّل» لا «خرجت»، والجسرُ يفتح البديل (كان يُقرأ خروجاً فتبقى النافذةُ سوداء: تسجيلُ أحمد ٣٠ نوفمبر) */
    if (!location.host) {
      if (last !== "blank") { last = "blank"; post({ t: "state", state: "wait", path: "blank", d: { pg: 0, b: 0, k: 0 } }); }
      return;
    }
    var onSite = /(^|\\.)disneyplus\\.com$/i.test(location.host);
    /* 🆕 T657 — صفحةُ «حمّل التطبيق» (\`/xx-xx/get-app\`) بلا زرّ دخول: Disney تعرضها للجوّال بدل الترحيب، فلا يجد لوبز ما يضغطه
       وتبقى الشاشةُ سوداء (تسجيلُ أحمد ٣٠ نوفمبر). فتُفتح صفحةُ الدخول نفسُها — مرّتين على الأكثر في الجلسة، لا حلقة */
    if (onSite && /\\/get-app\\/?$/i.test(location.pathname)) {
      var n = 0;
      try { n = Number(sessionStorage.getItem("lzGetApp")) || 0; } catch (e) {}
      if (n < 2) {
        try { sessionStorage.setItem("lzGetApp", String(n + 1)); } catch (e) {}
        post({ t: "state", state: "wait", path: "getapp", d: { pg: 0, b: 0, k: 0 } });
        leaving = true;
        location.replace("/login");
        return;
      }
    }
    var pg = onSite && findPage() ? 1 : 0, k = onSite && picking() ? (pickText() ? 2 : 1) : 0, b = onSite && !pg ? loginBtn() : 0, now = Date.now();
    if (b) { if (!bSince) bSince = now; } else bSince = 0;
    var inApp = /^\\/[a-z]{2}-[a-z]{2}\\/(home|browse|play|search|watchlist|movies|series|originals)/i.test(location.pathname);
    var s = !onSite ? "signed-out" : k ? "gate" : pg || inApp ? "ready" : b && now - bSince >= 4000 ? "signed-out" : "wait";
    var path = onSite ? location.pathname.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "id") : location.host;
    var key = s + "|" + path + "|" + pg + b + k;
    if (key === last) return;
    last = key;
    var seen = { pg: pg, b: b, k: k };
    if (s === "ready") post({ t: "ready", profileId: "d", name: "", path: path, d: seen });
    else post({ t: "state", state: s, path: path, d: seen });
  };
  tick();
  setInterval(tick, 500);
  return true;
})();`;
}

const BOOT = disneyBootScript();
/* الخروجُ عند الفكّ: يمسح ما تقرؤه الصفحةُ من كوكياتها وتخزينها المحلّيّ ثمّ يقول «signed-out».
   ⚠️ ما كان منها `HttpOnly` لا يصله سكربت — فالخروجُ الكاملُ من Disney بيد العضو من صفحته إن أراده */
/* 🆕 T661 — على صفحة Disney نفسِها وحدَها: الفتحُ الأوّل يُردّ إلى رابط http فيقع السكربتُ على مستندٍ فارغ ولا يمسح شيئاً — فكان الفكُّ
   لا يُخرج، والربطُ بعده يدخل مباشرة (أحمد ٣٠ نوفمبر: «اذا فكيت الربط خله يسجل خروج»). الجسرُ يفتح البديل، وهنا يُمسح ثمّ يُقال */
const SIGN_OUT = `(function(){ if (!/(^|\\.)disneyplus\\.com$/i.test(location.host)) return true; try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} document.cookie.split(";").forEach(function(c){ var n = c.split("=")[0].trim(); if (!n) return; ["", "; domain=.disneyplus.com", "; domain=www.disneyplus.com"].forEach(function(d){ document.cookie = n + "=; Max-Age=0; path=/" + d; }); }); try { window.ReactNativeWebView.postMessage(JSON.stringify({ t: "state", state: "signed-out", path: location.pathname })); } catch (e) {} true; })();`;

export type DisWebRef = {
  /** الرئيسيّة أو صفحةُ عمل كما يرسمها الموقع، مقلَّمةً — أو `null` (لم تُقرأ)، أو `"auth"` (لا حساب) */
  read: (kind: "home" | "entity" | "watchlist", id?: string, ms?: number) => Promise<DisData | null | "auth">;
  /** يضغط زرَّ الدخول في صفحة Disney+ نفسِها — إن بقيت الصفحةُ على `path` ولا نافذةَ مفتوحة */
  signin: (path: string) => void;
  /** 🆕 T660 — يفتح «مَن يشاهد؟» داخل الموقع؛ النتيجةُ في `onProf` (٠ لم تُفتح) */
  profiles: () => void;
  go: (url: string) => void;
  /** لماذا فشل آخرُ طلب: `s<رقم>` · `nav` انتقلت الصفحة · `time` لا جواب · `parse` ردٌّ غيرُ مفهوم */
  why: () => string;
};

type Props = {
  url: string;
  mode: "visible" | "hidden";
  onReady?: (r: DisReady, path: string, seen: DisSeen | null) => void;
  onPageState?: (s: DisPageState, path: string, seen: DisSeen | null) => void;
  onSocialBlocked?: () => void;
  /** نتيجةُ ضغطِ زرّ الدخول: ١ ضُغط · ٠ لم يُضغط (حراسة أو لا زرّ) · ٢ رُفضت كوكياتُ الخصوصيّة ويُعاد · −١ السكربتُ لم يُحقن */
  onPressed?: (ok: number) => void;
  /** انتقالٌ إلى موقعٍ غير Disney (مسموح) — اسمُه للقياس */
  onForeign?: (host: string) => void;
  /** 🆕 T659 — رابطٌ رُدّ (ليس https): نوعُه، وإلى أين فُتح بدلَه (`fb` بديلُ الرابط نفسِه · `https` · `home` · `login` · `none`) — للقياس */
  onBlocked?: (scheme: string, to: string) => void;
  /** كيف فُتحت «مَن يشاهد؟»: ٠ لم تُفتح (وأين وقفت الصفحة) · ١ من بابها · ٢ من مسارها مباشرة */
  onProf?: (how: number, path: string) => void;
  signOut?: boolean;
};

/**
 * 🆕 T659 — ما يفعله المتصفّحُ برابط تطبيقٍ لا تطبيقَ له، لكن داخل النافذة: بديلُ الرابط (`S.browser_fallback_url`) إن كان من Disney،
 * أو الرابطُ نفسُه بـhttps (`intent://host/path#Intent;scheme=https` أو `http://`). وإلّا `null`.
 */
export function disFallbackOf(url: string): { to: string; how: string } | null {
  const ok = (u: string) => (DISNEY_HOSTS.test(u) ? u : null);
  const fb = /[;#]S\.browser_fallback_url=([^;]+)/i.exec(url)?.[1];
  if (fb) {
    try {
      const u = ok(decodeURIComponent(fb));
      if (u) return { to: u, how: "fb" };
    } catch {
      /* ترميزٌ معطوب — يُجرَّب ما بعده */
    }
  }
  const m = /^(?:intent|http):\/\/([^#]+)/i.exec(url);
  if (m && (/^http:/i.test(url) || /[;#]scheme=https(;|$)/i.test(url))) {
    const u = ok(`https://${m[1]}`);
    if (u) return { to: u, how: "https" };
  }
  return null;
}

/** Disney+ ومواردُه وحسابُ Disney (الدخولُ عند `registerdisney.go.com` — مقيس في الصفحة) */
const DISNEY_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(disneyplus\.com|disney\.com|go\.com|bamgrid\.com|dssott\.com|disney-plus\.net|disneyplus\.bn5x\.net|cookielaw\.org|onetrust\.com)(\/|$)/i;
const SOCIAL = /^https:\/\/(accounts\.google\.com|appleid\.apple\.com|([a-z0-9-]+\.)?facebook\.com)(\/|$)/i;

export const DisWeb = forwardRef<DisWebRef, Props>(function DisWeb({ url, mode, onReady, onPageState, onSocialBlocked, onPressed, onForeign, onBlocked, onProf, signOut }, ref) {
  const web = useRef<WebView<object>>(null);
  /* 🆕 T659 — العنوانُ المفتوح: يتبدّل حين يُردّ رابطُ تطبيق (بديلُه، ثمّ الرئيسيّةُ بمسارها، ثمّ صفحةُ الدخول) — ثلاثاً على الأكثر */
  const [uri, setUri] = useState(url);
  const tried = useRef(new Set<string>([url]));
  /* أين الصفحةُ منذ آخر فتح: `none` لم يصل منها شيء · `blank` مستندٌ فارغ · `page` صفحةٌ مرسومة (المراجعة: أندرويد لا يفرّق رابطَ إطارٍ
     عن رابط الصفحة، فلا تُبدَّل صفحةٌ حيّة — صفحةُ الدخول والعضوُ يكتب فيها — برابطٍ من داخلها) */
  const stage = useRef<"none" | "blank" | "page">("none");
  const blocked = useCallback(
    (bad: string) => {
      const scheme = (/^([a-z][a-z0-9+.-]*):/i.exec(bad)?.[1] ?? "none").toLowerCase().slice(0, 12);
      if (stage.current === "page") return onBlocked?.(scheme, "kept");
      const f = disFallbackOf(bad);
      /* أوّلُ ما لم يُجرَّب: بديلُ الرابط نفسِه، ثمّ الرئيسيّةُ بمسارها، ثمّ صفحةُ الدخول (المراجعة: عنوانٌ مكرَّر لا يُعيد التحميل) */
      const next = [f, { to: `${DISNEY_ORIGIN}/home`, how: "home" }, { to: `${DISNEY_ORIGIN}/login`, how: "login" }].find((x) => x && !tried.current.has(x.to));
      if (!next) return onBlocked?.(scheme, "none");
      tried.current.add(next.to);
      stage.current = "none";
      onBlocked?.(scheme, next.how);
      /* بعد أن يعود الحارسُ بالردّ — تبديلُ العنوان أثناءه يُسقطه أندرويد */
      setTimeout(() => setUri(next.to), 50);
    },
    [onBlocked],
  );
  const seq = useRef(0);
  const pending = useRef(new Map<number, (v: DisData | null | "auth") => void>());
  const lastWhy = useRef("");
  const settle = useRef(new Set<() => void>());
  const doc = useRef<string | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      read: async (kind, id, ms = 45_000) => {
        const once = () =>
          new Promise<DisData | null | "auth">((resolve) => {
            const rid = ++seq.current;
            const timer = setTimeout(() => {
              pending.current.delete(rid);
              lastWhy.current = "time";
              resolve(null);
            }, ms);
            pending.current.set(rid, (v) => {
              clearTimeout(timer);
              resolve(v);
            });
            /* T771 — مهلةٌ أطول من ٣٠ ثانية = محاولةٌ ثانية: تنتظر الصفحةُ في الموقع أطولَ بقدرها (والأولى ١٥ ثانية كما كانت) */
            /* 🆕 T822 — ومهلةٌ دون ١٥ ثانية = محاولةٌ قصيرة لصفحةٍ متعثّرة: الموقعُ ينتظر بقدرها لا ١٥ ثانيةً كاملة — القراءاتُ في الصفحة
               تتوالى، فانتظارٌ يتجاوز مهلتَه يأكل من وقت الصفحة التي بعده (المراجعةُ المستقلّة) */
            const w = kind === "entity" ? (ms > 30_000 ? ms - 10_000 : ms < 15_000 ? Math.max(1_000, ms - 1_000) : 0) : 0;
            web.current?.injectJavaScript(`window.__lzDis && window.__lzDis.read(${rid}, ${JSON.stringify(kind)}, ${JSON.stringify(id ?? "")}, ${w}); true;`);
          });
        const v = await once();
        if (v !== null || lastWhy.current !== "nav") return v;
        /* انتقلت الصفحةُ انتقالاً كاملاً أثناء القراءة: يُنتظر استقرارُها ثمّ تُعاد مرّةً واحدة (كبرايم) */
        await new Promise<void>((done) => {
          const t = setTimeout(() => {
            settle.current.delete(f);
            done();
          }, 15_000);
          const f = () => {
            clearTimeout(t);
            settle.current.delete(f);
            done();
          };
          settle.current.add(f);
        });
        return once();
      },
      profiles: () => web.current?.injectJavaScript(`window.__lzDis && window.__lzDis.profiles(); true;`),
      why: () => lastWhy.current,
      signin: (path) =>
        web.current?.injectJavaScript(`(function(){ var r = window.__lzDis ? window.__lzDis.signin(${JSON.stringify(path)}) : -1; try { window.ReactNativeWebView.postMessage(JSON.stringify({ t: "pressed", ok: r })); } catch (e) {} })(); true;`),
      go: (next) => web.current?.injectJavaScript(`location.href = ${JSON.stringify(next)}; true;`),
    }),
    [],
  );

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      let m: { t?: string; id?: number; doc?: string; status?: number; body?: string; state?: DisPageState; path?: string; profileId?: string; name?: string; d?: DisSeen | null };
      /* A-94 (المدقّق ٢ ديسمبر) — كبقيّة متصفّحات الربط (A-84، A-89، A-92): ما يصل من صفحةٍ ليست على نطاقات Disney+ لا يُجيب طلباً
         ولا يغيّر حالة الربط */
      if (!fromHost(e, DISNEY_HOSTS)) return;
      try {
        m = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      if (m.t === "prof") {
        const how = (m as { how?: unknown }).how;
        onProf?.(typeof how === "number" ? how : 0, typeof m.path === "string" ? m.path : "");
        return;
      }
      if (m.t === "pressed") {
        onPressed?.(typeof (m as { ok?: unknown }).ok === "number" ? ((m as { ok: number }).ok) : -1);
      } else if (m.t === "doc" && typeof m.doc === "string") {
        /* مستندٌ جديد = انتقالٌ كامل: ما كان ينتظر في المستند السابق لن يجيب */
        if (doc.current && doc.current !== m.doc && pending.current.size) {
          lastWhy.current = "nav";
          for (const done of pending.current.values()) done(null);
          pending.current.clear();
        }
        doc.current = m.doc;
      } else if (m.t === "read" && typeof m.id === "number") {
        const done = pending.current.get(m.id);
        if (!done) return;
        pending.current.delete(m.id);
        if (m.status === 401) return done("auth");
        if (m.status !== 200 || !m.body) {
          lastWhy.current = `s${m.status ?? 0}`;
          return done(null);
        }
        try {
          done(JSON.parse(m.body) as DisData);
        } catch {
          lastWhy.current = "parse";
          done(null);
        }
      } else if (m.t === "ready" && typeof m.profileId === "string") {
        stage.current = "page";
        for (const f of [...settle.current]) f();
        onReady?.({ profileId: m.profileId, name: m.name ?? "" }, m.path ?? "", m.d ?? null);
      } else if (m.t === "state" && m.state) {
        stage.current = m.path === "blank" ? "blank" : "page";
        /* الانتظارُ بعد الانتقال يُحلّ بالجاهزيّة وحدَها — «تُحمَّل» ليست جواباً */
        if (m.state !== "wait") for (const f of [...settle.current]) f();
        onPageState?.(m.state, m.path ?? "", m.d ?? null);
      }
    },
    [onReady, onPageState, onPressed, onProf],
  );

  return (
    <View style={mode === "hidden" ? styles.hidden : styles.full} pointerEvents={mode === "hidden" ? "none" : "auto"}>
      <WebView
        ref={web}
        source={{ uri }}
        userAgent={DESKTOP_UA}
        injectedJavaScript={signOut ? SIGN_OUT : BOOT}
        onMessage={onMessage}
        /* 🆕 T657 — كلُّ رابطٍ يمرّ بالحارس تحت: المكتبةُ تسلّم ما لا يطابق هذه القائمةَ لأندرويد قبل أن نراه، فكان رابطُ تطبيق Disney+
           (intent://) يفتح Chrome على صفحة «حمّل التطبيق» (تسجيلُ أحمد ٣٠ نوفمبر). والحارسُ يردّ كلَّ ما ليس https */
        originWhitelist={["*"]}
        onShouldStartLoadWithRequest={(r) => {
          /* إطارٌ داخل الصفحة (آيفون يسأل عنه أيضاً): يُترك — نافذةُ الدخول وأدواتُها قد تكون إطاراً بلا https (المراجعة، البند ١٠) */
          if ((r as { isTopFrame?: boolean }).isTopFrame === false) return /^(https:|about:|data:|blob:)/i.test(r.url);
          if (SOCIAL.test(r.url)) {
            onSocialBlocked?.();
            return false;
          }
          if (r.url === "about:blank" || DISNEY_HOSTS.test(r.url)) return true;
          if (!/^https:\/\//i.test(r.url)) {
            blocked(r.url);
            return false;
          }
          onForeign?.((/^https:\/\/([^/?#]+)/i.exec(r.url)?.[1] ?? "").toLowerCase());
          return true;
        }}
        javaScriptEnabled
        domStorageEnabled
        thirdPartyCookiesEnabled={false}
        setSupportMultipleWindows={false}
        mediaPlaybackRequiresUserAction
        style={{ flex: 1, backgroundColor: "#000" }}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  full: { flex: 1 },
  /* الصفوفُ تُرسم حين تظهر في نافذة الصفحة — فالمخفيّةُ بحجم جوّالٍ خارج حدود العرض، لا ٢×٢ */
  hidden: { position: "absolute", top: 0, left: -5000, width: 420, height: 900, opacity: 0 },
});
