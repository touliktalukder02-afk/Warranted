-- Warranted final question recovery migration. Requires base Warranted schema.
-- Already applied to the live project. Use on a fresh setup only; do not
-- rerun against an existing production database.
create schema if not exists private;
create table if not exists public.warranted_recovery_credentials(
 user_id uuid primary key references auth.users(id) on delete cascade,
 questions text[] not null check(cardinality(questions)=5),
 hashes text[] not null check(cardinality(hashes)=5),
 failures integer not null default 0 check(failures between 0 and 5),
 locked_until timestamptz,
 enrolled_at timestamptz not null default now(),
 last_attempt_at timestamptz
);
alter table public.warranted_recovery_credentials enable row level security;
revoke all on public.warranted_recovery_credentials from public,anon,authenticated;
grant select,insert,update on public.warranted_recovery_credentials to service_role;

CREATE OR REPLACE FUNCTION private.warranted_normalize_answer(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select lower(btrim(regexp_replace(coalesce(p,''), '[[:space:]]+', ' ', 'g'))) collate "C"
$function$;
revoke all on function private.warranted_normalize_answer(text) from public,anon,authenticated;
grant execute on function private.warranted_normalize_answer(text) to service_role;

CREATE OR REPLACE FUNCTION public.warranted_recovery_setup(p_user uuid, p_questions text[], p_answers text[])
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j int; hs text[]:=array[]::text[]; q text; answer text;
begin
 if p_user is null or cardinality(p_questions)<>5 or cardinality(p_answers)<>5 then return false; end if;
 if not exists(select 1 from auth.users where id=p_user) then return false; end if;
 if exists(select 1 from public.warranted_admins where user_id=p_user) then return false; end if;
 if exists(select 1 from public.warranted_recovery_credentials where user_id=p_user) then return false; end if;
 if (select count(distinct lower(btrim(x))) from unnest(p_questions) as x)<>5 then return false; end if;
 if (select count(distinct private.warranted_normalize_answer(x)) from unnest(p_answers) as x)<>5 then return false; end if;
 for j in 1..5 loop
   q := btrim(coalesce(p_questions[j],''));
   answer:= private.warranted_normalize_answer(p_answers[j]);
   if char_length(q)<8 or char_length(q)>160 or char_length(answer)<3 or octet_length(answer)>72 then return false; end if;
   hs := array_append(hs,extensions.crypt(answer,extensions.gen_salt('bf',12)));
 end loop;
 insert into public.warranted_recovery_credentials(user_id,questions,hashes)
 values(p_user,p_questions,hs) on conflict(user_id) do nothing;
 return found;
end $function$;
revoke all on function public.warranted_recovery_setup(uuid,text[],text[]) from public,anon,authenticated;
grant execute on function public.warranted_recovery_setup(uuid,text[],text[]) to service_role;

CREATE OR REPLACE FUNCTION public.warranted_recovery_lookup(p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v record; remaining integer;
begin
 select c.questions,c.failures,c.locked_until into v
 from auth.users u join public.warranted_recovery_credentials c on c.user_id=u.id
 where lower(u.email)=lower(btrim(p_email))
   and not exists(select 1 from public.warranted_admins a where a.user_id=u.id)
   and not exists(select 1 from public.warranted_suspended_users s where s.user_id=u.id)
 limit 1;
 if not found then return jsonb_build_object('questions',jsonb_build_array(
  'What was the name of your first school?','What is a memorable nickname you chose?',
  'What is the name of a fictional place you like?','What was the name of your childhood street?',
  'What is a memorable word you selected?'),'attempts_left',5,'locked_until',null); end if;
 remaining:=case when v.locked_until>now() then 0
                 when v.locked_until is not null and v.locked_until<=now() then 5
                 else greatest(0,5-v.failures) end;
 return jsonb_build_object('questions',v.questions,'attempts_left',remaining,
  'locked_until',case when v.locked_until>now() then v.locked_until else null end);
end $function$;
revoke all on function public.warranted_recovery_lookup(text) from public,anon,authenticated;
grant execute on function public.warranted_recovery_lookup(text) to service_role;

CREATE OR REPLACE FUNCTION public.warranted_recovery_verify(p_email text, p_answers text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v record; j int; matched integer:=0; new_failures integer; ans text;
begin
 if cardinality(p_answers)<>5 then return jsonb_build_object('ok',false,'attempts_left',5); end if;
 select c.user_id,c.hashes,c.failures,c.locked_until into v
 from auth.users u join public.warranted_recovery_credentials c on c.user_id=u.id
 where lower(u.email)=lower(btrim(p_email))
 and not exists(select 1 from public.warranted_admins a where a.user_id=u.id)
 and not exists(select 1 from public.warranted_suspended_users s where s.user_id=u.id)
 for update of c;
 if not found then return jsonb_build_object('ok',false,'attempts_left',5); end if;
 if v.locked_until>now() then return jsonb_build_object('ok',false,'attempts_left',0,'locked_until',v.locked_until); end if;
 if v.locked_until is not null and v.locked_until<=now() then
  update public.warranted_recovery_credentials set failures=0,locked_until=null where user_id=v.user_id;
  v.failures:=0;
 end if;
 for j in 1..5 loop
   ans:=private.warranted_normalize_answer(p_answers[j]);
   if octet_length(ans)<=72 and coalesce(extensions.crypt(ans,v.hashes[j])=v.hashes[j],false) then matched:=matched+1; end if;
 end loop;
 if matched>=3 then
  update public.warranted_recovery_credentials set failures=0,locked_until=null,last_attempt_at=now() where user_id=v.user_id;
  return jsonb_build_object('ok',true,'user_id',v.user_id,'attempts_left',5);
 end if;
 new_failures:=least(v.failures+1,5);
 update public.warranted_recovery_credentials
  set failures=new_failures,last_attempt_at=now(),locked_until=case when new_failures>=5 then now()+interval '24 hours' else null end
  where user_id=v.user_id;
 return jsonb_build_object('ok',false,'attempts_left',5-new_failures,
  'locked_until',case when new_failures>=5 then now()+interval '24 hours' else null end);
end $function$;
revoke all on function public.warranted_recovery_verify(text,text[]) from public,anon,authenticated;
grant execute on function public.warranted_recovery_verify(text,text[]) to service_role;
