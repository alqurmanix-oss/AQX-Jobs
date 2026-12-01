-- AQX Jobs read-only security regression checks.
-- Run with a privileged database connection against AQX-Engine.
-- Each failed invariant raises an exception; this script makes no data changes.

do $$
declare
  v_missing_rls integer;
  v_open_policies integer;
  v_missing_fk_indexes integer;
  v_bad_views integer;
  v_public_buckets integer;
  v_bad_application_guard integer;
begin
  select count(*) into v_missing_rls
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'jobs'
    and c.relkind = 'r'
    and not c.relrowsecurity;

  if v_missing_rls <> 0 then
    raise exception 'Jobs RLS regression: % tables without RLS', v_missing_rls;
  end if;

  select count(*) into v_open_policies
  from pg_policies
  where schemaname = 'jobs'
    and (qual in ('true', '(true)') or with_check in ('true', '(true)'));

  if v_open_policies <> 0 then
    raise exception 'Jobs policy regression: % unconditional policies', v_open_policies;
  end if;

  with fk as (
    select c.oid, c.conrelid,
           array_agg(a.attname order by k.ord) as cols
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    join unnest(c.conkey) with ordinality k(attnum, ord) on true
    join pg_attribute a on a.attrelid = t.oid and a.attnum = k.attnum
    where c.contype = 'f' and n.nspname = 'jobs'
    group by c.oid, c.conrelid
  )
  select count(*) into v_missing_fk_indexes
  from fk f
  where not exists (
    select 1
    from pg_index i
    where i.indrelid = f.conrelid
      and i.indisvalid
      and i.indpred is null
      and (
        select array_agg(a.attname order by u.ord)
        from unnest(i.indkey) with ordinality u(attnum, ord)
        join pg_attribute a on a.attrelid = i.indrelid and a.attnum = u.attnum
        where u.ord <= cardinality(f.cols)
      ) = f.cols
  );

  if v_missing_fk_indexes <> 0 then
    raise exception 'Jobs performance regression: % foreign keys lack leading indexes', v_missing_fk_indexes;
  end if;

  select count(*) into v_bad_views
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'jobs'
    and c.relname in ('public_job_search', 'public_job_visa_details')
    and c.relkind = 'v'
    and not coalesce(c.reloptions, array[]::text[]) @> array['security_invoker=true'];

  if v_bad_views <> 0 then
    raise exception 'Jobs view security regression: % public views are not security_invoker', v_bad_views;
  end if;

  if not exists (
    select 1
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'jobs'
      and c.relname = 'public_job_search'
      and c.relkind = 'v'
      and position('CASE' in upper(pg_get_viewdef(c.oid, true))) > 0
      and position('salary_visible' in pg_get_viewdef(c.oid, true)) > 0
  ) then
    raise exception 'Jobs privacy regression: public salary visibility masking is missing';
  end if;

  select count(*) into v_public_buckets
  from storage.buckets
  where id in ('aqx-jobs-resumes', 'aqx-jobs-verification')
    and public;

  if v_public_buckets <> 0 then
    raise exception 'Jobs Storage regression: % private buckets became public', v_public_buckets;
  end if;

  select count(*) into v_bad_application_guard
  from pg_trigger tr
  join pg_class t on t.oid = tr.tgrelid
  join pg_namespace n on n.oid = t.relnamespace
  join pg_proc p on p.oid = tr.tgfoid
  where n.nspname = 'jobs'
    and t.relname = 'job_applications'
    and tr.tgname = 'guard_job_application_update'
    and not tr.tgisinternal
    and (p.prosecdef or not coalesce(p.proconfig, array[]::text[]) @> array['search_path=""']);

  if v_bad_application_guard <> 0 or not exists (
    select 1
    from pg_trigger tr
    join pg_class t on t.oid = tr.tgrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'jobs'
      and t.relname = 'job_applications'
      and tr.tgname = 'guard_job_application_update'
      and not tr.tgisinternal
  ) then
    raise exception 'Jobs application guard regression: trigger missing or unsafe';
  end if;
end;
$$;

select 'AQX Jobs security regression checks passed' as result;
