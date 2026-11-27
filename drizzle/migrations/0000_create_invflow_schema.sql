create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz default now()
);
grant select, insert, update, delete on public.suppliers to authenticated;
grant all on public.suppliers to service_role;
alter table public.suppliers enable row level security;
create policy "Staff manage suppliers" on public.suppliers for all to authenticated using (true) with check (true);
insert into public.suppliers (name) values ('Plassey Food');

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  base_unit text not null check (base_unit in ('kg','l','pcs')),
  created_at timestamptz default now()
);
grant select, insert, update, delete on public.products to authenticated;
grant all on public.products to service_role;
alter table public.products enable row level security;
create policy "Staff manage products" on public.products for all to authenticated using (true) with check (true);

create table public.supplier_products (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id),
  product_id uuid references public.products(id),
  supplier_code text not null,
  description text not null,
  pack_size numeric not null,
  pack_unit text not null,
  units_in_case int not null default 1,
  unique (supplier_id, supplier_code, pack_size, units_in_case)
);
create index supplier_products_product_id_idx on public.supplier_products (product_id);
grant select, insert, update, delete on public.supplier_products to authenticated;
grant all on public.supplier_products to service_role;
alter table public.supplier_products enable row level security;
create policy "Staff manage supplier products" on public.supplier_products for all to authenticated using (true) with check (true);

create table public.contract_prices (
  id uuid primary key default gen_random_uuid(),
  supplier_product_id uuid not null references public.supplier_products(id),
  price_per_case numeric(10,2) not null,
  valid_from date not null default current_date,
  valid_to date,
  source_file text,
  approved_at timestamptz
);
create index contract_prices_supplier_product_idx on public.contract_prices (supplier_product_id, valid_from desc);
grant select, insert, update, delete on public.contract_prices to authenticated;
grant all on public.contract_prices to service_role;
alter table public.contract_prices enable row level security;
create policy "Staff manage contract prices" on public.contract_prices for all to authenticated using (true) with check (true);

create table public.price_imports (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id),
  filename text not null,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected')),
  rows_json jsonb not null,
  created_at timestamptz default now()
);
create index price_imports_supplier_idx on public.price_imports (supplier_id);
create index price_imports_status_idx on public.price_imports (status, created_at desc);
grant select, insert, update, delete on public.price_imports to authenticated;
grant all on public.price_imports to service_role;
alter table public.price_imports enable row level security;
create policy "Staff manage price imports" on public.price_imports for all to authenticated using (true) with check (true);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references public.suppliers(id),
  invoice_number text,
  invoice_date date,
  customer_name text,
  image_path text,
  status text not null default 'pending',
  created_at timestamptz default now()
);
create index invoices_supplier_idx on public.invoices (supplier_id);
create index invoices_created_idx on public.invoices (created_at desc);
grant select, insert, update, delete on public.invoices to authenticated;
grant all on public.invoices to service_role;
alter table public.invoices enable row level security;
create policy "Staff manage invoices" on public.invoices for all to authenticated using (true) with check (true);

create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  supplier_code text,
  description text,
  pack_size numeric,
  pack_unit text,
  units_in_case int,
  qty int,
  price_per_case numeric(10,2),
  matched_supplier_product_id uuid references public.supplier_products(id),
  contract_price numeric(10,2),
  diff_per_base_unit numeric,
  diff_percent numeric,
  result text check (result in ('ok','price_diff','not_in_pricelist','needs_review')),
  note text
);
create index invoice_lines_invoice_idx on public.invoice_lines (invoice_id);
create index invoice_lines_matched_idx on public.invoice_lines (matched_supplier_product_id);
create index invoice_lines_result_idx on public.invoice_lines (result);
grant select, insert, update, delete on public.invoice_lines to authenticated;
grant all on public.invoice_lines to service_role;
alter table public.invoice_lines enable row level security;
create policy "Staff manage invoice lines" on public.invoice_lines for all to authenticated using (true) with check (true);

create table public.product_link_decisions (
  id uuid primary key default gen_random_uuid(),
  supplier_product_id uuid not null references public.supplier_products(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  is_same boolean not null,
  created_at timestamptz default now(),
  unique (supplier_product_id, product_id)
);
create index product_link_decisions_product_idx on public.product_link_decisions (product_id);
grant select, insert, update, delete on public.product_link_decisions to authenticated;
grant all on public.product_link_decisions to service_role;
alter table public.product_link_decisions enable row level security;
create policy "Staff manage link decisions" on public.product_link_decisions for all to authenticated using (true) with check (true);

create policy "Staff read uploaded files" on storage.objects for select to authenticated
  using (bucket_id in ('price-lists','invoices'));
create policy "Staff upload files" on storage.objects for insert to authenticated
  with check (bucket_id in ('price-lists','invoices'));
create policy "Staff delete uploaded files" on storage.objects for delete to authenticated
  using (bucket_id in ('price-lists','invoices'));