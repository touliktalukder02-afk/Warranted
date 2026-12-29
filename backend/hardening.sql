-- Existing Warranted schema only. Retain the current owner's UUID.
drop trigger if exists warranted_assign_admin_trigger on auth.users;
drop function if exists public.warranted_assign_admin();
revoke all on public.warranted_admins from public,anon,authenticated;
grant select on public.warranted_admins to authenticated;
grant select on public.warranted_admins to service_role;
revoke all on public.products,public.documents from public,anon;
grant select,insert,update,delete on public.products,public.documents to authenticated;
create or replace function public.limit_pilot_products() returns trigger language plpgsql set search_path='' as $$
begin
 if new.user_id is distinct from auth.uid() and current_user='authenticated' then raise exception 'Owner mismatch'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
 if (select count(*) from public.products where user_id=new.user_id)>=5 then raise exception 'Five products maximum'; end if;
 return new;
end $$;
revoke execute on function public.limit_pilot_products() from public,anon,authenticated;
alter table public.products add constraint reviewed_dates check (reviewed and (warranty_expiry is null or warranty_expiry>=purchase_date)) not valid;
alter table public.documents add constraint checked_proof check (split_part(storage_path,'/',1)=user_id::text and split_part(storage_path,'/',2)=product_id::text and length(ocr_text)<=50000 and (kind<>'repair' or repair_date is not null)) not valid;
create table public.warranted_invites(digest text primary key, recipient text not null, expires timestamptz not null default now()+interval '30 minutes');
alter table public.warranted_invites enable row level security;
revoke all on public.warranted_invites from public,anon,authenticated;
grant select,insert,delete on public.warranted_invites to service_role;
create policy "no direct invitation access" on public.warranted_invites for all to authenticated using(false) with check(false);
create function public.warranted_totals() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('products',(select count(*) from public.products),'documents',(select count(*) from public.documents),'bytes',(select coalesce(sum((metadata->>'size')::bigint),0) from storage.objects where bucket_id='warranted-private'))
$$;
revoke execute on function public.warranted_totals() from public,anon,authenticated;
grant execute on function public.warranted_totals() to service_role;
