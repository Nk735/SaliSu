create or replace function public.delete_user_conversations()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.conversations
  where participant_ids @> array[old.id]::uuid[];

  return old;
end;
$$;

drop trigger if exists on_auth_user_deleted_cleanup_conversations on auth.users;
create trigger on_auth_user_deleted_cleanup_conversations
  after delete on auth.users
  for each row execute function public.delete_user_conversations();

revoke execute on function public.delete_user_conversations() from public, anon, authenticated;
