-- ============================================================================
-- 287 — الأسماءُ العربيّةُ الرسميّة للأعمال (قرارُ أحمد، ١ ديسمبر ٢٠٢٦: «١ أ ٢ أ»)
-- ============================================================================
--
-- لماذا: وضعُ الأسماء الافتراضيّ «Loopz» (D-1266) يعرض العملَ الأجنبيَّ باسمه الإنجليزيّ. وأحمد يريد أن يظهر
-- في الواجهة العربيّة باسمه العربيّ كما تكتبه منصّتُه (ديزني+، نتفليكس…) متى سجّلناه؛ وإلّا يبقى الإنجليزيّ.
-- والواجهةُ الإنجليزيّة لا تتغيّر. اسمُ TMDB العربيُّ لا يُستعمل: يكتبه مساهموه فجودتُه متفاوتة.
--
-- لماذا لا جدولَ جديد: جدولُ `title_aliases` (الهجرة ١٢٥) صُمّم للأسماء البديلة بالضبط — مفتاحُه
-- (النوع، المعرّف، اللغة، نوعُ الاسم) وسياسةُ قراءته «الموثَّق وحده». يكفي أن يقبل نوعاً ثانياً `official`،
-- ويحفظ `source` اسمَ المنصّة التي أُخذ منها الاسم.
--
-- الكتابة: دالّةُ `definer` يحرسها `am_admin()` في جسمها (D-011) وتُسجَّل في `admin_audit`. ولا حذف:
-- «إخفاءُ» الاسم يجعله غيرَ موثَّق، فتحجبه السياسةُ القائمة عن كلِّ قارئ ويبقى أثرُه.
--
-- آمنةٌ وقابلةٌ للتراجع: توسيعُ قيدٍ ودالّتان جديدتان، بلا لمسٍ لصفوفٍ قائمة.
-- التحقّقُ بعد التشغيل (قيدُ نوعِ الاسم واحدٌ ويحوي official — اسمُ القيد في الإنتاج قد يختلف فيبقى القديم):
--   select conname, pg_get_constraintdef(oid) from pg_constraint
--    where conrelid = 'public.title_aliases'::regclass and contype = 'c';
-- التراجع:
--   drop function if exists public.admin_set_official_title_name(text, integer, text, text, boolean);
--   alter table public.title_aliases drop constraint title_aliases_alias_type_check;
--   alter table public.title_aliases add constraint title_aliases_alias_type_check check (alias_type in ('translit'));
--   (يفشل الثاني إن بقيت صفوفُ `official` — تُخفى أوّلاً ثمّ تُنقل بيد أحمد.)
-- ============================================================================

alter table public.title_aliases drop constraint if exists title_aliases_alias_type_check;
alter table public.title_aliases
  add constraint title_aliases_alias_type_check check (alias_type in ('translit', 'official'));

create or replace function public.admin_set_official_title_name(
  p_media  text,
  p_tmdb   integer,
  p_title  text,
  p_source text,
  p_active boolean default true
)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_title  text := btrim(coalesce(p_title, ''));
  v_source text := btrim(coalesce(p_source, ''));
begin
  if not public.am_admin() then
    raise exception 'forbidden';
  end if;
  if p_media not in ('movie', 'tv') then
    raise exception 'bad media';
  end if;
  if p_tmdb is null or p_tmdb < 1 or p_tmdb > 100000000 then
    raise exception 'bad id';
  end if;
  if length(v_source) not between 1 and 40 then
    raise exception 'bad source';
  end if;
  -- الاسمُ العربيُّ عربيٌّ: حرفٌ عربيٌّ واحدٌ على الأقلّ (العناوينُ المختلطة «ولاد رزق 3» عربيّة) — حرفٌ لا رقمٌ
  -- ولا علامةُ ترقيم: «١٢٣» و«؟» وحدَهما ليسا اسماً
  if length(v_title) not between 1 and 300 or v_title !~ '[ء-ي]' then
    raise exception 'bad title';
  end if;

  insert into public.title_aliases as a
    (media_type, tmdb_id, locale, alias_type, title, source, verified, updated_at)
  values
    (p_media, p_tmdb, 'ar', 'official', v_title, v_source, coalesce(p_active, true), now())
  on conflict (media_type, tmdb_id, locale, alias_type)
  do update set
    title      = excluded.title,
    source     = excluded.source,
    verified   = excluded.verified,
    updated_at = now();

  perform public.log_admin('set_official_title_name', null,
    jsonb_build_object('media', p_media, 'tmdb', p_tmdb, 'title', v_title,
                       'source', v_source, 'active', coalesce(p_active, true)));
end;
$$;

revoke all on function public.admin_set_official_title_name(text, integer, text, text, boolean) from public, anon;
grant execute on function public.admin_set_official_title_name(text, integer, text, text, boolean) to authenticated;

-- قراءةُ الإدارة: الصفوفُ كلُّها والمخفيُّ معها (السياسةُ العامّة لا تُخرج إلّا الموثَّق، وعميلُ الخدمة مسيَّجٌ
-- في الويب — D-898). أحدثُ ألفٍ تكفي صفحةً تُدار بيدٍ واحدة.
create or replace function public.admin_official_title_names()
returns table (media_type text, tmdb_id integer, title text, source text, verified boolean, updated_at timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.am_admin() then
    raise exception 'forbidden';
  end if;
  return query
    select a.media_type, a.tmdb_id, a.title, a.source, a.verified, a.updated_at
      from public.title_aliases a
     where a.locale = 'ar' and a.alias_type = 'official'
     order by a.updated_at desc
     limit 1000;
end;
$$;

revoke all on function public.admin_official_title_names() from public, anon;
grant execute on function public.admin_official_title_names() to authenticated;
