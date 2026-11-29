import React from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import type { HomeFriendCard, HomeFriendWho } from "../contracts";
import { friendBadge } from "@/core/contracts/home";
import { avatarSource } from "../avatarSource";

/**
 * ====== 🆕 D-1353 — مَن يشاهد العمل من أصدقائك ======
 *
 * طلبُ أحمد ١١ أكتوبر بلقطة صفّ «يشاهده أصدقاؤك»: «ليش ما نضيف مين الشخص اللي يتابع العمل هذا؟» — واختار من ثماني صور
 * الشكلَ الرابع: **سطرٌ تحت الملصق خارجَه** (صورٌ دائريّةٌ صغيرةٌ ثمّ الاسم)، لا شيءَ فوق الصورة. وقراراتُه معه:
 * - **المصدرُ نشاطُ من تتابعهم** (ما يبني الصفَّ أصلاً)، لا «كلُّ من يتابع العمل» — بلا استعلامٍ جديد.
 * - **صديقٌ واحدٌ ⇒ الضغطةُ تفتح ملفَّه**؛ أكثر ⇒ قائمةُ الأسماء.
 * - **التطبيقُ وحدَه الآن** (الويبُ يبقى ملصقاً بلا سطر).
 *
 * ⚖️ **من أخفى اسمَه لا يُسمّى**: يصل من الخادم بلا اسمٍ ولا صورة (`others`) فيدخل العدَّ وحدَه — «و٢ آخرين».
 * ⚖️ **الملصقُ يفتح العمل والسطرُ يفتح الناس**: منطقتان منفصلتان، فلا يتنازع هدفان على ضغطة.
 */
export const WHO_H = 30;
const AV = 20;

function Face({ uri, size, ring }: { uri: string | null; size: number; ring: string }) {
  const { tokens } = useApp();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1.5, borderColor: ring, alignItems: "center", justifyContent: "center" }}>
      {uri ? <Image source={avatarSource(uri)} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name="people" size={size * 0.5} color={tokens.muted} />}
    </View>
  );
}

/**
 * 🆕 D-1445 — **ماذا فعل صديقُك بالعمل** (أحمد ١٦ أكتوبر: «كيف الواحد يفرّق بين اللي قيّم واللي شاهد بس والحلقة»، «يهمّني تقييمه
 * وأنه شاهد»): حالُ أحدثِ صديقٍ له حال — ★ تقييمُه (ذهبيّ) · ✓ خلّصه (أخضر) · ▶ آخرُ موسمٍ وحلقة. الحالُ من الخادم (`friendBadge`
 * نفسُها في الويب)؛ لا حالَ ⇒ لا شيء.
 * ↪️ T608 (q53 «أ» — لقطةُ أحمد ٢٨ نوفمبر: «احذفها من زاوية البوستر لأن صورة الشخص تحت يكفي، يسار اسم الشخص في نفس الصف تحط
 * العلامة») — **ينقض موضعَ D-1445 لا مضمونَه**: الحالُ خرج من زاوية الملصق إلى سطر الأسماء بعد الاسم، فالملصقُ نظيفٌ والوجهُ لا يتكرّر.
 */
function friendStatus(card: Pick<HomeFriendCard, "people">): { label: string; tone: "accent" | "success" | "fg" } | null {
  const who = (card.people ?? []).find((p) => friendBadge(p.state));
  const b = who ? friendBadge(who.state) : null;
  if (!b) return null;
  /* 🆕 D-1503 — «★ ٩ · E3»: تقييمُه للحلقة التي وصلها */
  const label =
    b.kind === "rated" ? `★ ${b.rating}` : b.kind === "ep_rated" ? `★ ${b.rating} · E${b.episode}` : b.kind === "done" ? "✓" : b.episode ? `▶ S${b.season} · E${b.episode}` : `▶ S${b.season}`;
  return { label, tone: b.kind === "rated" || b.kind === "ep_rated" ? "accent" : b.kind === "done" ? "success" : "fg" };
}

/* الشارةُ على زجاجٍ داكنٍ ثابت في السمتين، فلونُها ثابتٌ أيضاً: أصفرُ العلامة وأخضرُ النجاح كما هما، والأبيضُ للتقدّم */
const GLASS_ACCENT = "#FFD400";
const GLASS_SUCCESS = "#22c55e";

/**
 * ↪️ T636 (q86 «أ» — لقطةُ أحمد ٢٩ نوفمبر: «رجّعها مثل ما كانت أيقونة الشخص والتقييم ووين واصل في رأس الصفحة لكن بدون إطار ذهبي»)
 * — **ينقض T608**: الشارةُ عادت إلى زاوية الملصق العليا (وجهُ الصديق + ★/✓/▶)، **بلا إطارٍ ملوّن** — اللونُ في الرمز وحده —
 * والحالُ خرج من سطر الأسماء فلا يتكرّر. على الزاوية العليا عند النهاية؛ ملصقاتُ «أصدقائك» لا تحمل شارةَ حلقةٍ أو عدّاد هناك،
 * وعلامةُ الإيقاف عند البداية — فلا تتزاحمان. هي شارةُ D-1445 نفسُها عائدةً (لا عائلةٌ جديدة)، بلا إطارها وحده.
 */
export function FriendBadge({ card }: { card: HomeFriendCard }) {
  const who = (card.people ?? []).find((p) => friendBadge(p.state));
  const st = friendStatus(card);
  if (!who || !st) return null;
  const color = st.tone === "accent" ? GLASS_ACCENT : st.tone === "success" ? GLASS_SUCCESS : "#fff";
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel={`${who.name} · ${st.label}`}
      style={{ position: "absolute", top: 8, end: 8, maxWidth: "86%", flexDirection: "row", alignItems: "center", gap: 5, paddingStart: 3, paddingEnd: 8, minHeight: 24, paddingVertical: 2, borderRadius: 12, borderWidth: 0, backgroundColor: "rgba(0,0,0,0.72)" }}
    >
      <Face uri={who.avatar_url} size={18} ring="transparent" />
      {/* «▶ S12 · E104» على ملصقٍ بعرض ~٩٥ يصغر قليلاً قبل أن يُقطع (مراجعةُ آيفون) */}
      <Text size={12} weight="700" color={color} numberOfLines={1} maxFontSizeMultiplier={1.15} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flexShrink: 1, writingDirection: "ltr" }}>{st.label}</Text>
    </View>
  );
}

/** ما يقوله السطر: اسمٌ · اسمان · أو صورتان و«+ن» */
export function whoOf(card: Pick<HomeFriendCard, "people" | "others">) {
  const people = card.people ?? [];
  const others = card.others ?? 0;
  return { people, others, total: people.length + others };
}

/**
 * السطرُ تحت الملصق. `onPress` يأخذ ما يُفتح: اسمَ مستخدمٍ (صديقٌ واحدٌ ظاهر) أو البطاقةَ (قائمةُ الأسماء).
 * بلا أحدٍ يُسمّى (الكلُّ أخفى اسمَه) يُقرأ ولا يُضغط.
 */
/* ↪️ T636 — `badge`: الحالُ على زاوية الملصق (`FriendBadge`) فلا يُكرَّر هنا — صفُّ الرئيسيّة وورقةُ «الكل» كلاهما. بلاه يبقى
   بعد الاسم كما في T608 (لمن يرسم السطرَ بلا شارة) */
export function FriendsWhoLine({ card, onProfile, onNames, badge = false }: { card: HomeFriendCard; onProfile: (username: string) => void; onNames: (card: HomeFriendCard) => void; badge?: boolean }) {
  const { t, tokens, locale } = useApp();
  const sep = locale === "en" ? ", " : "، ";
  const { people, others, total } = whoOf(card);
  if (total === 0) return <View style={{ height: WHO_H }} />;
  const shown = people.slice(0, 2);
  const rest = total - shown.length;
  const single = people.length === 1 && others === 0;
  const status = badge ? null : friendStatus(card);
  const label = people.length === 0 ? t.friendsCount(others) : rest > 0 ? `+${rest}` : shown.map((p) => p.name).join(sep);
  const press = people.length === 0 ? undefined : single && people[0].username ? () => onProfile(people[0].username!) : single ? undefined : () => onNames(card);
  return (
    <Pressable onPress={press} disabled={!press} hitSlop={{ top: 4, bottom: 8 }} accessibilityRole={press ? "button" : undefined} accessibilityLabel={`${people.length ? [...people.map((p) => p.name), others ? t.andOthers(others) : ""].filter(Boolean).join(sep) : label}${status ? ` · ${status.label}` : ""}`} style={{ height: WHO_H, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 2, overflow: "hidden" }}>
      {shown.length > 0 ? (
        <View style={{ flexDirection: "row" }}>
          {shown.map((p, i) => (
            <View key={i} style={{ marginStart: i > 0 ? -7 : 0, zIndex: 2 - i }}>
              <Face uri={p.avatar_url} size={AV} ring={tokens.bg} />
            </View>
          ))}
        </View>
      ) : (
        <Icon name="people" size={14} color={tokens.muted} />
      )}
      <Text size={12} muted numberOfLines={1} style={{ flexShrink: 1, minWidth: status ? 28 : 0 }}>{label}</Text>
      {status ? (
        <Text size={12} weight="700" numberOfLines={1} color={status.tone === "accent" ? tokens.accent : status.tone === "success" ? tokens.success : tokens.fg} style={{ flexShrink: 1, writingDirection: "ltr" }}>
          {status.label}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** قائمةُ الأسماء — جسدُ ورقة: صفٌّ لكلِّ صديق يفتح ملفَّه، وسطرُ «وآخرين» لمن أخفوا أسماءهم */
export function FriendsNames({ people, others, onProfile }: { people: HomeFriendWho[]; others: number; onProfile: (username: string) => void }) {
  const { t, tokens } = useApp();
  return (
    <View style={{ marginTop: -8 }}>
      {people.map((p, i) => (
        <Pressable
          key={`${p.username ?? p.name}-${i}`}
          onPress={p.username ? () => onProfile(p.username!) : undefined}
          disabled={!p.username}
          accessibilityRole={p.username ? "link" : undefined}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 8, opacity: pressed ? 0.7 : 1, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: tokens.border })}
        >
          <Face uri={p.avatar_url} size={40} ring="transparent" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text size={15} weight="600" numberOfLines={1}>{p.name}</Text>
            {p.username ? <Text size={12} muted numberOfLines={1}>{`@${p.username}`}</Text> : null}
          </View>
        </Pressable>
      ))}
      {others > 0 ? <Text size={13} muted style={{ paddingTop: 12 }}>{people.length > 0 ? t.andOthers(others) : t.friendsCount(others)}</Text> : null}
    </View>
  );
}
