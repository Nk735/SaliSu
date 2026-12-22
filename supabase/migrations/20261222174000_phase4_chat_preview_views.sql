create or replace view public.conversation_latest_messages
with (security_invoker = true)
as
select distinct on (m.conversation_id)
  m.conversation_id,
  m.id,
  m.body,
  m.created_at,
  m.sender_id
from public.messages m
order by m.conversation_id, m.created_at desc, m.id desc;

grant select on public.conversation_latest_messages to authenticated;

create or replace view public.conversation_unread_counts
with (security_invoker = true)
as
select
  m.conversation_id,
  count(*)::bigint as unread_count
from public.messages m
left join public.conversation_reads r
  on r.conversation_id = m.conversation_id
 and r.user_id = auth.uid()
where m.sender_id <> auth.uid()
  and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz)
group by m.conversation_id;

grant select on public.conversation_unread_counts to authenticated;
