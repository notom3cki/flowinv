create type public.app_role as enum ('admin', 'staff');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;

alter table public.user_roles enable row level security;

create policy "Users read their own roles"
on public.user_roles for select to authenticated
using (user_id = (select auth.uid()));

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles where user_id = _user_id and role = _role
  )
$$;

revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

-- Accounts that exist today keep their access; the first one can approve others.
insert into public.user_roles (user_id, role)
select id, 'staff'::public.app_role from auth.users
on conflict do nothing;

insert into public.user_roles (user_id, role)
select id, 'admin'::public.app_role from auth.users order by created_at limit 1
on conflict do nothing;

drop policy "Staff manage suppliers" on public.suppliers;
create policy "Staff manage suppliers" on public.suppliers for all to authenticated
using ((select public.has_role((select auth.uid()), 'staff')))
with check ((select public.has_role((select auth.uid()), 'staff')));

drop policy "Staff manage products" on public.products;
create policy "Staff manage products" on public.products for all to authenticated
using ((select public.has_role((select auth.uid()), 'staff')))
with check ((select public.has_role((select auth.uid()), 'staff')));

drop policy "Staff manage supplier products" on public.supplier_products;
create policy "Staff manage supplier products" on public.supplier_products for all to authenticated
using ((select public.has_role((select auth.uid()), 'staff')))
with check ((select public.has_role((select auth.uid()), 'staff')));

drop policy "Staff manage contract prices" on public.contract_prices;
create policy "Staff manage contract prices" on public.contract_prices for all to authenticated
using ((select public.has_role((select auth.uid()), 'staff')))
with check ((select public.has_role((select auth.uid()), 'staff')));

drop policy "Staff manage price imports" on public.price_imports;
create policy "Staff manage price imports" on public.price_imports for all to authenticated
using ((select public.has_role((select auth.uid()), 'staff')))
with check ((select public.has_role((select auth.uid()), 'staff')));

drop policy "Staff manage invoices" on public.invoices;
create policy "Staff manage invoices" on public.invoices for all to authenticated
using ((select public.has_role((select auth.uid()), 'staff')))
with check ((select public.has_role((select auth.uid()), 'staff')));

drop policy "Staff manage invoice lines" on public.invoice_lines;
create policy "Staff manage invoice lines" on public.invoice_lines for all to authenticated
using ((select public.has_role((select auth.uid()), 'staff')))
with check ((select public.has_role((select auth.uid()), 'staff')));

drop policy "Staff manage link decisions" on public.product_link_decisions;
create policy "Staff manage link decisions" on public.product_link_decisions for all to authenticated
using ((select public.has_role((select auth.uid()), 'staff')))
with check ((select public.has_role((select auth.uid()), 'staff')));

drop policy "Staff read uploaded files" on storage.objects;
create policy "Staff read uploaded files" on storage.objects for select to authenticated
using (bucket_id in ('price-lists', 'invoices') and (select public.has_role((select auth.uid()), 'staff')));

drop policy "Staff upload files" on storage.objects;
create policy "Staff upload files" on storage.objects for insert to authenticated
with check (bucket_id in ('price-lists', 'invoices') and (select public.has_role((select auth.uid()), 'staff')));

drop policy "Staff delete uploaded files" on storage.objects;
create policy "Staff delete uploaded files" on storage.objects for delete to authenticated
using (bucket_id in ('price-lists', 'invoices') and (select public.has_role((select auth.uid()), 'staff')));