-- Fresh Supabase sandbox only. Never rerun on the connected project.
create table public.products (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 name text not null check(length(trim(name)) between 1 and 180),
 brand text not null default '' check(length(brand)<=180),serial_number text not null default '' check(length(serial_number)<=180),
 seller text not null default '' check(length(seller)<=180),customer_name text not null default '' check(length(customer_name)<=180),
 bill_number text not null check(length(trim(bill_number)) between 1 and 180),purchase_date date not null,warranty_expiry date,
 amount numeric(12,2) check(amount>=0), notes text not null default '' check(length(notes)<=2000),reviewed boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),unique(id,user_id));
create table public.documents (
 id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references auth.users on delete cascade,
 product_id uuid not null,kind text not null check(kind in ('bill','warranty','repair','other')),repair_date date,
 description text not null default '' check(length(description)<=1000),pages integer not null check(pages between 1 and 3),
 storage_path text unique not null,filename text not null check(length(filename)<=255),
 mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp','application/pdf')),bytes integer not null check(bytes between 1 and 10485760),
 ocr_text text not null default '', created_at timestamptz not null default now(), foreign key(product_id,user_id) references public.products(id,user_id) on delete cascade);
create index documents_owner on public.documents(user_id,product_id);
create index products_owner on public.products(user_id);
create table public.warranted_admins(user_id uuid primary key references auth.users on delete cascade);
alter table public.products enable row level security;
alter table public.documents enable row level security;
alter table public.warranted_admins enable row level security;
create policy own_admin on public.warranted_admins for select to authenticated using(user_id=(select auth.uid()));
create policy own_products on public.products to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()) and reviewed);
create policy own_docs on public.documents to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
grant select on public.products, public.documents to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('warranted-private','warranted-private',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf']);
create policy own_files on storage.objects to authenticated using(bucket_id='warranted-private' and split_part(name,'/',1)=(select auth.uid())::text) with check(bucket_id='warranted-private' and split_part(name,'/',1)=(select auth.uid())::text);
