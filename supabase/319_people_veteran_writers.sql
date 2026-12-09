-- ============================================================
--  ٣١٩ — people_veteran_writers · «كتّاب مخضرمون» (T896)
--  تُشغَّل بعد 318_import_serializd.sql
--
--  **طلبُ أحمد (٩ ديسمبر):** قسمٌ أوّلَ تبويب الأعضاء يُظهر كلَّ من
--  بلغت مراجعاتُه المكتوبة ١٠٠ فأكثر («٢أ») — ما كتبه في Loopz وما
--  استورده معاً — مرتّبين بالعدد، والرقمُ المعروضُ هو العددُ كلُّه.
--
--  ================= لماذا دالّةٌ ثالثة =================
--
--  `people_featured` نافذةُ تسعين يوماً وتجمع المشاركات والآراء، و
--  `people_all_totals` تستثني المستورد (٢٥٨) وتُسأل عن هويّاتٍ معروفة.
--  **وهذا السؤالُ غيرُهما**: كلُّ الزمن، والآراءُ وحدها، والمستوردُ
--  داخلٌ، والعتبةُ تختار الأشخاص لا الهويّاتُ المرسلة.
--  **والشكلُ نفسُه بالضبط** (أعمدةُ `people_featured` العشرة) كي يقرأها
--  `getPeopleFeatured`/`PeopleLeaderRow` بلا نوعٍ ثانٍ:
--  `posts = 0` و`likes_in = 0` و`reviews = total`.
--
--  **نفسُ الحرّاس**: لا زائرَ ولا حسابَ نظامٍ ولا موقوفَ ولا محظور.
--  آمنةٌ للإعادة، ولا جدولَ ولا عمودَ ولا سياسة.
-- ============================================================

begin;

create or replace function public.people_veteran_writers(
  p_min   integer default 100,
  p_limit integer default 200
)
returns table (
  user_id     uuid,
  nickname    text,
  username    text,
  avatar_url  text,
  hide_name   boolean,
  posts       integer,
  reviews     integer,
  likes_in    integer,
  total       integer,
  prev_total  integer
)
language sql
stable
security definer
set search_path = public
as $$
  with written as (
    --  كلُّ رأيٍ مكتوبٍ على عمل — في Loopz أو مستوردٌ (`imported_from` لا يُستثنى هنا)
    select g.user_id, count(*)::int c
    from public.ratings g
    where g.review is not null and length(btrim(g.review)) > 0
    group by g.user_id
    having count(*) >= greatest(coalesce(p_min, 100), 1)
  )
  select
    p.id,
    case when coalesce(p.hide_name, false) then null else p.nickname end,
    case when coalesce(p.hide_name, false) then null else p.username end,
    case when coalesce(p.hide_name, false) then null else p.avatar_url end,
    coalesce(p.hide_name, false),
    0,
    w.c,
    0,
    w.c,
    0
  from written w
  join public.profiles p on p.id = w.user_id
  where auth.uid() is not null
    and coalesce(p.is_system, false) = false
    and p.suspended_at is null
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = auth.uid())
    )
  order by w.c desc, p.id
  limit least(greatest(coalesce(p_limit, 200), 1), 500);
$$;

revoke all on function public.people_veteran_writers(integer, integer) from public;
grant execute on function public.people_veteran_writers(integer, integer) to authenticated;

commit;

-- ============================================================
--  التحقّق بعد التشغيل — صفٌّ واحد
-- ============================================================
-- select
--   (select count(*)::int from pg_proc where proname = 'people_veteran_writers') as fns,
--   (select count(*)::int from (
--      select user_id from public.ratings
--      where review is not null and length(btrim(review)) > 0
--      group by user_id having count(*) >= 100) x)                         as writers_100;
--
--  **المتوقَّع:** `fns=1`، و`writers_100` عددُ من سيظهرون (قبل حرّاس النظام والحظر).
--  ⚠️ نداءُ الدالّة بدور `postgres` يعود فارغاً (`auth.uid()` فارغ) — وهذا الحارسُ يعمل.
