-- SiteLens Live: run once in the Supabase SQL editor.
-- Tables, demo access rules (open for the event demo), photo bucket, realtime.

create table public.assets (
  id text primary key,
  name text not null,
  zone text
);

create table public.tickets (
  id bigint generated always as identity primary key,
  asset_id text references public.assets (id),
  title text not null,
  kind text not null default 'defect' check (kind in ('job', 'defect')),
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'fixed', 'closed')),
  photo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.assets enable row level security;
alter table public.tickets enable row level security;

create policy "anyone reads assets" on public.assets for select to anon, authenticated using (true);
create policy "anyone reads tickets" on public.tickets for select to anon, authenticated using (true);
create policy "anyone reports tickets" on public.tickets for insert to anon, authenticated with check (true);
create policy "anyone updates tickets" on public.tickets for update to anon, authenticated using (true) with check (true);

grant select on public.assets to anon, authenticated;
grant select, insert, update on public.tickets to anon, authenticated;

alter publication supabase_realtime add table public.tickets;

insert into storage.buckets (id, name, public) values ('photos', 'photos', true)
on conflict (id) do nothing;
create policy "anyone uploads photos" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'photos');

insert into public.assets (id, name, zone) values
  ('GR-B1', 'Guardrail, Level 2 deck edge', 'B'),
  ('SCAF-B2', 'Scaffold tower, Level 2', 'B'),
  ('COL-C1', 'Column C1 formwork', 'C'),
  ('LAY-A1', 'Laydown area A', 'A');

insert into public.tickets (asset_id, title, kind, severity, status) values
  ('SCAF-B2', 'Fit toe boards on Level 2 scaffold', 'job', 'medium', 'open'),
  ('COL-C1', 'Pre-pour inspection of column C1', 'job', 'medium', 'in_progress');
