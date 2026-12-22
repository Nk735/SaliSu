create or replace function public.request_trip_series(p_trip_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  series_trip public.trips%rowtype;
  trip_row public.trips%rowtype;
  existing_request_id uuid;
  existing_status public.request_status;
  conversation_id uuid;
  selected_conversation_id uuid;
  series_group_id uuid;
begin
  if auth.uid() is null then raise exception 'Accedi per richiedere il tragitto'; end if;

  select * into series_trip from public.trips where id = p_trip_id;
  if not found then raise exception 'Tragitto non trovato'; end if;
  if series_trip.type <> 'offer' then raise exception 'Questa serie non offre posti'; end if;
  if series_trip.status <> 'active' then raise exception 'Tragitto non disponibile'; end if;
  if not series_trip.is_recurring or series_trip.recurrence_group_id is null then
    raise exception 'Serie non disponibile';
  end if;
  if series_trip.driver_id = auth.uid() then raise exception 'Non puoi prenotare il tuo tragitto'; end if;
  if series_trip.departure_at <= now() then raise exception 'La corsa è già partita'; end if;

  series_group_id := series_trip.recurrence_group_id;

  perform t.id
    from public.trips t
   where t.recurrence_group_id = series_group_id
     and t.driver_id = series_trip.driver_id
     and t.type = 'offer'
     and t.status = 'active'
     and t.departure_at > now()
   order by t.id
   for update;

  select * into series_trip from public.trips where id = p_trip_id;
  if not found
     or series_trip.recurrence_group_id is distinct from series_group_id
     or series_trip.driver_id = auth.uid()
     or series_trip.type <> 'offer'
     or not series_trip.is_recurring
     or series_trip.status <> 'active'
     or series_trip.departure_at <= now() then
    raise exception 'La corsa non è più disponibile';
  end if;

  for trip_row in
    select *
      from public.trips t
     where t.recurrence_group_id = series_group_id
       and t.driver_id = series_trip.driver_id
       and t.type = 'offer'
       and t.status = 'active'
       and t.departure_at > now()
     order by t.departure_at, t.id
  loop
    existing_request_id := null;
    existing_status := null;
    select r.id, r.status
      into existing_request_id, existing_status
      from public.trip_requests r
     where r.trip_id = trip_row.id
       and r.passenger_id = auth.uid()
     for update;

    if found then
      if existing_status in ('pending', 'accepted') then
        null;
      elsif existing_status in ('declined', 'cancelled') then
        if trip_row.seats_available < 1 then raise exception 'Non ci sono posti disponibili per tutte le corse'; end if;
        update public.trip_requests
           set status = 'pending', seats = 1
         where id = existing_request_id;
      else
        raise exception 'Una richiesta della serie non è più disponibile';
      end if;
    else
      if trip_row.seats_available < 1 then raise exception 'Non ci sono posti disponibili per tutte le corse'; end if;
      insert into public.trip_requests(trip_id, passenger_id, status, seats)
      values (trip_row.id, auth.uid(), 'pending', 1);
    end if;

    conversation_id := null;
    select c.id
      into conversation_id
      from public.conversations c
     where c.trip_id = trip_row.id
       and c.participant_ids @> array[series_trip.driver_id, auth.uid()]::uuid[]
     limit 1;

    if conversation_id is null then
      insert into public.conversations(trip_id, participant_ids)
      values (trip_row.id, array[series_trip.driver_id, auth.uid()]::uuid[])
      returning id into conversation_id;
    end if;

    if trip_row.id = p_trip_id then selected_conversation_id := conversation_id; end if;
  end loop;

  if selected_conversation_id is null then raise exception 'Nessuna corsa futura disponibile nella serie'; end if;
  return selected_conversation_id;
end;
$$;

create or replace function public.accept_trip_request_series(request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  request_row record;
  series_group_id uuid;
  pending_row record;
begin
  if auth.uid() is null then raise exception 'Non autorizzato'; end if;

  select r.trip_id, r.passenger_id, r.status, t.driver_id, t.recurrence_group_id,
         t.status as trip_status, t.departure_at, t.type
    into request_row
    from public.trip_requests r
    join public.trips t on t.id = r.trip_id
   where r.id = $1;
  if not found then raise exception 'Richiesta non trovata'; end if;
  if request_row.driver_id <> auth.uid() then raise exception 'Non autorizzato'; end if;
  if request_row.recurrence_group_id is null or request_row.type <> 'offer' then
    raise exception 'La richiesta non appartiene a una serie';
  end if;
  if request_row.status <> 'pending' or request_row.trip_status <> 'active'
     or request_row.departure_at <= now() then
    raise exception 'La richiesta non è più in attesa';
  end if;

  series_group_id := request_row.recurrence_group_id;

  perform t.id
    from public.trips t
   where t.recurrence_group_id = series_group_id
     and t.driver_id = auth.uid()
     and t.type = 'offer'
     and t.status = 'active'
     and t.departure_at > now()
   order by t.id
   for update;

  perform r.id
    from public.trip_requests r
    join public.trips t on t.id = r.trip_id
   where t.recurrence_group_id = series_group_id
     and t.driver_id = auth.uid()
     and t.type = 'offer'
     and t.status = 'active'
     and t.departure_at > now()
     and r.passenger_id = request_row.passenger_id
   order by t.id
   for update of r;

  select r.trip_id, r.passenger_id, r.status, t.driver_id, t.recurrence_group_id,
         t.status as trip_status, t.departure_at, t.type
    into request_row
    from public.trip_requests r
    join public.trips t on t.id = r.trip_id
   where r.id = $1
   for update of r;
  if not found or request_row.status <> 'pending'
     or request_row.trip_status <> 'active'
     or request_row.departure_at <= now()
     or request_row.recurrence_group_id is distinct from series_group_id then
    raise exception 'La richiesta non è più in attesa';
  end if;

  if exists (
    select 1
      from public.trips t
     where t.recurrence_group_id = series_group_id
       and t.driver_id = auth.uid()
       and t.type = 'offer'
       and t.status = 'active'
       and t.departure_at > now()
       and not exists (
         select 1
           from public.trip_requests r
          where r.trip_id = t.id
            and r.passenger_id = request_row.passenger_id
            and r.status in ('pending', 'accepted')
       )
  ) then
    raise exception 'Per accettare la serie servono richieste per tutte le corse future';
  end if;

  if exists (
    select 1
      from public.trip_requests r
      join public.trips t on t.id = r.trip_id
     where t.recurrence_group_id = series_group_id
       and t.driver_id = auth.uid()
       and t.type = 'offer'
       and t.status = 'active'
       and t.departure_at > now()
       and r.passenger_id = request_row.passenger_id
       and r.status = 'pending'
       and t.seats_available < r.seats
  ) then
    raise exception 'Posti non disponibili per tutte le corse della serie';
  end if;

  for pending_row in
    select r.id, r.trip_id, r.seats
      from public.trip_requests r
      join public.trips t on t.id = r.trip_id
     where t.recurrence_group_id = series_group_id
       and t.driver_id = auth.uid()
       and t.type = 'offer'
       and t.status = 'active'
       and t.departure_at > now()
       and r.passenger_id = request_row.passenger_id
       and r.status = 'pending'
     order by t.id
  loop
    update public.trip_requests set status = 'accepted' where id = pending_row.id;
    update public.trips
       set seats_available = seats_available - pending_row.seats
     where id = pending_row.trip_id
       and seats_available >= pending_row.seats;
    if not found then raise exception 'Posti non disponibili per tutte le corse della serie'; end if;
  end loop;
end;
$$;

create or replace function public.decline_trip_request_series(request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  request_row record;
  series_group_id uuid;
begin
  if auth.uid() is null then raise exception 'Non autorizzato'; end if;

  select r.trip_id, r.passenger_id, r.status, t.driver_id, t.recurrence_group_id,
         t.status as trip_status, t.departure_at, t.type
    into request_row
    from public.trip_requests r
    join public.trips t on t.id = r.trip_id
   where r.id = $1;
  if not found then raise exception 'Richiesta non trovata'; end if;
  if request_row.driver_id <> auth.uid() then raise exception 'Non autorizzato'; end if;
  if request_row.recurrence_group_id is null or request_row.type <> 'offer' then
    raise exception 'La richiesta non appartiene a una serie';
  end if;
  if request_row.status <> 'pending' or request_row.trip_status <> 'active'
     or request_row.departure_at <= now() then
    raise exception 'La richiesta non è più in attesa';
  end if;

  series_group_id := request_row.recurrence_group_id;

  perform t.id
    from public.trips t
   where t.recurrence_group_id = series_group_id
     and t.driver_id = auth.uid()
     and t.type = 'offer'
     and t.status = 'active'
     and t.departure_at > now()
   order by t.id
   for update;

  perform r.id
    from public.trip_requests r
    join public.trips t on t.id = r.trip_id
   where t.recurrence_group_id = series_group_id
     and t.driver_id = auth.uid()
     and t.type = 'offer'
     and t.status = 'active'
     and t.departure_at > now()
     and r.passenger_id = request_row.passenger_id
   order by t.id
   for update of r;

  select r.trip_id, r.passenger_id, r.status, t.driver_id, t.recurrence_group_id,
         t.status as trip_status, t.departure_at, t.type
    into request_row
    from public.trip_requests r
    join public.trips t on t.id = r.trip_id
   where r.id = $1
   for update of r;
  if not found or request_row.status <> 'pending'
     or request_row.trip_status <> 'active'
     or request_row.departure_at <= now()
     or request_row.recurrence_group_id is distinct from series_group_id then
    raise exception 'La richiesta non è più in attesa';
  end if;

  update public.trip_requests r
     set status = 'declined'
    from public.trips t
   where r.trip_id = t.id
     and t.recurrence_group_id = series_group_id
     and t.driver_id = auth.uid()
     and t.type = 'offer'
     and t.status = 'active'
     and t.departure_at > now()
     and r.passenger_id = request_row.passenger_id
     and r.status = 'pending';
end;
$$;

create or replace function public.accept_trip_request(request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  request_trip_id uuid;
  request_passenger_id uuid;
  series_group_id uuid;
  trip_row public.trips%rowtype;
  request_row public.trip_requests%rowtype;
  conversation_id uuid;
begin
  if auth.uid() is null then raise exception 'Non autorizzato'; end if;

  select r.trip_id, r.passenger_id, t.recurrence_group_id
    into request_trip_id, request_passenger_id, series_group_id
    from public.trip_requests r
    join public.trips t on t.id = r.trip_id
   where r.id = $1;
  if not found then raise exception 'Richiesta non trovata'; end if;

  if series_group_id is not null then
    perform public.accept_trip_request_series($1);
    select c.id into conversation_id
      from public.conversations c
     where c.trip_id = request_trip_id
       and c.participant_ids @> array[auth.uid(), request_passenger_id]::uuid[]
     limit 1;
    return conversation_id;
  end if;

  select * into trip_row from public.trips where id = request_trip_id for update;
  select * into request_row from public.trip_requests where id = $1 for update;
  if not found then raise exception 'Richiesta non trovata'; end if;
  if trip_row.driver_id <> auth.uid() then raise exception 'Non autorizzato'; end if;
  if request_row.status <> 'pending' then raise exception 'La richiesta non è più in attesa'; end if;
  if trip_row.status <> 'active' or trip_row.departure_at <= now() then
    raise exception 'Tragitto non disponibile';
  end if;
  if trip_row.seats_available < request_row.seats then raise exception 'Posti non disponibili'; end if;

  update public.trip_requests set status = 'accepted' where id = request_row.id;
  update public.trips
     set seats_available = seats_available - request_row.seats
   where id = trip_row.id
     and seats_available >= request_row.seats;
  if not found then raise exception 'Posti non disponibili'; end if;

  select c.id into conversation_id
    from public.conversations c
   where c.trip_id = request_trip_id
     and c.participant_ids @> array[trip_row.driver_id, request_row.passenger_id]::uuid[]
   limit 1;
  if conversation_id is null then
    insert into public.conversations(trip_id, participant_ids)
    values (request_trip_id, array[trip_row.driver_id, request_row.passenger_id]::uuid[])
    returning id into conversation_id;
  end if;

  return conversation_id;
end;
$$;

create or replace function public.update_trip_request(request_id uuid, next_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  request_trip_id uuid;
  series_group_id uuid;
  trip_row public.trips%rowtype;
  request_row public.trip_requests%rowtype;
begin
  if auth.uid() is null then raise exception 'Non autorizzato'; end if;

  if next_status = 'declined' then
    select t.recurrence_group_id
      into series_group_id
      from public.trip_requests r
      join public.trips t on t.id = r.trip_id
     where r.id = $1;
    if series_group_id is not null then
      perform public.decline_trip_request_series($1);
      return;
    end if;
  end if;

  select trip_id into request_trip_id from public.trip_requests where id = $1;
  if not found then raise exception 'Richiesta non trovata'; end if;

  select * into trip_row from public.trips where id = request_trip_id for update;
  select * into request_row from public.trip_requests where id = $1 for update;
  if not found then raise exception 'Richiesta non trovata'; end if;

  if next_status = 'cancelled' and request_row.passenger_id <> auth.uid() then raise exception 'Non autorizzato'; end if;
  if next_status = 'declined' and trip_row.driver_id <> auth.uid() then raise exception 'Non autorizzato'; end if;
  if next_status not in ('declined', 'cancelled') then raise exception 'Stato non valido'; end if;
  if next_status = 'declined' and request_row.status <> 'pending' then raise exception 'La richiesta non è più in attesa'; end if;
  if next_status = 'cancelled' and request_row.status not in ('pending', 'accepted') then
    raise exception 'La prenotazione non è più annullabile';
  end if;
  if request_row.status = 'accepted'
     and (trip_row.status <> 'active' or trip_row.departure_at <= now()) then
    raise exception 'Non puoi annullare un posto dopo la partenza';
  end if;

  update public.trip_requests
     set status = next_status::public.request_status
   where id = request_row.id;

  if request_row.status = 'accepted' then
    update public.trips
       set seats_available = seats_available + request_row.seats
     where id = request_trip_id;
  end if;
end;
$$;

create or replace function public.create_car_invite(p_trip_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  trip_row record;
  existing_invite public.car_invites%rowtype;
  conversation_id uuid;
begin
  if auth.uid() is null then raise exception 'Accedi per inviare un invito'; end if;

  select id, driver_id, type, status, departure_at into trip_row
    from public.trips where id = p_trip_id for update;
  if not found then raise exception 'Richiesta non trovata'; end if;
  if trip_row.type <> 'request' then raise exception 'Questo annuncio offre già un passaggio'; end if;
  if trip_row.status <> 'active' then raise exception 'Richiesta non più disponibile'; end if;
  if trip_row.driver_id = auth.uid() then raise exception 'Non puoi invitare te stesso'; end if;
  if trip_row.departure_at <= now() then raise exception 'La corsa è già partita'; end if;
  if exists (
    select 1 from public.car_invites i
     where i.trip_id = p_trip_id and i.status = 'accepted'
  ) then
    raise exception 'La richiesta è già coperta';
  end if;

  select * into existing_invite from public.car_invites
   where trip_id = p_trip_id and inviter_id = auth.uid() for update;
  if found and existing_invite.status = 'pending' then
    select id into conversation_id from public.conversations
     where trip_id = p_trip_id
       and participant_ids @> array[auth.uid(), trip_row.driver_id]::uuid[]
     limit 1;
    return conversation_id;
  end if;

  insert into public.car_invites(trip_id, inviter_id, requester_id, status)
    values (p_trip_id, auth.uid(), trip_row.driver_id, 'pending')
    on conflict (trip_id, inviter_id) do update set status = 'pending', updated_at = now();

  select id into conversation_id from public.conversations
   where trip_id = p_trip_id
     and participant_ids @> array[auth.uid(), trip_row.driver_id]::uuid[]
   limit 1;
  if conversation_id is null then
    insert into public.conversations(trip_id, participant_ids)
      values (p_trip_id, array[auth.uid(), trip_row.driver_id]::uuid[])
      returning id into conversation_id;
  end if;
  return conversation_id;
end;
$$;

create or replace function public.respond_to_car_invite(p_invite_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  invite_trip_id uuid;
  trip_row public.trips%rowtype;
  invite_row public.car_invites%rowtype;
begin
  if auth.uid() is null then raise exception 'Non autorizzato'; end if;

  select trip_id into invite_trip_id
    from public.car_invites where id = p_invite_id;
  if not found then raise exception 'Invito non trovato'; end if;

  select * into trip_row
    from public.trips where id = invite_trip_id for update;
  if not found then raise exception 'Richiesta non trovata'; end if;

  select * into invite_row
    from public.car_invites where id = p_invite_id for update;
  if not found then raise exception 'Invito non trovato'; end if;
  if invite_row.requester_id <> auth.uid() then raise exception 'Non autorizzato'; end if;
  if invite_row.status <> 'pending' then raise exception 'Invito già gestito'; end if;
  if p_status not in ('accepted', 'declined') then raise exception 'Stato non valido'; end if;

  if p_status = 'accepted' then
    if trip_row.type <> 'request' or trip_row.status <> 'active'
       or trip_row.departure_at <= now() then
      raise exception 'La richiesta non è più disponibile';
    end if;
    if exists (
      select 1 from public.car_invites i
       where i.trip_id = invite_trip_id
         and i.id <> p_invite_id
         and i.status = 'accepted'
    ) then
      raise exception 'La richiesta è già coperta';
    end if;
  end if;

  update public.car_invites
     set status = p_status::public.car_invite_status, updated_at = now()
   where id = p_invite_id;
end;
$$;

create or replace function public.refresh_user_badges(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  total_km numeric := 0;
  total_people bigint := 0;
  review_count bigint := 0;
  review_average numeric := 0;
begin
  select coalesce(sum(rides.distance_km), 0)
    into total_km
    from (
      select t.distance_km
        from public.trips t
       where t.driver_id = target_user_id
         and t.status = 'completed'
         and (
           t.type = 'offer'
           or exists (
             select 1 from public.car_invites i
              where i.trip_id = t.id
                and i.requester_id = target_user_id
                and i.status = 'accepted'
           )
         )
      union all
      select t.distance_km
        from public.trips t
        join public.trip_requests r on r.trip_id = t.id
       where r.passenger_id = target_user_id
         and t.type = 'offer' and t.status = 'completed'
         and r.status in ('accepted', 'completed')
      union all
      select t.distance_km
        from public.trips t
        join public.car_invites i on i.trip_id = t.id
       where i.inviter_id = target_user_id
         and i.status = 'accepted' and t.status = 'completed'
    ) rides;

  select coalesce(sum(riders.people), 0)
    into total_people
    from (
      select r.seats as people
        from public.trips t
        join public.trip_requests r on r.trip_id = t.id
       where t.driver_id = target_user_id
         and t.type = 'offer' and t.status = 'completed'
         and r.status in ('accepted', 'completed')
      union all
      select 1 as people
        from public.trips t
        join public.car_invites i on i.trip_id = t.id
       where i.inviter_id = target_user_id
         and i.status = 'accepted' and t.status = 'completed'
    ) riders;

  select count(*), coalesce(avg(r.rating), 0)
    into review_count, review_average
    from public.reviews r
   where r.driver_id = target_user_id;

  delete from public.user_badges
   where user_id = target_user_id
     and (
       (badge_code = 'km_100' and total_km < 100)
       or (badge_code = 'km_500' and total_km < 500)
       or (badge_code = 'km_1000' and total_km < 1000)
       or (badge_code = 'safe_5' and total_people < 5)
       or (badge_code = 'safe_20' and total_people < 20)
       or (badge_code = 'safe_50' and total_people < 50)
     );

  insert into public.user_badges(user_id, badge_code)
  select target_user_id, earned.badge_code
    from (values
      ('km_100', total_km >= 100),
      ('km_500', total_km >= 500),
      ('km_1000', total_km >= 1000),
      ('safe_5', total_people >= 5),
      ('safe_20', total_people >= 20),
      ('safe_50', total_people >= 50)
    ) as earned(badge_code, qualifies)
   where earned.qualifies
  on conflict (user_id, badge_code) do nothing;

  if review_count >= 5 and review_average >= 4.8 then
    insert into public.user_badges(user_id, badge_code)
    values (target_user_id, 'super_reviewed')
    on conflict (user_id, badge_code) do nothing;
  else
    delete from public.user_badges
     where user_id = target_user_id and badge_code = 'super_reviewed';
  end if;
end;
$$;

with restored_trips as (
  update public.trips t
     set status = 'active'
   where t.type = 'request'
     and t.status = 'completed'
     and greatest(t.departure_at, coalesce(t.return_departure_at, t.departure_at)) > now() - interval '24 hours'
     and exists (
       select 1
         from public.car_invites i
        where i.trip_id = t.id
          and i.status = 'accepted'
     )
  returning t.id
)
update public.conversations c
   set archived_at = null
  from restored_trips r
 where c.trip_id = r.id;

grant execute on function public.request_trip_series(uuid) to authenticated;
grant execute on function public.accept_trip_request_series(uuid) to authenticated;
grant execute on function public.decline_trip_request_series(uuid) to authenticated;
