-- Who added each invoice
alter table public.invoices add column if not exists created_by uuid default auth.uid();
update public.invoices set created_by = (select user_id from public.user_roles where role = 'admin' order by created_at limit 1) where created_by is null;
create index if not exists invoices_created_by_idx on public.invoices (created_by, created_at desc);
create index if not exists invoice_lines_invoice_id_idx on public.invoice_lines (invoice_id);

-- Admins have full access
insert into public.user_roles (user_id, role)
select user_id, 'manager'::public.app_role from public.user_roles where role = 'admin'
on conflict (user_id, role) do nothing;
insert into public.user_roles (user_id, role)
select user_id, 'staff'::public.app_role from public.user_roles where role = 'admin'
on conflict (user_id, role) do nothing;

-- Invoices: own rows, or everything with full access
drop policy if exists "Staff manage invoices" on public.invoices;
create policy "Own invoices or full access" on public.invoices for all to authenticated
using ((select public.has_role((select auth.uid()), 'staff')) and (created_by = (select auth.uid()) or (select public.has_role((select auth.uid()), 'manager'))))
with check ((select public.has_role((select auth.uid()), 'staff')) and (created_by = (select auth.uid()) or (select public.has_role((select auth.uid()), 'manager'))));

drop policy if exists "Staff manage invoice lines" on public.invoice_lines;
create policy "Lines of own invoices or full access" on public.invoice_lines for all to authenticated
using ((select public.has_role((select auth.uid()), 'staff')) and ((select public.has_role((select auth.uid()), 'manager')) or invoice_id in (select id from public.invoices where created_by = (select auth.uid()))))
with check ((select public.has_role((select auth.uid()), 'staff')) and ((select public.has_role((select auth.uid()), 'manager')) or invoice_id in (select id from public.invoices where created_by = (select auth.uid()))));

-- Price list: everyone with access reads, full access writes
do $$
declare t text; old text;
begin
  for t, old in select * from (values
    ('suppliers','Staff manage suppliers'),
    ('products','Staff manage products'),
    ('supplier_products','Staff manage supplier products'),
    ('contract_prices','Staff manage contract prices')) v
  loop
    execute format('drop policy if exists %I on public.%I', old, t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_role((select auth.uid()), ''staff'')))', 'Accounts with access read ' || t, t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.has_role((select auth.uid()), ''manager'')))', 'Full access adds ' || t, t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.has_role((select auth.uid()), ''manager''))) with check ((select public.has_role((select auth.uid()), ''manager'')))', 'Full access changes ' || t, t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.has_role((select auth.uid()), ''manager'')))', 'Full access deletes ' || t, t);
  end loop;
end $$;

drop policy if exists "Staff manage price imports" on public.price_imports;
create policy "Full access manages price imports" on public.price_imports for all to authenticated
using ((select public.has_role((select auth.uid()), 'manager')))
with check ((select public.has_role((select auth.uid()), 'manager')));

drop policy if exists "Staff manage link decisions" on public.product_link_decisions;
create policy "Full access manages link decisions" on public.product_link_decisions for all to authenticated
using ((select public.has_role((select auth.uid()), 'manager')))
with check ((select public.has_role((select auth.uid()), 'manager')));

-- Stored files: invoice photos belong to their uploader; price list files need full access
drop policy if exists "Staff delete uploaded files" on storage.objects;
drop policy if exists "Staff read uploaded files" on storage.objects;
drop policy if exists "Staff upload files" on storage.objects;

create policy "Read own invoice photos or with full access" on storage.objects for select to authenticated
using (
  (bucket_id = 'invoices' and (select public.has_role((select auth.uid()), 'staff')) and (owner_id = (select auth.uid())::text or (select public.has_role((select auth.uid()), 'manager'))))
  or (bucket_id = 'price-lists' and (select public.has_role((select auth.uid()), 'manager')))
);
create policy "Delete own invoice photos or with full access" on storage.objects for delete to authenticated
using (
  (bucket_id = 'invoices' and (select public.has_role((select auth.uid()), 'staff')) and (owner_id = (select auth.uid())::text or (select public.has_role((select auth.uid()), 'manager'))))
  or (bucket_id = 'price-lists' and (select public.has_role((select auth.uid()), 'manager')))
);
create policy "Upload own invoice photos or price lists with full access" on storage.objects for insert to authenticated
with check (
  (bucket_id = 'invoices' and (select public.has_role((select auth.uid()), 'staff')) and owner_id = (select auth.uid())::text)
  or (bucket_id = 'price-lists' and (select public.has_role((select auth.uid()), 'manager')) and owner_id = (select auth.uid())::text)
);