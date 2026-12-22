create or replace function public.delete_user_trip_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.trip_requests r
  using public.trips t
  where r.trip_id = t.id
    and t.driver_id = old.id;

  delete from public.car_invites i
  using public.trips t
  where i.trip_id = t.id
    and t.driver_id = old.id;

  return old;
end;
$$;

drop trigger if exists on_auth_user_deleted_cleanup_trip_activity on auth.users;
create trigger on_auth_user_deleted_cleanup_trip_activity
  before delete on auth.users
  for each row execute function public.delete_user_trip_activity();

revoke execute on function public.delete_user_trip_activity() from public, anon, authenticated;
