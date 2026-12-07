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

  delete from public.conversations
   where archived_at <= now() - interval '15 days';

  return completed_count;
end;
$$;
