alter table public.invoice_lines
  add column match_method text check (match_method in ('code','similar_code','name','rejected')),
  add column match_score numeric;
update public.invoice_lines set match_method = 'code' where matched_supplier_product_id is not null;