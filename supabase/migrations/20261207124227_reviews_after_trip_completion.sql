drop policy if exists "reviews accepted trip only" on public.reviews;
create policy "reviews accepted trip only" on public.reviews for insert with check (
  auth.uid()=reviewer_id and (
    exists (
      select 1
      from public.trip_requests r
      join public.trips t on t.id=r.trip_id
      where r.id=trip_request_id
        and r.passenger_id=auth.uid()
        and r.status in ('accepted','completed')
        and t.type='offer'
        and greatest(t.departure_at, coalesce(t.return_departure_at, t.departure_at)) <= now() - interval '24 hours'
    )
    or exists (
      select 1
      from public.car_invites i
      join public.trips t on t.id=i.trip_id
      where i.id=car_invite_id
        and i.requester_id=auth.uid()
        and i.status='accepted'
        and t.type='request'
        and greatest(t.departure_at, coalesce(t.return_departure_at, t.departure_at)) <= now() - interval '24 hours'
    )
  )
);
