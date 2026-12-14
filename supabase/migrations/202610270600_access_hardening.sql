-- Eterium access hardening. Schema was inspected before preparing this migration.
-- Run inside a transaction. No user records are deleted or rewritten.
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- Reset client grants, including any explicit column grants. Service access is preserved.
do $$
declare t text; cols text; p record;
begin
  foreach t in array array['profiles','notifications','conversations','conversation_members','messages','friendships','inventory','items','achievements','payments','claim_requests','reward_tiers','user_rewards','upload_logs','inventory_public','achievements_public'] loop
    execute format('revoke all privileges on table public.%I from anon, authenticated, public',t);
    select string_agg(quote_ident(attname),',') into cols from pg_attribute where attrelid=format('public.%I',t)::regclass and attnum>0 and not attisdropped;
    execute format('revoke select (%s), insert (%s), update (%s), references (%s) on public.%I from anon, authenticated, public',cols,cols,cols,cols,t);
    if t not in ('inventory_public','achievements_public') then
      execute format('alter table public.%I enable row level security',t);
      for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
        execute format('drop policy %I on public.%I',p.policyname,t);
      end loop;
    end if;
  end loop;
end $$;

grant select (id,username,avatar_url,bio,created_at,updated_at) on public.profiles to anon, authenticated;
grant insert (id,username,avatar_url,bio), update (id,username,avatar_url,bio) on public.profiles to authenticated;
create policy profiles_public_fields on public.profiles for select to anon, authenticated using (true);
create policy profiles_insert_self on public.profiles for insert to authenticated with check (id=(select auth.uid()));
create policy profiles_update_self on public.profiles for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()));

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy notifications_read_self on public.notifications for select to authenticated using (user_id=(select auth.uid()));
create policy notifications_mark_read_self on public.notifications for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

grant select on public.inventory, public.user_rewards, public.upload_logs to authenticated;
create policy inventory_read_self on public.inventory for select to authenticated using (user_id=(select auth.uid()));
create policy rewards_read_self on public.user_rewards for select to authenticated using (profile_id=(select auth.uid()));
create policy uploads_read_self on public.upload_logs for select to authenticated using (user_id=(select auth.uid()));
-- Payments and claim_requests are server-only: no client grants or policies.
grant select on public.items, public.achievements, public.reward_tiers to anon, authenticated;
create policy items_read on public.items for select to anon, authenticated using (true);
create policy achievements_read on public.achievements for select to anon, authenticated using (true);
create policy reward_tiers_read on public.reward_tiers for select to anon, authenticated using (true);
alter view public.inventory_public set (security_invoker=true);
alter view public.achievements_public set (security_invoker=true);
grant select on public.inventory_public to authenticated;
grant select on public.achievements_public to anon, authenticated;

grant select, delete on public.friendships to authenticated;
grant insert (requester,addressee,status), update (status) on public.friendships to authenticated;
create policy friends_read_participant on public.friendships for select to authenticated using ((select auth.uid()) in (requester,addressee));
create policy friends_request_self on public.friendships for insert to authenticated with check (requester=(select auth.uid()) and requester<>addressee and status='pending' and exists(select 1 from public.profiles p where p.id=addressee));
create policy friends_answer_recipient on public.friendships for update to authenticated using (addressee=(select auth.uid()) and status='pending') with check (addressee=(select auth.uid()) and status in ('accepted','rejected'));
create policy friends_delete_participant on public.friendships for delete to authenticated using ((select auth.uid()) in (requester,addressee));

create schema if not exists eterium_private;
revoke all on schema eterium_private from public, anon, authenticated;
grant usage on schema eterium_private to authenticated;
create or replace function eterium_private.is_conversation_member(cid uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.conversation_members m where m.conversation_id=cid and m.user_id=(select auth.uid())); $$;
revoke all on function eterium_private.is_conversation_member(uuid) from public, anon, authenticated;
grant execute on function eterium_private.is_conversation_member(uuid) to authenticated;

grant select on public.conversations, public.conversation_members, public.messages to authenticated;
grant insert (conversation_id,sender_id,body) on public.messages to authenticated;
create policy conversations_read_member on public.conversations for select to authenticated using (eterium_private.is_conversation_member(id));
create policy members_read_same_conversation on public.conversation_members for select to authenticated using (eterium_private.is_conversation_member(conversation_id));
create policy messages_read_member on public.messages for select to authenticated using (eterium_private.is_conversation_member(conversation_id));
create policy messages_send_self on public.messages for insert to authenticated with check (sender_id=(select auth.uid()) and eterium_private.is_conversation_member(conversation_id) and body is not null and length(btrim(body))>0 and length(body)<=10000);

create or replace function public.get_or_create_direct_conversation(other_user_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$
declare me uuid := auth.uid(); cid uuid;
begin
  if me is null or other_user_id is null or me=other_user_id then raise exception 'Invalid conversation participant' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(me::text,other_user_id::text)||':'||greatest(me::text,other_user_id::text),0));
  select c.id into cid from public.conversations c
  where c.type='direct'
    and exists(select 1 from public.conversation_members m where m.conversation_id=c.id and m.user_id=me)
    and exists(select 1 from public.conversation_members m where m.conversation_id=c.id and m.user_id=other_user_id)
    and (select count(*) from public.conversation_members m where m.conversation_id=c.id)=2
  order by c.created_at,c.id limit 1;
  if cid is not null then return cid; end if;
  if not exists(select 1 from public.friendships f where f.status='accepted' and ((f.requester=me and f.addressee=other_user_id) or (f.requester=other_user_id and f.addressee=me))) then
    raise exception 'Add this player as a friend before starting a conversation.' using errcode='42501';
  end if;
  insert into public.conversations(type) values('direct') returning id into cid;
  insert into public.conversation_members(conversation_id,user_id) values(cid,me),(cid,other_user_id);
  return cid;
end $$;
revoke all on function public.get_or_create_direct_conversation(uuid) from public, anon, authenticated;
grant execute on function public.get_or_create_direct_conversation(uuid) to authenticated;

-- Only trusted server callers may create notifications or change donation totals.
revoke all on function public.create_notification(uuid,text,jsonb), public.increment_total_usd(uuid,numeric) from public, anon, authenticated;
grant execute on function public.create_notification(uuid,text,jsonb), public.increment_total_usd(uuid,numeric) to service_role;
alter function public.notif_on_friend_request() security definer;
alter function public.notif_on_friend_accept() security definer;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('trigger_send_notification','handle_new_user','create_notification','increment_total_usd','log_avatar_upload','notif_on_friend_request','notif_on_friend_accept','call_send_notification_email','set_updated_at') loop
    execute format('alter function %s set search_path = %L',f.signature,'');
    execute format('revoke all on function %s from public, anon, authenticated',f.signature);
  end loop;
end $$;

-- A missing optional email configuration must not abort in-app notifications.
create or replace function public.call_send_notification_email()
returns trigger language plpgsql security definer set search_path=''
as $$ declare edge_url text := nullif(current_setting('app.settings.edge_url',true),''); begin
  if edge_url is null then return new; end if;
  perform net.http_post(url:=edge_url||'/functions/v1/send-notification-email',headers:=jsonb_build_object('Content-Type','application/json'),body:=jsonb_build_object('record',row_to_json(new)));
  return new;
end $$;
create or replace function public.trigger_send_notification()
returns trigger language plpgsql security definer set search_path=''
as $$ declare server_key text := nullif(current_setting('app.settings.service_role_key',true),''); begin
  if server_key is null then return new; end if;
  -- Prefer the configured dispatcher to avoid sending the same notification twice.
  if nullif(current_setting('app.settings.edge_url',true),'') is not null then return new; end if;
  perform net.http_post(url:='https://zcjrkltedpvxitncehez.supabase.co/functions/v1/clever-handler',headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||server_key),body:=jsonb_build_object('record',row_to_json(new)));
  return new;
end $$;

-- Username races must not make a valid Auth signup fail.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=''
as $$ declare wanted text := lower(btrim(new.raw_user_meta_data->>'desired_username')); begin
  insert into public.profiles(id) values(new.id) on conflict(id) do nothing;
  if wanted ~ '^[a-z0-9_]{3,20}$' then
    begin update public.profiles set username=wanted where id=new.id;
    exception when unique_violation then null; end;
  end if;
  return new;
end $$;

-- Deliver new messages only to subscribers who pass the SELECT policy above.
do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
notify pgrst, 'reload schema';
