create or replace function public.update_trip_request(request_id uuid, next_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  request_row record;
begin
  select r.id, r.trip_id, r.passenger_id, r.status, t.driver_id
    into request_row
    from public.trip_requests r
    join public.trips t on t.id = r.trip_id
   where r.id = $1
   for update of r;

  if not found then raise exception 'Richiesta non trovata'; end if;
  if next_status = 'cancelled' and request_row.passenger_id <> auth.uid() then raise exception 'Non autorizzato'; end if;
  if next_status = 'declined' and request_row.driver_id <> auth.uid() then raise exception 'Non autorizzato'; end if;
  if next_status not in ('declined','cancelled') then raise exception 'Stato non valido'; end if;
  if request_row.status <> 'pending' then raise exception 'La richiesta non è più in attesa'; end if;

  update public.trip_requests
     set status = next_status::public.request_status
   where id = request_row.id;
end;
$$;
