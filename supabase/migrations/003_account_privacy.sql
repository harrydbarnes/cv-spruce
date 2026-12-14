-- Require a fresh sign-in, not just a refreshed access token.
begin;
create or replace function public.delete_my_cv_spruce_account()
returns void language plpgsql security definer set search_path = ''
as $$
declare owner_id uuid := auth.uid();
begin
  if owner_id is null or not exists (
    select 1 from auth.sessions s
    where s.id = (auth.jwt()->>'session_id')::uuid
      and s.user_id = owner_id and s.created_at >= now() - interval '5 minutes'
  ) then
    raise exception 'Please sign in again' using errcode = '42501';
  end if;
  -- All five workspace tables reference auth.users with ON DELETE CASCADE.
  delete from auth.users where id = owner_id;
  if not found then raise exception 'No current account'; end if;
end;
$$;
revoke all on function public.delete_my_cv_spruce_account() from public, anon;
grant execute on function public.delete_my_cv_spruce_account() to authenticated;

-- Validate ownership of linked records too.
alter policy "Users manage own discovered jobs" on public.discovered_jobs
  with check (auth.uid() = user_id and (watcher_id is null or exists (
    select 1 from public.job_watchers w where w.id = watcher_id and w.user_id = auth.uid()
  )));
alter policy "Users manage own applications" on public.applications
  with check (auth.uid() = user_id and (job_id is null or exists (
    select 1 from public.discovered_jobs j where j.id = job_id and j.user_id = auth.uid()
  )));
commit;
