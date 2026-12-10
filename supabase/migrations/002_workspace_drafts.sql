-- Account-scoped drafts. Each write uses a revision token to detect conflicts.
create table if not exists public.workspace_drafts (
  user_id uuid not null references auth.users(id) on delete cascade,
  draft_key text not null,
  content jsonb not null,
  revision uuid not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, draft_key),
  constraint supported_draft_key check (
    draft_key ~ '^cv-spruce-batch-(workspace|jobs|groups|results|saved)-v1$'
    or draft_key ~ '^cv-spruce-form-(draft|questions|instructions|tone|answers)-[a-zA-Z0-9_-]+$'
  )
);
alter table public.workspace_drafts enable row level security;
create policy "Users manage own drafts" on public.workspace_drafts for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
