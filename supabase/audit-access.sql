-- Eterium: metadata only. No user rows, tokens or message bodies.
-- Paste into Supabase SQL Editor and run. Returns one JSON report.
with relations as (
  select c.oid, n.nspname as schema_name, c.relname as name, c.relkind,
         c.relrowsecurity as rls, c.relforcerowsecurity as force_rls, c.reloptions
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where (n.nspname='public' and c.relkind in ('r','p','v','m'))
     or (n.nspname='storage' and c.relname in ('objects','buckets'))
), functions as (
  select p.oid,n.nspname as schema_name,p.proname as name,p.prosecdef as security_definer,
         p.proconfig as settings,pg_get_function_identity_arguments(p.oid) as args,
         pg_get_function_result(p.oid) as result,
         has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
         has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prokind='f'
)
select jsonb_pretty(jsonb_build_object(
 'server_version',current_setting('server_version'),
 'relations',(select coalesce(jsonb_agg(to_jsonb(r)-'oid'),'[]'::jsonb) from relations r),
 'columns',(select coalesce(jsonb_agg(jsonb_build_object(
   'schema',r.schema_name,'table',r.name,'column',a.attname,
   'type',format_type(a.atttypid,a.atttypmod),'not_null',a.attnotnull,
   'default',pg_get_expr(d.adbin,d.adrelid),
   'anon_select',has_column_privilege('anon',r.oid,a.attnum,'SELECT'),
   'authenticated_select',has_column_privilege('authenticated',r.oid,a.attnum,'SELECT'),
   'authenticated_insert',has_column_privilege('authenticated',r.oid,a.attnum,'INSERT'),
   'authenticated_update',has_column_privilege('authenticated',r.oid,a.attnum,'UPDATE')
 )),'[]'::jsonb) from relations r join pg_attribute a on a.attrelid=r.oid and a.attnum>0 and not a.attisdropped
 left join pg_attrdef d on d.adrelid=r.oid and d.adnum=a.attnum),
 'policies',(select coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb) from pg_policies p
   where p.schemaname='public' or (p.schemaname='storage' and p.tablename='objects')),
 'grants',(select coalesce(jsonb_agg(to_jsonb(g)),'[]'::jsonb) from information_schema.table_privileges g
   where g.grantee in ('anon','authenticated','PUBLIC') and g.table_schema in ('public','storage')),
 'constraints',(select coalesce(jsonb_agg(jsonb_build_object('table',r.name,'name',c.conname,'definition',pg_get_constraintdef(c.oid))),'[]'::jsonb)
   from pg_constraint c join relations r on r.oid=c.conrelid),
 'indexes',(select coalesce(jsonb_agg(to_jsonb(i)),'[]'::jsonb) from pg_indexes i where i.schemaname='public'),
 'views',(select coalesce(jsonb_agg(jsonb_build_object('name',r.name,'options',r.reloptions,'definition',pg_get_viewdef(r.oid,true))),'[]'::jsonb)
   from relations r where r.relkind in ('v','m')),
 'functions',(select coalesce(jsonb_agg(to_jsonb(f)-'oid'),'[]'::jsonb) from functions f),
 'triggers',(select coalesce(jsonb_agg(jsonb_build_object(
   'schema',n.nspname,'table',c.relname,'name',t.tgname,'definition',pg_get_triggerdef(t.oid),
   'function',t.tgfoid::regprocedure::text,'function_definition',pg_get_functiondef(t.tgfoid)
 )),'[]'::jsonb) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
   where not t.tgisinternal and (n.nspname='public' or (n.nspname='auth' and c.relname='users'))),
 'buckets',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'public',public,'file_size_limit',file_size_limit,'allowed_mime_types',allowed_mime_types)),'[]'::jsonb)
   from storage.buckets where id='avatars'),
 'realtime',(select coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb) from pg_publication_tables p where p.pubname='supabase_realtime')
)) as audit;
