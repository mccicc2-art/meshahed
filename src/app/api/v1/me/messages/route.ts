import type { NextRequest } from "next/server";
import { getUnreadShares, getUnreadSignals } from "@/lib/data";
import { getT } from "@/lib/locale";
import { buildInbox } from "@/lib/messagesCore";
import { getGroups } from "@/lib/groupsCore";
import { handle, limited, requireUser } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { replyEventOut, type MessagesPayload } from "@/core/contracts/messages";

/**
 * `GET /api/v1/me/messages` — صندوقُ الوارد للتطبيق (Phase 11-M · M4): ما تقرؤه `/messages` حرفاً (`lib/messagesCore.ts`)
 * مع شارتَي التبويبين. **يُطلب ثانيةً عند كلِّ إشارة Realtime وكلَّ ٢٠ ثانية** (D-069) — فالحدُّ ستّون في الدقيقة:
 * دفقةُ رسائلَ في محادثةٍ حيّة لا تُحبس، وحلقةٌ هاربةٌ في التطبيق لا تُغرق القاعدة.
 */
export async function GET(req: NextRequest) {
  /* 🆕 PF-05 (وكيل الأداء ٨ ديسمبر: صندوقُ الوارد يُطلب كلَّ ٢٠ ثانية ولا رقمَ من داخل الخادم يقول أين يذهب وقتُه) — **مراحلُ الطلب
     في `Server-Timing`** كما في الرئيسيّة (PF-01): `auth` · `locale` اللغة · `db` الصندوقُ والشارتان والقروبات · `build` بناءُ الردّ.
     أسماءُ مراحلَ ومددٌ فقط — لا هويّةَ ولا نصّ */
  const t0 = performance.now();
  let last = t0;
  const laps: string[] = [];
  const lap = (stage: string) => {
    const now = performance.now();
    laps.push(`${stage};dur=${Math.round(now - last)}`);
    last = now;
  };
  const res = await handle<MessagesPayload>(async () => {
    const auth = await requireUser();
    lap("auth");
    if (!auth.ok) return auth;
    const lim = limited(`v1:messages:${auth.user.id}`, 60, 60_000);
    if (lim) return lim;
    const { locale } = await getT();
    lap("locale");
    const withId = req.nextUrl.searchParams.get("with");
    const [{ conversations, startable, peer, canMessage }, messages, signals, { groups, canCreate }] = await Promise.all([
      buildInbox(locale, withId),
      getUnreadShares(),
      getUnreadSignals(),
      /* 🆕 القروبات (الهجرة ٢٠٥) — قبل الهجرة تعود فارغةً فلا يتغيّر الصندوق */
      getGroups(),
    ]);
    lap("db");
    const payload: MessagesPayload = {
      me_id: auth.user.id,
      conversations: conversations.map((c) => ({
        person_id: c.personId,
        person: c.person,
        /* الأحداثُ بحقولها المنشورة وحدَها — `title_secondary` وما أضافته الترجمةُ لا يعبر */
        events: c.events.map((e) =>
          e.kind === "share"
            ? { kind: "share" as const, id: e.id, mine: e.mine, tmdb_id: e.tmdb_id, media_type: e.media_type, title: e.title, poster_path: e.poster_path, note: e.note, created_at: e.created_at, ...(e.mine && typeof e.read === "boolean" ? { read: e.read } : {}) }
            : e.kind === "list"
              ? { kind: "list" as const, id: e.id, mine: e.mine, list_id: e.list_id, list_name: e.list_name, item_count: e.item_count, note: e.note, created_at: e.created_at, ...(e.mine && typeof e.read === "boolean" ? { read: e.read } : {}) }
              : /* 🆕 D-1400 — والـGIF والصورةُ معه (D-1387)؛ قبلها كانا يسقطان هنا فتفرغ فقاعتُهما في التطبيق */
                replyEventOut(e),
        ),
        last_at: c.lastAt,
        unread: c.unread,
        latest_share_id: c.latestShareId,
      })),
      startable,
      unread: { messages, signals },
      /* 🆕 D-1380 — خيطٌ لم يبدأ بعد (`?with=`): هويّتُه وحكمُ البوّاب */
      peer,
      can_message: canMessage,
      groups,
      can_create_group: canCreate,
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
