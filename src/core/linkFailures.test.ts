import { test } from "node:test";
import assert from "node:assert/strict";
import { durationLabel, linkFailureOfAlert, linkFailureOfMark, noticeFor, noticeText, stageLabel } from "./linkFailures.ts";

test("مزامنةٌ تعذّرت قراءتُها ⇢ عطلٌ عندنا بمرحلته", () => {
  const f = linkFailureOfMark({ kind: "prime.auto", result: "unreadable", stg: "page", why: "idle" }, 273_595);
  assert.deepEqual(f, { platform: "prime", kind: "auto", stage: "page", reason: "ours", detail: "idle", ms: 273_595 });
  /* نتفليكس بلا سابقة */
  assert.equal(linkFailureOfMark({ kind: "manual", result: "server" }, 1000)?.platform, "netflix");
});

test("نجاحٌ أو خروجٌ من الحساب أو اختيارُ ملفٍّ ليس فشلاً", () => {
  assert.equal(linkFailureOfMark({ kind: "prime.auto", result: "ok" }, 5000), null);
  assert.equal(linkFailureOfMark({ kind: "osn.auto", result: "signed-out" }, 5000), null);
  assert.equal(linkFailureOfMark({ kind: "prime.login", result: "signed-out", go: "www.amazon.sa" }, 50_000), null);
  assert.equal(linkFailureOfMark({ kind: "trakt.auto", result: "server" }, 5000), null);
});

test("نافذةُ الدخول: إغلاقٌ بعد أن مضى فيه ⇢ closed، وفي ثوانٍ دون صفحة الدخول ⇢ لا شيء", () => {
  const late = linkFailureOfMark({ kind: "prime.login", result: "closed", stg: "amazon.mfa", count: 1 }, 51_720);
  assert.equal(late?.reason, "closed");
  assert.equal(late?.stage, "amazon.mfa");
  assert.equal(linkFailureOfMark({ kind: "prime.login", result: "closed", stg: "start", count: 0 }, 3000), null);
  /* رأى صفحةَ الدخول وأغلقها في ثوانٍ: غيّر رأيه */
  assert.equal(linkFailureOfMark({ kind: "prime.login", result: "closed", stg: "amazon.signin", count: 1 }, 4000), null);
  /* بلغ رمزَ التحقّق ولو أغلق سريعاً */
  assert.equal(linkFailureOfMark({ kind: "prime.login", result: "closed", stg: "amazon.mfa", count: 1 }, 9000)?.reason, "closed");
  assert.equal(linkFailureOfMark({ kind: "shahid.login", result: "closed", stg: "social" }, 2000)?.reason, "method");
});

test("الإشعار: مرّةً لكلِّ نوع، والخلفيّةُ بعد فشلين، و«نعمل على حلّها» يُسكت ما بعده", () => {
  const auto = linkFailureOfMark({ kind: "prime.auto", result: "unreadable" }, 1000)!;
  assert.equal(noticeFor(auto, { attempts: 1, notice: null, status: "open" }), null);
  assert.equal(noticeFor(auto, { attempts: 2, notice: null, status: "open" }), "ours");
  const manual = linkFailureOfMark({ kind: "prime.manual", result: "server" }, 1000)!;
  assert.equal(noticeFor(manual, { attempts: 1, notice: null, status: "open" }), "ours");
  assert.equal(noticeFor(manual, { attempts: 3, notice: "ours", status: "working" }), null);
  const closed = linkFailureOfMark({ kind: "prime.login", result: "closed", stg: "amazon.signin", count: 1 }, 20_000)!;
  assert.equal(noticeFor(closed, { attempts: 1, notice: null, status: "open" }), "wait");
  assert.equal(noticeFor(closed, { attempts: 2, notice: "wait", status: "open" }), null);
  assert.equal(noticeFor(closed, { attempts: 2, notice: null, status: "dismissed" }), null);
  /* إعادةُ دخولٍ لحسابٍ مربوط: تُسجَّل ولا يُشعَر */
  const re = linkFailureOfMark({ kind: "osn.login", result: "closed", stg: "start", src: "relogin" }, 30_000)!;
  assert.equal(re.detail, "relogin");
  assert.equal(noticeFor(re, { attempts: 1, notice: null, status: "open" }), null);
});

test("تنبيهُ الخادم: رفضُ حساب العضو عند Trakt يُسجَّل بلا إشعار، والعطلُ بيد العضو يُبلغ فوراً", () => {
  const member = linkFailureOfAlert({ what: "trakt", code: "invalid_grant", hands: true });
  assert.equal(member.reason, "method");
  assert.equal(noticeFor(member, { attempts: 1, notice: null, status: "open" }), null);
  const ours = linkFailureOfAlert({ what: "kodi", code: "link", hands: true });
  /* عطلُ الخادم بعد فشلين حتى بيد العضو: انقطاعٌ عابرٌ لا يرسل «رصدنا مشكلة» للجميع */
  assert.equal(noticeFor(ours, { attempts: 1, notice: null, status: "open" }), null);
  assert.equal(noticeFor(ours, { attempts: 2, notice: null, status: "open" }), "ours");
  const spot = linkFailureOfAlert({ what: "netflix", code: "position", hands: false });
  assert.equal(noticeFor(spot, { attempts: 5, notice: null, status: "open" }), null);
  const bg = linkFailureOfAlert({ what: "plex", code: "record", hands: false });
  assert.equal(noticeFor(bg, { attempts: 1, notice: null, status: "open" }), null);
});

test("النصوصُ تسمّي المنصّةَ بلغة العضو، والمراحلُ تُقرأ", () => {
  assert.match(noticeText("ours", "shahid", "ar").title, /شاهد/);
  assert.match(noticeText("wait", "prime", "en").body, /Prime Video/);
  assert.match(noticeText("ours", "file", "ar").title, /استيراد الملف/);
  assert.match(noticeText("ours", "home", "en").title, /home server/);
  assert.equal(stageLabel("amazon.mfa"), "أمازون: رمز التحقق");
  assert.equal(durationLabel(273_595), "4 د 34 ث");
  assert.equal(durationLabel(51_000), "51 ث");
});
