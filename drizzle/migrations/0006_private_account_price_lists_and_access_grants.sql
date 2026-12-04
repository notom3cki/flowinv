create table public.account_data_access (id uuid primary key default gen_random_uuid(), grantee_id uuid not null, owner_id uuid not null, unique(grantee_id,owner_id), check(grantee_id <> owner_id));
grant select on public.account_data_access to authenticated;
grant all on public.account_data_access to service_role;
alter table public.account_data_access enable row level security;
create policy "Read own grants or administer grants" on public.account_data_access for select to authenticated using (grantee_id=(select auth.uid()) or (select public.has_role((select auth.uid()),'admin')));
create index account_data_access_owner_idx on public.account_data_access(owner_id);
create or replace function public.can_access_account(_owner uuid) returns boolean language sql stable security definer set search_path=public as $$ select public.has_role(auth.uid(),'staff') and (_owner=auth.uid() or public.has_role(auth.uid(),'admin') or exists(select 1 from public.account_data_access where grantee_id=auth.uid() and owner_id=_owner)) $$;
revoke execute on function public.can_access_account(uuid) from public,anon;
grant execute on function public.can_access_account(uuid) to authenticated,service_role;

do $$ declare t text; p record; begin
 foreach t in array array['suppliers','products','supplier_products','contract_prices','price_imports','product_link_decisions'] loop
  execute format('alter table public.%I add column if not exists created_by uuid default auth.uid()',t);
  execute format('update public.%I set created_by=(select user_id from public.user_roles where role=''admin'' order by created_at limit 1) where created_by is null',t);
  execute format('create index if not exists %I on public.%I(created_by)',t||'_created_by_idx',t);
 end loop;
 foreach t in array array['suppliers','products','supplier_products','contract_prices','price_imports','product_link_decisions','invoices'] loop
  for p in select policyname from pg_policies where schemaname='public' and tablename=t loop execute format('drop policy %I on public.%I',p.policyname,t); end loop;
  execute format('create policy %I on public.%I for all to authenticated using (created_by in (select auth.uid() union select owner_id from public.account_data_access where grantee_id=(select auth.uid())) and (select public.has_role((select auth.uid()),''staff'')) or (select public.has_role((select auth.uid()),''admin''))) with check (public.can_access_account(created_by))','Private account '||t,t);
 end loop;
end $$;

alter table public.suppliers drop constraint if exists suppliers_name_key;
create unique index if not exists suppliers_owner_name_key on public.suppliers(created_by,name);
insert into public.suppliers(name,created_by) select 'Plassey Food',u.id from auth.users u where not exists(select 1 from public.suppliers s where s.created_by=u.id and s.name='Plassey Food');
create or replace function public.grant_staff_on_signup() returns trigger language plpgsql security definer set search_path=public as $$ begin
 insert into public.user_roles(user_id,role) values(new.id,'staff') on conflict(user_id,role) do nothing;
 insert into public.suppliers(name,created_by) values('Plassey Food',new.id) on conflict(created_by,name) do nothing;
 return new; end $$;

-- Ownership follows the related price-list entity; it cannot be reassigned by a client.
create or replace function public.enforce_account_ownership() returns trigger language plpgsql set search_path=public as $$
declare linked uuid; begin
 if TG_OP='UPDATE' and new.created_by is distinct from old.created_by then raise exception 'Account ownership cannot be changed'; end if;
 if TG_TABLE_NAME in ('supplier_products','price_imports','invoices') then
   select created_by into linked from public.suppliers where id=new.supplier_id;
 elsif TG_TABLE_NAME in ('contract_prices','product_link_decisions') then
   select created_by into linked from public.supplier_products where id=new.supplier_product_id;
 else linked:=new.created_by;
 end if;
 if linked is null or not public.can_access_account(linked) then raise exception 'No access to this account'; end if;
 if TG_OP='INSERT' then new.created_by:=linked; elsif linked is distinct from new.created_by then raise exception 'Related records must belong to the same account'; end if;
 if TG_TABLE_NAME in ('supplier_products','product_link_decisions') and new.product_id is not null and not exists(select 1 from public.products where id=new.product_id and created_by=linked) then raise exception 'Product belongs to another account'; end if;
 return new; end $$;
do $$ declare t text; begin foreach t in array array['suppliers','products','supplier_products','contract_prices','price_imports','product_link_decisions','invoices'] loop
 execute format('create trigger enforce_account_ownership before insert or update on public.%I for each row execute function public.enforce_account_ownership()',t); end loop; end $$;

-- Invoice lines inherit their parent's access; matching cannot link another private price list.
drop policy if exists "Lines of own invoices or full access" on public.invoice_lines;
create policy "Lines of accessible invoices" on public.invoice_lines for all to authenticated using(invoice_id in(select id from public.invoices)) with check(invoice_id in(select id from public.invoices));
create or replace function public.enforce_invoice_line_account() returns trigger language plpgsql set search_path=public as $$ begin
 if new.matched_supplier_product_id is not null and not exists(select 1 from public.invoices i join public.supplier_products s on s.created_by=i.created_by where i.id=new.invoice_id and s.id=new.matched_supplier_product_id) then raise exception 'Matched product must belong to invoice account'; end if; return new; end $$;
create trigger enforce_invoice_line_account before insert or update on public.invoice_lines for each row execute function public.enforce_invoice_line_account();

do $$ declare p record; begin for p in select policyname from pg_policies where schemaname='storage' and tablename='objects' and policyname in('Read own invoice photos or with full access','Delete own invoice photos or with full access','Upload own invoice photos or price lists with full access') loop execute format('drop policy %I on storage.objects',p.policyname); end loop; end $$;
create policy "Read accessible account files" on storage.objects for select to authenticated using(bucket_id in('invoices','price-lists') and public.can_access_account(nullif(owner_id,'')::uuid));
create policy "Delete accessible account files" on storage.objects for delete to authenticated using(bucket_id in('invoices','price-lists') and public.can_access_account(nullif(owner_id,'')::uuid));
create policy "Upload own account files" on storage.objects for insert to authenticated with check(bucket_id in('invoices','price-lists') and owner_id=(select auth.uid())::text and (select public.has_role((select auth.uid()),'staff')));
drop index if exists public.invoice_lines_invoice_id_idx;