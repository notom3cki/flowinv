create or replace function public.enforce_account_ownership() returns trigger language plpgsql set search_path=public as $$ declare linked uuid; begin
-- Privileged auth lifecycle writes have no browser caller. RLS blocks anonymous application writes.
if auth.uid() is null then return new; end if;
if TG_OP='UPDATE' and new.created_by is distinct from old.created_by then raise exception 'Account ownership cannot be changed'; end if;
if TG_TABLE_NAME in ('supplier_products','price_imports','invoices') then select created_by into linked from public.suppliers where id=new.supplier_id;
elsif TG_TABLE_NAME in ('contract_prices','product_link_decisions') then select created_by into linked from public.supplier_products where id=new.supplier_product_id;
else linked:=new.created_by; end if;
if linked is null or not public.can_access_account(linked) then raise exception 'No access to this account'; end if;
if TG_OP='INSERT' then new.created_by:=linked; elsif linked is distinct from new.created_by then raise exception 'Related records must belong to the same account'; end if;
if TG_TABLE_NAME in ('supplier_products','product_link_decisions') and new.product_id is not null and not exists(select 1 from public.products where id=new.product_id and created_by=linked) then raise exception 'Product belongs to another account'; end if;
return new; end $$;