import { notFound, redirect } from "next/navigation";
import { adminChanged } from "@/lib/admin";
import { fieldBase, fieldClass } from "@/components/admin/style";
import { getAmAdmin } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { getMovieIn, getTvIn, getWatchProviders, searchMulti, type Provider } from "@/lib/tmdb";
import { adminSetOfficialTitleName } from "@/lib/officialNamesActions";
import { buttonClass } from "@/components/ui/Button";
import { AdminNotice } from "@/components/admin/AdminNotice";

/**
 * 🆕 **الأسماءُ العربيّةُ الرسميّة** (قرارُ أحمد ١ ديسمبر ٢٠٢٦ «١ أ ٢ أ»، الهجرة ٢٨٧).
 *
 * العملُ الأجنبيُّ يظهر في الواجهة العربيّة باسمه كما تكتبه منصّتُه — والاسمُ يُنقل من صفحة العمل على المنصّة
 * بيد المشرف، لا يُجلب آليّاً: سحبُ كتالوجات المنصّات مخالفٌ لشروطها وغيرُ مستقرّ. وأسماءُ TMDB العربيّة لا تُعتمد
 * (يكتبها مساهموه) — تُعرض هنا للمقارنة وحدَها.
 *
 * على نمط `/admin/links`: بحثٌ بالاسم أو المعرّف → العمل → منصّاتُه في السعوديّة تلميحاً لمصدر الاسم → حفظ.
 * «إخفاء» الاسم لا يحذفه: يُبقيه هنا ويحجبه عن كلِّ قارئ (السياسةُ لا تُخرج إلّا الموثَّق).
 */

type Row = { media_type: "movie" | "tv"; tmdb_id: number; title: string; source: string; verified: boolean; updated_at: string };

const PLATFORMS = ["Disney+", "Netflix", "OSN+", "Shahid", "Prime Video", "Apple TV+", "STC tv", "Starzplay", "Crunchyroll"];

async function saveName(formData: FormData) {
  "use server";
  const media = formData.get("media") === "movie" ? "movie" : "tv";
  const id = Number(formData.get("tmdb"));
  const back = `/admin/names?id=${Number.isFinite(id) ? id : ""}&type=${media}`;
  try {
    await adminSetOfficialTitleName({
      media,
      tmdbId: id,
      title: String(formData.get("title") ?? ""),
      source: String(formData.get("source") ?? ""),
      active: formData.get("active") !== "0",
    });
  } catch (e) {
    redirect(`${back}&err=${encodeURIComponent((e as Error).message.slice(0, 120))}`);
  }
  adminChanged();
  redirect(`${back}&ok=1`);
}

export default async function AdminNamesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; id?: string; type?: string; err?: string; ok?: string }>;
}) {
  const admin = await getAmAdmin();
  if (!admin) notFound();

  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const id = Number(sp.id);
  const media = sp.type === "movie" ? "movie" : "tv";
  const picked = Number.isInteger(id) && id > 0;

  const results = q && !/^\d+$/.test(q) ? await searchMulti(q).catch(() => []) : [];

  /* الصفوفُ كلُّها، المخفيُّ معها — دالّةٌ يحرسها `am_admin()` (عميلُ الخدمة مسيَّجٌ في الويب، D-898) */
  let rows: Row[] = [];
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("admin_official_title_names");
    rows = (data ?? []) as Row[];
  } catch {
    rows = [];
  }

  let english = "";
  let tmdbArabic = "";
  let providers: Provider[] = [];
  const current = picked ? rows.find((r) => r.media_type === media && r.tmdb_id === id) ?? null : null;
  if (picked) {
    /* اللغةُ صريحةٌ في النداءين فلا يمسّهما وضعُ الأسماء ولا الاسمُ الرسميّ — المقارنةُ بما يقوله TMDB نفسُه */
    const [en, ar, prov] = await Promise.all([
      (media === "movie" ? getMovieIn(id, "en-US") : getTvIn(id, "en-US")).catch(() => null),
      (media === "movie" ? getMovieIn(id, "ar-SA") : getTvIn(id, "ar-SA")).catch(() => null),
      getWatchProviders(media, id, ["SA"]).catch(() => null),
    ]);
    const nameOf = (d: unknown) => ((d as { title?: string; name?: string } | null)?.title ?? (d as { name?: string } | null)?.name ?? "").trim();
    english = nameOf(en);
    tmdbArabic = nameOf(ar);
    if (prov && prov.region === "SA") {
      const seen = new Set<number>();
      providers = [...prov.options.flatrate, ...prov.options.free, ...(prov.options.ads ?? [])].filter(
        (p) => !seen.has(p.provider_id) && seen.add(p.provider_id),
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-22 font-bold">الأسماء العربيّة الرسميّة</h1>
        <p className="text-14 text-muted">
          اسمُ العمل كما تكتبه منصّتُه. يظهر للأعضاء في الواجهة العربيّة بدل الاسم الإنجليزيّ، ولا يمسّ الواجهة الإنجليزيّة ولا الأعمالَ العربيّة.
        </p>
      </div>

      <form className="flex gap-2" action="/admin/names" method="get">
        <input name="q" defaultValue={q} placeholder="اسم العمل أو TMDB ID" className={`${fieldClass} flex-1`} />
        <select name="type" defaultValue={media} className={`${fieldBase} shrink-0 px-2 py-2`}>
          <option value="tv">مسلسل</option>
          <option value="movie">فيلم</option>
        </select>
        <button type="submit" className={buttonClass({ size: "sm", className: "shrink-0" })}>بحث</button>
      </form>

      {q && /^\d+$/.test(q) && (
        <p className="text-14">
          <a className="text-accent" href={`/admin/names?id=${q}&type=${media}`}>
            فتح المعرّف {q} مباشرةً ←
          </a>
        </p>
      )}

      {results.length > 0 && (
        <ul className="space-y-1.5">
          {results
            .filter((r) => r.media_type === "tv" || r.media_type === "movie")
            .slice(0, 8)
            .map((r) => (
              <li key={`${r.media_type}-${r.id}`}>
                <a className="text-14 text-accent" href={`/admin/names?id=${r.id}&type=${r.media_type}`}>
                  {(r.title || r.name) ?? "—"}{" "}
                  <span className="text-muted text-12" dir="ltr">
                    {(r.release_date || r.first_air_date || "").slice(0, 4)} · {r.media_type} · {r.id}
                  </span>
                </a>
              </li>
            ))}
        </ul>
      )}

      {picked && (
        <section className="space-y-3 rounded-card border border-border bg-surface p-3">
          <h2 className="text-15 font-bold" dir="auto">
            {english || `#${id}`} <span className="text-muted text-12" dir="ltr">{media} · {id}</span>
          </h2>
          <AdminNotice err={sp.err} ok={sp.ok} okText="حُفظ الاسم — يظهر في الطلب التالي" />
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-14">
            <dt className="text-muted">الإنجليزيّ</dt>
            <dd dir="auto">{english || "—"}</dd>
            <dt className="text-muted">عربيُّ TMDB</dt>
            <dd dir="auto">{tmdbArabic && tmdbArabic !== english ? tmdbArabic : "—"}</dd>
            <dt className="text-muted">في السعوديّة على</dt>
            <dd dir="ltr" className="text-start">{providers.length ? providers.map((p) => p.provider_name).join(" · ") : "—"}</dd>
          </dl>

          <form action={saveName} className="space-y-2">
            <input type="hidden" name="tmdb" value={id} />
            <input type="hidden" name="media" value={media} />
            <input
              name="title"
              required
              defaultValue={current?.title ?? ""}
              placeholder="الاسم العربيّ كما يظهر على المنصّة"
              dir="rtl"
              className={`${fieldClass} w-full`}
            />
            <div className="flex flex-wrap items-center gap-2">
              <input
                name="source"
                required
                list="official-name-platforms"
                defaultValue={current?.source ?? providers[0]?.provider_name ?? ""}
                placeholder="المنصّة"
                dir="ltr"
                className={`${fieldClass} min-w-40 flex-1`}
              />
              <datalist id="official-name-platforms">
                {[...new Set([...providers.map((p) => p.provider_name), ...PLATFORMS])].map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
              <select name="active" defaultValue={current && !current.verified ? "0" : "1"} className={`${fieldBase} px-2 py-2`}>
                <option value="1">ظاهر</option>
                <option value="0">مخفيّ</option>
              </select>
              <button type="submit" className={buttonClass({ size: "sm" })}>حفظ</button>
            </div>
          </form>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-15 font-bold">المسجّلة ({rows.length})</h2>
        {rows.length === 0 ? (
          <p className="text-14 text-muted">لا أسماءَ مسجّلة بعد.</p>
        ) : (
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {rows.map((r) => (
              <li key={`${r.media_type}-${r.tmdb_id}`} className="flex items-center gap-2 px-3 py-2 text-14">
                <a className="min-w-0 flex-1 truncate text-accent" href={`/admin/names?id=${r.tmdb_id}&type=${r.media_type}`} dir="rtl">
                  {r.title}
                </a>
                <span className="shrink-0 text-12 text-muted" dir="ltr">
                  {r.source} · {r.media_type} · {r.tmdb_id}
                </span>
                {!r.verified && <span className="shrink-0 text-12 text-muted">مخفيّ</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
