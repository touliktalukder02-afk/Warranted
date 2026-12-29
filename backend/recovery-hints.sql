-- Already applied to the live Warranted project. Run only on an existing pilot schema.
alter table public.warranted_recovery_credentials add column if not exists hints text[] not null default array['','','','','']::text[] check(cardinality(hints)=5);

CREATE OR REPLACE FUNCTION public.warranted_recovery_setup_with_hints(p_user uuid, p_questions text[], p_answers text[], p_hints text[])
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j int; hs text[]:=array[]::text[]; q text; answer text; h text;
begin
 if p_user is null or cardinality(p_questions)<>5 or cardinality(p_answers)<>5 or cardinality(p_hints)<>5 then return false; end if;
 if not exists(select 1 from auth.users where id=p_user) then return false; end if;
 if exists(select 1 from public.warranted_admins where user_id=p_user) then return false; end if;
 if exists(select 1 from public.warranted_recovery_credentials where user_id=p_user) then return false; end if;
 if (select count(distinct lower(btrim(x))) from unnest(p_questions) as x)<>5 then return false; end if;
 if (select count(distinct private.warranted_normalize_answer(x)) from unnest(p_answers) as x)<>5 then return false; end if;
 for j in 1..5 loop
   q:=btrim(coalesce(p_questions[j],''));
   answer:=private.warranted_normalize_answer(p_answers[j]);
   h:=btrim(coalesce(p_hints[j],''));
   if char_length(q)<8 or char_length(q)>160 or char_length(answer)<3 or octet_length(answer)>72 or
     char_length(h)>100 or (h<>'' and position(answer in private.warranted_normalize_answer(h))>0)
   then return false; end if;
   hs:=array_append(hs,extensions.crypt(answer,extensions.gen_salt('bf',12)));
 end loop;
 insert into public.warranted_recovery_credentials(user_id,questions,hashes,hints)
 values(p_user,p_questions,hs,p_hints) on conflict(user_id) do nothing;
 return found;
end $function$;
revoke all on function public.warranted_recovery_setup_with_hints(uuid,text[],text[],text[]) from public,anon,authenticated;
grant execute on function public.warranted_recovery_setup_with_hints(uuid,text[],text[],text[]) to service_role;

CREATE OR REPLACE FUNCTION public.warranted_recovery_lookup(p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v record; remaining integer;
begin
 select c.questions,c.hints,c.failures,c.locked_until into v
 from auth.users u join public.warranted_recovery_credentials c on c.user_id=u.id
 where lower(u.email)=lower(btrim(p_email))
 and not exists(select 1 from public.warranted_admins a where a.user_id=u.id)
 and not exists(select 1 from public.warranted_suspended_users s where s.user_id=u.id)
 limit 1;
 if not found then return jsonb_build_object('questions',jsonb_build_array(
  'What was the name of your first school?','What is a memorable nickname you chose?',
  'What is the name of a fictional place you like?','What was the name of your childhood street?',
  'What is a memorable word you selected?'),'hints',jsonb_build_array('','','','',''),
  'attempts_left',5,'locked_until',null); end if;
 remaining:=case when v.locked_until>now() then 0
                 when v.locked_until is not null and v.locked_until<=now() then 5
                 else greatest(0,5-v.failures) end;
 return jsonb_build_object('questions',v.questions,'hints',v.hints,'attempts_left',remaining,
  'locked_until',case when v.locked_until>now() then v.locked_until else null end);
end $function$;
revoke all on function public.warranted_recovery_lookup(text) from public,anon,authenticated;
grant execute on function public.warranted_recovery_lookup(text) to service_role;
