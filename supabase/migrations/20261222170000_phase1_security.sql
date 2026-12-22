alter table public.fuel_prices enable row level security;

revoke all on public.fuel_prices from public, anon, authenticated;
grant select on public.fuel_prices to authenticated;
grant select, insert, update, delete on public.fuel_prices to service_role;

drop policy if exists "fuel prices authenticated read" on public.fuel_prices;
create policy "fuel prices authenticated read" on public.fuel_prices
  for select to authenticated using (auth.uid() is not null);

drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles
  for select to authenticated using (auth.uid() is not null);

drop policy if exists "trips readable" on public.trips;
create policy "trips readable" on public.trips
  for select to authenticated using (auth.uid() is not null);

drop policy if exists "requests create" on public.trip_requests;
drop policy if exists "requests update" on public.trip_requests;

drop policy if exists "reviews accepted request only" on public.reviews;
drop policy if exists "reviews accepted trip only" on public.reviews;
create policy "reviews accepted trip only" on public.reviews
  for insert with check (
    auth.uid() = reviewer_id and (
      exists (
        select 1
        from public.trip_requests r
        join public.trips t on t.id = r.trip_id
        where r.id = trip_request_id
          and r.passenger_id = auth.uid()
          and r.status in ('accepted', 'completed')
          and t.type = 'offer'
          and t.driver_id = reviews.driver_id
          and greatest(t.departure_at, coalesce(t.return_departure_at, t.departure_at)) <= now() - interval '24 hours'
      )
      or exists (
        select 1
        from public.car_invites i
        join public.trips t on t.id = i.trip_id
        where i.id = car_invite_id
          and i.requester_id = auth.uid()
          and i.status = 'accepted'
          and t.type = 'request'
          and i.inviter_id = reviews.driver_id
          and greatest(t.departure_at, coalesce(t.return_departure_at, t.departure_at)) <= now() - interval '24 hours'
      )
    )
  );

create or replace function public.guard_review_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if row(new.id, new.trip_request_id, new.car_invite_id, new.reviewer_id, new.driver_id, new.created_at)
     is distinct from
     row(old.id, old.trip_request_id, old.car_invite_id, old.reviewer_id, old.driver_id, old.created_at) then
    raise exception 'Puoi modificare solo valutazione, tag e commento';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_review_update on public.reviews;
create trigger guard_review_update
  before update on public.reviews
  for each row execute function public.guard_review_update();

create or replace function public.prevent_trip_delete_with_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.trip_requests where trip_id = old.id)
     or exists (select 1 from public.car_invites where trip_id = old.id) then
    raise exception 'Non puoi eliminare un tragitto con richieste o inviti';
  end if;
  return old;
end;
$$;

drop trigger if exists prevent_trip_delete_with_activity on public.trips;
create trigger prevent_trip_delete_with_activity
  before delete on public.trips
  for each row execute function public.prevent_trip_delete_with_activity();

revoke execute on function public.prevent_trip_delete_with_activity() from public, anon, authenticated;
