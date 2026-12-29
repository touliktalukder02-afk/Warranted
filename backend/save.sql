create function public.warranted_save(card jsonb, proof jsonb, previous_path text default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare p public.products; d public.documents; owner_id uuid:=auth.uid();
begin
 if owner_id is null then raise exception 'Login required'; end if;
 p:=jsonb_populate_record(null::public.products,card);
 if card is not null then
 if p.id is null or not coalesce(p.reviewed,false) then raise exception 'Review required'; end if;
 if card->>'mode'='add' then
 insert into public.products(id,user_id,name,brand,serial_number,seller,customer_name,bill_number,purchase_date,warranty_expiry,amount,notes,reviewed)
 values(p.id,owner_id,p.name,p.brand,p.serial_number,p.seller,p.customer_name,p.bill_number,p.purchase_date,p.warranty_expiry,p.amount,p.notes,true);
 else
 update public.products set name=p.name,brand=p.brand,serial_number=p.serial_number,seller=p.seller,customer_name=p.customer_name,bill_number=p.bill_number,purchase_date=p.purchase_date,warranty_expiry=p.warranty_expiry,amount=p.amount,notes=p.notes,reviewed=true,updated_at=now()
 where id=p.id and user_id=owner_id and updated_at=p.updated_at;
 if not found then raise exception 'Stale product'; end if;
 end if;
 end if;
 if proof is not null then
 d:=jsonb_populate_record(null::public.documents,proof);
 if not exists(select 1 from storage.objects o where o.bucket_id='warranted-private' and o.name=d.storage_path and (o.metadata->>'size')::bigint=d.bytes and o.metadata->>'mimetype'=d.mime_type) then raise exception 'File missing'; end if;
 if previous_path is null then
 insert into public.documents(id,user_id,product_id,kind,repair_date,description,pages,storage_path,filename,mime_type,bytes,ocr_text)
 values(d.id,owner_id,d.product_id,d.kind,d.repair_date,d.description,d.pages,d.storage_path,d.filename,d.mime_type,d.bytes,d.ocr_text);
 else
 update public.documents set kind=d.kind,repair_date=d.repair_date,description=d.description,pages=d.pages,storage_path=d.storage_path,filename=d.filename,mime_type=d.mime_type,bytes=d.bytes,ocr_text=d.ocr_text
 where user_id=owner_id and id=d.id and product_id=d.product_id and storage_path=previous_path;
 if not found then raise exception 'Stale document'; end if;
 end if;
 end if;
 return coalesce(p.id,d.product_id);
end $$;
revoke execute on function public.warranted_save(jsonb,jsonb,text) from public,anon;
grant execute on function public.warranted_save(jsonb,jsonb,text) to authenticated;
