set lock_timeout = '3s';
set statement_timeout = '60s';

-- 286 — عملٌ حذفه TMDB أو دمجه برقمٍ جديد (المهمّة ٦٧٥، أحمد ١ ديسمبر ٢٠٢٦: «نفذ مع مراجعة من وكيل خارجي»)
--
-- لماذا: «خروج آمن» في قائمة «للمشاهدة» صار يفتح «غير موجود» — TMDB يردّ 404 على رقمه (الأفلام الجديدة تُضاف إليه مرّتين
-- ثمّ يُحذف أحد الإدخالين). طلبُ أحمد: لا رسالةَ «حذفه المصدر» ولا فشل، ولا بطءَ في الفتح. فالخادمُ يجد الرقمَ الجديد (رقمُ
-- IMDb أوّلاً، وإلّا الاسمُ والسنةُ واللغةُ والمخرجُ معاً) ثمّ ينقل إليه صفوفَ الأعضاء بهذه الدالّة، ويحفظ الربطَ ليُحوَّل الفتحُ
-- بصمت. يعمل في المرور اليوميّ على الأعمال (`runNewsSlice`) قبل أن يفتحه أحد، وفي الفتح نفسِه إن سبقه العضو.
--
-- إضافيّةٌ كلُّها: جدولٌ جديدٌ بلا سياسات (الخادمُ وحده بعميل الخدمة) ودالّةٌ جديدة لا ينادِيها إلّا `service_role`. الكودُ قبلها
-- يتحمّل غيابَهما (يرجع إلى صفحةٍ مبنيّةٍ ممّا عندنا). جُرّبت على Postgres 16 محلّيٍّ بنسخةٍ من الجداول والحرّاس (المعاينةُ ناقصتُها).
-- rollback: `drop function if exists public.move_title(text, integer, integer, text); drop table if exists public.title_moves;`
-- (الصفوفُ المنقولةُ تبقى على الرقم الجديد — هو الرقمُ الحيُّ في TMDB.)

create table if not exists public.title_moves (
  media_type text not null check (media_type in ('tv', 'movie')),
  old_id integer not null check (old_id > 0),
  -- null = حاولنا ولم نجد بديلاً مؤكَّداً (يُعاد بعد أسبوع — `src/lib/titleMoves.ts`)
  new_id integer check (new_id is null or (new_id > 0 and new_id <> old_id)),
  -- imdb · search · none
  how text not null check (how in ('imdb', 'search', 'none')),
  -- عددُ الصفوف المنقولة لكلِّ جدول، أو {"error": …} إن تعثّر النقل (يُعاد في المرور التالي)
  moved jsonb,
  tried_at timestamptz not null default now(),
  primary key (media_type, old_id)
);

alter table public.title_moves enable row level security;
revoke all on public.title_moves from anon, authenticated;
grant select, insert, update on public.title_moves to service_role;

/*
 * نقلُ صفوف الأعضاء من الرقم القديم إلى الجديد — في معاملةٍ واحدة لكلِّ جدولٍ مع أخواته: إمّا تنتقل كلُّها وإمّا لا شيء
 * (الكتلةُ الداخليّة)، والربطُ يبقى في الحالين ليُحوَّل الفتح. قاعدةُ كلِّ جدولٍ واحدة: **إن كان للعضو صفٌّ على الرقم الجديد
 * فصفُّه هناك يبقى ويُحذف القديم** (لا تكرارَ ولا كسرَ لقيد التفرّد)، ثمّ ينتقل الباقي.
 * الترتيبُ مقصود: التقييماتُ قبل إعجاباتها (حارسُ `review_likes_target_guard` يطلب التقييمَ على الرقم نفسِه)، والردودُ الأمُّ قبل
 * بناتها (`review_replies_depth_guard`)، ومنشوراتُ الغرفة بعمقها تصاعداً (`title_posts_depth_guard`).
 * مُعادةُ التشغيل: نداءٌ ثانٍ بالرقمين نفسيهما ينقل ما بقي (صفرٌ إن لم يبقَ شيء).
 */
create or replace function public.move_title(p_kind text, p_old integer, p_new integer, p_how text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  n integer;
  c jsonb := '{}'::jsonb;
  d integer;
  cur integer;
begin
  if p_kind is null or p_kind not in ('tv', 'movie') or p_old is null or p_new is null
     or p_old <= 0 or p_new <= 0 or p_old = p_new or p_how is null or p_how not in ('imdb', 'search') then
    raise exception 'move_title: bad input' using errcode = '22023';
  end if;
  -- لا سلاسلَ ولا دوائر: الهدفُ نفسُه رقمٌ نُقل عنه
  if exists (select 1 from public.title_moves m where m.media_type = p_kind and m.old_id = p_new and m.new_id is not null) then
    return jsonb_build_object('ok', false, 'error', 'target_moved');
  end if;

  insert into public.title_moves as m (media_type, old_id, new_id, how, tried_at)
  values (p_kind, p_old, p_new, p_how, now())
  on conflict (media_type, old_id) do update
    set new_id = excluded.new_id, how = excluded.how, tried_at = now(), moved = null
    where m.new_id is null;

  -- ربطٌ مؤكَّدٌ سابقٌ لا يُعاد كتابتُه برقمٍ آخر
  select m.new_id into cur from public.title_moves m where m.media_type = p_kind and m.old_id = p_old;
  if cur is distinct from p_new then
    return jsonb_build_object('ok', false, 'error', 'already_moved', 'new_id', cur);
  end if;

  begin
    -- المتابعةُ (المكتبة)
    delete from public.follows o using public.follows k
     where o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new and k.user_id = o.user_id;
    update public.follows set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics n = row_count; c := c || jsonb_build_object('follows', n);

    -- التقييماتُ والتعليقات. تعليقُ العضو القديمُ المكرَّر يُحذف ومعه ردودُه وبلاغاتُه (لا تُنقل إلى تعليقه الآخر: البلاغُ عن نصٍّ
    -- لم يُبلَّغ عنه خطأٌ في الإشراف)، وإعجاباتُه يجرّها مشغّلُه `ratings_drop_likes`. الردودُ البناتُ قبل الأمّهات.
    delete from public.review_replies x using public.ratings o, public.ratings k
     where x.media_type = p_kind and x.tmdb_id = p_old and x.review_user_id = o.user_id and x.parent_id is not null
       and o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new and k.user_id = o.user_id;
    delete from public.review_replies x using public.ratings o, public.ratings k
     where x.media_type = p_kind and x.tmdb_id = p_old and x.review_user_id = o.user_id
       and o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new and k.user_id = o.user_id;
    delete from public.review_reports x using public.ratings o, public.ratings k
     where x.media_type = p_kind and x.tmdb_id = p_old and x.review_user_id = o.user_id
       and o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new and k.user_id = o.user_id;
    delete from public.ratings o using public.ratings k
     where o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new and k.user_id = o.user_id;
    update public.ratings set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics n = row_count; c := c || jsonb_build_object('ratings', n);

    delete from public.persona_reviews o using public.persona_reviews k
     where o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new and k.persona_id = o.persona_id;
    update public.persona_reviews set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics n = row_count; c := c || jsonb_build_object('persona_reviews', n);

    delete from public.review_likes o using public.review_likes k
     where o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new
       and k.review_user_id = o.review_user_id and k.liker_id = o.liker_id;
    -- إعجابٌ لم يعد له تعليقٌ ظاهرٌ على الرقم الجديد (تعليقُ شخصيّةٍ أُخفي، أو تعليقٌ حُذف) يتيمٌ أصلاً: يُحذف، وإلّا رفضه حارسُ
    -- `review_likes_target_guard` فتراجع النقلُ كلُّه (مراجعةُ T675)
    delete from public.review_likes l
     where l.media_type = p_kind and l.tmdb_id = p_old
       and not exists (select 1 from public.ratings r where r.user_id = l.review_user_id and r.tmdb_id = p_new and r.media_type = p_kind)
       and not exists (select 1 from public.persona_reviews pr where pr.persona_id = l.review_user_id and pr.tmdb_id = p_new
                         and pr.media_type = p_kind and public.persona_review_visible(pr.status, pr.publish_at));
    update public.review_likes set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics n = row_count; c := c || jsonb_build_object('review_likes', n);

    update public.review_replies set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old and parent_id is null;
    get diagnostics n = row_count;
    update public.review_replies set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics d = row_count; c := c || jsonb_build_object('review_replies', n + d);

    delete from public.review_reports o using public.review_reports k
     where o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new
       and k.review_user_id = o.review_user_id and k.reporter_id = o.reporter_id;
    update public.review_reports set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics n = row_count; c := c || jsonb_build_object('review_reports', n);

    -- الغلافُ المختار · «لا يهمّني» · تثبيتُ الغرفة · تفاعلاتُ المنشورات · إعجاباتُ النشاط
    delete from public.title_art o using public.title_art k
     where o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new and k.user_id = o.user_id;
    update public.title_art set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics n = row_count; c := c || jsonb_build_object('title_art', n);

    delete from public.dismissed_titles o using public.dismissed_titles k
     where o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new and k.user_id = o.user_id;
    update public.dismissed_titles set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics n = row_count; c := c || jsonb_build_object('dismissed_titles', n);

    delete from public.title_room_pins o using public.title_room_pins k
     where o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new and k.user_id = o.user_id;
    update public.title_room_pins set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics n = row_count; c := c || jsonb_build_object('title_room_pins', n);

    delete from public.post_reactions o using public.post_reactions k
     where o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new
       and k.user_id = o.user_id and k.reaction = o.reaction;
    update public.post_reactions set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics n = row_count; c := c || jsonb_build_object('post_reactions', n);

    delete from public.activity_likes o using public.activity_likes k
     where o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new
       and k.actor_id = o.actor_id and k.day = o.day and k.liker_id = o.liker_id;
    update public.activity_likes set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics n = row_count; c := c || jsonb_build_object('activity_likes', n);

    -- القوائم: العنصرُ وغلافُ القائمة
    delete from public.user_list_items o using public.user_list_items k
     where o.media_type = p_kind and o.tmdb_id = p_old and k.media_type = p_kind and k.tmdb_id = p_new and k.list_id = o.list_id;
    update public.user_list_items set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics n = row_count; c := c || jsonb_build_object('user_list_items', n);

    update public.user_lists set cover_tmdb_id = p_new where cover_media_type = p_kind and cover_tmdb_id = p_old;
    get diagnostics n = row_count; c := c || jsonb_build_object('user_lists', n);

    -- إشاراتُ المشاهدة من المنصّات (قيدُ التفرّد على المعلَّق وحده)
    delete from public.watch_signals o using public.watch_signals k
     where o.media_type = p_kind and o.tmdb_id = p_old and o.state = 'pending'
       and k.media_type = p_kind and k.tmdb_id = p_new and k.state = 'pending'
       and k.user_id = o.user_id and k.source = o.source
       and coalesce(k.season, -1) = coalesce(o.season, -1) and coalesce(k.episode, -1) = coalesce(o.episode, -1);
    update public.watch_signals set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics n = row_count; c := c || jsonb_build_object('watch_signals', n);

    -- غرفةُ العمل: بعمقها تصاعداً (الأمُّ قبل الردّ)، ثمّ المنشوراتُ التي تشارك هذا العمل في غرفٍ أخرى
    n := 0;
    for d in 0..3 loop
      update public.title_posts set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old and depth = d;
      get diagnostics cur = row_count; n := n + cur;
    end loop;
    update public.title_posts set tmdb_id = p_new where media_type = p_kind and tmdb_id = p_old;
    get diagnostics cur = row_count; n := n + cur;
    update public.title_posts set share_tmdb_id = p_new where share_media_type = p_kind and share_tmdb_id = p_old;
    get diagnostics cur = row_count; c := c || jsonb_build_object('title_posts', n, 'title_posts_shared', cur);

    if p_kind = 'movie' then
      delete from public.watched_movies o using public.watched_movies k
       where o.movie_tmdb_id = p_old and k.movie_tmdb_id = p_new and k.user_id = o.user_id;
      update public.watched_movies set movie_tmdb_id = p_new where movie_tmdb_id = p_old;
      get diagnostics n = row_count; c := c || jsonb_build_object('watched_movies', n);

      delete from public.movie_progress o using public.movie_progress k
       where o.movie_tmdb_id = p_old and k.movie_tmdb_id = p_new and k.user_id = o.user_id;
      update public.movie_progress set movie_tmdb_id = p_new where movie_tmdb_id = p_old;
      get diagnostics n = row_count; c := c || jsonb_build_object('movie_progress', n);
    else
      delete from public.watched_episodes o using public.watched_episodes k
       where o.show_tmdb_id = p_old and k.show_tmdb_id = p_new and k.user_id = o.user_id
         and k.season_number = o.season_number and k.episode_number = o.episode_number;
      update public.watched_episodes set show_tmdb_id = p_new where show_tmdb_id = p_old;
      get diagnostics n = row_count; c := c || jsonb_build_object('watched_episodes', n);

      delete from public.episode_ratings o using public.episode_ratings k
       where o.show_tmdb_id = p_old and k.show_tmdb_id = p_new and k.user_id = o.user_id
         and k.season_number = o.season_number and k.episode_number = o.episode_number;
      update public.episode_ratings set show_tmdb_id = p_new where show_tmdb_id = p_old;
      get diagnostics n = row_count; c := c || jsonb_build_object('episode_ratings', n);
    end if;
  exception when others then
    -- لا شيءَ من الكتلة بقي (تراجعت كلُّها)؛ الربطُ باقٍ والخطأُ مكتوبٌ فيُعاد النقلُ في المرور التالي
    -- `tried_at` يُختم في الحالين: الإعادةُ مقيَّدةٌ بساعةٍ منه (`src/lib/titleMoves.ts`) — لا نقلَ ثقيلٌ مع كلِّ فتح (مراجعةُ T675)
    update public.title_moves set moved = jsonb_build_object('error', sqlstate || ' ' || left(sqlerrm, 200)), tried_at = now()
     where media_type = p_kind and old_id = p_old;
    return jsonb_build_object('ok', false, 'error', sqlstate);
  end;

  update public.title_moves set moved = c, tried_at = now() where media_type = p_kind and old_id = p_old;
  return jsonb_build_object('ok', true, 'moved', c);
end;
$$;

revoke all on function public.move_title(text, integer, integer, text) from public, anon, authenticated;
grant execute on function public.move_title(text, integer, integer, text) to service_role;

-- تحقُّقها (بعد التشغيل):
-- select relrowsecurity from pg_class where relname = 'title_moves';                          -- true
-- select has_table_privilege('anon', 'public.title_moves', 'select');                          -- false
-- select has_function_privilege('authenticated', 'public.move_title(text,integer,integer,text)', 'execute'); -- false
-- select has_function_privilege('service_role', 'public.move_title(text,integer,integer,text)', 'execute');  -- true
