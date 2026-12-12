import type { NextRequest } from "next/server";
import { getOutgoingRequestIds, getUser } from "@/lib/data";
import {
  getT,
  getTabPrefs,
  getFeedStrangers,
  getFeedRatings,
  getFeedSort,
  getTalkFollowedOnly,
  getTalkSort,
  getTranslateEnabled,
  getHiddenRails,
} from "@/lib/locale";
import { applyTabPrefs, defaultTab } from "@/core/tabPrefs";
import { railsHiddenFor, railOff } from "@/core/railPrefs";
import { boardRows } from "@/core/communityFeed";
import { BOARD_ALL, BOARD_PREVIEW, VETERANS, COMMUNITY_PAGER_TABS, asCommunityTab, type CommunityPagerTab } from "@/core/communityParams";
import { buildCommunity, refreshCommunityAfter } from "@/lib/communityCore";
import { feedRows, roomOut, listOut, followsLoopz } from "@/lib/communityPayload";
import { vividizeFeed } from "@/lib/vividPoster";
import { backdropFeed } from "@/lib/feedBackdrop";
import { handle, limited, personasAware } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import type { CommunityPayload } from "@/core/contracts/community";

/**
 * `GET /api/v1/community` — «المجتمع» بتبويباته الثلاثة للتطبيق (Phase 11-M · M0).
 *
 * 🔑 **ما تقرؤه `/people` حرفاً** (`lib/communityCore.ts`) — والتفضيلاتُ من كوكيزها نفسِها
 * (جرّةُ الكوكي مشتركةٌ بين `fetch` والـWebView في أندرويد، D-997)، فورقةُ الأدوات في الويب
 * وفي التطبيق تقرأ قيمةً واحدة.
 * 🔑 **مفتوحٌ للزائر** (D-627) كالصفحة: `me_id` فارغ، والخطُّ «الأفضل» (D-629)، وخمسُ غرفٍ (D-628).
 * `?scope=following` للعضو وحدَه (D-628).
 */
export async function GET(req: NextRequest) {
  /* 🆕 PF-05 (وكيل الأداء ٨ ديسمبر: المجتمعُ بلا رقمٍ من داخل الخادم، فلا يُعرف أين يذهب وقتُه) — **مراحلُ الطلب في `Server-Timing`**
     كما في الرئيسيّة (PF-01) والملفّ (T663)، تفصل الانتظارَ عن الحساب: `auth` · `pre` اللغةُ وإطلاقُ التجديد · `core` بناءُ المجتمع ·
     `prefs` الإعدادات · `rows` ترتيبُ الخطّ وشرائحه · `art` الملصقاتُ والخلفيّات · `build` بناءُ الردّ. أسماءُ مراحلَ ومددٌ فقط — لا هويّةَ ولا نصّ */
  const t0 = performance.now();
  let last = t0;
  const laps: string[] = [];
  const lap = (stage: string) => {
    const now = performance.now();
    laps.push(`${stage};dur=${Math.round(now - last)}`);
    last = now;
  };
  const res = await handle(async () => {
    const user = await getUser();
    lap("auth");
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
    const lim = limited(`v1:community:${user?.id ?? ip}`, 30, 60_000);
    if (lim) return lim;
    /* T751 — يبدأ الآن مع بناء المجتمع لا بعده (نداءٌ صغيرٌ مخزَّن) — وبعد الحدّ: الطلبُ المردودُ لا يسأل القاعدة */
    const askedP = user ? getOutgoingRequestIds().then((s) => s ?? new Set<string>()) : null;

    const { locale, t } = await getT();
    /* 🆕 PF-06 (قياس الأداء ٨ ديسمبر: تسعُ موجاتٍ متتالية ≈ ١ث في المعالج) — **الإعداداتُ تُقرأ مع الخطّ لا قبله**: كانت موجةً
       كاملةً (قراءةُ الملفّ الشخصيّ) قبل أوّل قراءةٍ للمجتمع، ولا تحتاجها تلك القراءةُ. ما يحتاجه البناءُ منها (الترجمةُ وترتيبُ
       الغرف) يُمرَّر وعداً يُنتظر حيث يُستعمل، والباقي يُنتظر بعد البناء. والفشلُ يُرمى كما كان */
    const prefsP = Promise.all([
      getTabPrefs("community"),
      getHiddenRails(),
      getFeedStrangers(),
      getFeedSort(),
      getTalkFollowedOnly(),
      getTalkSort(),
      getTranslateEnabled(),
      getFeedRatings(),
    ]);
    prefsP.catch(() => {});
    /* 🆕 PF-06 — سؤالا التجديد يُطلقان الآن ويُنتظران بعد الإرسال (`after`) — لا موجتان في طريق الردّ */
    await refreshCommunityAfter(true);
    lap("pre");
    const scope: "all" | "following" =
      user && req.nextUrl.searchParams.get("scope") === "following" ? "following" : "all";

    /* 🆕 D-1201 — **الغرفُ كلُّها تُرسل وكلٌّ يحمل `mine`**: شريحتا «الكل · أعمالي» تُرشِّحان في يد التطبيق بلا جلب
       (كان المفتاحُ يُرشِّح هنا — D-306)، والترتيبُ بتفضيله (`talkSort`). الويبُ يبقى يُرشِّح على الخادم. */
    /* 🆕 R58 — منشوراتُ النقاش و«النقاش العام» لمن يعرفهما وحدَه: نسخةٌ أقدم من التطبيق ترسم صفّاً لا تعرفه رأياً فتنكسر */
    const wantTalk = req.nextUrl.searchParams.get("talk") === "1";
    /* 🆕 T457 — بطاقاتُ التقييمات المجمّعة لتطبيقٍ يعرفها وحدَه (نهجُ `talk` نفسُه) — والمفتاحُ يُخفيها في يده بلا جلب */
    const wantRatings = req.nextUrl.searchParams.get("ratings") === "1";
    /* 🆕 T603 — صفوفُ الأعضاء بعشرة تُمرَّر (أحمد اعتمد «أ» من الجولة الأولى): للتطبيق الذي يرسمها صفّاً أفقيّاً وحدَه (`rows=10`)
       — نسخةٌ أقدم ترسم الثلاثة شبكةً، وعشرةٌ فيها أربعةُ أسطرٍ ونصف */
    const boardRowsN = req.nextUrl.searchParams.get("rows") === "10" ? BOARD_ALL : BOARD_PREVIEW;
    /* 🆕 D-1605 — مراجعاتُ الشخصيّات المتابَعة في الخطّ لتطبيقٍ يعرفها وحدَه (D-1565: الأقدمُ لا يرسم شارتَها) */
    const core = await buildCommunity({
      user,
      locale,
      scope,
      allView: null,
      translateOn: prefsP.then((p) => p[6]),
      talkFollowedOnly: false,
      talkSort: prefsP.then((p) => p[5]),
      talk: wantTalk,
      personas: await personasAware(),
      preview: boardRowsN,
    });
    lap("core");
    const [tabPrefs, hiddenAll, showStrangers, feedSort, talkFollowedOnly, talkSort, translateOn, showRatings] = await prefsP;
    lap("prefs");

    /* التبويبُ الأوّلُ بترتيب صاحبه (جوابُ أحمد ٢٨ سبتمبر: `defaultTab(tabPrefs, "activity")`) */
    const initial = asCommunityTab(defaultTab(tabPrefs, "activity")) as CommunityPagerTab;
    const visible = applyTabPrefs(
      COMMUNITY_PAGER_TABS.map((key) => ({ key })),
      tabPrefs,
      initial,
    ).map((x) => x.key);

    const hiddenRails = railsHiddenFor(hiddenAll, "community");
    const off = (k: Parameters<typeof railOff>[1]) => railOff(hiddenRails, k);
    const meId = user?.id ?? "";
    const sort = user ? feedSort : "top";
    /* 🆕 D-1207 — المرتِّبُ يقول إن كان شهرُ «الأكثر تفاعلاً» صامتاً */
    const feedReport = { quiet: false };
    const feedOut = feedRows(core, { meId, showStrangers, sort, t, locale, report: feedReport, ratings: wantRatings });
    /* 🆕 D-1228 — **الشرائحُ الأربع في الردّ نفسِه** (تسجيلُ أحمد: «من أتابعهم» تتأخّر ~٢ث): كانت كلُّ ضغطةٍ تكتب التفضيلَ ثمّ تعيد
       جلبَ المجتمع كلِّه — نداءان متتاليان والخطُّ القديمُ ظاهرٌ بينهما. الترتيبُ دالّةٌ نقيّةٌ على البيانات نفسِها (`orderCommunityFeed`)،
       فتُحسب الأربعُ هنا ويبدّل التطبيقُ بينها في يده؛ الويبُ يبقى يرشّح على الخادم. */
    const variants: NonNullable<CommunityPayload["feed"]["variants"]> = [];
    const extra: CommunityPayload["feed"]["rows"] = [];
    if (user) {
      const seen = new Set(feedOut.map((r) => r.key));
      /* T636 — «لك» (الكل بالشريط مخفيّاً) شريحةٌ خامسة: الأحدثُ مدفوعاً بالتفاعل (`FORYOU_BOOST_MS`) */
      for (const strangers of [true, false])
        for (const vs of strangers ? (["smart", "latest", "foryou"] as const) : (["smart", "latest"] as const)) {
          const same = strangers === showStrangers && vs === feedSort;
          const rep = { quiet: false };
          const rows = same ? feedOut : feedRows(core, { meId, showStrangers: strangers, sort: vs, t, locale, report: rep, ratings: wantRatings });
          for (const r of rows)
            if (!seen.has(r.key)) {
              seen.add(r.key);
              extra.push(r);
            }
          variants.push({ strangers, sort: vs, keys: rows.map((r) => r.key), quiet: vs === "smart" && (same ? feedReport.quiet : rep.quiet) });
        }
    }
    lap("rows");

    /* 🆕 D-1448 — الملصقُ الداكنُ يُستبدل بأخٍ ملوّن (التطبيقُ وحدَه؛ الويبُ يرسم من بياناته) — بمهلةٍ لا تؤخّر الخطّ */
    /* 🆕 T602 — وخلفيّةُ العمل للافتة تحت الرأي، بالمهلة نفسِها وفي الوقت نفسِه */
    await Promise.all([vividizeFeed([...feedOut, ...extra], locale === "en" ? "en" : "ar"), backdropFeed([...feedOut, ...extra])]);
    lap("art");

    const payload: CommunityPayload = {
      viewer: { signed_in: !!user, me_id: user?.id ?? null, admin: core.amAdmin },
      tabs: { visible, initial: (COMMUNITY_PAGER_TABS as readonly string[]).includes(initial) ? initial : "activity" },
      prefs: user
        ? {
            strangers: showStrangers,
            sort: feedSort,
            talk_followed: talkFollowedOnly,
            talk_sort: talkSort,
            translate: translateOn,
            ratings: showRatings,
            tabs: tabPrefs,
            hidden_rails: [...hiddenAll],
          }
        : null,
      feed: {
        rows: feedOut,
        sort,
        /* 🆕 D-1207 — «الأكثر تفاعلاً» في شهرٍ بلا تفاعل */
        quiet: sort === "smart" && feedReport.quiet,
        empty_text: t.feedEmptyForYou,
        follow_loopz: followsLoopz(core),
        ...(user ? { variants, extra } : {}),
      },
      rooms: core.roomsShown.map((r) => roomOut(core, r, t, locale)),
      ...(user ? { library_rooms: core.libraryRooms.map((r) => roomOut(core, r, t, locale)) } : {}),
      ...(wantTalk
        ? { general_room: { posts: core.generalRoom?.posts ?? 0, last_at: core.generalRoom?.lastPostAt ?? null, faces: core.generalRoom?.faces ?? [] } }
        : {}),
      board: {
        /* 🆕 T896 — «كتّاب مخضرمون» أوّلَ اللوحة: عشرةٌ دائماً (لا يتبع `rows`) — خادمٌ أقدمُ لا يرسله فيغيب القسم */
        veterans: off("veterans") ? null : boardRows(core.veterans, "veterans", VETERANS.preview),
        featured: off("featured") ? null : boardRows(core.featured, "featured", boardRowsN),
        top: off("topweek") ? null : boardRows(core.board, "top", boardRowsN),
        reviews: off("topreviews") ? null : core.topReviews,
        talked_about: off("talked") || !core.talkedAbout ? null : roomOut(core, core.talkedAbout, t, locale),
        lists: off("savedlists") ? null : core.savedLists.map((c) => listOut(c, locale)),
        /* T619 (س٦١ «ب») — الصاعدون صفُّ وجوهٍ يُمرَّر كالمميّزين، فيصلون بعدد الصفّ لا ثلاثةً */
        rising: off("rising") ? null : boardRows(core.rising, "rising", boardRowsN),
        /* 🆕 D-1608 — آخرَ اللوحة، ولا مفتاحَ إطفاءٍ له (ليس صفّاً من صفوف الأدوات) */
        personas: core.personaBoard,
        empty: core.peopleEmpty,
      },
      following_ids: [...core.boardFollowing],
      /* 🆕 T751 — «طلبتَ المتابعة» من أوّل فتح (بطاقاتُ الأعضاء) */
      requested_ids: askedP ? [...(await askedP)] : [],
    };
    lap("build");
    return ok(payload);
  });
  /* الترويسةُ قياسٌ لا يُكسر به ردّ */
  try {
    res.headers.set("Server-Timing", [...laps, `total;dur=${Math.round(performance.now() - t0)}`].join(", "));
  } catch {}
  return res;
}
