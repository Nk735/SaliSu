alter table public.conversations
  add column if not exists recurrence_group_id uuid;

update public.conversations c
   set recurrence_group_id = t.recurrence_group_id
  from public.trips t
 where c.trip_id = t.id
   and t.recurrence_group_id is not null
   and c.recurrence_group_id is null;

create temporary table series_conversation_merge on commit drop as
select id as conversation_id,
       first_value(id) over (
         partition by recurrence_group_id,
                      least(participant_ids[1], participant_ids[2]),
                      greatest(participant_ids[1], participant_ids[2])
         order by created_at, id
       ) as keeper_id
  from public.conversations
 where recurrence_group_id is not null
   and cardinality(participant_ids) = 2;

insert into public.conversation_reads (conversation_id, user_id, last_read_at)
select conversation_map.keeper_id, reads.user_id, max(reads.last_read_at)
  from series_conversation_merge conversation_map
  join public.conversation_reads reads
    on reads.conversation_id = conversation_map.conversation_id
 group by conversation_map.keeper_id, reads.user_id
on conflict (conversation_id, user_id) do update
  set last_read_at = greatest(
    public.conversation_reads.last_read_at,
    excluded.last_read_at
  );

update public.messages messages
   set conversation_id = conversation_map.keeper_id
  from series_conversation_merge conversation_map
 where messages.conversation_id = conversation_map.conversation_id
   and conversation_map.conversation_id <> conversation_map.keeper_id;

update public.conversations keeper
   set archived_at = case
         when merged.has_active_chat then null
         else merged.archived_at
       end,
       trip_id = coalesce(
         (
           select t.id
             from public.trips t
            where t.recurrence_group_id = keeper.recurrence_group_id
              and t.status = 'active'
            order by (t.departure_at > now()) desc, t.departure_at, t.id
            limit 1
         ),
         keeper.trip_id
       )
  from (
    select conversation_map.keeper_id,
           bool_or(c.archived_at is null) as has_active_chat,
           min(c.archived_at) as archived_at
      from series_conversation_merge conversation_map
      join public.conversations c on c.id = conversation_map.conversation_id
     group by conversation_map.keeper_id
  ) merged
 where keeper.id = merged.keeper_id;

delete from public.conversations c
 using series_conversation_merge conversation_map
 where c.id = conversation_map.conversation_id
   and conversation_map.conversation_id <> conversation_map.keeper_id;

drop table series_conversation_merge;

create unique index conversations_one_per_series_pair
  on public.conversations (
    recurrence_group_id,
    (least(participant_ids[1], participant_ids[2])),
    (greatest(participant_ids[1], participant_ids[2]))
  )
  where recurrence_group_id is not null
    and cardinality(participant_ids) = 2;

update public.conversations c
   set archived_at = null
 where c.recurrence_group_id is not null
   and exists (
     select 1
       from public.trips t
      where t.recurrence_group_id = c.recurrence_group_id
        and t.status = 'active'
   );

create or replace function public.ensure_series_conversation(
  p_recurrence_group_id uuid,
  p_trip_id uuid,
  p_driver_id uuid,
  p_passenger_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  conversation_id uuid;
begin
  if p_recurrence_group_id is null or p_driver_id = p_passenger_id then
    raise exception 'Serie o partecipanti non validi';
  end if;

  select c.id
    into conversation_id
    from public.conversations c
   where c.recurrence_group_id = p_recurrence_group_id
     and cardinality(c.participant_ids) = 2
     and least(c.participant_ids[1], c.participant_ids[2])
         = least(p_driver_id, p_passenger_id)
     and greatest(c.participant_ids[1], c.participant_ids[2])
         = greatest(p_driver_id, p_passenger_id)
   limit 1;

  if conversation_id is null then
    insert into public.conversations(
      trip_id,
      recurrence_group_id,
      participant_ids
    )
    values (
      p_trip_id,
      p_recurrence_group_id,
      array[p_driver_id, p_passenger_id]::uuid[]
    )
    on conflict do nothing
    returning id into conversation_id;
  end if;

  if conversation_id is null then
    select c.id
      into conversation_id
      from public.conversations c
     where c.recurrence_group_id = p_recurrence_group_id
       and cardinality(c.participant_ids) = 2
       and least(c.participant_ids[1], c.participant_ids[2])
           = least(p_driver_id, p_passenger_id)
       and greatest(c.participant_ids[1], c.participant_ids[2])
           = greatest(p_driver_id, p_passenger_id)
     limit 1;
  end if;

  if conversation_id is null then
    raise exception 'Impossibile creare la conversazione della serie';
  end if;

  return conversation_id;
end;
$$;

revoke execute on function public.ensure_series_conversation(uuid, uuid, uuid, uuid)
  from public, anon, authenticated;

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
  series_group_id uuid;
begin
  if auth.uid() is null then raise exception 'Accedi per richiedere il tragitto'; end if;

  select * into series_trip from public.trips where id = p_trip_id;
  if not found then raise exception 'Tragitto non trovato'; end if;
  if series_trip.type <> 'offer' then raise exception 'Questa serie non offre posti'; end if;
  if not series_trip.is_recurring or series_trip.recurrence_group_id is null then
    raise exception 'Serie non disponibile';
  end if;
  if series_trip.driver_id = auth.uid() then raise exception 'Non puoi prenotare il tuo tragitto'; end if;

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
     or not series_trip.is_recurring then
    raise exception 'La serie non è più disponibile';
  end if;

  if not exists (
    select 1
      from public.trips t
     where t.recurrence_group_id = series_group_id
       and t.driver_id = series_trip.driver_id
       and t.type = 'offer'
       and t.status = 'active'
       and t.departure_at > now()
  ) then
    raise exception 'Nessuna corsa futura disponibile nella serie';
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
        if trip_row.seats_available < 1 then
          raise exception 'Non ci sono posti disponibili per tutte le corse';
        end if;
        update public.trip_requests
           set status = 'pending', seats = 1
         where id = existing_request_id;
      else
        raise exception 'Una richiesta della serie non è più disponibile';
      end if;
    else
      if trip_row.seats_available < 1 then
        raise exception 'Non ci sono posti disponibili per tutte le corse';
      end if;
      insert into public.trip_requests(trip_id, passenger_id, status, seats)
      values (trip_row.id, auth.uid(), 'pending', 1);
    end if;
  end loop;

  conversation_id := public.ensure_series_conversation(
    series_group_id,
    p_trip_id,
    series_trip.driver_id,
    auth.uid()
  );

  return conversation_id;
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
    return public.ensure_series_conversation(
      series_group_id,
      request_trip_id,
      auth.uid(),
      request_passenger_id
    );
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

create or replace function public.create_car_invite(p_trip_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  trip_row record;
  conversation_id uuid;
begin
  if auth.uid() is null then raise exception 'Accedi per inviare un invito'; end if;

  select id, driver_id, type, status, departure_at, recurrence_group_id
    into trip_row
    from public.trips
   where id = p_trip_id
   for update;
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

  insert into public.car_invites(trip_id, inviter_id, requester_id, status)
    values (p_trip_id, auth.uid(), trip_row.driver_id, 'pending')
    on conflict (trip_id, inviter_id)
    do update set status = 'pending', updated_at = now();

  if trip_row.recurrence_group_id is not null then
    conversation_id := public.ensure_series_conversation(
      trip_row.recurrence_group_id,
      p_trip_id,
      trip_row.driver_id,
      auth.uid()
    );
  else
    select c.id into conversation_id
      from public.conversations c
     where c.trip_id = p_trip_id
       and c.participant_ids @> array[auth.uid(), trip_row.driver_id]::uuid[]
     limit 1;
    if conversation_id is null then
      insert into public.conversations(trip_id, participant_ids)
      values (p_trip_id, array[auth.uid(), trip_row.driver_id]::uuid[])
      returning id into conversation_id;
    end if;
  end if;

  return conversation_id;
end;
$$;

create or replace function public.reanchor_series_conversations_after_terminal_trip()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status in ('cancelled', 'completed')
     and old.status is distinct from new.status
     and new.recurrence_group_id is not null then
    update public.conversations c
       set trip_id = (
         select t.id
           from public.trips t
          where t.recurrence_group_id = new.recurrence_group_id
            and t.driver_id = new.driver_id
            and t.status = 'active'
          order by t.departure_at, t.id
          limit 1
       )
     where c.recurrence_group_id = new.recurrence_group_id
       and c.trip_id = new.id
       and exists (
         select 1
           from public.trips t
          where t.recurrence_group_id = new.recurrence_group_id
            and t.driver_id = new.driver_id
            and t.status = 'active'
       );
  end if;

  return new;
end;
$$;

drop trigger if exists reanchor_series_conversations_after_terminal_trip on public.trips;
create trigger reanchor_series_conversations_after_terminal_trip
  after update of status on public.trips
  for each row execute function public.reanchor_series_conversations_after_terminal_trip();

revoke execute on function public.reanchor_series_conversations_after_terminal_trip()
  from public, anon, authenticated;

create or replace function public.archive_completed_trip_conversations()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'completed'
     and old.status is distinct from new.status
     and greatest(new.departure_at, coalesce(new.return_departure_at, new.departure_at))
         <= now() - interval '24 hours' then
    update public.conversations c
       set archived_at = coalesce(c.archived_at, now())
     where (
       new.recurrence_group_id is not null
       and c.recurrence_group_id = new.recurrence_group_id
       and not exists (
         select 1
           from public.trips t
          where t.recurrence_group_id = new.recurrence_group_id
            and t.status = 'active'
       )
     ) or (
       new.recurrence_group_id is null
       and c.recurrence_group_id is null
       and c.trip_id = new.id
     );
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
     and greatest(departure_at, coalesce(return_departure_at, departure_at))
         <= now() - interval '24 hours';

  get diagnostics completed_count = row_count;

  update public.conversations c
     set archived_at = coalesce(c.archived_at, now())
   where (
     c.recurrence_group_id is not null
     and not exists (
       select 1
         from public.trips t
        where t.recurrence_group_id = c.recurrence_group_id
          and t.status = 'active'
     )
   ) or (
     c.recurrence_group_id is null
     and exists (
       select 1
         from public.trips t
        where t.id = c.trip_id
          and t.status = 'completed'
          and greatest(t.departure_at, coalesce(t.return_departure_at, t.departure_at))
              <= now() - interval '24 hours'
     )
   );

  delete from public.conversations
   where archived_at <= now() - interval '15 days';

  return completed_count;
end;
$$;
