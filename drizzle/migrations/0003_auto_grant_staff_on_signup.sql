create or replace function public.grant_staff_on_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_roles (user_id, role)
  values (new.id, 'staff')
  on conflict (user_id, role) do nothing;
  return new;
end;
$$;

revoke execute on function public.grant_staff_on_signup() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_grant_staff on auth.users;
create trigger on_auth_user_created_grant_staff
after insert on auth.users
for each row execute function public.grant_staff_on_signup();

insert into public.user_roles (user_id, role)
select u.id, 'staff' from auth.users u
on conflict (user_id, role) do nothing;