import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { useApp } from "../../state";
import { Text } from "../../ui";
import { Icon } from "../../icons";
import { num } from "@/core/i18n";
import { mark } from "../../perfMarks";
import type { SerializdDump } from "@/core/serializd";

/**
 * ====== 🆕 T876 — استيرادُ Serializd: صفحةُ دخولهم في متصفّح التطبيق، ثمّ قراءةُ المكتبة في الصفحة نفسِها ======
 *
 * 🔑 **كلمةُ المرور والرمزُ لا يمرّان من هنا**: العضوُ يدخل في صفحة Serializd نفسِها. بعد الدخول يترك الموقعُ رمزَه في كوكي
 * `tvproject_credentials` (مقيس ٨ ديسمبر: JWT صالحٌ سنة)، والسكربتُ المحقون يقرأ به (`Bearer`) واجهةَ الموقع كما يقرؤها الموقعُ نفسُه
 * (`serializddesktop.onrender.com` بترويسة `X-Requested-With: serializd_vercel`) — **ويعيد إلى التطبيق بياناتِ المكتبة وحدها**
 * (معرّفاتُ TMDB · أرقامُ المواسم والحلقات · الأيّام · التقييمُ والرأي). ثمّ يمسح الكوكي من الصفحة: الجلسةُ لا تبقى في الجوّال.
 *
 * 🆕 T879 — **هويّةُ الجوّال نفسُه لا سطحُ المكتب** (فيديو خالد ٨ ديسمبر: فحصُ Cloudflare «إجراء التحقق من الأمان» يدور بلا نهاية
 * ولا تظهر صفحةُ الدخول). Serializd خلف Cloudflare، وهويّةُ «كروم ويندوز» من متصفّحٍ هو أندرويد في الحقيقة تناقضٌ يراه الفحص؛ وعلى
 * كروم المكتب مرّ الفحصُ وحده. والموقعُ يعمل على الجوّال، والقراءةُ واجهةُ الموقع لا شكلُ صفحته — فلا حاجةَ للتنكّر.
 * ومربّعُ الفحص إطارٌ من نطاق Cloudflare نفسِه ⇐ كوكيُ الطرف الثالث مسموحٌ في هذه الصفحة وحدها.
 * ⚖️ **علاماتُ القياس** (`nfx.sync`، `kind: sd.import`): كلُّ فتحٍ ينتهي بعلامةٍ واحدة — أين وقف (فحص · دخول · قراءة) وكم بقي عند
 * الفحص — فيُعرف من تجربةٍ واحدةٍ على الجهاز أين انقطع، لا بالاستنتاج.
 * ⚖️ **الاستيرادُ نفسُه ليس هنا**: الشاشةُ تأخذ `SerializdDump` وتمرّره بـ`serializdRecords` إلى مسار الاستيراد المشترك.
 */
const SD_LOGIN = "https://www.serializd.com/login";
/* 🆕 T883 — متصفّحُ التطبيق في آيفون يعرّف نفسه بلا «Safari» فيشكّ فيه Cloudflare ويعيد الفحصَ بلا نهاية
   (علامتا آيفون ٩ ديسمبر: `stg=cf` ‏٢١ و٢٧ ثانية ثم إغلاق). فيُعرَّف تعريفَ سفاري الجوّال بإصدار iOS الذي في الجهاز نفسِه —
   مطابقٌ للجهاز لا مزيَّف (درسُ T879: تعريفُ الكمبيوتر على جوّالٍ هو ما أدار الفحصَ في أندرويد). أندرويد لا يُمسّ */
const IOS_SAFARI_UA = (() => {
  if (Platform.OS !== "ios") return undefined;
  const v = String(Platform.Version || "18.0").split(".");
  const os = [v[0] || "18", v[1] || "0", v[2]].filter(Boolean).join("_");
  return `Mozilla/5.0 (iPhone; CPU iPhone OS ${os} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${v[0] || "18"}.${v[1] || "0"} Mobile/15E148 Safari/604.1`;
})();

/** القراءةُ كلُّها في الصفحة — الرمزُ لا يخرج منها. الحدودُ تحرس من مكتبةٍ لا تنتهي أو واجهةٍ تغيّرت */
const BOOT = `(function () {
  if (window.__lzSd) return true;
  window.__lzSd = 1;
  var post = function (m) { try { window.ReactNativeWebView.postMessage(JSON.stringify(m)); } catch (e) {} };
  var API = "https://serializddesktop.onrender.com";
  var started = false;
  var tokenOf = function () {
    var c = document.cookie.split("; ").find(function (x) { return x.indexOf("tvproject_credentials=") === 0; });
    if (!c) return null;
    try { return decodeURIComponent(c.slice(22)); } catch (e) { return null; }
  };
  var clear = function () {
    ["", "; domain=.serializd.com", "; domain=serializd.com", "; domain=www.serializd.com"].forEach(function (d) { document.cookie = "tvproject_credentials=; Max-Age=0; path=/" + d; });
    try { localStorage.clear(); } catch (e) {}
  };
  /* التطبيقُ يناديها عند الإغلاق أثناء القراءة: الجلسةُ لا تبقى في الجوّال */
  window.__lzSdClear = clear;
  /* 🔑 **أوّلُ صفحةٍ في كلِّ فتح تبدأ بلا جلسة** (المراجعةُ المستقلّة): كوكيُ جلسةٍ بقي من فتحٍ قُطع (إغلاقُ التطبيق أثناء القراءة) كان
     سيُقرأ به حسابٌ قديمٌ فوراً بلا دخول — وبلا طريقٍ لحسابٍ آخر. \`sessionStorage\` يعيش ما عاشت النافذةُ: يُمسح مرّةً في أوّلها فقط */
  try { if (!sessionStorage.getItem("lzSdFresh")) { clear(); sessionStorage.setItem("lzSdFresh", "1"); } } catch (e) {}
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var read = async function (tok) {
    /* «Bearer» قبل الرمز: بلاه يجيب الخادمُ ٢٠٠ كزائرٍ بلا حساب — قوائمُه العامّة تعود، وحلقاتُ المواسم الناقصة فارغة (قيس ٨ ديسمبر) */
    var H = { "Authorization": "Bearer " + tok, "X-Requested-With": "serializd_vercel" };
    var budget = 4000, unread = 0;
    /* عطلٌ عابر (شبكة · مهلة · ٥xx · ٤٢٩) يُعاد مرّتين بمهلة — خادمُهم يغفو ويصحو بطيئاً. ٤٠١/٤٠٣ ⇐ الجلسةُ انتهت */
    var call = async function (path, body) {
      for (var i = 0; i < 3; i++) {
        if (--budget < 0) throw new Error("budget");
        var ctl = new AbortController();
        var timer = setTimeout(function () { ctl.abort(); }, 25000);
        try {
          var opt = { headers: H, signal: ctl.signal };
          if (body) opt = { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, H), body: JSON.stringify(body), signal: ctl.signal };
          var r = await fetch(API + path, opt);
          clearTimeout(timer);
          if (r.status === 401 || r.status === 403) throw new Error("auth");
          if (r.ok) return await r.json();
          if (r.status === 404) return null;
        } catch (e) { clearTimeout(timer); if (e && e.message === "auth") throw e; }
        await sleep(1500 * (i + 1));
      }
      throw new Error("net");
    };
    var v = await call("/api/validateauthtoken", { token: tok });
    if (!v || !v.isValid || !v.username) throw new Error("auth");
    var u = encodeURIComponent(v.username);
    var q = "?sort_by=date_added_desc&filters=%7B%7D";
    var lists = [["watched", "watchedpage_v2"], ["watching", "currently_watching_page"], ["watchlist", "watchlistpage_v2"], ["paused", "paused_shows_page"], ["dropped", "dropped_shows_page"]];
    var shows = {};
    for (var li = 0; li < lists.length; li++) {
      for (var p = 1; p <= 200; p++) {
        var j = await call("/api/user/" + u + "/" + lists[li][1] + "/" + p + q);
        var items = (j && j.items) || [];
        for (var k = 0; k < items.length; k++) {
          var it = items[k];
          if (!it || !it.showId) continue;
          var s = shows[it.showId] || (shows[it.showId] = { id: it.showId, name: String(it.showName || ""), lists: [], fullIds: [], at: undefined, eps: [] });
          if (s.lists.indexOf(lists[li][0]) < 0) s.lists.push(lists[li][0]);
          /* المواسمُ الكاملةُ من أيِّ قائمةٍ حملتها — لا من «شاهدته» وحدها (المراجعةُ المستقلّة) */
          var ids = it.seasonIds || [];
          for (var z = 0; z < ids.length; z++) if (s.fullIds.indexOf(ids[z]) < 0) s.fullIds.push(ids[z]);
          if (lists[li][0] === "watched" || !s.at) s.at = it.dateAdded;
        }
        if (!j || !items.length || p >= (j.totalPages || 1)) break;
      }
    }
    var keys = Object.keys(shows);
    post({ t: "progress", n: 0, of: keys.length });
    var done = 0;
    var one = async function (id) {
      var s = shows[id];
      s.full = [];
      try {
        /* «أنوي مشاهدته» وحدَه لا مواسمَ ولا حلقات — لا طلب */
        if (!(s.lists.length === 1 && s.lists[0] === "watchlist")) {
          var info = await call("/api/show/" + id);
          var seasons = (info && info.seasons) || [];
          for (var i = 0; i < seasons.length; i++) {
            var se = seasons[i];
            if (!se || !(se.seasonNumber > 0)) continue;
            if (s.fullIds.indexOf(se.id) >= 0) { s.full.push(se.seasonNumber); continue; }
            var l = await call("/mobile/page/show/" + id + "/season_v2_part_3/" + se.seasonNumber + "?season_id=" + se.id);
            var logs = (l && l.episodeLogs) || [];
            for (var e = 0; e < logs.length; e++) if (logs[e] && logs[e].episodeNumber > 0) s.eps.push({ s: se.seasonNumber, e: logs[e].episodeNumber, at: logs[e].dateAdded });
          }
        }
      } catch (err) {
        /* مسلسلٌ واحدٌ تعطّل لا يُسقط المكتبةَ كلَّها: يدخل بما قُرئ منه ويُعدّ — والجلسةُ المنتهيةُ وحدها توقف الكلّ */
        if (err && err.message === "auth") throw err;
        unread++;
      }
      delete s.fullIds;
      done++;
      post({ t: "progress", n: done, of: keys.length });
    };
    /* ثلاثةٌ في آنٍ — لا نُثقل خادمَهم ولا نطيل على العضو */
    var next = 0;
    var worker = async function () { while (next < keys.length) { var id = keys[next++]; await one(id); } };
    await Promise.all([worker(), worker(), worker()]);
    var reviews = [];
    try {
      for (var dp = 1; dp <= 200; dp++) {
        var d = await call("/api/user/" + u + "/diary?page=" + dp + "&include_target=ALL");
        var rs = (d && d.reviews) || [];
        for (var x = 0; x < rs.length; x++) {
          var r = rs[x];
          /* الرأيُ في المسلسل كلِّه وحدَه — رأيُ الموسم والحلقة ليس له مكانٌ في Loopz */
          if (!r || r.seasonId != null || r.episodeNumber != null || !r.showId) continue;
          reviews.push({ id: r.showId, rating: r.rating, text: r.reviewText || "", spoiler: r.containsSpoiler === true, at: r.dateAdded });
        }
        if (!d || !rs.length || dp >= (d.totalPages || 1)) break;
      }
    } catch (err) {
      /* اليوميّاتُ بعد المكتبة: تعطُّلُها يُبقي المكتبةَ ويُسقط التقييماتِ الباقية وحدها */
      if (err && err.message === "auth") throw err;
    }
    return { shows: keys.map(function (id) { return shows[id]; }), reviews: reviews, unread: unread };
  };
  /* أين الصفحةُ الآن — للقياس وحده: فحصُ Cloudflare أم الموقع. يُقال مرّةً لكلِّ تغيّر */
  var lastStage = "";
  var stage = function (s) { if (s === lastStage) return; lastStage = s; post({ t: "stage", s: s }); };
  var isChallenge = function () {
    return !!(window._cf_chl_opt || document.getElementById("challenge-form") || document.querySelector("script[src*='/cdn-cgi/challenge-platform/']"));
  };
  var tick = async function () {
    if (started || !/^(www\\.)?serializd\\.com$/.test(location.host)) return;
    /* الجلسةُ قبل الفحص: كشفٌ خاطئٌ للفحص لا يوقف استيراداً جلستُه موجودة (المراجعةُ المستقلّة) */
    var tok = tokenOf();
    if (!tok) { stage(isChallenge() ? "cf" : "login"); return; }
    stage("reading");
    started = true;
    post({ t: "progress", n: 0, of: 0 });
    try {
      var dump = await read(tok);
      clear();
      post({ t: "dump", dump: dump });
    } catch (e) {
      clear();
      /* سببٌ من قائمةٍ ثابتة: الخادمُ يقبل كلمةً واحدة، ونصُّ خطأ المتصفّح فيه مسافات */
      var w = e && e.message;
      post({ t: "fail", why: w === "auth" || w === "net" || w === "budget" ? w : "js" });
    }
  };
  /* أزرارُ الدخول بجوجل وأبل تُخفى (درسُ OSN+): جوجل ترفض الدخول من متصفّحٍ داخل تطبيق — فلا يُعرض بابٌ مسدود */
  var hideSocial = function () {
    var els = document.querySelectorAll("button, a, [role=button]");
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.getAttribute("data-lz-hidden")) continue;
      var s = ((el.textContent || "") + " " + (el.getAttribute("aria-label") || "")).toLowerCase();
      if ((el.textContent || "").trim().length <= 60 && /google|apple|جوجل|أبل|آبل/.test(s)) { el.style.display = "none"; el.setAttribute("data-lz-hidden", "1"); }
    }
    /* 🆕 T880 — زرُّ جوجل في Serializd إطارٌ من جوجل نفسِها (Google Identity Services): نصُّه داخل الإطار لا يصله السكربت.
       فيُخفى صفُّ الدخول بجوجل وأبل كلُّه وخطُّ «or» فوقه — أسماءُ صنفيهما مقيسةٌ على صفحة الدخول (٩ ديسمبر) — وإن تغيّرت الأسماء
       فإطارُ جوجل وحاويتُه مباشرةً (تسجيلُ خالد: الزرُّ ظاهرٌ ولا يعمل) */
    var gs = document.querySelectorAll("[class*='authOAuthRow'], [class*='authDivider'], iframe[src*='accounts.google.com']");
    for (var g = 0; g < gs.length; g++) {
      var box = gs[g].tagName === "IFRAME" && gs[g].parentElement ? gs[g].parentElement : gs[g];
      /* حارس: إطارٌ مضافٌ إلى الصفحة مباشرةً يجعل «حاويتَه» الصفحةَ كلَّها — ولا تُخفى حاويةٌ فيها نموذجُ الدخول (المراجعةُ المستقلّة) */
      if (box === document.body || box === document.documentElement || box.querySelector("input, form")) continue;
      if (box.getAttribute("data-lz-hidden")) continue;
      box.style.display = "none";
      box.setAttribute("data-lz-hidden", "1");
    }
  };
  tick();
  hideSocial();
  setInterval(function () { tick(); hideSocial(); }, 1500);
  return true;
})();`;

type Props = {
  visible: boolean;
  onClose: () => void;
  /** المكتبةُ قُرئت — الشاشةُ تغلق هذه وتبدأ الاستيراد */
  onDump: (d: SerializdDump) => void;
  onFail: () => void;
};

export function SerializdSheet({ visible, onClose, onDump, onFail }: Props) {
  const { t, tokens, locale } = useApp();
  const insets = useSafeAreaInsets();
  const web = useRef<WebView<object>>(null);
  /* `null` قبل الدخول؛ رقمان أثناء القراءة (المقامُ صفرٌ حتى تُعرف القوائم) */
  const [prog, setProg] = useState<{ n: number; of: number } | null>(null);
  const [social, setSocial] = useState(false);
  /* المتصفّحُ يبقى حيّاً لحظةً بعد الإغلاق: يُمسح فيه الكوكي، ولا تنزلق صفحةٌ فارغة (المراجعةُ المستقلّة) */
  const [live, setLive] = useState(false);
  /* فتحٌ جديدٌ متصفّحٌ جديد ولو أُعيد الفتحُ قبل أن يُفكّ السابق — لا تستمرّ قراءةٌ قديمةٌ فيه */
  const [seq, setSeq] = useState(0);
  const settled = useRef(false);
  /* 🆕 T879 — قياسُ الفتح: متى بدأ، وآخرُ مرحلة، وكم بقي عند فحص Cloudflare */
  const openedAt = useRef(0);
  const stageNow = useRef("open");
  const cfSince = useRef(0);
  const cfMs = useRef(0);
  const marked = useRef(false);
  const report = useCallback((result: string, why?: string) => {
    if (marked.current) return;
    marked.current = true;
    if (cfSince.current) cfMs.current += Date.now() - cfSince.current;
    cfSince.current = 0;
    /* الخادمُ يُسقط علامةً فوق عشر دقائق — والفتحُ العالقُ عند الفحص هو ما نقيسه، فيُقصّ الرقمُ ولا تضيع العلامة (المراجعةُ المستقلّة).
       وثواني الفحص في `dur`: مفتاحٌ يقبله الخادم (`cf` كان سيُسقط بصمت) */
    mark("nfx.sync", Math.min(600_000, Math.max(0, Date.now() - openedAt.current)), {
      kind: "sd.import",
      result,
      stg: stageNow.current,
      dur: Math.round(cfMs.current / 1000),
      ...(why ? { why } : {}),
    });
  }, []);

  /* كلُّ فتحٍ يبدأ من أوّله — قبل أن يُرى، لا بعد الحركة (`onShow`) فلا يومض تقدّمُ فتحٍ سابق */
  useEffect(() => {
    if (visible) {
      settled.current = false;
      setProg(null);
      setSocial(false);
      setLive(true);
      setSeq((n) => n + 1);
      openedAt.current = Date.now();
      stageNow.current = "open";
      cfSince.current = 0;
      cfMs.current = 0;
      marked.current = false;
      return;
    }
    const id = setTimeout(() => setLive(false), 600);
    return () => clearTimeout(id);
  }, [visible]);

  const close = useCallback(() => {
    /* إغلاقٌ أثناء القراءة: الجلسةُ تُمسح من الصفحة قبل أن تُغلق — لا تبقى في الجوّال سنةً (المراجعةُ المستقلّة) */
    web.current?.injectJavaScript("window.__lzSdClear && window.__lzSdClear(); true;");
    /* أُغلق بلا نتيجة ⇐ العلامةُ تقول أين وقف (لا شيء إن كانت النتيجةُ قد قيلت) */
    if (!settled.current) report("closed");
    settled.current = true;
    onClose();
  }, [onClose, report]);

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      /* رسائلُ صفحات Serializd وحدها — لا إطارُ «لستُ روبوتاً» ولا غيرُه (المراجعةُ المستقلّة).
         🆕 T880 — **الأصلُ بلا شَرطة**: أندرويد الحديث يعطي هنا أصلَ المرسِل (`https://www.serializd.com`) لا عنوانَ الصفحة
         (مصدرُ react-native-webview: `onPostMessage` ← `sourceOrigin`). الشرطُ القديمُ طلب «/» بعده فرُدّت كلُّ رسالة: لا مرحلة
         ولا قراءة ولا إغلاق بعد الدخول (علامتا خالد ٩ ديسمبر: `stg=open` مرّتين، وتسجيلُه: دخل وبقي يتصفّح) */
      if (!/^https:\/\/(www\.)?serializd\.com(\/|$)/i.test(e.nativeEvent.url ?? "")) return;
      let m: { t?: string; n?: number; of?: number; s?: string; why?: string; dump?: SerializdDump };
      try {
        m = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      if (settled.current) return;
      if (m.t === "stage" && typeof m.s === "string") {
        const s = m.s.slice(0, 10);
        if (s === "cf" && !cfSince.current) cfSince.current = Date.now();
        if (s !== "cf" && cfSince.current) {
          cfMs.current += Date.now() - cfSince.current;
          cfSince.current = 0;
        }
        stageNow.current = s;
      } else if (m.t === "progress") setProg({ n: Number(m.n) || 0, of: Number(m.of) || 0 });
      else if (m.t === "dump" && m.dump) {
        settled.current = true;
        report("done");
        onDump(m.dump);
      } else if (m.t === "fail") {
        settled.current = true;
        report("fail", typeof m.why === "string" ? m.why.slice(0, 20) : undefined);
        onFail();
      }
    },
    [onDump, onFail, report],
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: tokens.bg, paddingTop: insets.top }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: tokens.border }}>
          <Pressable onPress={close} hitSlop={8} accessibilityRole="button" accessibilityLabel={t.closeLabel} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
            <Icon name="close" size={18} color={tokens.muted} />
          </Pressable>
          <Text size={13} muted style={{ flex: 1, lineHeight: 18 }}>{prog ? "" : social ? t.importSdSocial : t.importSdLoginHint}</Text>
        </View>
        <View style={{ flex: 1 }}>
          {live ? (
            <WebView
              key={seq}
              ref={web}
              source={{ uri: SD_LOGIN }}
              injectedJavaScript={BOOT}
              onMessage={onMessage}
              originWhitelist={["*"]}
              /* صفحاتُ Serializd وحدها، ومعها فحصُ «لستُ روبوتاً» (Cloudflare · reCAPTCHA). دخولُ جوجل وأبل يُمنع ويُقال لماذا */
              onShouldStartLoadWithRequest={(r) => {
                if (/^https:\/\/(accounts\.google\.com|appleid\.apple\.com)(\/|$)/i.test(r.url)) {
                  /* الرسالةُ لمن ضغط زرَّ الدخول (الإطارُ الأعلى) — لا لإطار زرِّ جوجل يحمّله الموقعُ وحده في آيفون */
                  if (r.isTopFrame !== false) setSocial(true);
                  return false;
                }
                /* T883 — إطاراتُ الفحص الداخليّة قد تُحمَّل من about:srcdoc أو blob: أو data: — منعُها يعلّق الفحصَ في آيفون */
                if (r.isTopFrame === false) return /^(https:\/\/|about:|blob:|data:)/i.test(r.url);
                return (
                  /^https:\/\/([a-z0-9-]+\.)*serializd\.com(\/|$)/i.test(r.url) ||
                  /^https:\/\/challenges\.cloudflare\.com\//i.test(r.url) ||
                  /^https:\/\/(www\.google\.com|www\.recaptcha\.net)\/recaptcha\//i.test(r.url) ||
                  r.url === "about:blank"
                );
              }}
              userAgent={IOS_SAFARI_UA}
              javaScriptEnabled
              domStorageEnabled
              /* T879 — مربّعُ فحص Cloudflare إطارٌ من نطاقه هو: بلا كوكي الطرف الثالث قد لا يُحفظ اجتيازُه */
              thirdPartyCookiesEnabled
              setSupportMultipleWindows={false}
              style={{ flex: 1, backgroundColor: tokens.bg }}
            />
          ) : null}
          {prog ? (
            /* الموقعُ مغطّى أثناء القراءة: لا ضغطةَ تنقله لصفحةٍ أخرى وتقطع ما يُقرأ */
            <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: tokens.bg, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 14 }}>
              <ActivityIndicator color={tokens.accent} />
              <Text size={15} weight="700" style={{ textAlign: "center" }}>
                {prog.of > 0 ? t.importSdReading(num(prog.n, locale), num(prog.of, locale)) : t.importSdReadingStart}
              </Text>
              <Text size={12} muted style={{ textAlign: "center", lineHeight: 18 }}>{t.importSdLimit}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
