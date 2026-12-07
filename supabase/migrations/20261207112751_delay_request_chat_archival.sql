create or replace function public.archive_completed_trip_conversations()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'completed'
     and old.status is distinct from new.status
     and greatest(new.departure_at, coalesce(new.return_departure_at, new.departure_at)) <= now() - interval '24 hours' then
    update public.conversations
       set archived_at = coalesce(archived_at, now())
     where trip_id = new.id;
  end if;
  return new;
end;
$$;

create or replace function public.complete_expired_trips()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  completed_count integer;
begin
  update public.trips
     set status = 'completed'
   where status = 'active'
     and greatest(departure_at, coalesce(return_departure_at, departure_at)) <= now() - interval '24 hours';

  get diagnostics completed_count = row_count;

  update public.conversations c
     set archived_at = coalesce(c.archived_at, now())
    from public.trips t
   where c.trip_id = t.id
     and t.status = 'completed'
     and greatest(t.departure_at, coalesce(t.return_departure_at, t.departure_at)) <= now() - interval '24 hours';

  return completed_count;
end;
$$;

update public.conversations c
   set archived_at = null
  from public.trips t
 where c.trip_id = t.id
   and t.type = 'request'
   and t.status = 'completed'
   and exists (
     select 1
       from public.car_invites i
      where i.trip_id = t.id
        and i.status = 'accepted'
   )
   and greatest(t.departure_at, coalesce(t.return_departure_at, t.departure_at)) > now() - interval '24 hours';
