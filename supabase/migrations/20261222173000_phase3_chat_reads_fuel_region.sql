alter table public.fuel_prices
  alter column region set default 'Non regionale';

update public.fuel_prices
set region = 'Non regionale'
where region = 'Puglia';

create table public.conversation_reads (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

alter table public.conversation_reads enable row level security;

revoke all on public.conversation_reads from public, anon, authenticated;
grant select on public.conversation_reads to authenticated;

create policy "conversation reads participant"
  on public.conversation_reads
  for select
  to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and auth.uid() = any(c.participant_ids)
    )
  );

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_read_at timestamptz := clock_timestamp();
begin
  if v_user_id is null then
    raise exception 'Devi accedere per aggiornare la lettura della conversazione';
  end if;

  if not exists (
    select 1
    from public.conversations c
    where c.id = p_conversation_id
      and v_user_id = any(c.participant_ids)
  ) then
    raise exception 'Non puoi aggiornare una conversazione di cui non fai parte';
  end if;

  insert into public.conversation_reads as existing_reads (conversation_id, user_id, last_read_at)
  values (p_conversation_id, v_user_id, v_read_at)
  on conflict (conversation_id, user_id)
  do update set last_read_at = greatest(
    existing_reads.last_read_at,
    excluded.last_read_at
  )
  returning last_read_at into v_read_at;

  return v_read_at;
end;
$$;

revoke execute on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
