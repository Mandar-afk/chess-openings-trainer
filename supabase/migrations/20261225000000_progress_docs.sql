-- Per-user progress documents for the openings trainer.
create table public.progress_docs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null check (char_length(key) between 1 and 120),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.progress_docs enable row level security;
create policy "own rows: read" on public.progress_docs for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: insert" on public.progress_docs for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows: update" on public.progress_docs for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows: delete" on public.progress_docs for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.progress_docs from anon;
grant select, insert, update, delete on public.progress_docs to authenticated;
